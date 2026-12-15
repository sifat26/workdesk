using System;
using System.Security.Cryptography;
using System.Text;

// Single-owner in-memory reader. The caller supplies elapsed time from one monotonic clock.
public sealed class AckReaderV38
{
    private readonly Guid attempt;
    private readonly long deadline;
    private readonly byte[] frame = new byte[102];
    private int received;
    private long last;
    private bool eof, exited, consumed;

    public AckReaderV38(Guid expectedAttempt, long deadlineMs)
    {
        if (expectedAttempt == Guid.Empty || deadlineMs <= 0)
            throw new ArgumentException("Invalid acknowledgment context");
        attempt = expectedAttempt;
        deadline = deadlineMs;
    }

    private bool Reject()
    {
        consumed = true;
        return false;
    }

    private bool Active(long elapsedMs)
    {
        if (consumed || elapsedMs < last || elapsedMs >= deadline) return Reject();
        last = elapsedMs;
        return true;
    }

    // True means the event was recorded. Only Finish can confirm the frame.
    public bool Feed(byte[] data, int offset, int count, long elapsedMs)
    {
        if (!Active(elapsedMs) || eof || data == null || offset < 0 || count <= 0 ||
            count > frame.Length - received || offset > data.Length - count) return Reject();
        Buffer.BlockCopy(data, offset, frame, received, count);
        received += count;
        return true;
    }

    public bool EndOfStream(long elapsedMs)
    {
        if (!Active(elapsedMs) || eof || received != frame.Length) return Reject();
        eof = true;
        return true;
    }

    public bool SupervisorExit(int code, long elapsedMs)
    {
        if (!Active(elapsedMs) || exited || code != 0) return Reject();
        exited = true;
        return true;
    }

    public bool Finish(byte[] receipt, long elapsedMs)
    {
        if (!Active(elapsedMs)) return false;
        consumed = true;
        if (!eof || !exited || receipt == null || receipt.Length == 0 || receipt.Length > 4096)
            return false;

        byte[] hash;
        using (var sha = SHA256.Create()) hash = sha.ComputeHash(receipt);
        string hex = BitConverter.ToString(hash).Replace("-", "");
        byte[] expected = Encoding.ASCII.GetBytes(attempt.ToString("D") + " " + hex + "\n");
        for (int i = 0; i < frame.Length; i++)
            if (frame[i] != expected[i]) return false;
        return true;
    }
}
