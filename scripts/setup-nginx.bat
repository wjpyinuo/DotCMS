@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo.
echo ╔══════════════════════════════════════╗
echo ║   奇点全站 - Nginx 反向代理配置      ║
echo ╚══════════════════════════════════════╝
echo.

set NGINX_DIR=C:\nginx
set DOMAIN=%1

if "%DOMAIN%"=="" (
    echo 用法: setup-nginx.bat your-domain.com
    echo.
    echo 示例: setup-nginx.bat www.example.com
    pause
    exit /b 1
)

:: 检查 Nginx
if not exist "%NGINX_DIR%\nginx.exe" (
    echo [提示] 未找到 Nginx，正在下载...
    echo.
    echo 请手动下载 Nginx for Windows:
    start https://nginx.org/download/nginx-1.27.4.zip
    echo.
    echo 解压到 C:\nginx 目录后重新运行此脚本
    pause
    exit /b 1
)

:: 生成 Nginx 配置
echo [1/2] 生成 Nginx 配置...

(
echo # 奇点全站 Nginx 配置
echo # 域名: %DOMAIN%
echo.
echo worker_processes auto;
echo.
echo events {
echo     worker_connections 1024;
echo }
echo.
echo http {
echo     include       mime.types;
echo     default_type  application/octet-stream;
echo.
echo     sendfile on;
echo     keepalive_timeout 65;
echo     client_max_body_size 50m;
echo.
echo     # Gzip 压缩
echo     gzip on;
echo     gzip_types text/plain text/css application/json application/javascript text/xml;
echo     gzip_min_length 1024;
echo.
echo     # 上游服务
echo     upstream qidian_backend {
echo         server 127.0.0.1:3000;
echo     }
echo.
echo     # HTTP - 跳转 HTTPS (如有证书)
echo     server {
echo         listen 80;
echo         server_name %DOMAIN%;
echo.
echo         # 如果没有 SSL，直接用这个 server 块，删除下面的 HTTPS server
echo         location / {
echo             proxy_pass http://qidian_backend;
echo             proxy_http_version 1.1;
echo             proxy_set_header Upgrade $http_upgrade;
echo             proxy_set_header Connection "upgrade";
echo             proxy_set_header Host $host;
echo             proxy_set_header X-Real-IP $remote_addr;
echo             proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
echo             proxy_set_header X-Forwarded-Proto $scheme;
echo             proxy_read_timeout 300s;
echo         }
echo.
echo         # 静态资源缓存
echo         location /uploads/ {
echo             proxy_pass http://qidian_backend;
echo             expires 30d;
echo             add_header Cache-Control "public, immutable";
echo         }
echo.
echo         # 后台不缓存
echo         location /admin {
echo             proxy_pass http://qidian_backend;
echo             add_header Cache-Control "no-cache, no-store";
echo         }
echo.
echo         # WebSocket 客服
echo         location /ws/ {
echo             proxy_pass http://qidian_backend;
echo             proxy_http_version 1.1;
echo             proxy_set_header Upgrade $http_upgrade;
echo             proxy_set_header Connection "upgrade";
echo             proxy_read_timeout 86400s;
echo         }
echo     }
echo.
echo     # HTTPS (取消注释并配置证书路径)
echo     # server {
echo     #     listen 443 ssl;
echo     #     server_name %DOMAIN%;
echo     #
echo     #     ssl_certificate     C:/nginx/ssl/%DOMAIN%.pem;
echo     #     ssl_certificate_key C:/nginx/ssl/%DOMAIN%.key;
echo     #     ssl_protocols       TLSv1.2 TLSv1.3;
echo     #
echo     #     location / {
echo     #         proxy_pass http://qidian_backend;
echo     #         proxy_http_version 1.1;
echo     #         proxy_set_header Upgrade $http_upgrade;
echo     #         proxy_set_header Connection "upgrade";
echo     #         proxy_set_header Host $host;
echo     #         proxy_set_header X-Real-IP $remote_addr;
echo     #         proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
echo     #         proxy_set_header X-Forwarded-Proto $scheme;
echo     #         proxy_read_timeout 300s;
echo     #     }
echo     #
echo     #     location /uploads/ {
echo     #         proxy_pass http://qidian_backend;
echo     #         expires 30d;
echo     #     }
echo     #
echo     #     location /ws/ {
echo     #         proxy_pass http://qidian_backend;
echo     #         proxy_http_version 1.1;
echo     #         proxy_set_header Upgrade $http_upgrade;
echo     #         proxy_set_header Connection "upgrade";
echo     #     }
echo     # }
echo }
) > "%NGINX_DIR%\conf\qidian-cms.conf"

:: 备份原配置
if exist "%NGINX_DIR%\conf\nginx.conf" (
    copy "%NGINX_DIR%\conf\nginx.conf" "%NGINX_DIR%\conf\nginx.conf.bak" >nul
)

:: 替换主配置引入
(
echo events {
echo     worker_connections 1024;
echo }
echo http {
echo     include qidian-cms.conf;
echo }
) > "%NGINX_DIR%\conf\nginx.conf"

echo    ✅ 配置已生成: %NGINX_DIR%\conf\qidian-cms.conf

:: 测试并重载
echo [2/2] 测试配置...
cd /d "%NGINX_DIR%"
nginx -t
if %errorlevel% equ 0 (
    nginx -s reload 2>nul || start nginx
    echo    ✅ Nginx 已启动/重载
) else (
    echo    ❌ 配置有误，请检查
)

echo.
echo ╔══════════════════════════════════════╗
echo ║         ✅ Nginx 配置完成！           ║
echo ║  域名: %DOMAIN%                      ║
echo ║  访问: http://%DOMAIN%               ║
echo ╠══════════════════════════════════════╣
echo ║  如需 HTTPS:                          ║
echo ║  1. 将证书放到 C:\nginx\ssl\          ║
echo ║  2. 取消配置中 HTTPS server 的注释    ║
echo ║  3. 运行 nginx -s reload              ║
echo ╚══════════════════════════════════════╝
echo.
pause
