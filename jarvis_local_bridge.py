"""Jarvis Local Windows Companion (from Ollama_Friday_ai features)
Adds native desktop abilities browsers cannot run directly:
  1. System Monitor (CPU / RAM / Disk / NVIDIA GPU via psutil)
  2. Windows Brightness control (screen_brightness_control)
  3. Windows Master Volume & Mute (pycaw)
  4. Offline "Hey Jarvis" Wake Word (openWakeWord)

Setup venv first:
  Windows PowerShell: .\setup_venv.ps1
  Windows CMD:        setup_venv.bat
  macOS / Linux:      bash setup_venv.sh

Run (with .venv activated):
  python jarvis_local_bridge.py status
  python jarvis_local_bridge.py brightness 60
  python jarvis_local_bridge.py volume 40
  python jarvis_local_bridge.py mute
  python jarvis_local_bridge.py unmute
  python jarvis_local_bridge.py wake
"""
import json
import os
import shutil
import socket
import subprocess
import sys


def system_status():
    info = {"hostname": socket.gethostname(), "cpu": None, "ram": None, "disk": None, "gpu": None}
    try:
        import psutil
        mem = psutil.virtual_memory()
        disk = psutil.disk_usage(os.path.abspath(os.sep))
        info.update({
            "cpu": f"{psutil.cpu_percent(interval=0.2):.1f}%",
            "ram": f"{mem.percent:.1f}% ({mem.used / 1024**3:.1f}/{mem.total / 1024**3:.1f} GB)",
            "disk": f"{disk.percent:.1f}% ({disk.used / 1024**3:.1f}/{disk.total / 1024**3:.1f} GB)",
        })
    except ImportError:
        info["note"] = "Activate .venv and run: pip install -r requirements.txt"
    nvidia_smi = shutil.which("nvidia-smi")
    if nvidia_smi:
        try:
            out = subprocess.check_output(
                [nvidia_smi, "--query-gpu=name,memory.used,memory.total,utilization.gpu", "--format=csv,noheader,nounits"],
                text=True,
                timeout=3,
            ).strip()
            info["gpu"] = out
        except Exception:
            pass
    print(json.dumps(info, indent=2))


def set_brightness(value: int):
    import screen_brightness_control as sbc
    clamped = max(5, min(100, int(value)))
    sbc.set_brightness(clamped)
    print(f"Brightness set to {clamped}%.")


def set_volume(value: int):
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
    from comtypes import CLSCTX_ALL
    clamped = max(0, min(100, int(value)))
    vol = AudioUtilities.GetSpeakers().Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None).QueryInterface(IAudioEndpointVolume)
    vol.SetMasterVolumeLevelScalar(clamped / 100.0, None)
    print(f"Volume set to {clamped}%.")


def toggle_mute(mute: bool):
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
    from comtypes import CLSCTX_ALL
    vol = AudioUtilities.GetSpeakers().Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None).QueryInterface(IAudioEndpointVolume)
    vol.SetMute(1 if mute else 0, None)
    print("Audio muted." if mute else "Audio unmuted.")


def listen_wake_word():
    import numpy as np
    import sounddevice as sd
    from openwakeword.model import Model
    model = Model(wakeword_models=["hey_jarvis_v0.1"])
    print("Listening offline for 'Hey Jarvis' (Ctrl+C to stop)...")
    with sd.InputStream(samplerate=16000, channels=1, dtype="int16", blocksize=1280) as stream:
        while True:
            chunk, _ = stream.read(1280)
            scores = model.predict(chunk.flatten().astype(np.int16))
            for name, score in scores.items():
                if score > 0.5:
                    print(f"Wake word detected: {name} ({score:.2f})")
                    model.reset()


if __name__ == "__main__":
    cmd = sys.argv[1].lower() if len(sys.argv) > 1 else "status"
    if cmd == "status":
        system_status()
    elif cmd == "brightness" and len(sys.argv) > 2:
        set_brightness(int(sys.argv[2]))
    elif cmd == "volume" and len(sys.argv) > 2:
        set_volume(int(sys.argv[2]))
    elif cmd == "mute":
        toggle_mute(True)
    elif cmd == "unmute":
        toggle_mute(False)
    elif cmd == "wake":
        listen_wake_word()
    else:
        print("Usage: python jarvis_local_bridge.py [status|brightness N|volume N|mute|unmute|wake]")
