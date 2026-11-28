$ErrorActionPreference = "Stop"

Set-Location (Join-Path $PSScriptRoot "..")
npm run build

$zip = Join-Path $PWD "release\tokenytab-edge-0.3.0.zip"
New-Item -ItemType Directory -Path (Join-Path $PWD "release") -Force | Out-Null
if (Test-Path $zip) {
	Remove-Item $zip
}
Compress-Archive -Path (Join-Path $PWD "dist\*") -DestinationPath $zip -Force
$sha = [System.Security.Cryptography.SHA256]::Create()
$stream = [System.IO.File]::OpenRead($zip)
try {
	$hash = ([System.BitConverter]::ToString($sha.ComputeHash($stream))).Replace("-", "").ToLower()
} finally {
	$stream.Dispose()
	$sha.Dispose()
}
$checksum = Join-Path $PWD "release\SHA256SUMS.txt"
Set-Content -Path $checksum -Value "$hash  tokenytab-edge-0.3.0.zip" -Encoding ascii

Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead($zip)
$manifestEntry = $archive.Entries | Where-Object { $_.FullName -eq "manifest.json" }
$archive.Dispose()
if (-not $manifestEntry) {
	throw "Packaged ZIP must contain manifest.json at its root."
}

Write-Output "Edge package created: $zip"
Write-Output "SHA-256: $hash"
