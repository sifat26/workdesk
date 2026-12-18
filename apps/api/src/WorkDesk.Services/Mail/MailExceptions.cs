using WorkDesk.Core.Exceptions;

namespace WorkDesk.Services.Mail;

public sealed class MailDeliveryException() : DomainException("mail_delivery_failed", "Email delivery failed.");
