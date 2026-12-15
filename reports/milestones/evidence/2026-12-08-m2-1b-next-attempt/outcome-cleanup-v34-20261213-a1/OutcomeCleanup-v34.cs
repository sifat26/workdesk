using System;
using System.Collections.Generic;
using System.Globalization;
using System.Management.Automation;
using System.Text;

// Single owner, in memory. The final result slot is independent of the resources
// being closed. Only a completed write and flush make a record visible.
public sealed class OutcomeCleanupV34 {
    public enum Phase { Verify, BeforeBroker, Run }
    public enum Step {
        None, Primary, Reported, InvalidCount, Incomplete, Funding, Pipe, CapturePipe, Stop,
        Supervisor, FinalJob, HostFrame, Closeout, BrokerDispose, Lease,
        Serialize, Write, Flush, EmergencyWrite, EmergencyFlush
    }

    public sealed class Decision {
        public readonly string Outcome, Cleanup, Failure;
        public readonly int ExitCode, SecondaryCount;
        public readonly bool SecondaryOverflow;

        internal Decision(OutcomeCleanupV34 owner) {
            bool blocked = owner.first != Step.None;
            bool verify = owner.phase == Phase.Verify;
            Outcome = blocked ? "BLOCKED" : verify ? "PASS" : "PARTIAL";
            ExitCode = blocked ? 1 : verify ? 0 : 2;
            Cleanup = owner.cleanupFailed ? "FAILED" :
                owner.phase == Phase.Run ? "VERIFIED" : "NO RUNTIME STARTED";
            Failure = owner.first.ToString();
            SecondaryCount = owner.secondary;
            SecondaryOverflow = owner.overflow;
        }

        // Every string comes from the finite decision above. No producer text,
        // exception, path, identifier or user-supplied object enters this encoding.
        internal byte[] Encode() {
            string json = "{\"version\":34,\"outcome\":\"" + Outcome +
                "\",\"exitCode\":" + ExitCode.ToString(CultureInfo.InvariantCulture) +
                ",\"cleanup\":\"" + Cleanup + "\",\"failure\":\"" + Failure +
                "\",\"secondaryCount\":" + SecondaryCount.ToString(CultureInfo.InvariantCulture) +
                ",\"secondaryOverflow\":" + (SecondaryOverflow ? "true" : "false") +
                ",\"acceptance\":\"PENDING BROWSER\",\"runtimeAuthorized\":false}\n";
            if (Encoding.UTF8.GetByteCount(json) > ResultLimit) throw new InvalidOperationException("record-size34");
            return Encoding.UTF8.GetBytes(json);
        }

        internal byte[] EmergencyRecord() {
            if (ExitCode != 1) throw new InvalidOperationException("emergency-outcome34");
            string json = "{\"version\":34,\"outcome\":\"BLOCKED\",\"exitCode\":1,\"cleanup\":\"" +
                Cleanup + "\",\"failure\":\"" + Failure + "\",\"runtimeAuthorized\":false}\n";
            if (json.Length > 126) throw new InvalidOperationException("emergency-size34");
            return Encoding.ASCII.GetBytes(json);
        }
    }

    public const int ResultLimit = 1024;
    public const int EmergencyLimit = 16384;
    readonly Phase phase;
    readonly int available;
    readonly Func<Step, string> perform;
    readonly List<IDisposable> leases = new List<IDisposable>();
    bool started, cleanupFailed, overflow;
    Step first;
    object original;
    int secondary;
    byte[] saved;

    public int Reserved { get; private set; }
    public bool EmergencyAttempted { get; private set; }
    public bool Saved { get { return saved != null; } }
    public byte[] CopySaved() { return saved == null ? null : (byte[])saved.Clone(); }
    public bool RetainedPrimary(object value) { return value != null && Object.ReferenceEquals(value, original); }

    public OutcomeCleanupV34(Phase phase, int available, Func<Step, string> perform) {
        if (phase != Phase.Verify && phase != Phase.BeforeBroker && phase != Phase.Run)
            throw new ArgumentOutOfRangeException("phase");
        if (perform == null) throw new ArgumentNullException("perform");
        this.phase = phase;
        this.available = available;
        this.perform = perform;
    }

    public void Hold(IDisposable lease) {
        if (started || lease == null || leases.Count >= 1024) throw new InvalidOperationException("lease34");
        foreach (IDisposable held in leases)
            if (Object.ReferenceEquals(held, lease)) throw new InvalidOperationException("lease-repeat34");
        leases.Add(lease);
    }

    void Fail(Step step, object error) {
        if (first == Step.None) {
            first = step;
            original = error;
        } else if (secondary < 16) secondary++;
        else overflow = true;
    }

    bool Attempt(Step step) {
        try {
            string expected = step == Step.Supervisor ? "VERIFIED" : "OK";
            if (perform(step) == expected) return true;
            Fail(step, null);
        } catch (Exception error) { Fail(step, error); }
        return false;
    }

    void Release(Step step) {
        if (!Attempt(step)) cleanupFailed = true;
    }

    Decision Publish(bool emergency) {
        int size = emergency ? EmergencyLimit : ResultLimit;
        // The ordinary attempt must leave the emergency reservation intact.
        if (available < Reserved + size + (emergency ? 0 : EmergencyLimit)) {
            Fail(Step.Funding, null);
            return null;
        }
        Reserved += size;
        if (emergency) EmergencyAttempted = true;
        else if (!Attempt(Step.Serialize)) return null;

        Decision decision = new Decision(this);
        byte[] draft;
        try { draft = emergency ? decision.EmergencyRecord() : decision.Encode(); }
        catch (Exception error) { Fail(Step.Serialize, error); return null; }
        if (!Attempt(emergency ? Step.EmergencyWrite : Step.Write) ||
            !Attempt(emergency ? Step.EmergencyFlush : Step.Flush)) return null;
        saved = draft;
        return decision;
    }

    public Decision Complete(bool finished, ErrorRecord primary, int reportedFailures) {
        if (started) throw new InvalidOperationException("consumed34");
        started = true;
        try {
            if (primary != null) Fail(Step.Primary, primary);
            if (reportedFailures < 0) Fail(Step.InvalidCount, null);
            else if (reportedFailures != 0) {
                if (first == Step.None) Fail(Step.Reported, null);
                secondary = Math.Min(16, reportedFailures);
                overflow = reportedFailures > 16;
            }
            if (first == Step.None && (!finished || phase == Phase.BeforeBroker)) Fail(Step.Incomplete, null);
            if (phase == Phase.Run) {
                Release(Step.Pipe);
                Release(Step.CapturePipe);
                Release(Step.Stop);
                Release(Step.Supervisor);
                Release(Step.FinalJob);
                Attempt(Step.HostFrame);
                Attempt(Step.Closeout);
            }
        } finally {
            if (phase == Phase.Run) Release(Step.BrokerDispose);
            for (int i = leases.Count - 1; i >= 0; i--) {
                try { leases[i].Dispose(); }
                catch (Exception error) { cleanupFailed = true; Fail(Step.Lease, error); }
            }
            leases.Clear();
        }

        if (phase != Phase.Run) return new Decision(this);
        // A failed attempt consumes its reservation. Never retry a failed receipt.
        return Publish(false) ?? Publish(true) ?? new Decision(this);
    }
}
