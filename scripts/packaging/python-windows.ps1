param(
    [Parameter(Mandatory = $true)][string]$Source,
    [Parameter(Mandatory = $true)][string]$Output
)

$ErrorActionPreference = 'Stop'
# Flet/rich print non-ASCII characters (e.g. ✅) during the Windows build.
# The default Windows console encoding (cp1252) cannot represent them and
# crashes the build with UnicodeEncodeError, so force UTF-8 output first.
$env:PYTHONIOENCODING = 'utf-8'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try { chcp 65001 | Out-Null } catch { }
$sourcePath = (Resolve-Path $Source).Path
$outputPath = [IO.Path]::GetFullPath($Output)
$null = New-Item -ItemType Directory -Force -Path $outputPath
$buildPath = Join-Path $outputPath 'portable'
$exeName = 'monthly_budget_planner_python.exe'

Push-Location $sourcePath
try {
    python -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { throw 'Installing Python requirements failed.' }
    python -m compileall -q main.py src
    if ($LASTEXITCODE -ne 0) { throw 'Python source compilation failed.' }
    if (Test-Path tests) {
        python -m pip install pytest
        if ($LASTEXITCODE -ne 0) { throw 'Installing the Python test runner failed.' }
        python -m pytest -q tests
        if ($LASTEXITCODE -ne 0) { throw 'Python tests failed.' }
    }
    flet build windows --yes --module-name main --project monthly_budget_planner_python --output "$buildPath"
    if ($LASTEXITCODE -ne 0) { throw 'Flet Windows packaging failed.' }
} finally {
    Pop-Location
}

$exe = Get-ChildItem -LiteralPath $buildPath -Recurse -File -Filter $exeName | Select-Object -First 1
if (-not $exe) { throw "Flet did not produce $exeName under $buildPath." }
if ($exe.DirectoryName -ne $buildPath) {
    $runtimePath = Join-Path $outputPath 'runtime'
    Move-Item -LiteralPath $exe.DirectoryName -Destination $runtimePath
} else {
    $runtimePath = $buildPath
}
Write-Host "Flet Windows runtime: $runtimePath"
if ($env:GITHUB_ENV) {
    "GITHUB_FLET_RUNTIME=$runtimePath" | Out-File -FilePath $env:GITHUB_ENV -Encoding utf8 -Append
}
