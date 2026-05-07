@echo off
REM DB Visualizer - Installation entry point for Windows (cmd.exe).
REM Delegates to install.ps1 with relaxed execution policy for this run only.

setlocal
set "SCRIPT_DIR=%~dp0"

where powershell >nul 2>nul
if errorlevel 1 (
    echo [ERROR] PowerShell is required but was not found on PATH.
    exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%install.ps1" %*
exit /b %ERRORLEVEL%
