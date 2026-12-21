<#
.SYNOPSIS
Validates local S.B.T release assets. Mirror publishing is disabled.

.DESCRIPTION
S.B.T does not publish to the upstream Vodka mirror and its updater never
falls back to Vodka. With -CheckAssets this script only verifies the local
SHA256SUMS.txt entries and returns the asset names. Without -CheckAssets it
fails closed; publish through the configured S.B.T GitHub repository instead.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Tag,
    [string]$Dist = (Join-Path (Split-Path -Parent $PSScriptRoot) 'dist'),
    [switch]$CheckAssets
)
$ErrorActionPreference = 'Stop'
if (-not $CheckAssets) {
    throw 'Mirror publishing is disabled for S.B.T. Publish the verified assets and corresponding source through the configured S.B.T GitHub repository.'
}
$sums = Join-Path $Dist 'SHA256SUMS.txt'
$lines = @(Get-Content -LiteralPath $sums)
$assets = @()
foreach ($name in 'sbt-low-end-win64.zip', 'S.B.T-Setup.exe', 'sbt-low-end-linux-x86_64.tar.gz', 'sbt-low-end-source.zip') {
    $escaped = [regex]::Escape($name)
    $entries = @($lines -cmatch "(^|[ \t])\*?$escaped[ \t]*$")
    if ($entries.Count -eq 0 -and $name -ne 'sbt-low-end-win64.zip') { continue }
    if ($entries.Count -ne 1 -or $entries[0] -cnotmatch "^([0-9a-fA-F]{64})[ \t]+\*?$escaped[ \t]*$") {
        throw "Expected one SHA256SUMS.txt entry for $name."
    }
    $expected = $Matches[1]
    $path = Join-Path $Dist $name
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing $path" }
    if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $expected) {
        throw "SHA256SUMS.txt does not match $name."
    }
    $assets += $path
}
$assets += $sums
$assets | ForEach-Object { Split-Path -Leaf $_ }
