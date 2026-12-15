using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
public sealed class WorkDeskDeadlineBridge : IDisposable
{
readonly string directory, runId, marker;
readonly HashSet<string> cases;
readonly Action terminateOwnedJob;
readonly Action<string,byte[]> evidenceWriter, resultWriter;
readonly MemoryStream evidenceBuffer=new MemoryStream();
string evidenceName; int evidenceIndex=-1; bool evidenceFinal; long evidenceDue;
readonly Stopwatch clock = Stopwatch.StartNew();
readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 2048, RecursionLimit = 4 };
readonly List<BridgeEvent> events = new List<BridgeEvent>();
readonly object sync = new object();
Thread thread;
volatile bool stop, settled;
string failure;
int sequence, activeSequence, acknowledged, completed;
long deadline, scopeDeadline;
string activeKind, activeCase, scope;
public sealed class BridgeEvent { public string Name, Kind, CaseId, Detail; public int Sequence; public long Milliseconds, Deadline; }
public string Failure { get { lock (sync) return failure; } }
public bool Settled { get { return settled; } }
public int Acknowledged { get { return acknowledged; } }
public int Completed { get { return completed; } }
public long ElapsedMilliseconds { get { return clock.ElapsedMilliseconds; } }
public BridgeEvent[] Events { get { lock (sync) return events.ToArray(); } }
public WorkDeskDeadlineBridge(string path, string identity, string expectedMarker, string[] allowedCases, WorkDeskRepairJob ownedJob, Action<string,byte[]> writeEvidence, Action<string,byte[]> writeResult)
{
if(writeEvidence == null) throw new ArgumentNullException("writeEvidence");
evidenceWriter=writeEvidence; if(writeResult==null) throw new ArgumentNullException("writeResult"); resultWriter=writeResult;
directory = Path.GetFullPath(path); runId = identity; marker = expectedMarker;
Guid parsedIdentity;
if (!Guid.TryParseExact(identity, "D", out parsedIdentity)) throw new ArgumentException("Invalid public run identity");
if (ownedJob == null || ownedJob.Closed || allowedCases == null || allowedCases.Length == 0 || allowedCases.Length > 128)
throw new ArgumentException("Missing bounded bridge controls");
cases = new HashSet<string>(StringComparer.Ordinal);
foreach (string value in allowedCases) {
if (String.IsNullOrEmpty(value) || value.Length > 80 || !System.Text.RegularExpressions.Regex.IsMatch(value, "^[a-z0-9-]+$") || !cases.Add(value))
throw new ArgumentException("Invalid finite bridge case allowlist");
}
terminateOwnedJob = ownedJob.Force;
VerifyDirectory(); VerifyFiles();
Record("validated-directory", "", "", 0, "exact-owned-public-marker;no-reparse", 0);
}
void Record(string name, string kind, string caseId, int seq, string detail, long due) {
lock (sync) {
if (events.Count >= 2048) throw new InvalidOperationException("Bridge evidence limit reached");
events.Add(new BridgeEvent { Name = name, Kind = kind, CaseId = caseId, Sequence = seq,
Detail = detail, Milliseconds = clock.ElapsedMilliseconds, Deadline = due });
}
}
void VerifyDirectory() {
DirectoryInfo current = new DirectoryInfo(directory);
if (!current.Exists) throw new IOException("Exact owned control directory absent");
while (current != null) {
if ((current.Attributes & FileAttributes.ReparsePoint) != 0) throw new IOException("Control directory reparse path refused");
current = current.Parent;
}
string actual = ReadBounded(Path.Combine(directory, "ownership.json"), false);
if (!String.Equals(actual, marker, StringComparison.Ordinal)) throw new IOException("Exact owned control marker mismatch");
}
void VerifyFiles() {
foreach (string path in Directory.EnumerateFileSystemEntries(directory)) {
string name = Path.GetFileName(path);
if (name != "ownership.json" && name != "request.json" && name != "armed.json" && name != "completed.json" && name != "transient-write-slot")
throw new IOException("Unexpected owned control entry");
FileAttributes attributes = File.GetAttributes(path);
if ((attributes & (FileAttributes.Directory | FileAttributes.ReparsePoint)) != 0)
throw new IOException("Control entry is not an ordinary file");
}
}
string ReadBounded(string path, bool optional) {
try {
using (FileStream input = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read)) {
if (input.Length > 2048) throw new IOException("Control record exceeds 2 KiB");
if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0) throw new IOException("Control record reparse refused");
byte[] bytes = new byte[2049]; int used = 0, count;
while ((count = input.Read(bytes, used, bytes.Length - used)) != 0) {
used += count; if (used > 2048) throw new IOException("Control record grew beyond 2 KiB");
}
return new UTF8Encoding(false, true).GetString(bytes, 0, used);
}
} catch (FileNotFoundException) { if (optional) return null; throw; }
catch (IOException error) {
int code = error.HResult & 0xffff;
if (optional && (code == 32 || code == 33)) return null;
throw;
}
}
Dictionary<string, object> ReadRecord(string name) {
string text = ReadBounded(Path.Combine(directory, name), true);
if (String.IsNullOrEmpty(text)) return null;
object value;
try { value = json.DeserializeObject(text); }
catch (ArgumentException) { return null; } // A writer may still be replacing its closed-file record.
Dictionary<string, object> result = value as Dictionary<string, object>;
if (result == null || result.Count != 6) throw new IOException("Invalid control record shape");
foreach (string key in new[] { "version", "runId", "sequence", "kind", "caseId", "status" })
if (!result.ContainsKey(key)) throw new IOException("Unknown or missing control field");
if (!(result["version"] is int) || (int)result["version"] != 1 || !(result["sequence"] is int) ||
!(result["runId"] is string) || (string)result["runId"] != runId || !(result["kind"] is string) ||
!(result["caseId"] is string) || !cases.Contains((string)result["caseId"]) || !(result["status"] is string))
throw new IOException("Invalid control field type or identity");
return result;
}
int Bound(string kind) {
switch (kind) {
case "operation": return 5000;
case "readiness": return 10000;
case "group-begin": case "group-end": case "fault-begin": case "fault-end": return 5000;
default: throw new IOException("Unknown deadline class");
}
}
void Publish(Dictionary<string, object> record, string status) {
var acknowledgment = new Dictionary<string, object>(record); acknowledgment["status"] = status;
byte[] bytes = new UTF8Encoding(false).GetBytes(json.Serialize(acknowledgment));
evidenceWriter("armed.json", bytes);
}
void CheckDeadline() {
long now = clock.ElapsedMilliseconds;
if (deadline != 0 && now >= deadline) throw new TimeoutException("Native " + activeKind + " deadline expired;sequence=" + activeSequence + ";case=" + activeCase);
if (scopeDeadline != 0 && now >= scopeDeadline) throw new TimeoutException("Native " + scope + " context deadline expired");
if (now >= 1800000) throw new TimeoutException("Native 30-minute bridge lifetime expired");
}
bool PollEvidence() {
string text=ReadBounded(Path.Combine(directory,"request.json"),true);
if(String.IsNullOrEmpty(text)) return false;
Dictionary<string,object> value;
try {value=json.DeserializeObject(text) as Dictionary<string,object>;} catch(ArgumentException) {return false;}
if(value==null || !value.ContainsKey("kind") || !Object.Equals(value["kind"],"evidence")) return false;
if(value.Count!=7 || !value.ContainsKey("version") || !Object.Equals(value["version"],5) ||
!value.ContainsKey("runId") || !Object.Equals(value["runId"],runId) || !value.ContainsKey("name") || !(value["name"] is string) ||
!value.ContainsKey("index") || !(value["index"] is int) || !value.ContainsKey("final") || !(value["final"] is bool) ||
!value.ContainsKey("payload") || !(value["payload"] is string)) throw new IOException("Invalid evidence frame");
string name=(string)value["name"];
if(name!="public-ordinary-budget-v5.json" && name!="public-mv3-normal-budget-v5.json" && name!="public-mv3-no-rng-budget-v5.json" && name!="public-mv3-no-wasm-budget-v5.json") throw new IOException("Evidence slot refused");
if(activeSequence!=0 || scope!=null || (evidenceName!=null && evidenceName!=name)) throw new IOException("Evidence transfer overlaps operation");
int index=(int)value["index"];
if(evidenceName!=null && !evidenceFinal && clock.ElapsedMilliseconds>=evidenceDue) throw new TimeoutException("Evidence chunk deadline");
if(index==evidenceIndex) return true;
if(!events.Exists(e => e.CaseId=="bridge-handshake" && e.Name=="completion-before-deadline")) throw new IOException("Evidence requires native handshake");
if(evidenceFinal || index!=evidenceIndex+1 || index>255) throw new IOException("Evidence sequence refused");
if(evidenceName==null) {evidenceName=name;evidenceDue=clock.ElapsedMilliseconds+5000;}
if(clock.ElapsedMilliseconds>=evidenceDue) throw new TimeoutException("Evidence transfer deadline");
byte[] bytes=Convert.FromBase64String((string)value["payload"]);
if(bytes.Length>1024 || evidenceBuffer.Length+bytes.Length>262144) throw new IOException("Evidence byte limit");
evidenceBuffer.Write(bytes,0,bytes.Length);evidenceIndex=index;evidenceDue=clock.ElapsedMilliseconds+5000;
if((bool)value["final"]) {resultWriter(name,evidenceBuffer.ToArray());evidenceFinal=true;}
var ack=new Dictionary<string,object>{{"version",5},{"runId",runId},{"name",name},{"index",index},{"status","accepted"}};
evidenceWriter("armed.json",new UTF8Encoding(false,true).GetBytes(json.Serialize(ack)));
return true;
}
void Poll() {
if(PollEvidence()) {CheckDeadline();return;}
CheckDeadline();
Dictionary<string, object> request = ReadRecord("request.json");
CheckDeadline();
if (request != null) {
int seq = (int)request["sequence"];
if (seq > sequence) {
if (activeSequence != 0 || seq != sequence + 1 || (string)request["status"] != "request")
throw new IOException("Out-of-order or concurrent control request");
VerifyDirectory(); VerifyFiles();
string kind = (string)request["kind"], caseId = (string)request["caseId"];
int bound = Bound(kind);
if ((kind == "group-begin" || kind == "fault-begin") && scope != null) throw new IOException("Concurrent context scopes refused");
if (kind == "group-end" && scope != "group" || kind == "fault-end" && scope != "fault") throw new IOException("Unmatched context end");
activeSequence = sequence = seq; activeKind = kind; activeCase = caseId;
deadline = checked(clock.ElapsedMilliseconds + bound);
if (kind == "group-begin" || kind == "fault-begin") {
scope = kind == "group-begin" ? "group" : "fault";
scopeDeadline = checked(clock.ElapsedMilliseconds + (scope == "group" ? 60000 : 15000));
}
Record("armed-before-ack", kind, caseId, seq, "native-monotonic-deadline", deadline);
Publish(request, "armed");
CheckDeadline(); acknowledged++;
Record("acknowledgment-closed", kind, caseId, seq, "dispatch-latency-consumes-same-deadline", deadline);
} else if (seq != sequence) throw new IOException("Stale request sequence refused");
}
Dictionary<string, object> result = ReadRecord("completed.json");
CheckDeadline();
if (result == null) return;
if((string)result["status"] == "fail") throw new IOException("Controller explicitly stopped the owned run");
int resultSequence = (int)result["sequence"];
if (resultSequence <= completed) return;
if (activeSequence == 0 || resultSequence != activeSequence || (string)result["kind"] != activeKind || (string)result["caseId"] != activeCase)
throw new IOException("Completion identity or sequence mismatch");
VerifyDirectory(); VerifyFiles(); CheckDeadline();
if ((string)result["status"] != "pass") throw new IOException("Controller reported a failed gate");
Record("completion-before-deadline", activeKind, activeCase, activeSequence, "closed-file-observed-before-native-deadline", deadline);
if (activeKind == "group-end" || activeKind == "fault-end") { scope = null; scopeDeadline = 0; }
completed = activeSequence; activeSequence = 0; deadline = 0; activeKind = activeCase = null;
Publish(result, "accepted");
}
public void PrearmFaultReadiness(string caseId) {
if (thread != null || sequence != 0 || scope != null || !cases.Contains(caseId))
throw new InvalidOperationException("Fault readiness must precede the owned target");
scope = "fault";
scopeDeadline = checked(clock.ElapsedMilliseconds + 15000);
Record("fault-scope-prearmed", "fault-begin", caseId, 0, "manual-load-consumes-same-fifteen-seconds", scopeDeadline);
PrearmReadiness(caseId);
}
public void PrearmReadiness(string caseId) {
if (thread != null || sequence != 0 || !cases.Contains(caseId)) throw new InvalidOperationException("Readiness must be prearmed before starting the owned target");
VerifyDirectory(); VerifyFiles();
activeSequence = sequence = 1; activeKind = "readiness"; activeCase = caseId;
deadline = checked(clock.ElapsedMilliseconds + 10000);
Record("armed-before-ack", activeKind, activeCase, activeSequence, "native-prearm-before-manual-load-or-child-start", deadline);
var request = new Dictionary<string, object> { {"version", 1}, {"runId", runId}, {"sequence", 1},
{"kind", "readiness"}, {"caseId", caseId}, {"status", "request"} };
Publish(request, "armed"); CheckDeadline(); acknowledged++;
Record("acknowledgment-closed", activeKind, activeCase, activeSequence, "manual-and-dispatch-latency-consume-same-ten-seconds", deadline);
}
public void Start() {
if (thread != null) throw new InvalidOperationException("Bridge already started");
thread = new Thread(delegate() {
try { while (!stop) { Poll(); Thread.Sleep(5); } }
catch (Exception primary) {
lock (sync) failure = primary.ToString();
try { terminateOwnedJob(); Record("owned-job-force", activeKind, activeCase, activeSequence, "independent-native-watchdog", deadline); }
catch (Exception secondary) { lock (sync) failure += "\nSecondary owned termination failure: " + secondary; }
} finally { settled = true; }
});
thread.IsBackground = true; thread.Name = "WorkDesk-owned-deadline-watchdog"; thread.Start();
}
public void VerifyIdle() {
if (Failure != null) throw new IOException("Bridge failed", new InvalidOperationException(Failure));
if (activeSequence != 0 || scope != null) throw new IOException("Bridge still has pending work");
}
public void StopWithin(Stopwatch sharedVerification) {
if (sharedVerification == null || !sharedVerification.IsRunning) throw new ArgumentException("A running shared verification deadline is required");
stop = true;
int remaining = (int)Math.Max(0, 5000 - sharedVerification.ElapsedMilliseconds);
if (thread != null && !thread.Join(remaining)) throw new TimeoutException("Native bridge thread did not settle at shared verification deadline; retain paths");
if (thread == null) settled = true;
if (sharedVerification.ElapsedMilliseconds > 5000) throw new TimeoutException("Shared bridge/process/pipe verification deadline exceeded; retain paths");
}
public void Dispose() { StopWithin(Stopwatch.StartNew()); }
}
