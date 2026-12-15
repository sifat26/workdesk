using System;
using System.Collections.Generic;

// Compiled slot-broker contract modeled on the inherited WorkDeskBrokerV5
// Commit/Stop ordering, with the ordering defects corrected. It is an
// in-memory control only: no filesystem, process, network or browser access.
public sealed class SlotReceiptV31 {
    public string Outcome = "BLOCKED";
    public string Cleanup = "NOT_RUN";
    public int Secondary;
    public bool PrimaryPreserved = true;
}

public sealed class WorkDeskSlotV31 {
    long ordinaryLeft = 65536;
    long cleanupLeft = 16384;

    public int Copies;
    public int StopAttempts;
    public int CleanupAttempts;
    public bool StopThrew;
    public bool CleanupThrew;
    public List<string> Secondary = new List<string>();
    public Action StopAction;
    public Func<string> CleanupAction;
    public SlotReceiptV31 LastReceipt;

    public long RemainingOrdinary { get { return ordinaryLeft; } }
    public long RemainingCleanup { get { return cleanupLeft; } }

    void Add(string code) { if (Secondary.Count < 16) Secondary.Add(code); }

    static string Normalize(string status) {
        if (status == "VERIFIED" || status == "NO RUNTIME STARTED") return status;
        return "FAILED";
    }

    // Every rejection happens BEFORE the retained copy. The inherited broker
    // cloned its input first and checked the slot afterwards.
    public void Commit(string name, byte[] input, int limit, bool closure) {
        if (name != "result" && name != "verify") throw new ArgumentException("slot-name31");
        if (limit != 1024 && limit != 126) throw new ArgumentException("slot-limit31");
        if (input == null) throw new ArgumentException("slot-input31");
        if (input.LongLength > (long)limit || input.LongLength < 1) throw new ArgumentException("slot-size31");
        long left = closure ? cleanupLeft : ordinaryLeft;
        if (input.LongLength > left) throw new InvalidOperationException("slot-reserve31");
        if (closure) cleanupLeft -= input.LongLength; else ordinaryLeft -= input.LongLength;
        byte[] copy = (byte[])input.Clone();
        Copies++;
        if (copy == null || copy.Length != input.Length) throw new InvalidOperationException("slot-copy31");
    }

    // The inherited broker rethrew from inside the catch that also called Stop,
    // so a Stop failure could replace the original error. Here Stop and Cleanup
    // are isolated, the receipt is written after callbacks, and the ORIGINAL
    // exception object is thrown last.
    public void WriteFailure(Exception primary, byte[] resultBytes) {
        if (primary == null) throw new ArgumentNullException("primary");
        try {
            try { Commit("result", resultBytes, 1024, false); }
            catch (Exception) { Add("serialization-failure"); }
        } finally {
            StopAttempts++;
            try { if (StopAction != null) StopAction(); }
            catch (Exception) { StopThrew = true; Add("stop-failure"); }

            CleanupAttempts++;
            try {
                string status = CleanupAction == null ? "NO RUNTIME STARTED" : Normalize(CleanupAction());
                LastReceipt = new SlotReceiptV31();
                LastReceipt.Cleanup = status;
            } catch (Exception) {
                CleanupThrew = true; Add("cleanup-failure");
                LastReceipt = new SlotReceiptV31();
                LastReceipt.Cleanup = "FAILED";
            }
            LastReceipt.Secondary = Secondary.Count;
            LastReceipt.Outcome = "BLOCKED";
            LastReceipt.PrimaryPreserved = true;
        }
        throw primary;
    }
}
