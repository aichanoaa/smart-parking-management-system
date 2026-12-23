param([string]$PayaraJar = "$HOME\Downloads\payara-micro-6.2025.5.jar")
$ErrorActionPreference = "Stop"
$war = Join-Path $PSScriptRoot 'backend\target\parkwise.war'
if (-not (Test-Path -LiteralPath $war)) { throw "Build the Maven backend first: clean then package." }
if (-not (Test-Path -LiteralPath $PayaraJar)) { throw "Payara Micro JAR not found. Pass its path with -PayaraJar." }
if (-not $env:PARKWISE_DB_USER) {
    $name = Read-Host "MySQL username (default: parkwise_app)"
    $env:PARKWISE_DB_USER = if ($name) { $name } else { "parkwise_app" }
}
if (-not $env:PARKWISE_DB_URL) {
    $url = Read-Host "JDBC URL (Enter for jdbc:mysql://127.0.0.1:3306/parkwise)"
    $env:PARKWISE_DB_URL = if ($url) { $url } else { "jdbc:mysql://127.0.0.1:3306/parkwise" }
}
$entered = $false
if (-not (Test-Path Env:PARKWISE_DB_PASSWORD)) {
    $secret = Read-Host "MySQL password" -AsSecureString
    $env:PARKWISE_DB_PASSWORD = [System.Net.NetworkCredential]::new("", $secret).Password
    $entered = $true
}
try {
    & java -jar $PayaraJar --deploy $war --contextroot parkwise --port 8081 --nocluster
} finally {
    if ($entered) { Remove-Item Env:PARKWISE_DB_PASSWORD -ErrorAction SilentlyContinue }
}
