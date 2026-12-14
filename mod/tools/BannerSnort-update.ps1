<#
.SYNOPSIS
    Updates the BannerSnort module for Mount & Blade II: Bannerlord from GitHub Releases.

.DESCRIPTION
    Finds Bannerlord through Steam, compares the installed BannerSnort version with the newest
    release on GitHub and installs that release when it differs. The download is checked against
    the SHA256 digest that GitHub publishes for the release asset. Your BannerSnort config.json
    (Documents\Mount and Blade II Bannerlord\Configs\BannerSnort) is never touched.
    Without a network connection the script reports it and carries on, so the game always starts.

.PARAMETER GameDir
    Bannerlord folder, if it is not found through Steam.

.PARAMETER Launch
    Start Bannerlord through Steam afterwards.

.PARAMETER Install
    Copy this script to %LOCALAPPDATA%\BannerSnort, put a "Bannerlord + BannerSnort" shortcut on
    the desktop that runs it with -Launch, and update right away.

.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File .\BannerSnort-update.ps1 -Install
#>

# Werkt in Windows PowerShell 5.1 zonder extra modules. Haalt alleen de mod zelf op (een zip
# uit een GitHub Release van deze repo) en werkt zichzelf niet bij. Het bestand blijft ASCII:
# PowerShell 5.1 leest een .ps1 zonder BOM als ANSI.

[CmdletBinding()]
param(
    [string]$GameDir,
    [switch]$Launch,
    [switch]$Install
)

$ErrorActionPreference = 'Stop'
# Zonder dit is Invoke-WebRequest in 5.1 tergend traag.
$ProgressPreference = 'SilentlyContinue'

$Repo           = 'SirSquirell/bannersnort.prulwerk.nl'
$ReleasesUrl    = "https://api.github.com/repos/$Repo/releases?per_page=10"
$SteamAppId     = '261550'
$GameFolderName = 'Mount & Blade II Bannerlord'
$ModuleName     = 'BannerSnort'
$UserAgent      = 'BannerSnort-updater'
$HomeDir        = Join-Path $env:LOCALAPPDATA 'BannerSnort'
$LogFile        = Join-Path $HomeDir 'update.log'
$script:Warned  = $false

# Windows PowerShell 5.1 biedt standaard soms nog TLS 1.0 aan; GitHub wil 1.2.
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

function Write-Log([string]$Message, [switch]$Warn) {
    if ($Warn) {
        Write-Host $Message -ForegroundColor Yellow
        $script:Warned = $true
    } else {
        Write-Host $Message
    }
    # De log mag nooit de update of het starten van het spel tegenhouden.
    try {
        if (-not (Test-Path -LiteralPath $HomeDir)) { New-Item -ItemType Directory -Path $HomeDir -Force | Out-Null }
        if ((Test-Path -LiteralPath $LogFile) -and (Get-Item -LiteralPath $LogFile).Length -gt 200KB) {
            $tail = Get-Content -LiteralPath $LogFile -Tail 500
            Set-Content -LiteralPath $LogFile -Value $tail -Encoding UTF8
        }
        $line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
        Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
    } catch { }
}

function Test-GameDir([string]$Dir) {
    if (-not $Dir) { return $false }
    return (Test-Path -LiteralPath (Join-Path $Dir 'Modules')) -and
           (Test-Path -LiteralPath (Join-Path $Dir 'bin\Win64_Shipping_Client'))
}

