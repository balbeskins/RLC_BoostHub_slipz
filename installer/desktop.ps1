# BoostHub: keeps the desktop right, so a click on it opens BoostHub and not the plain game. Run by the installer
# (install.js, after the shortcuts) and at every BoostHub start (the setup plugin), so installs made before this
# file get it with the next BoostHub update, without installing again. Reads its input from the environment:
#   BH_ROOT     the install folder (with install.json, game\, core\)
#   BH_HUBDIR   the RL Career Hub folder BoostHub was installed from (install.json hubDir)
#   BH_MODE     "on": the normal "RL Career Hub" desktop shortcut starts BoostHub; "off": it starts the plain game
#               again (only a shortcut we changed); anything else: that shortcut is left alone
# It changes:
#   - BoostHub's own shortcuts (RLC BoostHub.lnk on the desktop and in the install folder): BoostHub's icon
#   - desktop shortcuts whose target is BH_HUBDIR\RL Career Hub.exe: they start BoostHub (marked by their
#     description, so "off" puts back only those). Another mod's copy of the game is never touched.
#   - "Run as administrator" (the current user's compatibility flag) on BoostHub's copy of the game: an elevated
#     game cannot start the installer for an RL Career Hub update
# Prints CHANGED=<what> for each change and OK=1 at the end. Keep it ASCII only.
# The tests give their own desktop folder (BH_DESKTOP) and registry key (BH_LAYERS), never the real ones.

$ErrorActionPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false } catch { }

$root = [string]$env:BH_ROOT
$hubDir = [string]$env:BH_HUBDIR
$mode = [string]$env:BH_MODE
$MARK = 'RLC BoostHub (was RL Career Hub)'

function Full([string]$p) {
  if (-not $p) { return '' }
  try { return [IO.Path]::GetFullPath($p).TrimEnd('\').ToLowerInvariant() } catch { return $p.ToLowerInvariant() }
}
function Same([string]$a, [string]$b) { return ($a -and $b -and ((Full $a) -eq (Full $b))) }
function Say([string]$what) { [Console]::Out.WriteLine("CHANGED=$what") }

if (-not $root -or -not [IO.File]::Exists([IO.Path]::Combine($root, 'install.json'))) {
  [Console]::Out.WriteLine('OK=1')
  return
}

$gameDir = [IO.Path]::Combine($root, 'game')
$exe = [IO.Path]::Combine($gameDir, 'RL Career Hub.exe')
$data = [IO.Path]::Combine($root, 'data')
$ico = [IO.Path]::Combine($root, 'core\assets\boosthub.ico')
$icon = if ([IO.File]::Exists($ico)) { "$ico,0" } else { "$exe,0" }
$launchArgs = "--user-data-dir=`"$data`""
$desktop = if ($env:BH_DESKTOP) { [string]$env:BH_DESKTOP } else { [Environment]::GetFolderPath('Desktop') }
$sh = $null
try { $sh = New-Object -ComObject WScript.Shell } catch { }

if ($sh -and [IO.File]::Exists($exe)) {
  # our own shortcuts: our icon
  foreach ($lnk in @([IO.Path]::Combine($desktop, 'RLC BoostHub.lnk'), [IO.Path]::Combine($root, 'RLC BoostHub.lnk'))) {
    if (-not [IO.File]::Exists($lnk)) { continue }
    try {
      $s = $sh.CreateShortcut($lnk)
      if ((Same $s.TargetPath $exe) -and ($s.IconLocation -ne $icon)) {
        $s.IconLocation = $icon
        $s.Save()
        Say "icon:$([IO.Path]::GetFileName($lnk))"
      }
    } catch { }
  }

  # the normal game's shortcuts on the desktop
  $hubExe = if ($hubDir) { [IO.Path]::Combine($hubDir, 'RL Career Hub.exe') } else { '' }
  if ($desktop -and $hubExe -and -not (Same $hubExe $exe) -and ($mode -eq 'on' -or $mode -eq 'off')) {
    foreach ($f in @(Get-ChildItem -LiteralPath $desktop -Filter '*.lnk')) {
      if ($f.Name -eq 'RLC BoostHub.lnk') { continue }
      try {
        $s = $sh.CreateShortcut($f.FullName)
        if ($mode -eq 'on' -and (Same $s.TargetPath $hubExe)) {
          $s.TargetPath = $exe
          $s.Arguments = $launchArgs
          $s.WorkingDirectory = $gameDir
          $s.IconLocation = $icon
          $s.Description = $MARK
          $s.Save()
          Say "boosthub:$($f.Name)"
        } elseif ($mode -eq 'off' -and $s.Description -eq $MARK -and (Same $s.TargetPath $exe)) {
          $s.TargetPath = $hubExe
          $s.Arguments = ''
          $s.WorkingDirectory = $hubDir
          $s.IconLocation = "$hubExe,0"
          $s.Description = 'RL Career Hub'
          $s.Save()
          Say "plain:$($f.Name)"
        }
      } catch { }
    }
  }
}

# "Run as administrator" on our copy of the game (the current user's flag; one for all users needs an admin)
try {
  $key = if ($env:BH_LAYERS) { [string]$env:BH_LAYERS } else { 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers' }
  $props = Get-ItemProperty -LiteralPath $key
  if ($props) {
    foreach ($p in @($props.PSObject.Properties)) {
      if (-not (Same $p.Name $exe)) { continue }
      $tokens = @(([string]$p.Value) -split '\s+' | Where-Object { $_ })
      if (-not ($tokens -contains 'RUNASADMIN')) { continue }
      $rest = @($tokens | Where-Object { $_ -ne 'RUNASADMIN' })
      if ($rest.Count -eq 0 -or ($rest.Count -eq 1 -and $rest[0] -eq '~')) { Remove-ItemProperty -LiteralPath $key -Name $p.Name }
      else { Set-ItemProperty -LiteralPath $key -Name $p.Name -Value ($rest -join ' ') }
      Say 'runasadmin'
    }
  }
} catch { }

[Console]::Out.WriteLine('OK=1')
