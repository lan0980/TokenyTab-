$ErrorActionPreference = "Stop"

Set-Location (Join-Path $PSScriptRoot "..")
npm run build

$zip = Join-Path $PWD "release\tokenytab-edge-0.1.0.zip"
New-Item -ItemType Directory -Path (Join-Path $PWD "release") -Force | Out-Null
if (Test-Path $zip) {
	Remove-Item $zip
}
Compress-Archive -Path (Join-Path $PWD "dist\*") -DestinationPath $zip -Force
Write-Output "Edge package created: $zip"
