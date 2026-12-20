# BoostHub: finds RL Career Hub for installer\run.cmd. Asks nothing. Prints:
#   LANG=de|en      the Windows display language (German Windows: de, every other: en)
#   HUB=<folder>    a folder with "RL Career Hub.exe" and resources\app.asar (left out when there is none)
#   ADMIN=fixed     the hub was set to "Run as administrator" for this user: that flag is taken off (the one change
#                   this file makes: an elevated start loses ELECTRON_RUN_AS_NODE, so the plain game opened instead
#                   of the installer, and nothing said why)
#   ADMIN=all       the hub is set to "Run as administrator" for all users: only an admin can take it off
#   OK=1            PowerShell ran to the end
# run.cmd needs the hub only for its runtime (it runs installer\install.js as Node); install.js then picks the
# hub to copy by itself, from the same places (installer\lib.js hubCandidates), best first:
#   --hub of the command line, the uninstall entries, install.json of an earlier install, the usual folders,
#   "Program Files", "Games" and "Spiele" on every fixed drive, a running hub, RLC Hub Addon Manager's copy.
# run.cmd loads this file with [ScriptBlock]::Create, so the execution policy and the "downloaded from the
# internet" mark of a ZIP do not stop it. Keep it ASCII only.

$ErrorActionPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }
$exeName = 'RL Career Hub.exe'

$lang = 'en'
try { if ((Get-UICulture).TwoLetterISOLanguageName -eq 'de') { $lang = 'de' } } catch { }
[Console]::Out.WriteLine("LANG=$lang")

# the command line of Install.bat (only --hub and --root matter here)
$cmdLine = [string]$env:BH_ARGS
function Get-Arg([string]$name) {
  $m = [regex]::Match($cmdLine, '--' + $name + '\s+(?:"([^"]*)"|(\S+))')
  if (-not $m.Success) { return $null }
  if ($m.Groups[1].Success) { return $m.Groups[1].Value }
  return $m.Groups[2].Value
}

