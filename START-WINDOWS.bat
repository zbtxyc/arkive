@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed yet. Go to nodejs.org, install the LTS version, restart your computer, then double-click this file again.
  pause
  exit /b
)
echo.
set /p ADMIN_PASSWORD=Make up a password (at least 8 letters or numbers), then press Enter: 
echo.
echo Starting your store. Your dashboard will open in a few seconds.
echo KEEP THIS WINDOW OPEN. Closing it turns the store off.
echo.
start "" cmd /c "timeout /t 3 >nul & start http://localhost:3000/admin"
node server.js
echo.
echo The store stopped. If you see an error above, take a photo of it and send it to me.
pause
