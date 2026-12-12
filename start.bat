@echo off
chcp 65001 >nul
setlocal EnableExtensions

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" set "ROOT=%ROOT:~0,-1%"

set "NO_PAUSE=0"
set "NO_BROWSER=0"
for %%A in (%*) do (
    if /I "%%~A"=="--no-pause" set "NO_PAUSE=1"
    if /I "%%~A"=="--no-browser" set "NO_BROWSER=1"
)

set "PG_BIN=%LOCALAPPDATA%\GameTrade\pgsql\bin"
set "PG_DATA=%LOCALAPPDATA%\GameTrade\pgdata"
set "PG_LOG=%LOCALAPPDATA%\GameTrade\postgres.log"

echo ====================================================
echo   GameTrade - Запуск локального середовища
echo ====================================================
echo.

echo [1/5] Перевірка PostgreSQL (порт 5432)...
netstat -ano | findstr ":5432 " | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 goto pg_already_running
if not exist "%PG_BIN%\pg_ctl.exe" goto pg_missing

echo   Запуск портативного PostgreSQL...
start "" /B /WAIT "%PG_BIN%\pg_ctl.exe" -D "%PG_DATA%" -l "%PG_LOG%" start <nul >nul 2>&1
set /a WAIT_TRIES=0

:pg_wait
"%PG_BIN%\pg_isready.exe" -h 127.0.0.1 -p 5432 -U gametrade >nul 2>&1
if %errorlevel%==0 goto pg_ready
set /a WAIT_TRIES+=1
if %WAIT_TRIES% GEQ 15 goto pg_timeout
timeout /t 1 /nobreak >nul
goto pg_wait

:pg_timeout
echo   [ПОМИЛКА] PostgreSQL не відповів вчасно. Перевірте %PG_LOG%
goto fail_exit

:pg_missing
echo   [ПОПЕРЕДЖЕННЯ] Портативний PostgreSQL не знайдено у "%PG_BIN%".
echo   Якщо ви використовуєте Docker, виконайте: docker compose up -d
goto fail_exit

:pg_already_running
echo   PostgreSQL вже працює на порту 5432.
goto step2_backend

:pg_ready
echo   PostgreSQL успішно запущено.

:step2_backend
echo.
echo [2/5] Міграції бази даних та перевірка демо-даних...
pushd "%ROOT%\backend"
if not exist ".venv\Scripts\python.exe" (
    echo   [ПОМИЛКА] Віртуальне середовище backend\.venv не знайдено!
    popd
    goto fail_exit
)
".venv\Scripts\python.exe" -m alembic upgrade head
if errorlevel 1 (
    echo   [ПОМИЛКА] Не вдалося застосувати міграції Alembic.
    popd
    goto fail_exit
)
".venv\Scripts\python.exe" -m app.seeds.demo_seed
if errorlevel 1 (
    echo   [ПОМИЛКА] Не вдалося заповнити базу даних.
    popd
    goto fail_exit
)
popd

echo.
echo [3/5] Перевірка залежностей Frontend...
if exist "%ROOT%\frontend\node_modules" (
    echo   node_modules знайдено.
    goto step4_api
)
echo   Встановлення npm-пакетів у frontend...
pushd "%ROOT%\frontend"
call npm install
if errorlevel 1 (
    echo   [ПОМИЛКА] Не вдалося встановити npm-пакети.
    popd
    goto fail_exit
)
popd

:step4_api
echo.
echo [4/5] Запуск Backend API (FastAPI, порт 8000)...
netstat -ano | findstr ":8000 " | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 (
    echo   Backend API вже працює на порту 8000.
    goto step5_web
)
start "GameTrade API :8000" /D "%ROOT%\backend" cmd /k ".venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

:step5_web
echo.
echo [5/5] Запуск Frontend (Vite, порт 5173)...
netstat -ano | findstr ":5173 " | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 (
    echo   Frontend вже працює на порту 5173.
    goto finish_start
)
start "GameTrade Web :5173" /D "%ROOT%\frontend" cmd /k "npm.cmd run dev"

:finish_start
ping -n 5 127.0.0.1 >nul

echo.
echo ====================================================
echo   GameTrade запущено!
echo   Сайт:      http://localhost:5173
echo   API Docs:  http://127.0.0.1:8000/docs
echo.
echo   Тестові акаунти:
echo     Admin:    admin@gametrade-demo.com    / AdminPass123!
echo     Booster:  booster@gametrade-demo.com  / BoosterPass123!
echo     Customer: customer@gametrade-demo.com / CustomerPass123!
echo.
echo   Для зупинки всіх сервісів запустіть stop.bat
echo ====================================================

if "%NO_BROWSER%"=="0" start "" "http://localhost:5173"
if "%NO_PAUSE%"=="0" pause
endlocal
exit /b 0

:fail_exit
if "%NO_PAUSE%"=="0" pause
endlocal
exit /b 1