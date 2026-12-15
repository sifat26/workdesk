using System;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;

// Offline v36 contract. Observations come from the controller, never from the receipt.
public static class ReceiptValidatorV39
{
    public enum Verdict { Invalid, Blocked, Partial, Pass }

    private static bool Matches(byte[] data, string expected, bool allowSpacePadding)
    {
        if (data.Length < expected.Length) return false;
        for (int i = 0; i < expected.Length; i++)
            if (data[i] != expected[i]) return false;
        if (!allowSpacePadding) return data.Length == expected.Length;
        for (int i = expected.Length; i < data.Length; i++)
            if (data[i] != 32) return false;
        return true;
    }

    public static Verdict Validate(byte[] receipt, byte[] result, Guid attempt, string mode,
        string work, string cleanup, int exit, string state, long raw, long childOutstanding)
    {
        if (receipt == null || receipt.Length == 0 || receipt.Length > 4096 || attempt == Guid.Empty ||
            raw < 0 || childOutstanding < 0 || childOutstanding > 2780164 ||
            raw > 109051904L - 5242880 - 4096 - childOutstanding) return Verdict.Invalid;
        if (cleanup != "OK" && cleanup != "DISPOSE" && cleanup != "LEASE" &&
            cleanup != "FAILED" && cleanup != "UNKNOWN") return Verdict.Invalid;

        var decision = Verdict.Blocked;
        string name = "null", hash = "null";
        int length = 0;
        if (mode == "VERIFY")
        {
            if (state != "NONE" || result != null || (work != "PASS" && work != "BLOCKED"))
                return Verdict.Invalid;
            if (work == "PASS" && cleanup == "OK" && exit == 0) decision = Verdict.Pass;
        }
        else if (mode == "RUN")
        {
            if (work != "PARTIAL" && work != "BLOCKED") return Verdict.Invalid;
            name = "\"browser-budget-v5-result.json\"";
            if (state == "BOUND")
            {
                if (result == null || result.Length == 0 || result.Length > 262144) return Verdict.Invalid;
                string body = "{\"attempt\":\"" + attempt.ToString("D") + "\",\"work\":\"" + work + "\"}\n";
                if (!Matches(result, body, true)) return Verdict.Invalid;
                length = result.Length;
                using (var sha = SHA256.Create())
                    hash = "\"" + BitConverter.ToString(sha.ComputeHash(result)).Replace("-", "") + "\"";
                if (work == "PARTIAL" && cleanup == "OK" && exit == 2) decision = Verdict.Partial;
            }
            else if (state == "ABSENT")
            {
                if (result != null) return Verdict.Invalid;
            }
            else if (state != "UNTRUSTED") return Verdict.Invalid;
            // UNTRUSTED bytes stay quarantined. Never inspect or hash them.
        }
        else return Verdict.Invalid;

        // Exact ASCII comparison also rejects duplicate fields, escapes and alternate number forms.
        var expected = new StringBuilder(512);
        expected.AppendFormat(CultureInfo.InvariantCulture,
            "{{\"version\":36,\"attempt\":\"{0:D}\",\"mode\":\"{1}\",\"work\":\"{2}\",\"cleanup\":\"{3}\"," +
            "\"runnerExit\":{4},\"decision\":\"{5}\",\"resultState\":\"{6}\",\"resultName\":{7},\"bytes\":{8},\"sha256\":{9}," +
            "\"cap\":109051904,\"reserve\":5242880,\"remainingEnvelope\":2784260,\"rawBeforeReceipt\":{10}," +
            "\"receiptAllowance\":4096,\"receiptIncludedOnce\":true,\"pid15348Cause\":\"UNRESOLVED\",\"runtimeAuthorized\":false}}\n",
            attempt, mode, work, cleanup, exit, decision.ToString().ToUpperInvariant(), state, name, length, hash, raw);
        return Matches(receipt, expected.ToString(), false) ? decision : Verdict.Invalid;
    }
}
