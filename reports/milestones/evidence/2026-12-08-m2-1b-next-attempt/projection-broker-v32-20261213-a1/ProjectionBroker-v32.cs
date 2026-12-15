using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

// Compiled projection/repeat control modeled on the inherited
// WorkDeskBrokerV5 charge bookkeeping and the pinned v28 finite projection.
// In-memory only: no filesystem, process, network or browser access.
public sealed class ProjectionReceiptV32 {
    public string Outcome = "BLOCKED";
    public string Cleanup = "NOT_RUN";
    public int Secondary;
    public bool PrimaryPreserved = true;
}

public sealed class WorkDeskProjectionV32 {
    const int ResultLimit = 1024;
    const int FallbackLimit = 126;

    readonly Dictionary<string, long> charged = new Dictionary<string, long>(StringComparer.OrdinalIgnoreCase);
    long ordinaryLeft = 65536;
    long cleanupLeft = 16384;

    public long Used;
    public int Copies;
    public int Projections;
    public int StopAttempts;
    public int CleanupAttempts;
    public bool StopThrew;
    public bool CleanupThrew;
    public byte[] LastProjected;
    public List<string> Secondary = new List<string>();
    public Action StopAction;
    public Func<string> CleanupAction;
    public ProjectionReceiptV32 LastReceipt;

    public long RemainingOrdinary { get { return ordinaryLeft; } }
    public long RemainingCleanup { get { return cleanupLeft; } }
    public int ChargedCount { get { return charged.Count; } }
    public bool IsCharged(string name) { return charged.ContainsKey(name); }
    public long ChargedBytes(string name) { long v; return charged.TryGetValue(name, out v) ? v : -1; }

    void Add(string code) { if (Secondary.Count < 16) Secondary.Add(code); }

    static string Normalize(string status) {
        if (status == "VERIFIED" || status == "NO RUNTIME STARTED") return status;
        return "FAILED";
    }

    // The inherited broker cloned its input (line 112) before checking the
    // charged dictionary (line 118). Here the repeated-name refusal, the slot
    // policy and the reserve check all precede the clone and the charge.
    // The inherited broker also ties slot name to budget: a normal slot must be
    // non-closure and a reserved slot must be closure, with the matching limit.
    // Checking both here keeps a passing test from accepting a combination the
    // real WorkDeskBrokerV5 would refuse.
    public void Commit(string name, byte[] input, int limit, bool closure) {
        if (name == null) throw new ArgumentException("slot-name32");
        if (charged.ContainsKey(name)) throw new InvalidOperationException("slot-repeat32");
        if (name != "result" && name != "verify") throw new ArgumentException("slot-name32");
        if (limit != ResultLimit && limit != FallbackLimit) throw new ArgumentException("slot-limit32");
        bool shouldBeClosure = name == "verify";
        if (closure != shouldBeClosure) throw new ArgumentException("slot-closure32");
        int requiredLimit = closure ? FallbackLimit : ResultLimit;
        if (limit != requiredLimit) throw new ArgumentException("slot-limit32");
        if (input == null) throw new ArgumentException("slot-input32");
        if (input.LongLength < 1 || input.LongLength > (long)limit) throw new ArgumentException("slot-size32");
        long left = closure ? cleanupLeft : ordinaryLeft;
        if (input.LongLength > left) throw new InvalidOperationException("slot-reserve32");
        if (closure) cleanupLeft -= input.LongLength; else ordinaryLeft -= input.LongLength;
        byte[] copy = (byte[])input.Clone();
        charged.Add(name, copy.LongLength);
        Used += copy.LongLength;
        Copies++;
    }

    // Exact positional 12-slot contract. Element types and ranges are checked
    // before any projection or encoding; nothing is cloned or serialized here.
    public static void ValidateState(object[] state) {
        if (state == null || state.Length != 12) throw new ArgumentException("state-shape32");
        int[] boolSlots = { 0, 3, 6, 7, 9 };
        int[] intSlots = { 1, 2, 4, 5, 8, 10, 11 };
        for (int i = 0; i < boolSlots.Length; i++) if (!(state[boolSlots[i]] is bool)) throw new ArgumentException("state-type32");
        for (int i = 0; i < intSlots.Length; i++) if (!(state[intSlots[i]] is int)) throw new ArgumentException("state-type32");
        int cleanup = (int)state[1], secondary = (int)state[2];
        int normal = (int)state[4], failure = (int)state[5];
        int roots = (int)state[8], members = (int)state[10], events = (int)state[11];
        if (cleanup < 0 || cleanup > 2 || secondary < 0 || secondary > 16 ||
            normal < 0 || normal > 84 || failure < 0 || failure > 9 ||
            roots < 0 || roots > 128 || members < 0 || members > 128 ||
            events < 0 || events > 32) throw new ArgumentException("state-range32");
        if ((bool)state[3] && secondary != 16) throw new ArgumentException("state-overflow32");
    }

