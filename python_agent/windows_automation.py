"""Safe Windows desktop automation helpers.

All process launches use strict allowlists and argument arrays (never shell=True with user input).
All file paths pass through security.validate_safe_path.
"""

from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from .config import AgentConfig
from .security import get_allowlisted_command, validate_safe_path

ALLOWED_WINDOWS_APPS: dict[str, dict[str, Any]] = {
    "notepad": {"label": "Notepad", "cmd": ["notepad.exe"], "process": "notepad.exe"},
    "calculator": {"label": "Calculator", "cmd": ["calc.exe"], "process": "CalculatorApp.exe"},
    "explorer": {"label": "File Explorer", "cmd": ["explorer.exe"], "process": "explorer.exe"},
    "paint": {"label": "Paint", "cmd": ["mspaint.exe"], "process": "mspaint.exe"},
    "vscode": {"label": "VS Code", "cmd": ["code"], "process": "Code.exe"},
    "chrome": {"label": "Google Chrome", "cmd": ["chrome"], "process": "chrome.exe"},
    "edge": {"label": "Microsoft Edge", "cmd": ["msedge"], "process": "msedge.exe"},
    "settings": {"label": "Windows Settings", "cmd": ["cmd", "/c", "start", "", "ms-settings:"], "process": "SystemSettings.exe"},
    "terminal": {"label": "Windows Terminal", "cmd": ["wt.exe"], "process": "WindowsTerminal.exe"},
    "taskmgr": {"label": "Task Manager", "cmd": ["taskmgr.exe"], "process": "Taskmgr.exe"},
}


def get_system_status() -> dict[str, Any]:
    info: dict[str, Any] = {
        "hostname": socket.gethostname(),
        "platform": sys.platform,
        "python": sys.version.split()[0],
        "cpu_percent": None,
        "ram_percent": None,
        "ram_used_gb": None,
        "ram_total_gb": None,
        "disk_percent": None,
        "disk_used_gb": None,
        "disk_total_gb": None,
        "gpu": None,
    }
    try:
        import psutil  # type: ignore

        mem = psutil.virtual_memory()
        disk = psutil.disk_usage(os.path.abspath(os.sep))
        info.update(
            {
                "cpu_percent": round(float(psutil.cpu_percent(interval=0.15)), 1),
                "ram_percent": round(float(mem.percent), 1),
                "ram_used_gb": round(mem.used / (1024**3), 2),
                "ram_total_gb": round(mem.total / (1024**3), 2),
                "disk_percent": round(float(disk.percent), 1),
                "disk_used_gb": round(disk.used / (1024**3), 2),
                "disk_total_gb": round(disk.total / (1024**3), 2),
            }
        )
    except ImportError:
        info["note"] = "Install psutil for detailed system telemetry."

    nvidia_smi = shutil.which("nvidia-smi")
    if nvidia_smi:
        try:
            out = subprocess.check_output(
                [
                    nvidia_smi,
                    "--query-gpu=name,memory.used,memory.total,utilization.gpu",
                    "--format=csv,noheader,nounits",
                ],
                text=True,
                timeout=2.5,
            ).strip()
            info["gpu"] = out
        except Exception:
            pass
    return info


def list_allowed_apps() -> list[dict[str, str]]:
    return [{"id": k, "label": v["label"]} for k, v in ALLOWED_WINDOWS_APPS.items()]


def list_running_apps(limit: int = 15) -> dict[str, Any]:
    windows: list[dict[str, Any]] = []
    if sys.platform == "win32":
        try:
            ps_cmd = (
                "Get-Process | Where-Object {$_.MainWindowTitle -ne ''} "
                "| Select-Object ProcessName,Id,MainWindowTitle | ConvertTo-Json"
            )
            out = subprocess.check_output(
                ["powershell", "-NoProfile", "-Command", ps_cmd],
                text=True,
                timeout=4,
            )
            parsed = json.loads(out) if out.strip() else []
            if isinstance(parsed, dict):
                parsed = [parsed]
            windows = [
                {
                    "app": p.get("ProcessName"),
                    "pid": p.get("Id"),
                    "title": p.get("MainWindowTitle"),
                }
                for p in parsed[:limit]
            ]
        except Exception:
            pass

    top_procs: list[dict[str, Any]] = []
    try:
        import psutil  # type: ignore

        procs = sorted(
            [p.info for p in psutil.process_iter(["pid", "name", "memory_percent"])],
            key=lambda x: x.get("memory_percent") or 0,
            reverse=True,
        )[:limit]
        top_procs = [
            {
                "pid": p["pid"],
                "name": p["name"],
                "memory_percent": round(float(p.get("memory_percent") or 0), 2),
            }
            for p in procs
        ]
    except ImportError:
        pass
    return {"open_windows": windows, "top_processes": top_procs}


def open_app(app_id: str) -> dict[str, Any]:
    key = (app_id or "").strip().lower()
    if key not in ALLOWED_WINDOWS_APPS:
        raise PermissionError(
            f"App '{app_id}' is not allowlisted. Allowed: {', '.join(sorted(ALLOWED_WINDOWS_APPS))}."
        )
    spec = ALLOWED_WINDOWS_APPS[key]
    cmd = list(spec["cmd"])
    resolved_exe = shutil.which(cmd[0]) or cmd[0]
    cmd[0] = resolved_exe
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        close_fds=(sys.platform != "win32"),
    )
    return {"ok": True, "app": key, "label": spec["label"], "pid": proc.pid}


