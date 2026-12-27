@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [Squirrel.pdf] Checking Python environment...
where python >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not in PATH.
    echo You can still open index.html directly in your browser without Python!
    pause
    exit /b 1
)
python -c "import pymupdf" >nul 2>&1
if errorlevel 1 (
    echo [Squirrel.pdf] Installing PyMuPDF dependencies from requirements.txt...
    python -m pip install -r requirements.txt
)
echo [Squirrel.pdf] Starting local editor server...
python server.py
pause
