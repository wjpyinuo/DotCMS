@echo off
chcp 65001 >nul

echo.
echo ╔══════════════════════════════════════╗
echo ║   奇点全站 - Windows 防火墙配置      ║
echo ╚══════════════════════════════════════╝
echo.

net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 请以管理员身份运行
    pause
    exit /b 1
)

echo [1/3] 开放 3000 端口 (应用)...
netsh advfirewall firewall add rule name="Qidian CMS App" dir=in action=allow protocol=tcp localport=3000 >nul 2>&1
echo    ✅ 端口 3000 已开放

echo [2/3] 开放 80 端口 (HTTP)...
netsh advfirewall firewall add rule name="Qidian CMS HTTP" dir=in action=allow protocol=tcp localport=80 >nul 2>&1
echo    ✅ 端口 80 已开放

echo [3/3] 开放 443 端口 (HTTPS)...
netsh advfirewall firewall add rule name="Qidian CMS HTTPS" dir=in action=allow protocol=tcp localport=443 >nul 2>&1
echo    ✅ 端口 443 已开放

echo.
echo ╔══════════════════════════════════════╗
echo ║         ✅ 防火墙配置完成！           ║
echo ║  已开放: 80 / 443 / 3000             ║
echo ╚══════════════════════════════════════╝
echo.
pause
