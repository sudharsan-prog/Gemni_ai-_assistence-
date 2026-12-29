"""Structured tool-calling registry with risk tiers, single-use approvals, and multi-step execution."""

from __future__ import annotations

import asyncio
import inspect
import time
from dataclasses import dataclass
from typing import Any, Callable

from .config import AgentConfig
from .integrations import calendar_status, gmail_status, open_url_in_browser, web_search
from .memory_db import MemoryDB
from .windows_automation import (
    close_app,
    delete_file_safe,
    list_allowed_apps,
    list_directory,
    list_running_apps,
    mouse_keyboard_action,
    open_app,
    read_text_file,
    run_allowlisted_command,
    take_screenshot,
    get_system_status,
    write_text_file,
)


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    risk_level: str  # "safe" | "confirm"
    parameters: dict[str, Any]
    handler: Callable[[dict[str, Any]], Any]


class ToolRegistry:
    def __init__(self, config: AgentConfig, memory: MemoryDB) -> None:
        self.config = config
        self.memory = memory
        self._tools: dict[str, ToolSpec] = {}
        self._register_builtin_tools()

    def _register(self, spec: ToolSpec) -> None:
        self._tools[spec.name] = spec

    def _register_builtin_tools(self) -> None:
        self._register(
            ToolSpec(
                name="system_status",
                description="Inspect CPU, RAM, disk, and GPU status on this Windows PC.",
                risk_level="safe",
                parameters={"type": "object", "properties": {}},
                handler=lambda _args: get_system_status(),
            )
        )
        self._register(
            ToolSpec(
                name="list_running_apps",
                description="List open desktop windows and top memory processes.",
                risk_level="safe",
                parameters={"type": "object", "properties": {"limit": {"type": "integer"}}},
                handler=lambda args: list_running_apps(limit=int(args.get("limit", 15))),
            )
        )
        self._register(
            ToolSpec(
                name="list_allowed_apps",
                description="List Windows applications permitted for launch/close.",
                risk_level="safe",
                parameters={"type": "object", "properties": {}},
                handler=lambda _args: {"apps": list_allowed_apps()},
            )
        )
        self._register(
            ToolSpec(
                name="open_app",
                description="Open an allowlisted Windows application (notepad, calculator, vscode, explorer, etc.).",
                risk_level="safe",
                parameters={
                    "type": "object",
                    "properties": {"app_id": {"type": "string"}},
                    "required": ["app_id"],
                },
                handler=lambda args: open_app(str(args.get("app_id", ""))),
            )
        )
        self._register(
            ToolSpec(
                name="close_app",
                description="Terminate an allowlisted Windows application (requires confirmation).",
                risk_level="confirm",
                parameters={
                    "type": "object",
                    "properties": {"app_id": {"type": "string"}},
                    "required": ["app_id"],
                },
                handler=lambda args: close_app(str(args.get("app_id", ""))),
            )
        )
        self._register(
            ToolSpec(
                name="run_command",
                description="Run an allowlisted command (python_version, node_version, git_status, git_branch, npm_lint, npm_build, whoami).",
                risk_level="confirm",
                parameters={
                    "type": "object",
                    "properties": {"command_key": {"type": "string"}},
                    "required": ["command_key"],
                },
                handler=lambda args: run_allowlisted_command(
                    str(args.get("command_key", "")),
                    cwd=self.config.allowed_roots[0],
                ),
            )
        )
        self._register(
            ToolSpec(
                name="list_directory",
                description="List files and folders inside an allowed workspace directory.",
                risk_level="safe",
                parameters={
                    "type": "object",
                    "properties": {"path": {"type": "string"}},
                    "required": ["path"],
                },
                handler=lambda args: list_directory(str(args.get("path", ".")), self.config),
            )
        )
        self._register(
            ToolSpec(
                name="read_file",
                description="Read a text file inside an allowed workspace directory.",
                risk_level="safe",
                parameters={
                    "type": "object",
                    "properties": {"path": {"type": "string"}},
                    "required": ["path"],
                },
                handler=lambda args: read_text_file(str(args.get("path", "")), self.config),
            )
        )
        self._register(
            ToolSpec(
                name="write_file",
                description="Create or overwrite a text file inside an allowed directory (requires confirmation).",
                risk_level="confirm",
                parameters={
                    "type": "object",
                    "properties": {"path": {"type": "string"}, "content": {"type": "string"}},
                    "required": ["path", "content"],
                },
                handler=lambda args: write_text_file(
                    str(args.get("path", "")),
                    str(args.get("content", "")),
                    self.config,
                ),
            )
        )
        self._register(
            ToolSpec(
                name="delete_file",
                description="Delete a single file inside an allowed directory (requires confirmation).",
                risk_level="confirm",
                parameters={
                    "type": "object",
                    "properties": {"path": {"type": "string"}},
                    "required": ["path"],
                },
                handler=lambda args: delete_file_safe(str(args.get("path", "")), self.config),
            )
        )
        self._register(
            ToolSpec(
                name="take_screenshot",
                description="Capture a desktop screenshot into the local safe screenshots folder (requires confirmation).",
                risk_level="confirm",
                parameters={
                    "type": "object",
                    "properties": {"filename": {"type": "string"}},
                },
                handler=lambda args: take_screenshot(
                    self.config,
                    filename=str(args["filename"]) if args.get("filename") else None,
                ),
            )
        )
        self._register(
            ToolSpec(
                name="desktop_input",
                description="Perform mouse/keyboard action via PyAutoGUI (requires confirmation).",
                risk_level="confirm",
                parameters={
                    "type": "object",
                    "properties": {
                        "action": {"type": "string"},
                        "params": {"type": "object"},
                    },
                    "required": ["action", "params"],
                },
                handler=lambda args: mouse_keyboard_action(
                    str(args.get("action", "")),
                    dict(args.get("params") or {}),
                ),
            )
        )
        self._register(
            ToolSpec(
                name="open_url",
                description="Open an http/https URL in the default desktop browser.",
                risk_level="safe",
                parameters={
                    "type": "object",
                    "properties": {"url": {"type": "string"}},
                    "required": ["url"],
                },
                handler=lambda args: open_url_in_browser(str(args.get("url", ""))),
            )
        )
        self._register(
            ToolSpec(
                name="web_search",
                description="Search the internet (Tavily if configured, otherwise keyless DuckDuckGo).",
                risk_level="safe",
                parameters={
                    "type": "object",
                    "properties": {"query": {"type": "string"}, "max_results": {"type": "integer"}},
                    "required": ["query"],
                },
                handler=lambda args: web_search(
                    str(args.get("query", "")),
                    self.config,
                    max_results=int(args.get("max_results", 5)),
                ),
            )
        )
        self._register(
            ToolSpec(
                name="memory_search",
                description="Search persistent SQLite conversation memory for relevant context.",
                risk_level="safe",
                parameters={
                    "type": "object",
                    "properties": {"query": {"type": "string"}, "limit": {"type": "integer"}},
                    "required": ["query"],
                },
                handler=lambda args: {
                    "items": self.memory.search_messages(
                        str(args.get("query", "")),
                        limit=int(args.get("limit", 10)),
                    )
                },
            )
        )
        self._register(
            ToolSpec(
                name="gmail_status",
                description="Check whether Gmail OAuth credentials are configured.",
                risk_level="safe",
                parameters={"type": "object", "properties": {}},
                handler=lambda _args: gmail_status(self.config),
            )
        )
        self._register(
            ToolSpec(
                name="calendar_status",
                description="Check whether Google Calendar OAuth credentials are configured.",
                risk_level="safe",
                parameters={"type": "object", "properties": {}},
                handler=lambda _args: calendar_status(self.config),
            )
        )

    def list_tools(self) -> list[dict[str, Any]]:
        return [
            {
                "name": t.name,
                "description": t.description,
                "risk_level": t.risk_level,
                "parameters": t.parameters,
            }
            for t in self._tools.values()
        ]

    async def execute_tool(
        self,
        tool_name: str,
        arguments: dict[str, Any] | None = None,
        *,
        bypass_approval: bool = False,
    ) -> dict[str, Any]:
        args = dict(arguments or {})
        spec = self._tools.get(tool_name)
        if not spec:
            self.memory.log_execution(
                tool_name=tool_name,
                risk_level="unknown",
                status="rejected",
                arguments=args,
                result_summary="Unknown tool",
                duration_ms=0,
                error=f"Tool '{tool_name}' does not exist.",
            )
            raise KeyError(f"Unknown tool: {tool_name}")

        if spec.risk_level == "confirm" and not bypass_approval:
            approval = self.memory.create_approval(
                tool_name=spec.name,
                description=spec.description,
                arguments=args,
            )
            self.memory.log_execution(
                tool_name=spec.name,
                risk_level=spec.risk_level,
                status="pending_approval",
                arguments=args,
                result_summary=f"Queued approval {approval['id']}",
                duration_ms=0,
            )
            return {
                "status": "approval_required",
                "approval": approval,
                "message": f"Action '{spec.name}' requires your confirmation before executing.",
            }

        started = time.perf_counter()
        try:
            outcome = spec.handler(args)
            if inspect.isawaitable(outcome):
                result = await outcome
            else:
                result = await asyncio.to_thread(lambda: outcome) if False else outcome
            duration_ms = int((time.perf_counter() - started) * 1000)
            self.memory.log_execution(
                tool_name=spec.name,
                risk_level=spec.risk_level,
                status="ok",
                arguments=args,
                result_summary=str(result)[:500],
                duration_ms=duration_ms,
            )
            return {
                "status": "ok",
                "tool": spec.name,
                "duration_ms": duration_ms,
                "result": result,
            }
        except Exception as exc:
            duration_ms = int((time.perf_counter() - started) * 1000)
            self.memory.log_execution(
                tool_name=spec.name,
                risk_level=spec.risk_level,
                status="error",
                arguments=args,
                result_summary="Execution failed",
                duration_ms=duration_ms,
                error=str(exc),
            )
            return {
                "status": "error",
                "tool": spec.name,
                "duration_ms": duration_ms,
                "error": str(exc),
            }

    async def execute_plan(self, steps: list[dict[str, Any]]) -> dict[str, Any]:
        """Execute a multi-step tool plan sequentially, stopping early on approval gates or errors."""
        results: list[dict[str, Any]] = []
        for idx, step in enumerate(steps):
            name = str(step.get("tool") or "").strip()
            args = dict(step.get("arguments") or {})
            if not name:
                results.append({"step": idx, "status": "error", "error": "Missing tool name."})
                break
            outcome = await self.execute_tool(name, args)
            results.append({"step": idx, **outcome})
            if outcome["status"] in {"approval_required", "error"}:
                break
        return {"steps_completed": len(results), "results": results}
