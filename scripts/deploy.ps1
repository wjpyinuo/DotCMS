#Requires -RunAsAdministrator
# Qidot WebBuilder CMS - PowerShell Deploy Script
# Usage: powershell -ExecutionPolicy Bypass -File deploy.ps1

param(
    [string]$Domain = "",
    [string]$Port = "3000",
    [string]$InstallDir = "C:\qidian-cms"
)

$ErrorActionPreference = "Stop"

function Write-Step { param($msg) Write-Host "`n$msg" -ForegroundColor Cyan }
function Write-OK { param($msg) Write-Host "  [OK] $msg" -ForegroundColor Green }
function Write-Warn { param($msg) Write-Host "  [WARN] $msg" -ForegroundColor Yellow }
function Write-Err { param($msg) Write-Host "  [FAIL] $msg" -ForegroundColor Red }

Write-Host ""
Write-Host "========================================" -ForegroundColor Magenta
Write-Host "  Qidot WebBuilder CMS Deploy Script" -ForegroundColor Magenta
Write-Host "========================================" -ForegroundColor Magenta
Write-Host ""

# [1/8] Check dependencies
Write-Step "[1/8] Checking system dependencies..."

try {
    $nodeVer = node -v
    Write-OK "Node.js $nodeVer"
} catch {
    Write-Err "Node.js not installed"
    Write-Host "  Download: https://nodejs.org/dist/v22.22.1/node-v22.22.1-x64.msi"
    Write-Host "  Install it, then re-run this script."
    pause; exit 1
}

try {
    $gitVer = (git --version) -replace "git version ", ""
    Write-OK "Git $gitVer"
} catch {
    Write-Err "Git not installed"
    Write-Host "  Download: https://github.com/git-for-windows/git/releases/download/v2.47.1.windows.1/Git-2.47.1-64-bit.exe"
    Write-Host "  Install it, close PowerShell, reopen as admin, then re-run."
    pause; exit 1
}

# [2/8] Clone code
Write-Step "[2/8] Deploying code..."

$repoUrl = "https://github.com/wjpyinuo/Qidot_Private_qiyejianzhanquanzhan.git"

if (Test-Path "$InstallDir\.git") {
    Write-Host "  Pulling latest code..."
    Set-Location $InstallDir
    git stash 2>$null
    git pull origin main
} else {
    if (Test-Path $InstallDir) {
        $backup = "$InstallDir-backup-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
        Rename-Item $InstallDir $backup
        Write-Warn "Old dir backed up to $backup"
    }
    Write-Host "  Cloning repository..."
    git clone $repoUrl $InstallDir
    Set-Location $InstallDir
}
Write-OK "Code ready"

# [3/8] Install dependencies
Write-Step "[3/8] Installing Node.js dependencies..."
Set-Location $InstallDir
npm install --production
if ($LASTEXITCODE -ne 0) { Write-Err "Dependency install failed"; pause; exit 1 }
Write-OK "Backend dependencies"

# [4/8] Build Admin
Write-Step "[4/8] Building Admin frontend..."
Set-Location "$InstallDir\admin"
npm install
npm run build
if ($LASTEXITCODE -ne 0) { Write-Err "Admin build failed"; pause; exit 1 }
Set-Location $InstallDir
Write-OK "Admin frontend"

# [5/8] Environment config
Write-Step "[5/8] Configuring environment..."

if (-not (Test-Path "$InstallDir\.env")) {
    Copy-Item "$InstallDir\.env.example" "$InstallDir\.env"

    # Generate random keys
    $jwt = -join ((1..64) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
    $encKey = -join ((1..64) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
    $env_content = Get-Content "$InstallDir\.env" -Raw
    $env_content = $env_content -replace 'your-super-secret-key-change-this', $jwt
    $env_content = $env_content -replace 'your-encryption-key-change-this', $encKey

    if ($Domain) {
        $env_content = $env_content -replace 'http://localhost:3000', "https://$Domain"
    }

    Set-Content "$InstallDir\.env" $env_content
    Write-OK ".env generated (keys randomized)"
} else {
    Write-OK ".env already exists"
}

# [6/8] Database
Write-Step "[6/8] Initializing database..."
Set-Location $InstallDir

New-Item -ItemType Directory -Force -Path "$InstallDir\data" | Out-Null
New-Item -ItemType Directory -Force -Path "$InstallDir\uploads" | Out-Null

npx prisma generate --schema=src\database\prisma\schema.prisma
npx prisma db push --schema=src\database\prisma\schema.prisma --skip-generate
node src\database\seed.js 2>$null
Write-OK "Database ready"

# [7/8] PM2
Write-Step "[7/8] Configuring PM2 process manager..."

npm install -g pm2 2>$null
npm install -g pm2-windows-startup 2>$null

Set-Location $InstallDir
pm2 start ecosystem.config.json
pm2 save

try { pm2-windows-startup install 2>$null } catch {}
Write-OK "PM2 configured (auto-start on boot)"

# [8/8] Firewall
Write-Step "[8/8] Configuring firewall..."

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
Write-OK "Firewall rules added"

# Done
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "           DEPLOY SUCCESS!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host "  Frontend: http://localhost:$Port" -ForegroundColor Green
Write-Host "  Admin:    http://localhost:$Port/admin" -ForegroundColor Green
Write-Host "  Account:  admin / admin123" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host "  Commands:" -ForegroundColor Green
Write-Host "    pm2 list          Check status" -ForegroundColor Green
Write-Host "    pm2 logs          View logs" -ForegroundColor Green
Write-Host "    pm2 restart all   Restart" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green

if ($Domain) {
    Write-Host ""
    Write-Warn "Domain $Domain configured. For HTTPS, run setup-nginx.bat"
}

Write-Host ""
Write-Warn "IMPORTANT: Change the default admin password after first login!"
Write-Host ""
pause
