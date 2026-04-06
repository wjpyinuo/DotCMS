@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo.
echo ╔══════════════════════════════════════╗
echo ║   奇点全站 - Windows 备份脚本       ║
echo ╚══════════════════════════════════════╝
echo.

set APP_DIR=C:\qidian-cms
set BACKUP_ROOT=C:\qidian-backups
set TIMESTAMP=%date:~0,4%%date:~5,2%%date:~8,2%_%time:~0,2%%time:~3,2%%time:~6,2%
set TIMESTAMP=%TIMESTAMP: =0%
set BACKUP_DIR=%BACKUP_ROOT%\%TIMESTAMP%

mkdir "%BACKUP_DIR%" >nul 2>&1

:: 备份数据库
echo [1/5] 备份数据库...
if exist "%APP_DIR%\data" (
    xcopy /E /I /Q "%APP_DIR%\data" "%BACKUP_DIR%\data\" >nul
    echo    ✅ 数据库已备份
) else (
    echo    ⚠️ 未找到数据库文件
)

:: 备份配置
echo [2/5] 备份配置...
if exist "%APP_DIR%\.env" (
    copy "%APP_DIR%\.env" "%BACKUP_DIR%\" >nul
    echo    ✅ 配置已备份
)

:: 备份上传文件
echo [3/5] 备份上传文件...
if exist "%APP_DIR%\uploads" (
    powershell -Command "Compress-Archive -Path '%APP_DIR%\uploads\*' -DestinationPath '%BACKUP_DIR%\uploads.zip' -Force" >nul 2>&1
    echo    ✅ 上传文件已备份
)

:: 备份模板
echo [4/5] 备份模板...
if exist "%APP_DIR%\templates" (
    powershell -Command "Compress-Archive -Path '%APP_DIR%\templates\*' -DestinationPath '%BACKUP_DIR%\templates.zip' -Force" >nul 2>&1
    echo    ✅ 模板已备份
)

:: 备份插件
echo [5/5] 备份插件...
if exist "%APP_DIR%\plugins" (
    powershell -Command "Compress-Archive -Path '%APP_DIR%\plugins\*' -DestinationPath '%BACKUP_DIR%\plugins.zip' -Force" >nul 2>&1
    echo    ✅ 插件已备份
)

:: 统计大小
for /f "tokens=3" %%s in ('dir "%BACKUP_DIR%" /-c /s 2^>nul ^| find "个文件"') do set SIZE=%%s
echo.
echo ╔══════════════════════════════════════╗
echo ║         ✅ 备份完成！                 ║
echo ║  位置: %BACKUP_DIR%    ║
echo ║  大小: %SIZE% bytes                  ║
echo ╚══════════════════════════════════════╝
echo.
pause
