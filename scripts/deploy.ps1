#Requires -RunAsAdministrator
# 奇点全站 WebBuilder CMS - PowerShell 一键部署脚本
# 用法: powershell -ExecutionPolicy Bypass -File deploy.ps1

param(
    [string]$Domain = "",
    [string]$Port = "3000",
    [string]$InstallDir = "C:\qidian-cms"
)

$ErrorActionPreference = "Stop"

# ========== 颜色输出 ==========
function Write-Step { param($msg) Write-Host "`n$msg" -ForegroundColor Cyan }
function Write-OK { param($msg) Write-Host "  [OK] $msg" -ForegroundColor Green }
function Write-Warn { param($msg) Write-Host "  [WARN]  $msg" -ForegroundColor Yellow }
function Write-Err { param($msg) Write-Host "  [FAIL] $msg" -ForegroundColor Red }

Write-Host ""
Write-Host "╔══════════════════════════════════════╗" -ForegroundColor Magenta
Write-Host "║   奇点全站 WebBuilder CMS            ║" -ForegroundColor Magenta
Write-Host "║   PowerShell 部署脚本                ║" -ForegroundColor Magenta
Write-Host "╚══════════════════════════════════════╝" -ForegroundColor Magenta
Write-Host ""

# ========== 1. 检查依赖 ==========
Write-Step "[1/8] 检查系统依赖..."

# Node.js
try {
    $nodeVer = node -v
    Write-OK "Node.js $nodeVer"
} catch {
    Write-Err "未安装 Node.js"
    Write-Host "  正在通过 winget 安装..." -ForegroundColor Yellow
    winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    Write-Warn "Node.js 已安装，请重新打开终端运行此脚本"
    pause; exit 1
}

# Git
try {
    $gitVer = (git --version) -replace "git version ", ""
    Write-OK "Git $gitVer"
} catch {
    Write-Err "未安装 Git"
    Write-Host "  正在通过 winget 安装..." -ForegroundColor Yellow
    winget install Git.Git --accept-package-agreements --accept-source-agreements
    Write-Warn "Git 已安装，请重新打开终端运行此脚本"
    pause; exit 1
}

# ========== 2. 克隆代码 ==========
Write-Step "[2/8] 部署代码..."

$repoUrl = "https://github.com/wjpyinuo/Qidot_Private_qiyejianzhanquanzhan.git"

if (Test-Path "$InstallDir\.git") {
    Write-Host "  更新现有代码..."
    Set-Location $InstallDir
    git stash 2>$null
    git pull origin main
} else {
    if (Test-Path $InstallDir) {
        $backup = "$InstallDir-backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
        Rename-Item $InstallDir $backup
        Write-Warn "旧目录已备份到 $backup"
    }
    Write-Host "  克隆仓库..."
    git clone $repoUrl $InstallDir
    Set-Location $InstallDir
}
Write-OK "代码就绪"

# ========== 3. 安装依赖 ==========
Write-Step "[3/8] 安装 Node.js 依赖..."
Set-Location $InstallDir
npm install --production
if ($LASTEXITCODE -ne 0) { Write-Err "依赖安装失败"; pause; exit 1 }
Write-OK "后端依赖"

# ========== 4. 构建 Admin ==========
Write-Step "[4/8] 构建 Admin 前端..."
Set-Location "$InstallDir\admin"
npm install
npm run build
if ($LASTEXITCODE -ne 0) { Write-Err "Admin 构建失败"; pause; exit 1 }
Set-Location $InstallDir
Write-OK "Admin 前端"

# ========== 5. 环境配置 ==========
Write-Step "[5/8] 配置环境变量..."

if (-not (Test-Path "$InstallDir\.env")) {
    Copy-Item "$InstallDir\.env.example" "$InstallDir\.env"
    
    # 生成随机密钥
    $jwt = -join ((1..64) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
    $encKey = -join ((1..64) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
    $env_content = Get-Content "$InstallDir\.env" -Raw
    $env_content = $env_content -replace 'your-super-secret-key-change-this', $jwt
    $env_content = $env_content -replace 'your-encryption-key-change-this', $encKey
    
    if ($Domain) {
        $env_content = $env_content -replace 'http://localhost:3000', "https://$Domain"
    }
    
    Set-Content "$InstallDir\.env" $env_content
    Write-OK ".env 已生成（JWT 密钥已随机化）"
} else {
    Write-OK ".env 已存在"
}

# ========== 6. 数据库 ==========
Write-Step "[6/8] 初始化数据库..."
Set-Location $InstallDir

New-Item -ItemType Directory -Force -Path "$InstallDir\data" | Out-Null
New-Item -ItemType Directory -Force -Path "$InstallDir\uploads" | Out-Null

npx prisma generate --schema=src\database\prisma\schema.prisma
npx prisma db push --schema=src\database\prisma\schema.prisma --skip-generate
node src\database\seed.js 2>$null
Write-OK "数据库就绪"

# ========== 7. PM2 ==========
Write-Step "[7/8] 配置 PM2 进程管理..."

npm install -g pm2 2>$null
npm install -g pm2-windows-startup 2>$null

Set-Location $InstallDir
pm2 start ecosystem.config.json
pm2 save

try { pm2-windows-startup install 2>$null } catch {}
Write-OK "PM2 已配置（开机自启）"

# ========== 8. 防火墙 ==========
Write-Step "[8/8] 配置防火墙..."

$fwRules = @(
    @{Name="Qidian CMS"; Port=$Port},
    @{Name="Qidian HTTP"; Port="80"},
    @{Name="Qidian HTTPS"; Port="443"}
)

foreach ($rule in $fwRules) {
    try {
        New-NetFirewallRule -DisplayName $rule.Name -Direction Inbound -Protocol TCP -LocalPort $rule.Port -Action Allow -ErrorAction SilentlyContinue | Out-Null
    } catch {}
}
Write-OK "防火墙规则已添加"

# ========== 完成 ==========
Write-Host ""
Write-Host "╔══════════════════════════════════════════════╗" -ForegroundColor Green
Write-Host "║              [OK] 部署完成！                    ║" -ForegroundColor Green
Write-Host "╠══════════════════════════════════════════════╣" -ForegroundColor Green
Write-Host "║  前台: http://localhost:$Port                    ║" -ForegroundColor Green
Write-Host "║  后台: http://localhost:$Port/admin              ║" -ForegroundColor Green
Write-Host "║  账号: admin / admin123                      ║" -ForegroundColor Green
Write-Host "╠══════════════════════════════════════════════╣" -ForegroundColor Green
Write-Host "║  常用命令:                                    ║" -ForegroundColor Green
Write-Host "║    pm2 list          查看状态                ║" -ForegroundColor Green
Write-Host "║    pm2 logs          查看日志                ║" -ForegroundColor Green
Write-Host "║    pm2 restart all   重启服务                ║" -ForegroundColor Green
Write-Host "╚══════════════════════════════════════════════╝" -ForegroundColor Green

if ($Domain) {
    Write-Host ""
    Write-Warn "域名 $Domain 已配置，如需 HTTPS 请运行:"
    Write-Host "  .\scripts\setup-nginx.bat $Domain" -ForegroundColor Cyan
}

Write-Host ""
Write-Warn "[WARN]  请立即登录后台修改默认密码！"
Write-Host ""
pause
