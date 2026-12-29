"""Jarvis Local Windows Companion (System Monitor + Running Apps + Audio/Brightness + Offline Tamil Speech + Wake Word)
Adds native desktop abilities browsers cannot run directly:
  1. System Monitor (CPU / RAM / Disk / NVIDIA GPU via psutil)
  2. Running Apps & Open Windows Inspector (for end-to-end PC awareness)
  3. Local Voice Speech Package & Tamil (ta-IN) TTS (offline pyttsx3 SAPI + edge-tts ta-IN-PallaviNeural)
  4. Windows Brightness control (screen_brightness_control)
  5. Windows Master Volume & Mute (pycaw)
  6. Offline "Hey Jarvis" Wake Word (openWakeWord)

For the full FastAPI REST/WebSocket desktop agent with SQLite memory and approvals, run:
  python -m python_agent.main

CLI usage:
  python jarvis_local_bridge.py status
  python jarvis_local_bridge.py apps
  python jarvis_local_bridge.py voices
  python jarvis_local_bridge.py speak "Vanakkam Sudharsan! Tamil voice ready." --lang ta
  python jarvis_local_bridge.py brightness 60
  python jarvis_local_bridge.py volume 40
  python jarvis_local_bridge.py mute
  python jarvis_local_bridge.py unmute
  python jarvis_local_bridge.py wake
"""
import asyncio
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile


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
        info["note"] = "Run: pip install psutil"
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


def list_running_apps():
    apps = []
    if sys.platform == "win32":
        try:
            ps_cmd = "Get-Process | Where-Object {$_.MainWindowTitle -ne ''} | Select-Object ProcessName,MainWindowTitle | ConvertTo-Json"
            out = subprocess.check_output(["powershell", "-NoProfile", "-Command", ps_cmd], text=True, timeout=5)
            parsed = json.loads(out) if out.strip() else []
            if isinstance(parsed, dict):
                parsed = [parsed]
            apps = [{"app": p.get("ProcessName"), "window": p.get("MainWindowTitle")} for p in parsed]
        except Exception:
            pass
    try:
        import psutil
        top_procs = sorted(
            [p.info for p in psutil.process_iter(["name", "memory_percent"])],
            key=lambda x: x.get("memory_percent") or 0,
            reverse=True,
        )[:15]
    except Exception:
        top_procs = []
    print(json.dumps({"openWindows": apps, "topProcesses": top_procs}, indent=2))


def list_local_voices():
    found = []
    try:
        import pyttsx3
        engine = pyttsx3.init()
        for v in engine.getProperty("voices"):
            langs = [str(l) for l in getattr(v, "languages", [])]
            found.append({
                "id": v.id,
                "name": v.name,
                "languages": langs,
                "isTamil": "ta" in (v.name + " " + " ".join(langs)).lower(),
            })
    except ImportError:
        print(json.dumps({"error": "Run: pip install pyttsx3 edge-tts"}))
        return
    print(json.dumps({"localVoices": found, "recommendedTamilVoice": "ta-IN-PallaviNeural (edge-tts) or Microsoft Pallavi (Windows SAPI)"}, indent=2))


def speak_local(text: str, lang: str = "en"):
    if lang.startswith("ta"):
        try:
            import edge_tts
            tmp_mp3 = os.path.join(tempfile.gettempdir(), "jarvis_ta_speech.mp3")

            async def _synth():
                comm = edge_tts.Communicate(text, voice="ta-IN-PallaviNeural")
                await comm.save(tmp_mp3)

            asyncio.run(_synth())
            if sys.platform == "win32":
                os.startfile(tmp_mp3)
            print(f"Spoke Tamil via edge-tts ta-IN-PallaviNeural: {tmp_mp3}")
            return
        except Exception:
            pass
    import pyttsx3
    engine = pyttsx3.init()
    for v in engine.getProperty("voices"):
        name_lower = v.name.lower()
        if lang.startswith("ta") and ("pallavi" in name_lower or "tamil" in name_lower):
            engine.setProperty("voice", v.id)
            break
        if any(f in name_lower for f in ["neerja", "heera", "zira", "pallavi"]):
            engine.setProperty("voice", v.id)
            break
    engine.setProperty("rate", 172)
    engine.say(text)
    engine.runAndWait()
    print("Spoke locally via pyttsx3 offline speech engine.")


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
    elif cmd == "apps":
        list_running_apps()
    elif cmd == "voices":
        list_local_voices()
    elif cmd == "speak" and len(sys.argv) > 2:
        lang_flag = "ta" if "--lang" in sys.argv and "ta" in sys.argv else "en"
        phrase = " ".join(a for a in sys.argv[2:] if a not in ("--lang", "ta", "en"))
        speak_local(phrase, lang_flag)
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
        print("Usage: python jarvis_local_bridge.py [status|apps|voices|speak <text> --lang ta|brightness N|volume N|mute|unmute|wake]")
