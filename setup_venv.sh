#!/usr/bin/env bash
set -euo pipefail

echo "Setting up Jarvis local Python .venv..."

if command -v python3 >/dev/null 2>&1; then
  PY_CMD="python3"
elif command -v python >/dev/null 2>&1; then
  PY_CMD="python"
else
  echo "Python 3 not found. Please install Python 3.10+ first."
  exit 1
fi

if [ ! -d ".venv" ]; then
  echo "Creating .venv..."
  "$PY_CMD" -m venv .venv
else
  echo ".venv already exists. Reusing existing environment..."
fi

echo "Upgrading pip..."
.venv/bin/python -m pip install --upgrade pip

echo "Installing dependencies from requirements.txt..."
.venv/bin/python -m pip install -r requirements.txt

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "Created .env from .env.example — remember to add your GEMINI_API_KEY."
fi

echo ""
echo "Setup complete!"
echo "Activate venv anytime:"
echo "  source .venv/bin/activate"
echo "Run Jarvis local companion:"
echo "  python jarvis_local_bridge.py status"