# Volgorde: -GameDir, anders de Steam-map uit het register plus elke bibliotheek uit
# steamapps\libraryfolders.vdf.
function Find-GameDir {
    if ($GameDir) {
        if (Test-GameDir $GameDir) { return (Resolve-Path -LiteralPath $GameDir).Path.TrimEnd('\') }
        Write-Log "No Bannerlord installation found at: $GameDir" -Warn
        return $null
    }
    $steam = $null
    try { $steam = (Get-ItemProperty -Path 'HKCU:\Software\Valve\Steam' -Name SteamPath).SteamPath } catch { }
    if (-not $steam) {
        Write-Log 'Steam was not found in the registry (HKCU\Software\Valve\Steam).' -Warn
        return $null
    }
    # Steam schrijft SteamPath met forward slashes.
    $steam = $steam -replace '/', '\'
    $libraries = New-Object System.Collections.Generic.List[string]
    $libraries.Add($steam)
    $vdf = Join-Path $steam 'steamapps\libraryfolders.vdf'
    if (Test-Path -LiteralPath $vdf) {
        try {
            $text = Get-Content -LiteralPath $vdf -Raw
            foreach ($m in [regex]::Matches($text, '"path"\s+"([^"]+)"')) {
                # In het vdf-bestand staat elke backslash dubbel.
                $libraries.Add(($m.Groups[1].Value -replace '\\\\', '\'))
            }
        } catch {
            Write-Log "Could not read $vdf : $($_.Exception.Message)" -Warn
        }
    }
    foreach ($library in $libraries) {
        $dir = Join-Path $library "steamapps\common\$GameFolderName"
        if (Test-GameDir $dir) { return $dir }
    }
    return $null
}

# Leest <Version value="..."> uit SubModule.xml; $null als de map of het bestand er niet is.
function Get-ModuleVersion([string]$ModuleDir) {
    $xmlPath = Join-Path $ModuleDir 'SubModule.xml'
    if (-not (Test-Path -LiteralPath $xmlPath)) { return $null }
    try {
        $xml = New-Object System.Xml.XmlDocument
        $xml.Load($xmlPath)
        $node = $xml.SelectSingleNode('/Module/Version')
        if ($node -and $node.Attributes['value']) { return [string]$node.Attributes['value'].Value }
    } catch { }
    return $null
}

function Test-GameRunning {
    return [bool](Get-Process -Name 'Bannerlord*' -ErrorAction SilentlyContinue)
}

# De nieuwste release (prereleases tellen mee) met een asset BannerSnort-*.zip.
function Get-LatestRelease {
    # User-Agent via -UserAgent: in 5.1 mag die header niet via -Headers.
    $releases = Invoke-RestMethod -Uri $ReleasesUrl -UserAgent $UserAgent -UseBasicParsing -TimeoutSec 20
    foreach ($release in @($releases)) {
        if ($release.draft) { continue }
        $asset = @($release.assets) | Where-Object { $_.name -like "$ModuleName-*.zip" } | Select-Object -First 1
        if ($asset) { return [pscustomobject]@{ Tag = [string]$release.tag_name; Asset = $asset } }
    }
    return $null
}

# Vervangt Modules\BannerSnort door $Source. Eerst naar Modules\BannerSnort.new kopieren
# (TEMP en de game kunnen op verschillende schijven staan), dan de oude naar .old hernoemen,
# de nieuwe op zijn plek zetten en .old weggooien. Gaat het mis, dan komt de oude terug.
function Update-ModuleFolder([string]$Source, [string]$Modules) {
    $target = Join-Path $Modules $ModuleName
    $staged = Join-Path $Modules "$ModuleName.new"
    $old    = Join-Path $Modules "$ModuleName.old"

    # Resten van een eerdere mislukte poging: Bannerlord ziet die anders als tweede module.
    foreach ($leftover in @($staged, $old)) {
        if (Test-Path -LiteralPath $leftover) { Remove-Item -LiteralPath $leftover -Recurse -Force }
    }

    $hadOld = $false
    try {
        Copy-Item -LiteralPath $Source -Destination $staged -Recurse
        if (Test-Path -LiteralPath $target) {
            Rename-Item -LiteralPath $target -NewName "$ModuleName.old"
            $hadOld = $true
        }
        Rename-Item -LiteralPath $staged -NewName $ModuleName
    } catch {
        $err = $_
        if ($hadOld -and -not (Test-Path -LiteralPath $target)) {
            try { Rename-Item -LiteralPath $old -NewName $ModuleName } catch {
                Write-Log "Could not restore the old module. Rename '$old' back to '$ModuleName' by hand." -Warn
            }
        }
        Remove-Item -LiteralPath $staged -Recurse -Force -ErrorAction SilentlyContinue
        throw $err
    }

    if ($hadOld) {
        try { Remove-Item -LiteralPath $old -Recurse -Force } catch {
            Write-Log "Could not remove '$old'. Delete it by hand, or Bannerlord may list BannerSnort twice." -Warn
        }
    }
}

function Install-Release($Release, [string]$Modules) {
    $tag   = $Release.Tag
    $asset = $Release.Asset
    $name  = [string]$asset.name

    $url = [string]$asset.browser_download_url
    if ($url -notlike 'https://*') { throw "Download link for $name is not https; refusing to install." }

    # Zonder digest van GitHub is er niets om de download tegen te controleren.
    $digest = ''
    if ($asset.PSObject.Properties['digest']) { $digest = [string]$asset.digest }
    if ($digest -notmatch '^sha256:([0-9a-fA-F]{64})$') {
        throw "Release $tag has no SHA256 digest for $name; refusing to install."
    }
    $expected = $Matches[1].ToLowerInvariant()

    $work = Join-Path $env:TEMP ('BannerSnort-update-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $work | Out-Null
    try {
        $zip = Join-Path $work $name
        Write-Log "Downloading $name ..."
        Invoke-WebRequest -Uri $url -OutFile $zip -UserAgent $UserAgent -UseBasicParsing -TimeoutSec 120

        $actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actual -ne $expected) {
            throw "SHA256 of $name does not match GitHub (expected $expected, got $actual); refusing to install."
        }

        $unpacked = Join-Path $work 'unpacked'
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        # ExtractToDirectory weigert paden die buiten de doelmap wijzen.
        [System.IO.Compression.ZipFile]::ExtractToDirectory($zip, $unpacked)

        $newModule  = Join-Path $unpacked $ModuleName
        $newVersion = Get-ModuleVersion $newModule
        if (-not $newVersion) { throw "$name does not contain $ModuleName\SubModule.xml; refusing to install." }
        if ($newVersion -ne $tag) {
            throw "$name contains version $newVersion instead of $tag; refusing to install."
        }

        # Nog een keer kijken: het spel kan tijdens het downloaden gestart zijn.
        if (Test-GameRunning) {
            Write-Log "Bannerlord is running. Close the game and run this again to install $tag." -Warn
            return
        }
        Update-ModuleFolder $newModule $Modules
        Write-Log "Installed BannerSnort $tag."
    } finally {
        Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
    }
}

function Update-BannerSnort([string]$Game) {
    $modules = Join-Path $Game 'Modules'
    $current = Get-ModuleVersion (Join-Path $modules $ModuleName)
    if ($current) { Write-Log "Installed: BannerSnort $current" } else { Write-Log 'BannerSnort is not installed yet.' }

    try {
        $release = Get-LatestRelease
    } catch {
        Write-Log "Could not reach GitHub ($($_.Exception.Message)). Continuing without update." -Warn
        return
    }
    if (-not $release) {
        Write-Log 'No BannerSnort release found on GitHub. Continuing without update.' -Warn
        return
    }
    if ($current -and $current -eq $release.Tag) {
        Write-Log "BannerSnort is up to date ($current)."
        return
    }
    if (Test-GameRunning) {
        Write-Log "Bannerlord is running. Close the game and run this again to install $($release.Tag)." -Warn
        return
    }
    Write-Log "Updating BannerSnort to $($release.Tag) ..."
    Install-Release $release $modules
}

# Kopieert dit script naar %LOCALAPPDATA%\BannerSnort en zet de snelkoppeling op het bureaublad.
function Install-Updater([string]$Game) {
    if (-not $PSCommandPath) { throw 'Run this script from a file (powershell -File ...) to install it.' }
    if (-not (Test-Path -LiteralPath $HomeDir)) { New-Item -ItemType Directory -Path $HomeDir -Force | Out-Null }

    $installed = Join-Path $HomeDir 'BannerSnort-update.ps1'
    if ([IO.Path]::GetFullPath($PSCommandPath) -ne [IO.Path]::GetFullPath($installed)) {
        Copy-Item -LiteralPath $PSCommandPath -Destination $installed -Force
    }

    $shortcutArgs = '-NoProfile -ExecutionPolicy Bypass -File "' + $installed + '" -Launch'
    if ($GameDir) { $shortcutArgs += ' -GameDir "' + $Game + '"' }

    $desktop = [Environment]::GetFolderPath('Desktop')
    $shortcutPath = Join-Path $desktop 'Bannerlord + BannerSnort.lnk'
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($shortcutPath)
    $shortcut.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $shortcut.Arguments = $shortcutArgs
    $shortcut.WorkingDirectory = $HomeDir
    $shortcut.Description = 'Update BannerSnort, then start Bannerlord'
    $exe = Join-Path $Game 'bin\Win64_Shipping_Client\Bannerlord.exe'
    if (Test-Path -LiteralPath $exe) { $shortcut.IconLocation = "$exe,0" }
    $shortcut.Save()
    Write-Log "Shortcut created: $shortcutPath"
}

# --- Start -----------------------------------------------------------------------------------

$game = $null
try {
    $game = Find-GameDir
    if (-not $game) {
        Write-Log 'Bannerlord was not found. Run again with -GameDir "<path to Mount & Blade II Bannerlord>".' -Warn
    } else {
        Write-Log "Bannerlord: $game"
        if ($Install) { Install-Updater $game }
        Update-BannerSnort $game
    }
} catch {
    Write-Log "Update failed: $($_.Exception.Message)" -Warn
}

# Het spel start altijd, ook als de update mislukte.
if ($Launch) {
    if ($script:Warned) { Start-Sleep -Seconds 5 }
    Write-Log 'Starting Bannerlord through Steam ...'
    try { Start-Process "steam://rungameid/$SteamAppId" } catch {
        Write-Log "Could not start Steam: $($_.Exception.Message)" -Warn
    }
}

if ($script:Warned) { exit 1 }
exit 0
