# Jarvis Local Python Virtual Environment Setup (Windows PowerShell)
$ErrorActionPreference = "Stop"

Write-Host "Setting up Jarvis local Python .venv..." -ForegroundColor Cyan

# Detect Python launcher or executable
if (Get-Command py -ErrorAction SilentlyContinue) {
    $pythonCmd = "py"
    $pythonArgs = @("-3")
} elseif (Get-Command python -ErrorAction SilentlyContinue) {
    $pythonCmd = "python"
    $pythonArgs = @()
} else {
    Write-Host "Python 3 not found. Please install Python 3.10+ from https://www.python.org/downloads/ (check 'Add python.exe to PATH')." -ForegroundColor Red
    exit 1
}

if (-not (Test-Path ".venv")) {
    Write-Host "Creating .venv..." -ForegroundColor Yellow
    & $pythonCmd @pythonArgs -m venv .venv
} else {
    Write-Host ".venv already exists. Reusing existing environment..." -ForegroundColor Green
}

$venvPython = Join-Path ".venv" "Scripts\python.exe"

Write-Host "Upgrading pip..." -ForegroundColor Yellow
& $venvPython -m pip install --upgrade pip

Write-Host "Installing dependencies from requirements.txt..." -ForegroundColor Yellow
& $venvPython -m pip install -r requirements.txt

if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example — remember to add your GEMINI_API_KEY." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Setup complete!" -ForegroundColor Green
Write-Host "Activate venv anytime in VS Code PowerShell:" -ForegroundColor Cyan
Write-Host "  .\.venv\Scripts\Activate.ps1"
Write-Host "Run Jarvis local Windows companion:" -ForegroundColor Cyan
Write-Host "  python jarvis_local_bridge.py status"
Write-Host "  python jarvis_local_bridge.py wake"
