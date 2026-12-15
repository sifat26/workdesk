using System;
using System.Globalization;
using System.Text;

// An offline Run snapshot. The controller supplies the attempt and independent observations.
public struct ResultV41
{
    public Guid Attempt;
    public string Work, Cleanup;
    public bool PrimaryFailure, SecondaryOverflow, HandlesClosed, BrowserStarted, ExclusiveProof;
    public int SecondaryCount, NormalCases, FailureCases, RootReferences, MemberCount, EventCount;

    private static string Flag(bool value) { return value ? "true" : "false"; }

    public byte[] Encode()
    {
        if (Attempt == Guid.Empty || (Work != "PARTIAL" && Work != "BLOCKED") ||
            (Work == "PARTIAL" && (PrimaryFailure || !BrowserStarted)) ||
            (Cleanup != "NOT_RUN" && Cleanup != "VERIFIED" && Cleanup != "FAILED") ||
            SecondaryCount < 0 || SecondaryCount > 16 || (SecondaryOverflow && SecondaryCount != 16) ||
            NormalCases < 0 || NormalCases > 84 || FailureCases < 0 || FailureCases > 9 ||
            RootReferences < 0 || RootReferences > 128 || MemberCount < 0 || MemberCount > 128 ||
            EventCount < 0 || EventCount > 32) throw new ArgumentException("Invalid result observation");

        // All variable strings have finite domains. No diagnostic text or identifiers enter this format.
        string json = string.Format(CultureInfo.InvariantCulture,
            "{{\"version\":41,\"attempt\":\"{0:D}\",\"work\":\"{1}\",\"acceptance\":\"PENDING BROWSER\"," +
            "\"runtimeAuthorized\":false,\"diagnostics\":{{\"failure\":\"{2}\",\"cleanup\":\"{3}\"," +
            "\"secondaryCount\":{4},\"secondaryOverflow\":{5},\"normalCases\":{6},\"failureCases\":{7}," +
            "\"handlesClosed\":{8},\"browserStarted\":{9},\"rootReferences\":{10},\"exclusiveProof\":{11}," +
            "\"memberCount\":{12},\"eventCount\":{13},\"sourceCompleteness\":\"UNPROVED\"}}}}\n",
            Attempt, Work, PrimaryFailure ? "primary-failure" : "none", Cleanup, SecondaryCount,
            Flag(SecondaryOverflow), NormalCases, FailureCases, Flag(HandlesClosed), Flag(BrowserStarted),
            RootReferences, Flag(ExclusiveProof), MemberCount, EventCount);
        if (json.Length > 262144) throw new InvalidOperationException("Result limit");
        return Encoding.ASCII.GetBytes(json);
    }

    public bool Matches(byte[] bytes)
    {
        if (bytes == null || bytes.Length == 0 || bytes.Length > 262144) return false;
        byte[] expected;
        try { expected = Encode(); } catch (ArgumentException) { return false; }
        if (bytes.Length != expected.Length) return false;
        for (int i = 0; i < bytes.Length; i++) if (bytes[i] != expected[i]) return false;
        return true;
    }
}
