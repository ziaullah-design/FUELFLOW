param(
  [string]$OutDir = (Join-Path $PSScriptRoot "..\backups")
)

$ErrorActionPreference = "Stop"

$envFile = Join-Path $PSScriptRoot "..\.env"
if (-not (Test-Path $envFile)) {
  throw "server/.env not found. Cannot read DATABASE_URL."
}

$dbUrlLine = Get-Content $envFile | Where-Object { $_ -match "^DATABASE_URL=" } | Select-Object -First 1
if (-not $dbUrlLine) {
  throw "DATABASE_URL not found in server/.env."
}

$dbUrl = ($dbUrlLine -replace "^DATABASE_URL=", "").Trim().Trim('"').Trim("'")
# Strip ?schema=... query param for pg_dump compatibility
$cleanUrl = $dbUrl -replace "\?.*$", ""

$pgDump = Get-ChildItem "C:\Program Files\PostgreSQL" -ErrorAction SilentlyContinue |
  ForEach-Object { Join-Path $_.FullName "bin\pg_dump.exe" } |
  Where-Object { Test-Path $_ } |
  Select-Object -First 1

if (-not $pgDump) {
  throw "pg_dump.exe not found under C:\Program Files\PostgreSQL."
}

if (-not (Test-Path $OutDir)) {
  New-Item -ItemType Directory -Path $OutDir | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupFile = Join-Path $OutDir "fuelflow_$timestamp.sql"

& $pgDump --no-owner --no-privileges --clean --if-exists -f $backupFile $cleanUrl
if ($LASTEXITCODE -ne 0) {
  throw "pg_dump failed with exit code $LASTEXITCODE"
}

$sizeBytes = (Get-Item $backupFile).Length
Write-Output "BACKUP_CREATED=$backupFile"
Write-Output "BACKUP_SIZE_BYTES=$sizeBytes"
