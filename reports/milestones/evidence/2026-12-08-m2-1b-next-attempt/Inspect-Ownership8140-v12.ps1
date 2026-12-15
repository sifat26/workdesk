$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$native8140=@'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class WorkDeskOwnership8140V12 {
 [StructLayout(LayoutKind.Sequential)] struct FT {public uint Low,High;public ulong Value {get{return ((ulong)High<<32)|Low;}}}
 [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr OpenProcess(uint access,bool inherit,uint pid);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool GetProcessTimes(IntPtr handle,out FT creation,out FT exit,out FT kernel,out FT user);
 [DllImport("kernel32.dll",SetLastError=true)] static extern uint WaitForSingleObject(IntPtr handle,uint milliseconds);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
 public static object Observe(uint pid,uint access) {
  var r=new Dictionary<string,object>{{"pid",pid},{"access",access},{"utc",DateTime.UtcNow.ToString("o")}};
  IntPtr handle=OpenProcess(access,false,pid);int error=handle==IntPtr.Zero?Marshal.GetLastWin32Error():0;
  r["openError"]=error;r["opened"]=handle!=IntPtr.Zero;
  if(handle==IntPtr.Zero)return r;
  try {
   FT creation,exit,kernel,user;bool ok=GetProcessTimes(handle,out creation,out exit,out kernel,out user);
   r["timesError"]=ok?0:Marshal.GetLastWin32Error();
   if(ok){r["creation"]=creation.Value.ToString();r["exit"]=exit.Value.ToString();}
   if((access&0x100000)!=0){uint wait=WaitForSingleObject(handle,0);r["wait"]=wait;r["waitError"]=wait==0xffffffff?Marshal.GetLastWin32Error():0;}
  } finally {bool closed=CloseHandle(handle);r["handleClosed"]=closed;r["closeError"]=closed?0:Marshal.GetLastWin32Error();}
  return r;
 }
}
'@
Add-Type -TypeDefinition $native8140
$clock8140=[Diagnostics.Stopwatch]::StartNew();$rounds8140=@()
foreach($round8140 in 1..2) {
 if($clock8140.ElapsedMilliseconds -ge 10000){throw 'Read-only investigation deadline exceeded'}
 $before8140=@(Get-CimInstance Win32_Process -Filter 'ProcessId = 8140' -Property ProcessId,CreationDate -OperationTimeoutSec 3 -ErrorAction Stop|Select-Object ProcessId,CreationDate)
 $calls8140=@([WorkDeskOwnership8140V12]::Observe(8140,0x101000),[WorkDeskOwnership8140V12]::Observe(8140,0x1000),[WorkDeskOwnership8140V12]::Observe(8140,0x100000))
 $after8140=@(Get-CimInstance Win32_Process -Filter 'ProcessId = 8140' -Property ProcessId,CreationDate -OperationTimeoutSec 3 -ErrorAction Stop|Select-Object ProcessId,CreationDate)
 $rounds8140+=,[pscustomobject]@{round=$round8140;cimBefore=$before8140;native=$calls8140;cimAfter=$after8140}
}
$caller8140=[Security.Principal.WindowsIdentity]::GetCurrent()
$self8140=[WorkDeskOwnership8140V12]::Observe([uint32]$PID,0x1000)
if(-not $self8140.opened -or $self8140.timesError -ne 0 -or -not $self8140.handleClosed){throw 'Same execution context cannot perform query-only self-control'}
[pscustomobject]@{savedPid=8140;savedCreation='134411402049043360';caller=$caller8140.Name;administrator=([Security.Principal.WindowsPrincipal]$caller8140).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator);executionPolicies=@(Get-ExecutionPolicy -List|Select-Object Scope,ExecutionPolicy);privileges=(@(whoami /priv) -join "`n");observations=$rounds8140;queryOnlySelfControl=$self8140;signals=0;historicalExit='NOT PROVEN';pid15348Cause='UNRESOLVED';browserStarted=$false}|ConvertTo-Json -Depth 8 -Compress
