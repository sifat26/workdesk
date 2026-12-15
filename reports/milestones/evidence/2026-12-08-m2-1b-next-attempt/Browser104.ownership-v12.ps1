param([ValidateSet('Verify','Run')][string]$Mode='Verify',
      [string]$CommandId='browser104-v11-review',
      [switch]$LoadOnly)
$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$ownershipHome8140=Split-Path -Parent $MyInvocation.MyCommand.Path

function Update-OwnershipFailure8140 {
 param([string]$Source)
 $old8140="if(`$found.Count -ne 1 -or -not `$found[0].CreationDate){throw 'Creation-only CIM did not provide exactly one current identity'}"
 $new8140="if(`$found.Count -ne 1 -or -not `$found[0].CreationDate){`$r['ownershipBlocker']=[pscustomobject]@{pid=`$p.Pid;savedCreation=`$identity.creation;requestedAccess='0x00101000';nativeApi='OpenProcess';nativeError=`$p.NativeError;freshCimCount=`$found.Count;reason='no exact current creation identity after native denial; historical exit NOT PROVEN'};throw ('Fresh PID/creation identity unavailable after native denial: '+`$p.Pid)}"
 if($Source.Split([string[]]@($old8140),[StringSplitOptions]::None).Count -ne 2){throw 'Fresh identity failure boundary changed'}
 return $Source.Replace($old8140,$new8140)
}

function Get-OwnershipPreflight8140 {
 param([string]$HomeDirectory)
 $text8140=[IO.File]::ReadAllText((Join-Path $HomeDirectory 'Preflight-Browser104-v11.ps1'))
 # Remove ONLY the two v11 transforms that substituted a cached all-process
 # snapshot for the retained verifier's fresh per-denial PID/creation query.
 $lines8140=@($text8140 -split "`r?`n")
 $cached8140=@($lines8140|Where-Object {$_ -like '$source=$source.Replace*' -and ($_ -match 'processSnapshot')})
 if($cached8140.Count -ne 2){throw 'Ownership snapshot transform changed'}
 $text8140=(@($lines8140|Where-Object {$_ -notin $cached8140}) -join "`n")
 $initial8140='$here=Split-Path -Parent $MyInvocation.MyCommand.Path'
 if(@($lines8140|Where-Object {$_ -ceq $initial8140}).Count -ne 1){throw 'Ownership path boundary changed'}
 $start8140=$text8140.IndexOf($initial8140)
 $text8140=$text8140.Remove($start8140,$initial8140.Length).Insert($start8140,('$here='''+$HomeDirectory.Replace("'","''")+''''))
 # Keep a precise public blocker in the returned preflight, including empty or
 # duplicate fresh results. Never interpret denial/empty CIM as process exit.
 $needle8140='$source=$source.Insert($position,$extend+"`n")'
 $diagnostic8140='$source=Update-OwnershipFailure8140 $source'
 if($text8140.Split([string[]]@($needle8140),[StringSplitOptions]::None).Count -ne 2){throw 'Ownership source boundary changed'}
 $text8140=$text8140.Replace($needle8140,$diagnostic8140+"`n"+$needle8140)
 return $text8140
}

function Invoke-OwnershipPreflight8140 {
 param([string]$HomeDirectory,[switch]$Native)
 & ([scriptblock]::Create((Get-OwnershipPreflight8140 $HomeDirectory))) -Native:$Native
}

if(-not $LoadOnly) {
 $lease8140=[IO.File]::Open($MyInvocation.MyCommand.Path,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
 try {
  # The unchanged runner validates its complete retained v11 attestation and
  # integration. This adapter substitutes only the two preflight invocations.
  $candidate8140=[IO.File]::ReadAllText((Join-Path $ownershipHome8140 'Browser104-v11.ps1'))
  $initial8140='$brokerHome=Split-Path -Parent $MyInvocation.MyCommand.Path'
  $candidate8140=$candidate8140.Replace($initial8140,('$brokerHome='''+$ownershipHome8140.Replace("'","''")+''''))
  $invoke8140="& (Join-Path `$brokerHome 'Preflight-Browser104-v11.ps1')"
  if($candidate8140.Split([string[]]@($invoke8140),[StringSplitOptions]::None).Count -ne 3){throw 'Connected runner preflight selection changed'}
  $candidate8140=$candidate8140.Replace($invoke8140,'Invoke-OwnershipPreflight8140 -HomeDirectory $brokerHome')
  # Let the retained runner return its full result before propagating exit 1;
  # an exit inside the nested block would discard buffered JSON diagnostics.
  $exit8140="if(`$result.outcome -ceq 'BLOCKED'){exit 1}"
  if($candidate8140.Split([string[]]@($exit8140),[StringSplitOptions]::None).Count -ne 2){throw 'Connected runner exit boundary changed'}
  $candidate8140=$candidate8140.Replace($exit8140,'')
  $returned8140=& ([scriptblock]::Create($candidate8140)) -Mode $Mode -CommandId $CommandId
  $returned8140|ConvertTo-Json -Depth 10 -Compress
  if($returned8140.outcome -ceq 'BLOCKED'){exit 1}
 } finally {$lease8140.Dispose()}
}
