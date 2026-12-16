# Starts the whole local shop: Docker, Saleor backend (API :8000), dashboard (:9002), storefront (:5173),
# and every optional service that has been configured with its own .env file.
# Run from the repo root with:  npm start
$ErrorActionPreference = "Continue"
$root = $PSScriptRoot

function Test-Port($port) {
  # "localhost" tries IPv4 and IPv6: the dashboard listens on ::1 only, the other servers on 127.0.0.1.
  try { (New-Object Net.Sockets.TcpClient("localhost", $port)).Dispose(); return $true } catch { return $false }
}
function Wait-Until($label, $seconds, [scriptblock]$check) {
  Write-Host "Attente : $label..."
  $deadline = (Get-Date).AddSeconds($seconds)
  while (-not (& $check)) {
    if ((Get-Date) -gt $deadline) { throw "$label n'a pas démarré après $seconds secondes." }
    Start-Sleep -Seconds 3
  }
}

# 1. Docker Desktop
docker info *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Démarrage de Docker Desktop..."
  Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  Wait-Until "Docker" 180 { docker info *> $null; $LASTEXITCODE -eq 0 }
}

# 2. Saleor backend (API, base de données, cache, worker)
Write-Host "Démarrage du backend Saleor..."
docker compose -f "$root\saleor-backend\docker-compose.yml" up -d
if ($LASTEXITCODE -ne 0) { throw "docker compose a échoué." }
Wait-Until "API Saleor (port 8000)" 180 {
  try { (Invoke-WebRequest "http://localhost:8000/graphql/" -UseBasicParsing -TimeoutSec 5).StatusCode -eq 200 } catch { $false }
}

# 3. Dashboard (build de production sur :9002)
if (-not (Test-Port 9002)) {
  Write-Host "Démarrage du dashboard (http://localhost:9002)..."
  Start-Process cmd -ArgumentList "/c", "pnpm run serve:local" -WorkingDirectory "$root\saleor" -WindowStyle Minimized
  Wait-Until "Dashboard (port 9002)" 60 { Test-Port 9002 }
}

# 4. Boutique (Vite sur :5173)
if (-not (Test-Port 5173)) {
  Write-Host "Démarrage de la boutique (http://localhost:5173)..."
  Start-Process cmd -ArgumentList "/c", "npm run dev" -WorkingDirectory $root -WindowStyle Minimized
  Wait-Until "Boutique (port 5173)" 60 { Test-Port 5173 }
}

# 5. Services optionnels : lancés seulement si leur fichier .env existe (ports par défaut)
$services = @(
  @{ Script = "marketing:start";    Dir = "marketing-server"; Port = 8787 }
  @{ Script = "crm:start";          Dir = "crm";              Port = 8788 }
  @{ Script = "intelligence:start"; Dir = "intelligence";     Port = 8789 }
  @{ Script = "customer:start";     Dir = "customer-service"; Port = 8790 }
  @{ Script = "logistics:start";    Dir = "logistics";        Port = 8791 }
  @{ Script = "agent:start";        Dir = "agentic";          Port = 8792 }
  @{ Script = "unified:start";      Dir = "unified";          Port = 8793 }
  @{ Script = "saas:start";         Dir = "saas";             Port = 8794 }
)
$summary = foreach ($s in $services) {
  if (-not (Test-Path "$root\$($s.Dir)\.env")) { "  $($s.Dir) : non configuré (pas de .env), ignoré"; continue }
  try {
    if (-not (Test-Port $s.Port)) {
      Start-Process cmd -ArgumentList "/c", "npm run $($s.Script)" -WorkingDirectory $root -WindowStyle Minimized
      Wait-Until "$($s.Dir) (port $($s.Port))" 20 { Test-Port $s.Port }
    }
    "  $($s.Dir) : http://localhost:$($s.Port)"
  } catch { "  $($s.Dir) : ÉCHEC, lancez 'npm run $($s.Script)' pour voir l'erreur" }
}

Write-Host ""
Write-Host "La boutique est lancée :"
Write-Host "  Boutique   http://localhost:5173"
Write-Host "  Dashboard  http://localhost:9002"
Write-Host "  API        http://localhost:8000/graphql/"
Write-Host ""
Write-Host "Services optionnels :"
$summary | ForEach-Object { Write-Host $_ }
Start-Process "http://localhost:5173"
