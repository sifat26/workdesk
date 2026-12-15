using System;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

// Standalone reader for the BOUND Run branch. No dependency on the result encoder.
public static class ValidationV42
{
    public enum Verdict { Invalid, Blocked, Partial }

    // The v41 grammar is fixed, ASCII-only, and has no optional whitespace or escaping.
    private static readonly Regex Result = new Regex(
        "\\A\\{\"version\":41,\"attempt\":\"(?<id>[0-9a-f-]{36})\",\"work\":\"(?<work>PARTIAL|BLOCKED)\"," +
        "\"acceptance\":\"PENDING BROWSER\",\"runtimeAuthorized\":false,\"diagnostics\":\\{" +
        "\"failure\":\"(?<failure>primary-failure|none)\",\"cleanup\":\"(?<cleanup>NOT_RUN|VERIFIED|FAILED)\"," +
        "\"secondaryCount\":(?<secondary>0|[1-9][0-9]?),\"secondaryOverflow\":(?<overflow>true|false)," +
        "\"normalCases\":(?<normal>0|[1-9][0-9]?),\"failureCases\":[0-9]," +
        "\"handlesClosed\":(?<closed>true|false),\"browserStarted\":(?<started>true|false)," +
        "\"rootReferences\":(?<roots>0|[1-9][0-9]{0,2}),\"exclusiveProof\":(?:true|false)," +
        "\"memberCount\":(?<members>0|[1-9][0-9]{0,2}),\"eventCount\":(?<events>0|[1-9][0-9]?)," +
        "\"sourceCompleteness\":\"UNPROVED\"\\}\\}\n\\z", RegexOptions.CultureInvariant);

    private static int Count(GroupCollection fields, string key)
    {
        return int.Parse(fields[key].Value, CultureInfo.InvariantCulture);
    }

    public static Verdict Validate(byte[] result, byte[] receipt, Guid attempt, string work,
        string finalCleanup, int observedExit, long raw, long outstanding)
    {
        if (result == null || result.Length == 0 || result.Length > 262144 ||
            receipt == null || receipt.Length == 0 || receipt.Length > 4096 || attempt == Guid.Empty ||
            raw < 0 || outstanding < 0 || outstanding > 2780164 ||
            raw > 109051904L - 5242880 - 4096 - outstanding) return Verdict.Invalid;
        if (finalCleanup != "OK" && finalCleanup != "DISPOSE" && finalCleanup != "LEASE" &&
            finalCleanup != "FAILED" && finalCleanup != "UNKNOWN") return Verdict.Invalid;

        // Reject impossible sizes before allocating text. The longest v41 fields total 438 bytes.
        if (result.Length > 438) return Verdict.Invalid;
        foreach (byte b in result) if (b > 127) return Verdict.Invalid;
        Match parsed = Result.Match(Encoding.ASCII.GetString(result));
        if (!parsed.Success) return Verdict.Invalid;
        GroupCollection f = parsed.Groups;
        int secondary = Count(f, "secondary");
        if (f["id"].Value != attempt.ToString("D") || f["work"].Value != work ||
            secondary > 16 || (f["overflow"].Value == "true" && secondary != 16) ||
            Count(f, "normal") > 84 || Count(f, "roots") > 128 || Count(f, "members") > 128 ||
            Count(f, "events") > 32) return Verdict.Invalid;

        bool started = f["started"].Value == "true";
        if (work == "PARTIAL" && (!started || f["failure"].Value != "none")) return Verdict.Invalid;
        bool verified = f["cleanup"].Value == "VERIFIED";
        bool closed = f["closed"].Value == "true";
        if (finalCleanup == "OK" && (f["cleanup"].Value == "FAILED" || (started && (!verified || !closed))))
            return Verdict.Invalid;

        bool partial = work == "PARTIAL" && finalCleanup == "OK" && observedExit == 2 && secondary == 0;
        string digest;
        using (var sha = SHA256.Create())
            digest = BitConverter.ToString(sha.ComputeHash(result)).Replace("-", "");
        string expected = string.Format(CultureInfo.InvariantCulture,
            "{{\"version\":36,\"attempt\":\"{0:D}\",\"mode\":\"RUN\",\"work\":\"{1}\",\"cleanup\":\"{2}\"," +
            "\"runnerExit\":{3},\"decision\":\"{4}\",\"resultState\":\"BOUND\",\"resultName\":\"browser-budget-v5-result.json\"," +
            "\"bytes\":{5},\"sha256\":\"{6}\",\"cap\":109051904,\"reserve\":5242880,\"remainingEnvelope\":2784260," +
            "\"rawBeforeReceipt\":{7},\"receiptAllowance\":4096,\"receiptIncludedOnce\":true," +
            "\"pid15348Cause\":\"UNRESOLVED\",\"runtimeAuthorized\":false}}\n",
            attempt, work, finalCleanup, observedExit, partial ? "PARTIAL" : "BLOCKED", result.Length, digest, raw);
        if (receipt.Length != expected.Length) return Verdict.Invalid;
        for (int i = 0; i < receipt.Length; i++) if (receipt[i] != expected[i]) return Verdict.Invalid;
        return partial ? Verdict.Partial : Verdict.Blocked;
    }
}
