@echo off
chcp 65001 >nul
setlocal EnableExtensions

set "NO_PAUSE=0"
for %%A in (%*) do (
    if /I "%%~A"=="--no-pause" set "NO_PAUSE=1"
)

set "PG_BIN=%LOCALAPPDATA%\GameTrade\pgsql\bin"
set "PG_DATA=%LOCALAPPDATA%\GameTrade\pgdata"

echo ====================================================
echo   GameTrade - Зупинка сервісів
echo ====================================================
echo.

echo [1/3] Зупинка Frontend (порт 5173)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5173 " ^| findstr "LISTENING"') do (
    taskkill /F /T /PID %%a >nul 2>&1
)
taskkill /FI "WINDOWTITLE eq GameTrade Web*" /F >nul 2>&1

echo [2/3] Зупинка Backend API (порт 8000)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":8000 " ^| findstr "LISTENING"') do (
    taskkill /F /T /PID %%a >nul 2>&1
)
taskkill /FI "WINDOWTITLE eq GameTrade API*" /F >nul 2>&1

echo [3/3] Зупинка PostgreSQL (порт 5432)...
if not exist "%PG_BIN%\pg_ctl.exe" goto pg_skip
netstat -ano | findstr ":5432 " | findstr "LISTENING" >nul 2>&1
if not %errorlevel%==0 goto pg_stopped
"%PG_BIN%\pg_ctl.exe" -D "%PG_DATA%" stop -m fast <nul >nul 2>&1
echo   PostgreSQL зупинено.
goto stop_done

:pg_stopped
echo   PostgreSQL вже зупинено.
goto stop_done

:pg_skip
echo   Портативний PostgreSQL не знайдено, пропуск.

:stop_done
echo.
echo Всі локальні сервіси GameTrade зупинено.
if "%NO_PAUSE%"=="0" pause
endlocal
exit /b 0