    static string Num(int value) { return value.ToString(CultureInfo.InvariantCulture); }
    static string Flag(bool value) { return value ? "true" : "false"; }

    // Generated ASCII only, matching the pinned v28 fragment order exactly.
    // No generic serializer, no reflection, no arbitrary collection.
    string Project(object[] state) {
        ValidateState(state);
        Projections++;
        string failure = (bool)state[0] ? "primary-failure" : "none";
        int cleanup = (int)state[1];
        string cleanupLabel = cleanup == 0 ? "NOT_RUN" : (cleanup == 1 ? "VERIFIED" : "FAILED");
        int secondary = (int)state[2];
        StringBuilder labels = new StringBuilder();
        for (int i = 0; i < secondary; i++) { if (i != 0) labels.Append(','); labels.Append("\"secondary-failure\""); }
        return "{\"version\":26,\"outcome\":\"BLOCKED\",\"acceptance\":\"PENDING BROWSER\",\"runtimeAuthorized\":false,\"failure\":\"" + failure +
            "\",\"cleanup\":\"" + cleanupLabel + "\",\"secondaryCount\":" + Num(secondary) +
            ",\"secondaryOverflow\":" + Flag((bool)state[3]) +
            ",\"normalCases\":" + Num((int)state[4]) +
            ",\"failureCases\":" + Num((int)state[5]) +
            ",\"handlesClosed\":" + Flag((bool)state[6]) +
            ",\"browserStarted\":" + Flag((bool)state[7]) +
            ",\"rootReferences\":" + Num((int)state[8]) +
            ",\"exclusiveProof\":" + Flag((bool)state[9]) +
            ",\"memberCount\":" + Num((int)state[10]) +
            ",\"eventCount\":" + Num((int)state[11]) +
            ",\"sourceCompleteness\":\"UNPROVED\",\"secondaryFailures\":[" + labels + "]}\n";
    }

    public static byte[] Fallback() {
        string text = "{\"version\":26,\"outcome\":\"BLOCKED\",\"failure\":\"serialization-failure\",\"acceptance\":\"PENDING BROWSER\",\"runtimeAuthorized\":false}\n";
        return new UTF8Encoding(false, true).GetBytes(text);
    }

    // Reservation happens before projection and encoding; there is no refund on
    // failure, matching the v29 semantics. Validation and the repeated-name
    // refusal happen before the reservation is charged.
    public void WriteProjection(object[] state, int maxOrdinary, int maxCleanup) {
        ValidateState(state);
        if (maxOrdinary != ResultLimit || maxCleanup != FallbackLimit) throw new ArgumentException("reserve-args32");
        if (charged.ContainsKey("result")) throw new InvalidOperationException("slot-repeat32");
        if (ordinaryLeft < maxOrdinary) throw new InvalidOperationException("reserve-ordinary32");
        if (cleanupLeft < maxCleanup) throw new InvalidOperationException("reserve-cleanup32");
        ordinaryLeft -= maxOrdinary;
        cleanupLeft -= maxCleanup;
        string text = Project(state);
        byte[] bytes = new UTF8Encoding(false, true).GetBytes(text);
        if (bytes.LongLength < 1) throw new InvalidOperationException("reserve-empty32");
        if (bytes.LongLength > (long)maxOrdinary) throw new InvalidOperationException("reserve-overflow32");
        byte[] copy = (byte[])bytes.Clone();
        charged.Add("result", copy.LongLength);
        Used += copy.LongLength;
        Copies++;
        LastProjected = copy;
    }

    // Stop and Cleanup are isolated, the receipt is written after callbacks and
    // the ORIGINAL exception object is thrown last.
    public void WriteFailure(Exception primary, object[] state) {
        if (primary == null) throw new ArgumentNullException("primary");
        try {
            try { WriteProjection(state, ResultLimit, FallbackLimit); }
            catch (Exception) { Add("serialization-failure"); }
        } finally {
            StopAttempts++;
            try { if (StopAction != null) StopAction(); }
            catch (Exception) { StopThrew = true; Add("stop-failure"); }

            CleanupAttempts++;
            try {
                string status = CleanupAction == null ? "NO RUNTIME STARTED" : Normalize(CleanupAction());
                LastReceipt = new ProjectionReceiptV32();
                LastReceipt.Cleanup = status;
            } catch (Exception) {
                CleanupThrew = true; Add("cleanup-failure");
                LastReceipt = new ProjectionReceiptV32();
                LastReceipt.Cleanup = "FAILED";
            }
            LastReceipt.Secondary = Secondary.Count;
            LastReceipt.Outcome = "BLOCKED";
            LastReceipt.PrimaryPreserved = true;
        }
        throw primary;
    }
}
