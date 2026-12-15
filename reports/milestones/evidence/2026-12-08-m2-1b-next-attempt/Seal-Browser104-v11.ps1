$ErrorActionPreference='Stop';Set-StrictMode -Version 2.0
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'Runtime104-v10.ps1')
$names=@('Browser104-v11.ps1','BrowserIdentity104-v11.mjs','Host.browser104-v11.mjs','ControllerBootstrap104-v11.txt','Deadline104-v11.ps1','Preflight-Browser104-v11.ps1','browser104-v11-selection.json',
 'Runtime104-v10.ps1','OutputBroker-integrated-v6.cs','RawAccounting-v5.cs','NativeBindings-v5.cs','CapturePipe-v5.cs','ControlRouting-v8.ps1','WriterRuntime-v6.ps1','WriterBindings-v5.ps1','full-output-envelope-v1.json',
 'Host.control-v9.mjs','ControlTransport-v9.mjs','BrowserControl-v8.mjs','controller-ordinary-budget-v6.js','Browser.integrated-v6.ps1','SupervisorCleanup.budget-v5.ps1')
foreach($name in @('Job.error5-diagnostic-v1.cs','Operator.cs','SocketOwnership.cs','ReadOnlyProcess.cs','NoFollow.cs','Verify-Workspace.candidate-v3.ps1','WorkspaceManifest.json','asset-manifest.fixed-v1.json')){$names+=,('runner-0af24d4f-aa30-4657-bfc1-134a9784efbf\'+$name)}
$names+=,'Deadline.integrated-v5.cs'
$files=@($names|ForEach-Object {[ordered]@{name=$_;bytes=(Get-Item (Join-Path $here $_)).Length;sha256=(Get-FileHash (Join-Path $here $_)).Hash.ToLowerInvariant()}})
$policy=New-Object 'Collections.Generic.Dictionary[string,long]';$policy.Add('browser104-v11-sources.json',16384);$policy.Add('browser104-v11-seal-stop.json',1024)
$broker=[WorkDeskBrokerV5]::new($here,$policy,17408L,'browser104-v11-seal-stop.json',[string[]]@(),[WorkDeskRawV5]::Reader(),[Func[string]]{return 'NO RUNTIME STARTED'})
try{$broker.RequireFullReservation();$broker.WriteUtf8('browser104-v11-sources.json',([ordered]@{runId='0af24d4f-aa30-4657-bfc1-134a9784efbf';files=$files}|ConvertTo-Json -Depth 6 -Compress))}finally{$broker.Dispose()}
[pscustomobject]@{attestedSources=$files.Count;browserStarted=$false}|ConvertTo-Json -Compress
