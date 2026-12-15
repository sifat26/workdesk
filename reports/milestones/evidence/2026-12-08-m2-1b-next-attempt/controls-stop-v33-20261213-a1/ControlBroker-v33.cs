using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

// Compiled control for the inherited WorkDeskBrokerV5 ReserveControls and Stop
// receipt-funding contracts. In-memory only: no filesystem, process, network or
// browser access. It models the exact-2048 control allocation, the ordinary
// result write that can fill used toward the maximum, and the reserved cleanup
// receipt ordering.
public sealed class ControlBrokerV33 {
    public const int ControlLimit = 2048;
    public const int ResultLimit = 1024;
    public const int EmergencyLimit = 4096;
    public const long CleanupMax = 16384;

    readonly Dictionary<string, long> charged = new Dictionary<string, long>(StringComparer.OrdinalIgnoreCase);
    readonly HashSet<string> controls = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

    long used;
    long closureLeft = CleanupMax;
    bool stopped;
    bool saving;
    bool saved;
    string reason = "";
    string cleanupStatus = "NOT_RUN";
    public Func<long> Raw;
    public Func<string> Cleanup;
    public long Maximum = 3054596;
    public long Reserve = 5242880;
    public long Cap = 109051904;
    public bool EmergencyLeasePresent;

    public long Used { get { return used; } }
    public long RemainingCleanup { get { return closureLeft; } }
    public int ControlsCount { get { return controls.Count; } }
    public int ChargedCount { get { return charged.Count; } }
    public bool IsStopped { get { return stopped; } }
    public bool EmergencySaved { get { return saved; } }
    public string CleanupStatus { get { return cleanupStatus; } }
    public string Reason { get { return reason; } }
    public long ChargedBytes(string name) { long v; return charged.TryGetValue(name, out v) ? v : -1; }

    void CheckDisk(long remaining) {
        long raw = Raw == null ? 0 : Raw();
        if (raw < 0 || (raw + remaining + Reserve) > Cap)
            throw new InvalidOperationException("reserve-funding33");
    }

    // Ordinary result write; consumes used so the aggregate and Stop funding
    // checks are genuinely reachable, mirroring WorkDeskBrokerV5.Write.
    public void Write(string name, byte[] input) {
        if (input == null) throw new ArgumentNullException("input");
        if (stopped) throw new InvalidOperationException("stopped-latch33");
        if (name != "result") throw new ArgumentException("slot-name33");
        if (charged.ContainsKey(name)) throw new InvalidOperationException("slot-repeat33");
        if (input.LongLength < 1 || input.LongLength > ResultLimit) throw new ArgumentException("slot-size33");
        CheckDisk(Maximum - used);
        charged.Add(name, input.LongLength);
        used += input.LongLength;
    }

    public void ReserveControls(string[] names) {
        if (names == null) throw new ArgumentException("control-names33");
        if (stopped) throw new InvalidOperationException("stopped-latch33");
        if (new HashSet<string>(names, StringComparer.OrdinalIgnoreCase).Count != names.Length)
            throw new ArgumentException("control-duplicate33");
        long total = 0;
        foreach (string name in names) {
            if (String.IsNullOrEmpty(name) || name == "result" || name == "verify" || name == "emergency" ||
                controls.Contains(name) || charged.ContainsKey(name))
                throw new ArgumentException("control-policy33");
            total = checked(total + ControlLimit);
        }
        if (checked(used + total + closureLeft) > Maximum)
            throw new InvalidOperationException("control-aggregate33");
        CheckDisk(Maximum - used);
        foreach (string name in names) {
            controls.Add(name);
            charged.Add(name, ControlLimit);
            used += ControlLimit;
        }
    }

    public void WriteControl(string name, byte[] input) {
        if (input == null) throw new ArgumentNullException("input");
        if (stopped) throw new InvalidOperationException("stopped-latch33");
        if (!controls.Contains(name)) throw new ArgumentException("control-allocation33");
        if (input.LongLength > ControlLimit) throw new ArgumentException("control-size33");
        CheckDisk(Maximum - used);
        charged[name] = input.LongLength;
    }

    public void Stop(string category) {
        if (category == null) category = "";
        lock (this) {
            if (!stopped) { stopped = true; reason = category; }
            if (saved || saving) return;
            saving = true;
        }
        try {
            string status;
            try { status = Cleanup == null ? "NO RUNTIME STARTED" : Cleanup(); }
            catch { status = "FAILED"; }
            if (status != "VERIFIED" && status != "NO RUNTIME STARTED") status = "FAILED";
            cleanupStatus = status;
            string record = "{\"runId\":\"0af24d4f-aa30-4657-bfc1-134a9784efbf\",\"outcome\":\"BLOCKED\",\"reason\":\"" +
                reason + "\",\"cleanup\":\"" + status + "\",\"normalOutputStopped\":true,\"totalMaximum\":" +
                Maximum.ToString(CultureInfo.InvariantCulture) + ",\"pid15348Cause\":\"UNRESOLVED\"}\n";
            byte[] bytes = new UTF8Encoding(false, true).GetBytes(record);
            if (bytes.Length > EmergencyLimit || used + bytes.Length > Maximum || EmergencyLeasePresent)
                throw new InvalidOperationException("reserved-receipt33");
            CheckDisk(closureLeft);
            used += bytes.Length;
            closureLeft -= EmergencyLimit;
            saved = true;
        } finally {
            saving = false;
        }
    }
}
