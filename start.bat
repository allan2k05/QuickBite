@echo off
echo ===================================
echo   Starting QuickBite Food Delivery
echo ===================================

cd backend
echo Installing dependencies if needed...
call npm install

echo Starting backend server...
start /B node server.js

echo.
echo Waiting for server to start...
timeout /t 3 /nobreak > nul

echo.
echo ===================================
echo   QuickBite is running!
echo   Storefront: http://localhost:3000
echo   Admin Dashboard: http://localhost:3000/admin.html
echo ===================================
echo Keep this window open to keep the server running.
echo Close this window to stop the server.

:: Keep window open
pause > nul
