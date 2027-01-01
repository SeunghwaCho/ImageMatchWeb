@echo off
rem Builds release\index.html, the whole game in one file.
setlocal
cd /d "%~dp0" || exit /b 1

where npm >nul 2>&1
if errorlevel 1 (
    echo npm is required to build this project. 1>&2
    exit /b 1
)

rem Install development dependencies on a fresh checkout.
if not exist "node_modules\.bin\tsc.cmd" (
    echo Installing dependencies...
    call npm ci --include=dev || exit /b 1
)

call npm run release
exit /b %errorlevel%
