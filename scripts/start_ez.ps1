param(
    [ValidateRange(1, 65535)][int]$Port = 8831,
    [switch]$CheckOnly,
    [switch]$NoBrowser,
    [switch]$Headless,
    [switch]$SubmissionDemo,
    [ValidateSet('Light', 'Medium', 'Heavy')][string]$Demand = 'Medium'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

function Test-Python([string]$Path) {
    if (-not $Path -or -not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
    & $Path -c "import sys, sysconfig; sys.exit(not (sys.version_info >= (3, 11) and sysconfig.get_platform() == 'win-amd64'))" 2>$null
    return $LASTEXITCODE -eq 0
}

function Find-Python {
    $command = Get-Command python.exe -CommandType Application -All -ErrorAction SilentlyContinue
    $candidates = @($venvPython, "$env:LOCALAPPDATA\Programs\Python\Python311\python.exe")
    $candidates += @($command | Where-Object { $_.Source -notlike '*\WindowsApps\*' } | ForEach-Object Source)
    foreach ($candidate in $candidates) {
        if (Test-Python $candidate) { return $candidate }
    }
    $launcher = Get-Command py.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($launcher) {
        foreach ($selector in '-3.11', '-3') {
            $candidate = & $launcher.Source $selector -c 'import sys; print(sys.executable)' 2>$null
            if ($LASTEXITCODE -eq 0 -and (Test-Python $candidate)) { return $candidate }
        }
    }
}

function Find-Sumo([string]$Python) {
    $wheelHome = & $Python -c "import importlib.util; s = importlib.util.find_spec('sumo'); print(next(iter(s.submodule_search_locations), '') if s and s.submodule_search_locations else '')"
    $sumoCommand = Get-Command sumo.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    $homes = @($env:SUMO_HOME, $wheelHome, "$env:USERPROFILE\.sumo128\Lib\site-packages\sumo")
    if ($sumoCommand) { $homes += Split-Path (Split-Path $sumoCommand.Source) }
    $homes += @($env:ProgramFiles, ${env:ProgramFiles(x86)}) | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'SUMO' }
    foreach ($homePath in $homes | Where-Object { $_ } | Select-Object -Unique) {
        $exe = Join-Path $homePath 'bin\sumo.exe'
        if (Test-Path -LiteralPath $exe -PathType Leaf) {
            $version = & $exe --version 2>$null
            if ($LASTEXITCODE -eq 0 -and ($version -match '^Eclipse SUMO sumo (?:Version )?1\.28\.0(?:\s|$)')) { return $homePath }
        }
    }
}

function Test-Dependencies([string]$Python) {
    # Check the installed distributions against the repo requirements and import their native modules.
    $probe = @'
from importlib import import_module
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from packaging.requirements import Requirement

for line in Path('requirements.txt').read_text(encoding='utf-8').splitlines():
    line = line.partition('#')[0].strip()
    if not line:
        continue
    req = Requirement(line)
    if req.name == 'eclipse-sumo':
        continue
    try:
        current = version(req.name)
        if current not in req.specifier:
            raise SystemExit(f'{req.name} {current} does not satisfy {req.specifier}')
        import_module({'scikit-learn': 'sklearn'}.get(req.name, req.name))
    except (ImportError, OSError, PackageNotFoundError) as error:
        raise SystemExit(str(error)) from None
'@
    $ErrorActionPreference = 'Continue'
    $detail = $probe | & $Python - 2>&1
    if ($LASTEXITCODE -eq 0) { return $true }
    Write-Host ('  Python dependencies need attention: ' + ($detail | Select-Object -Last 1))
    return $false
}

function Test-Port([int]$Number) {
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Number)
    try {
        $listener.Start()
        return $listener.LocalEndpoint.Port
    } catch [System.Net.Sockets.SocketException] {
        return $null
    } finally {
        $listener.Stop()
    }
}

