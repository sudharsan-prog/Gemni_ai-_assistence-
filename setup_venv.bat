@echo off
setlocal
echo Setting up Jarvis local Python .venv...

where py >nul 2>nul
if %errorlevel%==0 (
    set "PY_CMD=py -3"
) else (
    where python >nul 2>nul
    if %errorlevel%==0 (
        set "PY_CMD=python"
    ) else (
        echo Python 3 not found. Install Python 3.10+ from https://www.python.org/downloads/ and check "Add python.exe to PATH".
        exit /b 1
    )
)

if not exist ".venv" (
    echo Creating .venv...
    %PY_CMD% -m venv .venv
) else (
    echo .venv already exists. Reusing existing environment...
)

echo Upgrading pip...
".venv\Scripts\python.exe" -m pip install --upgrade pip

echo Installing dependencies from requirements.txt...
".venv\Scripts\python.exe" -m pip install -r requirements.txt

if not exist ".env" if exist ".env.example" (
    copy ".env.example" ".env" >nul
    echo Created .env from .env.example — remember to add your GEMINI_API_KEY.
)

echo.
echo Setup complete!
echo Activate venv anytime in Command Prompt:
echo   .venv\Scripts\activate.bat
echo Run Jarvis local Windows companion:
echo   python jarvis_local_bridge.py status
echo   python jarvis_local_bridge.py wake
endlocal
