# Running Jarvis Locally (VS Code + Python `.venv`)

You don't commit the `.venv/` folder itself to GitHub (it is large and machine-specific). Instead, use the included setup scripts to create your `.venv` locally in seconds.

## 1. Web App (React + Express)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Make sure `.env` exists (copied from `.env.example`) with your `GEMINI_API_KEY`.

## 2. Python Virtual Environment (`.venv`) for Local Windows Tools

Run **one** of these inside the repo folder in VS Code:

- **Windows PowerShell:**
  ```powershell
  .\setup_venv.ps1
  .\.venv\Scripts\Activate.ps1
  ```
- **Windows Command Prompt (CMD):**
  ```cmd
  setup_venv.bat
  .venv\Scripts\activate.bat
  ```
- **macOS / Linux:**
  ```bash
  bash setup_venv.sh
  source .venv/bin/activate
  ```

This installs everything from `requirements.txt` (`psutil`, `openwakeword`, `sounddevice`, `numpy`, `pyautogui`, `pyperclip`, plus Windows controls `screen-brightness-control`, `pycaw`, and `comtypes`).

## 3. Run the Local Windows Companion

With `.venv` activated:

```bash
python jarvis_local_bridge.py status          # CPU / RAM / Disk / GPU info
python jarvis_local_bridge.py brightness 60   # Windows screen brightness
python jarvis_local_bridge.py volume 40       # Windows master volume
python jarvis_local_bridge.py mute            # Mute (or unmute)
python jarvis_local_bridge.py wake            # Offline "Hey Jarvis" wake word
```

## 4. Optional: Local Ollama

If you have Ollama installed locally, open **Settings → AI Provider** inside the running app, choose **Ollama (Local)**, and pick your model (e.g. `llama3.2` or `qwen3:8b`).
