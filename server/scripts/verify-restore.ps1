param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupFile)) {
  throw "Backup file not found: $BackupFile"
}

$envFile = Join-Path $PSScriptRoot "..\.env"
$dbUrlLine = Get-Content $envFile | Where-Object { $_ -match "^DATABASE_URL=" } | Select-Object -First 1
$dbUrl = ($dbUrlLine -replace "^DATABASE_URL=", "").Trim().Trim('"').Trim("'")
$cleanUrl = $dbUrl -replace "\?.*$", ""

if ($cleanUrl -notmatch "^(postgresql://[^/]+)/([^/]+)$") {
  throw "Unexpected DATABASE_URL format."
}
$baseConn = $Matches[1]
$sourceDb = $Matches[2]
$testDb = "fuelflow_restore_test"

$psql = Get-ChildItem "C:\Program Files\PostgreSQL" -ErrorAction SilentlyContinue |
  ForEach-Object { Join-Path $_.FullName "bin\psql.exe" } |
  Where-Object { Test-Path $_ } |
  Select-Object -First 1

if (-not $psql) {
  throw "psql.exe not found under C:\Program Files\PostgreSQL."
}

$postgresConn = "$baseConn/postgres"
$testConn = "$baseConn/$testDb"

try {
  & $psql $postgresConn -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS $testDb;" | Out-Null
  & $psql $postgresConn -v ON_ERROR_STOP=1 -c "CREATE DATABASE $testDb;" | Out-Null
  & $psql $testConn -v ON_ERROR_STOP=1 -f $BackupFile | Out-Null

  $query = 'SELECT (SELECT COUNT(*) FROM "Station") AS stations, (SELECT COUNT(*) FROM "Role") AS roles, (SELECT COUNT(*) FROM "Permission") AS permissions, (SELECT COUNT(*) FROM "FuelProduct") AS products, (SELECT COUNT(*) FROM "User") AS users, (SELECT COUNT(*) FROM "DeveloperAccount") AS devs;'
  $srcCounts = ($query | & $psql $cleanUrl -t -A).Trim()
  $dstCounts = ($query | & $psql $testConn -t -A).Trim()

  Write-Output "SOURCE_COUNTS=$srcCounts"
  Write-Output "RESTORED_COUNTS=$dstCounts"

  if ($srcCounts -ne $dstCounts) {
    throw "Restored database counts ($dstCounts) do not match source ($srcCounts)."
  }

  Write-Output "RESTORE_VERIFICATION=PASSED"
} finally {
  & $psql $postgresConn -c "DROP DATABASE IF EXISTS $testDb;" | Out-Null
}
