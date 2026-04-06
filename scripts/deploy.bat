@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo.
echo ╔══════════════════════════════════════╗
echo ║   奇点全站 WebBuilder CMS            ║
echo ║   Windows 一键部署脚本               ║
echo ╚══════════════════════════════════════╝
echo.

:: ========== 配置 ==========
set APP_DIR=C:\qidian-cms
set REPO_URL=https://github.com/wjpyinuo/Qidot_Private_qiyejianzhanquanzhan.git
set PORT=3000

:: ========== 检查管理员权限 ==========
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 请以管理员身份运行此脚本
    echo 右键点击此文件 → 以管理员身份运行
    pause
    exit /b 1
)

:: ========== 1. 检查/安装 Node.js ==========
echo [1/7] 检查 Node.js...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo    未检测到 Node.js，正在下载安装...
    echo    请手动安装 Node.js 22.x: https://nodejs.org/
    echo    安装完成后重新运行此脚本
    start https://nodejs.org/dist/v22.22.1/node-v22.22.1-x64.msi
    pause
    exit /b 1
) else (
    for /f "tokens=*" %%i in ('node -v') do set NODE_VER=%%i
    echo    [OK] Node.js !NODE_VER!
)

:: ========== 2. 检查/安装 Git ==========
echo [2/7] 检查 Git...
git --version >nul 2>&1
if %errorlevel% neq 0 (
    echo    未检测到 Git，正在下载安装...
    echo    请手动安装 Git: https://git-scm.com/download/win
    start https://git-scm.com/download/win
    pause
    exit /b 1
) else (
    for /f "tokens=3" %%i in ('git --version') do set GIT_VER=%%i
    echo    [OK] Git !GIT_VER!
)

:: ========== 3. 克隆/更新代码 ==========
echo [3/7] 部署代码...
if exist "%APP_DIR%\.git" (
    echo    更新现有代码...
    cd /d "%APP_DIR%"
    git stash >nul 2>&1
    git pull origin main
) else (
    if exist "%APP_DIR%" (
        echo    目录已存在但不是 git 仓库，备份后重新克隆...
        ren "%APP_DIR%" "qidian-cms-backup-%date:~0,4%%date:~5,2%%date:~8,2%"
    )
    echo    克隆仓库...
    git clone "%REPO_URL%" "%APP_DIR%"
    cd /d "%APP_DIR%"
)
echo    [OK] 代码就绪

:: ========== 4. 安装依赖 ==========
echo [4/7] 安装依赖...
cd /d "%APP_DIR%"
call npm install
if %errorlevel% neq 0 (
    echo    [FAIL] 后端依赖安装失败
    pause
    exit /b 1
)

echo    构建 Admin 前端...
cd /d "%APP_DIR%\admin"
call npm install
call npm run build
if %errorlevel% neq 0 (
    echo    [FAIL] Admin 构建失败
    pause
    exit /b 1
)
cd /d "%APP_DIR%"
echo    [OK] 依赖安装完成

:: ========== 5. 环境配置 ==========
echo [5/7] 配置环境...
if not exist "%APP_DIR%\.env" (
    copy "%APP_DIR%\.env.example" "%APP_DIR%\.env" >nul
    
    :: 生成随机密钥
    set JWT_KEY=%random%%random%%random%%random%%random%%random%
    set ENC_KEY=%random%%random%%random%%random%%random%%random%
    powershell -Command "(Get-Content '%APP_DIR%\.env') -replace 'your-super-secret-key-change-this', '%JWT_KEY%' | Set-Content '%APP_DIR%\.env'"
    powershell -Command "(Get-Content '%APP_DIR%\.env') -replace 'your-encryption-key-change-this', '%ENC_KEY%' | Set-Content '%APP_DIR%\.env'"
    
    echo    [OK] .env 已生成
    echo    [WARN]  请编辑 %APP_DIR%\.env 配置 AI_API_KEY 等信息
) else (
    echo    [OK] .env 已存在
)

:: ========== 6. 初始化数据库 ==========
echo [6/7] 初始化数据库...
cd /d "%APP_DIR%"
mkdir data >nul 2>&1
mkdir uploads >nul 2>&1

call npx prisma generate --schema=src\database\prisma\schema.prisma
call npx prisma db push --schema=src\database\prisma\schema.prisma --skip-generate
node src\database\seed.js
echo    [OK] 数据库就绪

:: ========== 7. 安装 PM2 并启动 ==========
echo [7/7] 启动服务...
call npm install -g pm2 >nul 2>&1
call npm install -g pm2-windows-startup >nul 2>&1

cd /d "%APP_DIR%"
call pm2 start ecosystem.config.json
call pm2 save
call pm2-windows-startup install

echo    [OK] 服务已启动

:: ========== 完成 ==========
echo.
echo ╔══════════════════════════════════════╗
echo ║         [OK] 部署完成！                 ║
echo ╠══════════════════════════════════════╣
echo ║  前台: http://localhost:%PORT%          ║
echo ║  后台: http://localhost:%PORT%/admin    ║
echo ║  账号: admin / admin123              ║
echo ╠══════════════════════════════════════╣
echo ║  pm2 list         查看状态           ║
echo ║  pm2 logs         查看日志           ║
echo ║  pm2 restart all  重启服务           ║
echo ╚══════════════════════════════════════╝
echo.
pause
