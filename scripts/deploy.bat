@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo.
echo ========================================
echo   Qidot WebBuilder CMS - Deploy
echo ========================================
echo.

set APP_DIR=C:\qidian-cms
set REPO_URL=https://github.com/wjpyinuo/Qidot_Private_qiyejianzhanquanzhan.git
set PORT=3000

net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [FAIL] Please run as Administrator
    echo Right-click this file - Run as administrator
    pause
    exit /b 1
)

echo [1/7] Checking Node.js...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo    Node.js not found. Install from: https://nodejs.org/
    pause
    exit /b 1
) else (
    for /f "tokens=*" %%i in ('node -v') do set NODE_VER=%%i
    echo    [OK] Node.js !NODE_VER!
)

echo [2/7] Checking Git...
git --version >nul 2>&1
if %errorlevel% neq 0 (
    echo    Git not found. Install from: https://git-scm.com/download/win
    pause
    exit /b 1
) else (
    for /f "tokens=3" %%i in ('git --version') do set GIT_VER=%%i
    echo    [OK] Git !GIT_VER!
)

echo [3/7] Deploying code...
if exist "%APP_DIR%\.git" (
    echo    Pulling latest...
    cd /d "%APP_DIR%"
    git stash >nul 2>&1
    git pull origin main
) else (
    if exist "%APP_DIR%" (
        ren "%APP_DIR%" "qidian-cms-backup-%date:~0,4%%date:~5,2%%date:~8,2%"
    )
    git clone "%REPO_URL%" "%APP_DIR%"
    cd /d "%APP_DIR%"
)
echo    [OK] Code ready

echo [4/7] Installing dependencies...
cd /d "%APP_DIR%"
call npm install
if %errorlevel% neq 0 (
    echo    [FAIL] Backend dependency install failed
    pause
    exit /b 1
)
echo    Building Admin...
cd /d "%APP_DIR%\admin"
call npm install
call npm run build
if %errorlevel% neq 0 (
    echo    [FAIL] Admin build failed
    pause
    exit /b 1
)
cd /d "%APP_DIR%"
echo    [OK] Dependencies installed

echo [5/7] Configuring environment...
if not exist "%APP_DIR%\.env" (
    copy "%APP_DIR%\.env.example" "%APP_DIR%\.env" >nul
    set JWT_KEY=%random%%random%%random%%random%%random%%random%
    set ENC_KEY=%random%%random%%random%%random%%random%%random%
    powershell -Command "(Get-Content '%APP_DIR%\.env') -replace 'your-super-secret-key-change-this', '%JWT_KEY%' | Set-Content '%APP_DIR%\.env'"
    powershell -Command "(Get-Content '%APP_DIR%\.env') -replace 'your-encryption-key-change-this', '%ENC_KEY%' | Set-Content '%APP_DIR%\.env'"
    echo    [OK] .env generated
) else (
    echo    [OK] .env exists
)

echo [6/7] Initializing database...
cd /d "%APP_DIR%"
mkdir data >nul 2>&1
mkdir uploads >nul 2>&1
call npx prisma generate --schema=src\database\prisma\schema.prisma
call npx prisma db push --schema=src\database\prisma\schema.prisma --skip-generate
node src\database\seed.js
echo    [OK] Database ready

echo [7/7] Starting service...
call npm install -g pm2 >nul 2>&1
call npm install -g pm2-windows-startup >nul 2>&1
cd /d "%APP_DIR%"
call pm2 start ecosystem.config.json
call pm2 save
call pm2-windows-startup install
echo    [OK] Service started

echo.
echo ========================================
echo          DEPLOY SUCCESS!
echo ========================================
echo   Frontend: http://localhost:%PORT%
echo   Admin:    http://localhost:%PORT%/admin
echo   Account:  admin / admin123
echo ========================================
echo   pm2 list         Check status
echo   pm2 logs         View logs
echo   pm2 restart all  Restart
echo ========================================
echo.
echo [WARN] Change default admin password after first login!
echo.
pause
