using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Reflection;

// Synthetic faults affect only the test-owned job; production native code is unchanged.
public sealed class WorkDeskCleanupControl
{
    public readonly WorkDeskRepairJob Inner = new WorkDeskRepairJob();
    public readonly string Fault;
    public bool Injected;
    public WorkDeskCleanupControl(string fault) { Fault = fault; }
    public bool Closed { get { return Inner.Closed; } }
    public void Force() { Inner.Force(); }
    public bool AwaitEmpty(int milliseconds, string phase) {
        if (!Injected && milliseconds == 10000 && Fault == "inspection") {
            Injected = true;
            throw new Win32Exception(5, "synthetic-owned-executable-query-denied");
        }
        if (!Injected && milliseconds == 10000 && Fault == "timeout") {
            Injected = true;
            return false;
        }
        return Inner.AwaitEmpty(milliseconds, phase);
    }
    public void VerifyCleanup(Stopwatch shared) { Inner.VerifyCleanup(shared); }
    public void Dispose() { Inner.Dispose(); }
    public WorkDeskRepairJob.PipeResult[] Output() { return Inner.Output(); }

    public void CheckInspection(uint pid, bool beforeResume) {
        // Duplicate the test-owned handle. Successful Track owns that duplicate;
        // on a rejected inspection this control closes it explicitly.
        Type type = typeof(WorkDeskRepairJob);
        BindingFlags flags = BindingFlags.Instance | BindingFlags.NonPublic;
        object tracked = type.GetMethod("Find", flags).Invoke(Inner, new object[] { pid });
        IntPtr handle = (IntPtr)tracked.GetType().GetField("Handle").GetValue(tracked);
        IntPtr copy = (IntPtr)type.GetMethod("Duplicate", flags).Invoke(Inner, new object[] { handle, 0x101000U, "test-owned-inspection" });
        try {
            type.GetMethod("Track", flags).Invoke(Inner, new object[] { copy, pid, beforeResume });
            copy = IntPtr.Zero;
        } finally {
            if (copy != IntPtr.Zero) {
                object[] arguments = new object[] { copy, "test-inspection-duplicate" };
                type.GetMethod("Close", flags).Invoke(Inner, arguments);
            }
        }
    }
}
