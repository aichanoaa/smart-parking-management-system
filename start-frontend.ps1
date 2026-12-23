$ErrorActionPreference = "Stop"
Push-Location (Join-Path $PSScriptRoot 'frontend')
try {
    & py -m http.server 5500 --bind 127.0.0.1
} finally {
    Pop-Location
}