$server = $null
try {
    Write-Host '[1/4] Checking project files...'
    $paths = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'start_ez_files.txt')
    $git = Get-Command git.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($git -and (Test-Path -LiteralPath '.git')) {
        $tracked = & $git.Source -c core.quotepath=false ls-files
        if ($LASTEXITCODE -ne 0) { throw 'Could not read the repository file list.' }
        $paths += $tracked
    }
    $missing = @($paths | Sort-Object -Unique | Where-Object { -not (Test-Path -LiteralPath $_ -PathType Leaf) })
    if ($missing.Count) { throw ("Missing project files. Re-extract the full project or restore the files:`n  " + ($missing -join "`n  ")) }

    Write-Host '[2/4] Checking 64-bit Python 3.11 or newer...'
    $venvPython = Join-Path $root '.venv\Scripts\python.exe'
    $python = Find-Python
    if (-not $python) {
        $winget = Get-Command winget.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if (-not $winget) { throw 'WinGet is unavailable. Install 64-bit Python from https://www.python.org/downloads/windows/ and run Start_ez again.' }
        Write-Host '  Installing Python 3.11 for the current user with WinGet...'
        & $winget.Source install --id Python.Python.3.11 --exact --source winget --scope user --architecture x64
        $python = Find-Python
        if (-not $python) { throw 'Python 3.11 was not found after setup. Check the WinGet output and reopen Start_ez.' }
    }

    Write-Host '[3/4] Checking Python packages and SUMO 1.28.0...'
    $sumo = Find-Sumo $python
    if (-not (Test-Dependencies $python) -or -not $sumo) {
        if ($python -ne $venvPython) {
            Write-Host '  Creating the project Python environment (.venv)...'
            & $python -m venv (Split-Path (Split-Path $venvPython))
            if ($LASTEXITCODE -ne 0 -or -not (Test-Python $venvPython)) { throw 'Could not create the project Python environment.' }
            $python = $venvPython
        }
        Write-Host '  Installing missing project dependencies. The first setup can take a few minutes.'
        $requirements = Get-Content requirements.txt | ForEach-Object { ($_ -split '#', 2)[0].Trim() } | Where-Object { $_ }
        if ($sumo) { $requirements = $requirements | Where-Object { $_ -notmatch '^eclipse-sumo\b' } }
        & $python -m pip install --disable-pip-version-check @requirements
        if ($LASTEXITCODE -ne 0) { throw 'Package installation failed. Check the output above and run Start_ez again.' }
        if (-not $sumo) { $sumo = Find-Sumo $python }
        if (-not (Test-Dependencies $python)) { throw 'Python could not load the required packages after installation.' }
    }
    if (-not $sumo) { throw 'SUMO 1.28.0 could not be found or started.' }
    $env:SUMO_HOME = $sumo
    Write-Host "  Python: $python"
    Write-Host "  SUMO: $sumo"

    if ($SubmissionDemo) {
        if ($CheckOnly) { Write-Host 'Project checks passed.'; exit 0 }
        Write-Host '[4/4] Running full DQN and SARSA episodes on identical Medium traffic...'
        $env:MKL_THREADING_LAYER = 'SEQUENTIAL'
        & $python -u -m src.submission_demo
        if ($LASTEXITCODE -ne 0) { throw 'The demonstration failed. See the output above.' }
        if (-not $NoBrowser) { Start-Process -FilePath (Join-Path $root 'logs/Working-Demonstration.html') }
        exit 0
    }

    if ($Headless) {
        if ($CheckOnly) { Write-Host 'Project checks passed.'; exit 0 }

        $routeFile = "data/splits/test/offset_900/$($Demand.ToLowerInvariant()).rou.xml"
        $horizon = 3600
        Write-Host "[4/4] Running $Demand traffic with DQN in the console..."
        & $python -u -m src.demo_policies --policy models/dqn/main/best --route-file $routeFile `
            --sumo-seed 13 --seconds $horizon --show-from $horizon
        if ($LASTEXITCODE -ne 0) { throw 'The headless SUMO run failed. See the output above.' }
        exit 0
    }

    $assetRoot = 'src/live/world/models'
    $assetFiles = 'cars/cars.fbx', 'city/city.fbx', 'textures/color_1024x1024.jpg'
    $absentArt = @($assetFiles | Where-Object { -not (Test-Path -LiteralPath (Join-Path $assetRoot $_) -PathType Leaf) })
    if ($absentArt.Count) {
        Write-Host '  Optional original art pack is incomplete. Available models and built-in art will be used.'
        $absentArt | ForEach-Object { Write-Host "    $assetRoot/$_" }
    }
    if ($CheckOnly) { Write-Host 'Project checks passed.'; exit 0 }

    Write-Host '[4/4] Starting the live simulation...'
    $available = Test-Port $Port
    if (-not $available) { $available = Test-Port 0 }
    if (-not $available) { throw 'No local port is available for the simulator.' }
    $url = "http://127.0.0.1:$available/"
    New-Item -ItemType Directory -Path 'logs' -Force | Out-Null
    $stdout = Join-Path $root "logs/start-ez-$available.log"
    $stderr = Join-Path $root "logs/start-ez-$available-error.log"
    $server = Start-Process -FilePath $python -ArgumentList '-u', '-m', 'src.live.server', '--port', $available `
        -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput $stdout -RedirectStandardError $stderr -PassThru
    $deadline = [DateTime]::UtcNow.AddSeconds(75)
    do {
        if ($server.HasExited) { throw "The simulator stopped during startup. See $stderr" }
        try { $state = Invoke-RestMethod -Uri "${url}state" -TimeoutSec 2 } catch { $state = $null }
        if ($state.error) { throw "SUMO startup failed: $($state.error). See $stderr" }
        if ($state -and -not $state.loading -and $state.scheduled -gt 0) { break }
        Start-Sleep -Milliseconds 350
    } while ([DateTime]::UtcNow -lt $deadline)
    if (-not $state -or $state.loading -or -not $state.scheduled) { throw "The simulator did not become ready. See $stderr" }

    Write-Host "Simulation ready at $url"
    Write-Host 'Keep this window open. Press Ctrl+C here to stop.'
    if (-not $NoBrowser) {
        try { Start-Process $url } catch { Write-Warning "Open $url in your browser." }
    }
    while (-not $server.HasExited) { Start-Sleep -Milliseconds 750 }
    throw "The simulator has stopped. See $stderr"
} catch {
    Write-Host "Start_ez: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
} finally {
    if ($server -and -not $server.HasExited) {
        # SUMO runs as a child of the Python server.
        & "$env:SystemRoot\System32\taskkill.exe" /PID $server.Id /T /F | Out-Null
    }
}
