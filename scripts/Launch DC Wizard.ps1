param(
  [string]$CentralRoot = '\\omesrv3\ASMECServiceCenter\BIMdev\DC Wizard',
  [string]$CacheRoot = (Join-Path $env:LOCALAPPDATA 'HDR\DC Wizard'),
  [switch]$GuideOnly
)
$ErrorActionPreference = 'Stop'
$manifestName = 'DC_Wizard.release.json'
function Read-Release($path) {
  $m = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
  if ($m.schema -ne 1 -or $m.version -notmatch '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$') {throw 'Invalid release record'}
  [void][version]$m.version
  foreach($item in @(@{Spec=$m.html;Name='DC_Wizard.html'},@{Spec=$m.guide;Name='DC Wizard - Illustrated workflow guide.pdf'})){
    if($item.Spec.path -cne ('Releases/'+$m.version+'/'+$item.Name) -or $item.Spec.sha256 -notmatch '^[a-f0-9]{64}$'){throw 'Invalid release artifact'}
  }
  return $m
}
function Test-Hash($path,$hash) {
  return ((Test-Path -LiteralPath $path -PathType Leaf) -and ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ieq $hash))
}
function Swap-File($source,$dest){
  if(Test-Path -LiteralPath $dest){[IO.File]::Replace($source,$dest,$null)}else{[IO.File]::Move($source,$dest)}
}
function Stage-Artifact($spec,$dest){
  $tmp=$dest+'.tmp-'+[guid]::NewGuid().ToString('N')
  try{
    Copy-Item -LiteralPath (Join-Path $CentralRoot $spec.path) -Destination $tmp
    if(!(Test-Hash $tmp $spec.sha256)){throw 'Release checksum verification failed'}
    return $tmp
  }catch{Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue;throw}
}
if($GuideOnly){
  $release=Read-Release (Join-Path $CentralRoot $manifestName)
  $latestGuide=Join-Path $CentralRoot $release.guide.path
  if(!(Test-Hash $latestGuide $release.guide.sha256)){throw 'Latest guide failed checksum verification.'}
  Start-Process -FilePath $latestGuide
  exit
}
[void](New-Item -ItemType Directory -Path $CacheRoot -Force)
# Serialize launcher updates per Windows user. No central writes are performed.
$mutex=New-Object System.Threading.Mutex($false,'Local\HDR_DCWizardLauncher')
$locked=$false
try{
  try{$locked=$mutex.WaitOne(15000)}catch [System.Threading.AbandonedMutexException]{$locked=$true}
  if(!$locked){throw 'Another DC Wizard launcher is running. Please try again.'}
  $html=Join-Path $CacheRoot 'DC_Wizard.html'
  $guide=Join-Path $CacheRoot 'DC Wizard - Illustrated workflow guide.pdf'
  $localManifest=Join-Path $CacheRoot $manifestName
  $local=$null;$remote=$null;$state='offline';$latest=''
  try{
    $candidate=Read-Release $localManifest
    if(!(Test-Hash $html $candidate.html.sha256) -and (Test-Hash ($html+'.previous') $candidate.html.sha256)){
      # The previous update may have been interrupted between HTML and manifest swaps.
      $recovery=$html+'.recover-'+[guid]::NewGuid().ToString('N')
      Copy-Item -LiteralPath ($html+'.previous') -Destination $recovery
      Swap-File $recovery $html
    }
    if(Test-Hash $html $candidate.html.sha256){
      $local=$candidate
      if(!(Test-Hash $guide $candidate.guide.sha256) -and (Test-Hash ($guide+'.previous') $candidate.guide.sha256)){
        $recoveryGuide=$guide+'.recover-'+[guid]::NewGuid().ToString('N')
        Copy-Item -LiteralPath ($guide+'.previous') -Destination $recoveryGuide
        Swap-File $recoveryGuide $guide
      }
    }
  }catch{}
  try{$remote=Read-Release (Join-Path $CentralRoot $manifestName);$latest=$remote.version;$state='current'}catch{Write-Host 'Central release unavailable; checking verified local copy.'}
  if($remote){
    if($local -and [version]$remote.version -lt [version]$local.version){$state='offline';$remote=$null}
    elseif($local -and $remote.version -eq $local.version -and $remote.html.sha256 -cne $local.html.sha256){$state='offline';$remote=$null}
  }
  if($remote -and (!$local -or $local.version -ne $remote.version)){
    $install=$true
    if($local){
      Write-Host ('Update available: '+$local.version+' -> '+$remote.version)
      $answer=Read-Host 'Save your review and close DC Wizard tabs before updating. Update now? [y/N]'
      $install=$answer -match '^(y|yes)$'
    }
    if($install){
      $stageHtml=$null;$stageGuide=$null;$stageManifest=$null
      try{
        $stageHtml=Stage-Artifact $remote.html $html
        $stageGuide=Stage-Artifact $remote.guide $guide
        $stageManifest=$localManifest+'.tmp-'+[guid]::NewGuid().ToString('N')
        $remote | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $stageManifest -Encoding UTF8
        # Retain a verified rollback while swapping the stable URL used by local reviews.
        if($local){
          Copy-Item -LiteralPath $html -Destination ($html+'.previous') -Force
          if(Test-Hash $guide $local.guide.sha256){Copy-Item -LiteralPath $guide -Destination ($guide+'.previous') -Force}
        }
        try{
          Swap-File $stageHtml $html
          Swap-File $stageGuide $guide
          Swap-File $stageManifest $localManifest
          $local=$remote
        }catch{
          if($local -and (Test-Hash ($html+'.previous') $local.html.sha256)){Copy-Item -LiteralPath ($html+'.previous') -Destination $html -Force}
          if($local -and !(Test-Hash $guide $local.guide.sha256)){
            if(Test-Hash ($guide+'.previous') $local.guide.sha256){Copy-Item -LiteralPath ($guide+'.previous') -Destination $guide -Force}
            else{Remove-Item -LiteralPath $guide -Force -ErrorAction SilentlyContinue}
          }
          throw
        }
      }catch{
        Write-Warning ('Update not installed: '+$_.Exception.Message);$state='offline'
      }finally{
        foreach($temp in @($stageHtml,$stageGuide,$stageManifest)){if($temp){Remove-Item -LiteralPath $temp -Force -ErrorAction SilentlyContinue}}
      }
    }else{$state='update'}
  }
  if($remote -and $local -and $remote.version -eq $local.version -and !(Test-Hash $guide $remote.guide.sha256)){
    try{$stageGuide=Stage-Artifact $remote.guide $guide;Swap-File $stageGuide $guide}catch{Write-Warning 'The local guide could not be refreshed.'}
  }
  if(!$local -or !(Test-Hash $html $local.html.sha256)){throw 'No verified local version available. Connect to the HDR network and launch again.'}
  if(!(Test-Hash $guide $local.guide.sha256)){Write-Warning 'The guide corresponding to this verified build is unavailable locally.';Remove-Item -LiteralPath $guide -Force -ErrorAction SilentlyContinue}
  # Install a per-user shortcut that can also run when the server is unavailable.
  $localLauncher=Join-Path $CacheRoot 'Launch DC Wizard.ps1'
  try{
    if($PSCommandPath -ne $localLauncher){Copy-Item -LiteralPath $PSCommandPath -Destination $localLauncher -Force}
    $desktop=[Environment]::GetFolderPath('DesktopDirectory')
    $shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desktop 'DC Wizard.lnk'))
    $shortcut.TargetPath=Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $shortcut.Arguments='-NoProfile -File "'+$localLauncher+'" -CentralRoot "'+$CentralRoot+'"'
    $shortcut.WorkingDirectory=$CacheRoot
    $shortcut.Save()
  }catch{Write-Warning 'Could not create desktop shortcut; use the central launcher when online.'}
  $checked=[DateTime]::UtcNow.ToString('o')
  $query='#dcw-launch='+[uri]::EscapeDataString(($local.version+'|'+$state+'|'+$latest+'|'+$checked))
  $url=([uri]$html).AbsoluteUri+$query
  Start-Process 'msedge.exe' -ArgumentList ('"'+$url+'"')
}finally{if($locked){$mutex.ReleaseMutex()};$mutex.Dispose()}