def close_app(app_id: str) -> dict[str, Any]:
    key = (app_id or "").strip().lower()
    if key not in ALLOWED_WINDOWS_APPS:
        raise PermissionError(
            f"App '{app_id}' is not allowlisted. Allowed: {', '.join(sorted(ALLOWED_WINDOWS_APPS))}."
        )
    spec = ALLOWED_WINDOWS_APPS[key]
    target_name = str(spec["process"]).lower()
    closed_pids: list[int] = []
    import psutil  # type: ignore

    for proc in psutil.process_iter(["pid", "name"]):
        name = str(proc.info.get("name") or "").lower()
        if name == target_name:
            try:
                proc.terminate()
                closed_pids.append(int(proc.info["pid"]))
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
    return {"ok": True, "app": key, "label": spec["label"], "terminated_pids": closed_pids}


def run_allowlisted_command(command_key: str, cwd: Path | None = None) -> dict[str, Any]:
    argv = get_allowlisted_command(command_key)
    exe = shutil.which(argv[0]) or argv[0]
    argv[0] = exe
    completed = subprocess.run(
        argv,
        cwd=str(cwd) if cwd else None,
        capture_output=True,
        text=True,
        timeout=60,
        shell=False,
    )
    return {
        "ok": completed.returncode == 0,
        "command": command_key,
        "returncode": completed.returncode,
        "stdout": completed.stdout[-4000:],
        "stderr": completed.stderr[-2000:],
    }


def list_directory(raw_path: str, config: AgentConfig, limit: int = 100) -> dict[str, Any]:
    target = validate_safe_path(raw_path, config.allowed_roots)
    if not target.exists():
        raise FileNotFoundError(f"Directory does not exist: {target}")
    if not target.is_dir():
        raise NotADirectoryError(f"Not a directory: {target}")
    entries: list[dict[str, Any]] = []
    for child in sorted(target.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))[:limit]:
        try:
            stat = child.stat()
            entries.append(
                {
                    "name": child.name,
                    "path": str(child),
                    "type": "dir" if child.is_dir() else "file",
                    "size": stat.st_size if child.is_file() else None,
                }
            )
        except OSError:
            continue
    return {"path": str(target), "entries": entries}


def read_text_file(raw_path: str, config: AgentConfig, max_chars: int = 12000) -> dict[str, Any]:
    target = validate_safe_path(raw_path, config.allowed_roots)
    if not target.exists() or not target.is_file():
        raise FileNotFoundError(f"File not found: {target}")
    text = target.read_text(encoding="utf-8", errors="replace")
    return {
        "path": str(target),
        "truncated": len(text) > max_chars,
        "content": text[:max_chars],
    }


def write_text_file(raw_path: str, content: str, config: AgentConfig) -> dict[str, Any]:
    target = validate_safe_path(raw_path, config.allowed_roots)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content, encoding="utf-8")
    return {"ok": True, "path": str(target), "bytes_written": len(content.encode("utf-8"))}


def delete_file_safe(raw_path: str, config: AgentConfig) -> dict[str, Any]:
    target = validate_safe_path(raw_path, config.allowed_roots)
    if not target.exists():
        raise FileNotFoundError(f"File not found: {target}")
    if target.is_dir():
        raise PermissionError("Recursive directory deletion is blocked for safety.")
    target.unlink()
    return {"ok": True, "deleted": str(target)}


def take_screenshot(config: AgentConfig, filename: str | None = None) -> dict[str, Any]:
    config.ensure_dirs()
    safe_name = (filename or f"screenshot_{int(time.time())}.png").strip()
    safe_name = "".join(ch for ch in safe_name if ch.isalnum() or ch in {"-", "_", "."})
    if not safe_name.lower().endswith(".png"):
        safe_name = f"{safe_name}.png"
    out_path = config.screenshot_dir / safe_name

    try:
        from PIL import ImageGrab  # type: ignore

        img = ImageGrab.grab()
        img.save(out_path, format="PNG")
    except Exception as exc:
        raise RuntimeError(f"Screenshot failed (install pillow / check display session): {exc}") from exc

    return {
        "ok": True,
        "path": str(out_path),
        "size_bytes": out_path.stat().st_size,
    }


def mouse_keyboard_action(action: str, params: dict[str, Any]) -> dict[str, Any]:
    import pyautogui  # type: ignore

    pyautogui.FAILSAFE = True
    kind = (action or "").strip().lower()
    if kind == "move":
        x = int(params["x"])
        y = int(params["y"])
        pyautogui.moveTo(x, y, duration=float(params.get("duration", 0.2)))
        return {"ok": True, "action": "move", "x": x, "y": y}
    if kind == "click":
        x = int(params["x"]) if "x" in params else None
        y = int(params["y"]) if "y" in params else None
        button = str(params.get("button", "left"))
        if button not in {"left", "right", "middle"}:
            raise ValueError("Invalid mouse button.")
        pyautogui.click(x=x, y=y, button=button)
        return {"ok": True, "action": "click", "x": x, "y": y, "button": button}
    if kind == "type":
        text = str(params.get("text", ""))
        if len(text) > 500:
            raise ValueError("Text exceeds 500-character safety limit.")
        pyautogui.write(text, interval=0.01)
        return {"ok": True, "action": "type", "length": len(text)}
    if kind == "hotkey":
        keys = params.get("keys")
        if not isinstance(keys, list) or not keys or len(keys) > 4:
            raise ValueError("hotkey requires 1 to 4 key names.")
        cleaned = [str(k).lower() for k in keys]
        pyautogui.hotkey(*cleaned)
        return {"ok": True, "action": "hotkey", "keys": cleaned}
    raise ValueError(f"Unsupported desktop input action: {action}")
