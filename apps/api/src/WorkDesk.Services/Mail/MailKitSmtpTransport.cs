using System.Net;
using System.Net.Sockets;
using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace WorkDesk.Services.Mail;

public sealed class MailKitSmtpTransport : ISmtpTransport
{
    private readonly Func<ISmtpClient> _createClient;
    private readonly Func<Socket, IPEndPoint, CancellationToken, ValueTask> _connectSocket;

    public MailKitSmtpTransport()
        : this(() => new SmtpClient(), (socket, endpoint, token) => socket.ConnectAsync(endpoint, token))
    {
    }

    public MailKitSmtpTransport(
        Func<ISmtpClient> createClient,
        Func<Socket, IPEndPoint, CancellationToken, ValueTask> connectSocket)
    {
        _createClient = createClient;
        _connectSocket = connectSocket;
    }

    public async Task SendAsync(
        SmtpConnectionOptions options,
        SmtpMessage message,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromSeconds(30));
        var token = timeout.Token;
        using var mimeMessage = new MimeMessage();
        mimeMessage.From.Add(new MailboxAddress(options.FromName, options.FromAddress));
        foreach (var address in message.To)
            mimeMessage.To.Add(new MailboxAddress(string.Empty, address));
        foreach (var address in message.Cc)
            mimeMessage.Cc.Add(new MailboxAddress(string.Empty, address));
        foreach (var address in message.Bcc)
            mimeMessage.Bcc.Add(new MailboxAddress(string.Empty, address));
        if (!string.IsNullOrEmpty(message.ReplyTo))
            mimeMessage.ReplyTo.Add(new MailboxAddress(string.Empty, message.ReplyTo));
        mimeMessage.Subject = message.Subject;

        var body = new BodyBuilder { HtmlBody = message.Html };
        if (!string.IsNullOrEmpty(message.Text))
            body.TextBody = message.Text;
        mimeMessage.Body = body.ToMessageBody();

        var socketOptions = options.UseSsl
            ? SecureSocketOptions.SslOnConnect
            : options.UseStartTls
                ? SecureSocketOptions.StartTls
                : SecureSocketOptions.None;

        using var socket = options.ApprovedAddress is { } approvedAddress
            ? new Socket(approvedAddress.AddressFamily, SocketType.Stream, ProtocolType.Tcp)
            : null;
        using var client = _createClient();
        client.Timeout = 10000;
        try
        {
            if (socket is not null)
            {
                // Connect by validated IP only; retain the hostname for SNI and certificate verification.
                await _connectSocket(socket, new IPEndPoint(options.ApprovedAddress!, options.Port), token).ConfigureAwait(false);
                await client.ConnectAsync(socket, options.Host, options.Port, socketOptions, token).ConfigureAwait(false);
            }
            else
            {
                await client.ConnectAsync(options.Host, options.Port, socketOptions, token).ConfigureAwait(false);
            }
            if (!string.IsNullOrEmpty(options.Username))
                await client.AuthenticateAsync(options.Username, options.Password, token).ConfigureAwait(false);
            await client.SendAsync(new SendRequest(mimeMessage), token).ConfigureAwait(false);
        }
        finally
        {
            if (client.IsConnected)
            {
                try
                {
                    using var disconnectTimeout = new CancellationTokenSource(TimeSpan.FromSeconds(3));
                    await client.DisconnectAsync(!token.IsCancellationRequested, disconnectTimeout.Token).ConfigureAwait(false);
                }
                catch (Exception)
                {
                }
            }
        }
    }
}
