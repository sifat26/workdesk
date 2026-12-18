namespace WorkDesk.Services.Mail;

public sealed class MailRateLimiter
{
    private static readonly TimeSpan Window = TimeSpan.FromMinutes(1);
    private readonly object _gate = new();
    private readonly Dictionary<Guid, Queue<DateTimeOffset>> _attempts = new();

    public bool TryAcquire(Guid userId, DateTimeOffset now, int maxRequestsPerMinute)
    {
        if (maxRequestsPerMinute <= 0) return false;

        lock (_gate)
        {
            if (!_attempts.TryGetValue(userId, out var timestamps))
            {
                timestamps = new Queue<DateTimeOffset>();
                _attempts[userId] = timestamps;
            }

            while (timestamps.Count > 0 && now - timestamps.Peek() >= Window)
                timestamps.Dequeue();

            if (timestamps.Count >= maxRequestsPerMinute)
                return false;

            timestamps.Enqueue(now);
            return true;
        }
    }
}
