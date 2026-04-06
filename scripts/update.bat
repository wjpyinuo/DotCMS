@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo.
echo ╔══════════════════════════════════════╗
echo ║   奇点全站 - Windows 更新脚本       ║
echo ╚══════════════════════════════════════╝
echo.

set APP_DIR=C:\qidian-cms

if not exist "%APP_DIR%\.git" (
    echo [错误] 未找到安装目录 %APP_DIR%
    echo 请先运行 deploy.bat
    pause
    exit /b 1
)

:: ========== 1. 备份 ==========
echo [1/3] 备份数据...
set BACKUP_DIR=%APP_DIR%\backups\%date:~0,4%%date:~5,2%%date:~8,2%_%time:~0,2%%time:~3,2%%time:~6,2%
set BACKUP_DIR=%BACKUP_DIR: =0%
mkdir "%BACKUP_DIR%" >nul 2>&1

if exist "%APP_DIR%\data" xcopy /E /I /Q "%APP_DIR%\data" "%BACKUP_DIR%\data\" >nul
if exist "%APP_DIR%\.env" copy "%APP_DIR%\.env" "%BACKUP_DIR%\" >nul
echo    ✅ 备份到 %BACKUP_DIR%

:: ========== 2. 拉取代码 ==========
echo [2/3] 拉取最新代码...
cd /d "%APP_DIR%"
git stash >nul 2>&1
git pull origin main
if %errorlevel% neq 0 (
    echo    ❌ 代码拉取失败，请检查网络或手动 git pull
    pause
    exit /b 1
)
echo    ✅ 代码已更新

:: ========== 3. 更新依赖并重启 ==========
echo [3/3] 更新依赖并重启...
cd /d "%APP_DIR%"
call npm install
call npx prisma generate --schema=src\database\prisma\schema.prisma >nul 2>&1
call npx prisma db push --schema=src\database\prisma\schema.prisma --skip-generate >nul 2>&1

:: 重新构建 admin
cd /d "%APP_DIR%\admin"
call npm install >nul 2>&1
call npm run build
cd /d "%APP_DIR%"

call pm2 restart qidian-cms
echo    ✅ 服务已重启

echo.
echo ╔══════════════════════════════════════╗
echo ║         ✅ 更新完成！                 ║
echo ║  备份: %BACKUP_DIR%  ║
echo ╚══════════════════════════════════════╝
echo.
pause