$candidates = New-Object System.Collections.Generic.List[string]
# a folder, or the folder of a program ("...\RL Career Hub.exe,0", "\"...\Uninstall RL Career Hub.exe\" /currentuser")
function Add-Dir([string]$text) {
  if (-not $text) { return }
  $d = $text.Trim()
  if ($d.StartsWith('"')) {
    $end = $d.IndexOf('"', 1)
    if ($end -gt 0) { $d = $d.Substring(1, $end - 1) } else { $d = $d.Substring(1) }
  }
  $d = $d -replace ',\s*-?\d+\s*$', ''
  $m = [regex]::Match($d, '\.exe(?=$|[\s,"])', 'IgnoreCase')
  if ($m.Success) {
    try { $d = [IO.Path]::GetDirectoryName($d.Substring(0, $m.Index + 4)) } catch { return }
  }
  if (-not $d) { return }
  $d = $d.TrimEnd([char[]]@('\', '/'))
  if ($d -match '^[A-Za-z]:$') { $d = $d + '\' }
  if ($d) { $candidates.Add($d) }
}

# plain .NET calls: no PowerShell drive lookups, so a folder on a missing drive is just "not there"
function Join-Dir([string]$a, [string]$b) {
  try { return [IO.Path]::Combine($a, $b) } catch { return $null }
}

function Test-Hub([string]$dir) {
  try {
    if (-not $dir) { return $false }
    if (-not [IO.File]::Exists([IO.Path]::Combine($dir, $exeName))) { return $false }
    if (-not [IO.File]::Exists([IO.Path]::Combine($dir, 'resources\app.asar'))) { return $false }
    # BoostHub's own copy of the game (<install>\game next to install.json) is rewritten by the installer
    $parent = [IO.Path]::GetDirectoryName($dir)
    if ([IO.Path]::GetFileName($dir) -eq 'game' -and $parent -and [IO.File]::Exists([IO.Path]::Combine($parent, 'install.json'))) { return $false }
    return $true
  } catch { return $false }
}

Add-Dir (Get-Arg 'hub')

try {
foreach ($key in @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*')) {
  foreach ($entry in @(Get-ItemProperty -Path $key)) {
    if ([string]$entry.DisplayName -like '*RL Career Hub*') {
      Add-Dir ([string]$entry.InstallLocation)
      Add-Dir ([string]$entry.DisplayIcon)
      Add-Dir ([string]$entry.UninstallString)
    }
  }
}
} catch { }

$docs = [Environment]::GetFolderPath('MyDocuments')
# an earlier install: the given folder, else Documents\RL Career Core or %LOCALAPPDATA%\RLC BoostHub (Documents in OneDrive)
$roots = @()
$given = Get-Arg 'root'
if ($given) { $roots += $given } else {
  if ($docs) { $roots += (Join-Dir $docs 'RL Career Core') }
  if ($env:LOCALAPPDATA) { $roots += (Join-Dir $env:LOCALAPPDATA 'RLC BoostHub') }
}
foreach ($root in $roots) {
  if (-not $root) { continue }
  try {
    $info = [IO.File]::ReadAllText([IO.Path]::Combine($root, 'install.json')) | ConvertFrom-Json
    Add-Dir ([string]$info.hubDir)
  } catch { }
}

if ($env:LOCALAPPDATA) {
  Add-Dir (Join-Dir $env:LOCALAPPDATA 'Programs\RL Career Hub')
  Add-Dir (Join-Dir $env:LOCALAPPDATA 'Programs\rl-career-hub')
}
foreach ($pf in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:ProgramW6432)) {
  if ($pf) { Add-Dir (Join-Dir $pf 'RL Career Hub') }
}
try {
  foreach ($drive in @([IO.DriveInfo]::GetDrives())) {
    if ([string]$drive.DriveType -ne 'Fixed' -or -not $drive.IsReady) { continue }
    foreach ($sub in @('Program Files\RL Career Hub', 'Program Files (x86)\RL Career Hub', 'RL Career Hub', 'Games\RL Career Hub', 'Spiele\RL Career Hub')) {
      Add-Dir (Join-Dir $drive.RootDirectory.FullName $sub)
    }
  }
} catch { }
try {
  foreach ($proc in @(Get-Process -Name 'RL Career Hub')) {
    if ($proc.Path) { Add-Dir ([string]$proc.Path) }
  }
} catch { }
if ($docs) { Add-Dir (Join-Dir $docs 'RLC Hub Addon Manager\RL Career Hub') }

$hub = $null
foreach ($c in $candidates) {
  if (Test-Hub $c) { $hub = $c; break }
}

if ($hub) {
  $out = $hub
  # a folder name cmd.exe might not read back: its short 8.3 name, when Windows has one (only the runtime is
  # started from it; install.js finds the real folder name by itself)
  if ($hub -match '[^\x20-\x7E]') {
    try {
      $short = (New-Object -ComObject Scripting.FileSystemObject).GetFolder($hub).ShortPath
      if ($short -and $short -notmatch '[^\x20-\x7E]') { $out = $short }
    } catch { }
  }
  [Console]::Out.WriteLine("HUB=$out")

  # "Run as administrator" on the hub (Compatibility tab): the current user's flag is taken off, other flags stay
  $hubExe = [IO.Path]::Combine($hub, $exeName)
  $same = { param($a) try { [IO.Path]::GetFullPath($a).ToLowerInvariant() -eq [IO.Path]::GetFullPath($hubExe).ToLowerInvariant() } catch { $false } }
  $layers = if ($env:BH_LAYERS) { [string]$env:BH_LAYERS } else { 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers' }
  try {
    $props = Get-ItemProperty -LiteralPath $layers
    if ($props) {
      foreach ($p in @($props.PSObject.Properties)) {
        if (-not (& $same $p.Name)) { continue }
        $tokens = @(([string]$p.Value) -split '\s+' | Where-Object { $_ })
        if (-not ($tokens -contains 'RUNASADMIN')) { continue }
        $rest = @($tokens | Where-Object { $_ -ne 'RUNASADMIN' })
        if ($rest.Count -eq 0 -or ($rest.Count -eq 1 -and $rest[0] -eq '~')) { Remove-ItemProperty -LiteralPath $layers -Name $p.Name -ErrorAction Stop }
        else { Set-ItemProperty -LiteralPath $layers -Name $p.Name -Value ($rest -join ' ') -ErrorAction Stop }
        [Console]::Out.WriteLine('ADMIN=fixed')
      }
    }
  } catch { }
  if (-not $env:BH_LAYERS) {
    try {
      $all = Get-ItemProperty -LiteralPath 'HKLM:\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers'
      if ($all) {
        foreach ($p in @($all.PSObject.Properties)) {
          if ((& $same $p.Name) -and ((([string]$p.Value) -split '\s+') -contains 'RUNASADMIN')) { [Console]::Out.WriteLine('ADMIN=all') }
        }
      }
    } catch { }
  }
}
[Console]::Out.WriteLine('OK=1')
