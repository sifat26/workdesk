using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WorkDesk.Api.Contracts;
using WorkDesk.Api.Security;
using WorkDesk.Core.Contracts;
using WorkDesk.Services.Mail;

namespace WorkDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/mail")]
public sealed class MailController(IMailSenderService mail) : ControllerBase
{
    [HttpGet("status")]
    [ProducesResponseType<ApiResponse<MailStatusResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<MailStatusResponse>>> Status(CancellationToken cancellationToken)
    {
        var result = await mail.GetStatusAsync(User.GetUserId(), cancellationToken);
        var response = new MailStatusResponse(
            result.ServerSmtpConfigured,
            result.UserAllowedForServerSmtp,
            result.AllowCustomSmtp,
            result.MaxHtmlBytes,
            result.MaxRequestsPerMinute);
        return Ok(ApiResponse<MailStatusResponse>.Ok(response));
    }

    [HttpPost("send")]
    [ProducesResponseType<ApiResponse<SendMailResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<ApiResponse<SendMailResponse>>> Send(
        [FromBody] SendMailRequest request,
        CancellationToken cancellationToken)
    {
        var custom = request.CustomSmtp is null
            ? null
            : new CustomSmtpCommand(
                request.CustomSmtp.Host,
                request.CustomSmtp.Port,
                request.CustomSmtp.UseSsl ?? false,
                request.CustomSmtp.UseStartTls ?? !(request.CustomSmtp.UseSsl ?? false),
                request.CustomSmtp.Username,
                request.CustomSmtp.Password,
                request.CustomSmtp.FromAddress,
                request.CustomSmtp.FromName);
        var result = await mail.SendAsync(
            User.GetUserId(),
            new MailSendCommand(
                request.To,
                request.Cc,
                request.Bcc,
                request.Subject,
                request.Html,
                request.Text,
                request.ReplyTo,
                custom),
            cancellationToken);
        return Ok(ApiResponse<SendMailResponse>.Ok(new SendMailResponse(result.Sent)));
    }
}
