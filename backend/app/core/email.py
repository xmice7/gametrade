import smtplib
from email.message import EmailMessage
from dataclasses import dataclass, field

from app.core.config import get_settings
from app.core.logging import logger

@dataclass
class OutboxMessage:
    to_email: str
    subject: str
    body: str

class EmailService:

    def __init__(self) -> None:
        self.outbox: list[OutboxMessage] = []

    def clear_outbox(self) -> None:
        self.outbox.clear()

    def send(self, to_email: str, subject: str, body: str) -> None:
        self.outbox.append(OutboxMessage(to_email=to_email, subject=subject, body=body))
        settings = get_settings()
        msg = EmailMessage()
        msg["From"] = settings.SMTP_FROM_EMAIL
        msg["To"] = to_email
        msg["Subject"] = subject
        msg.set_content(body)

        try:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=2) as client:
                client.send_message(msg)
        except OSError:
            logger.info(
                "Email recorded to local dev outbox (SMTP unavailable)",
                extra={"extra_data": {"to": to_email, "subject": subject}},
            )

email_service = EmailService()
