"""Transactional email delivery for Email OTP login (Resend API or SMTP)."""

import smtplib
from email.message import EmailMessage
import httpx

from app.config import get_settings


class EmailNotConfiguredError(RuntimeError):
    """Raised when neither RESEND_API_KEY nor SMTP credentials are configured."""


class EmailDeliveryError(RuntimeError):
    """Raised when the email provider rejects or fails to deliver the OTP."""


def send_email_otp(to_email: str, otp: str) -> str:
    """
    Send a 6-digit login OTP to `to_email` using Resend API or SMTP.
    Returns the provider name ("resend" or "smtp") on success.
    Never logs or returns the OTP itself.
    """
    settings = get_settings()
    subject = "Your Twiggy Genie Login OTP"
    html_body = (
        "<div style='font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;'>"
        "<h2 style='color:#2563EB;margin-bottom:8px;'>Twiggy Genie</h2>"
        "<p style='color:#334155;font-size:15px;'>Use this one-time verification code to sign in:</p>"
        f"<div style='font-size:32px;font-weight:700;letter-spacing:6px;color:#0F172A;"
        f"background:#EFF6FF;border:1px solid #BFDBFE;border-radius:12px;padding:16px 24px;"
        f"text-align:center;margin:18px 0;'>{otp}</div>"
        "<p style='color:#64748B;font-size:13px;'>This code expires in 5 minutes. "
        "If you did not request it, you can safely ignore this email.</p>"
        "</div>"
    )
    text_body = (
        f"Your Twiggy Genie login OTP is: {otp}\n\n"
        "This code expires in 5 minutes. If you did not request it, please ignore this email."
    )

    if settings.brevo_api_key.strip():
        sender_email = settings.email_from.strip() or settings.smtp_user.strip() or "aasritha1102@gmail.com"
        if "onboarding@resend.dev" in sender_email:
            sender_email = settings.smtp_user.strip() or "aasritha1102@gmail.com"
        try:
            resp = httpx.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "api-key": settings.brevo_api_key.strip(),
                    "Content-Type": "application/json",
                },
                json={
                    "sender": {"name": "Twiggy Genie", "email": sender_email},
                    "to": [{"email": to_email}],
                    "subject": subject,
                    "htmlContent": html_body,
                    "textContent": text_body,
                },
                timeout=10.0,
            )
        except Exception as exc:
            raise EmailDeliveryError(f"Failed to reach Brevo API: {exc}") from exc

        if resp.status_code >= 400:
            detail = resp.text
            try:
                detail = resp.json().get("message", detail)
            except Exception:
                pass
            raise EmailDeliveryError(f"Brevo API error ({resp.status_code}): {detail}")
        return "brevo"

    if settings.smtp_user.strip() and settings.smtp_password.strip():
        sender = settings.email_from.strip() or settings.smtp_user.strip()
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = sender
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")

        try:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=12) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(settings.smtp_user.strip(), settings.smtp_password.strip())
                server.send_message(msg)
        except Exception as exc:
            raise EmailDeliveryError(f"SMTP delivery failed: {exc}") from exc
        return "smtp"

    if settings.resend_api_key.strip():
        sender = settings.email_from.strip() or "Twiggy Genie <onboarding@resend.dev>"
        try:
            resp = httpx.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {settings.resend_api_key.strip()}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": sender,
                    "to": [to_email],
                    "subject": subject,
                    "html": html_body,
                    "text": text_body,
                },
                timeout=10.0,
            )
        except Exception as exc:
            raise EmailDeliveryError(f"Failed to reach Resend API: {exc}") from exc

        if resp.status_code >= 400:
            detail = resp.text
            try:
                detail = resp.json().get("message", detail)
            except Exception:
                pass
            raise EmailDeliveryError(f"Resend API error ({resp.status_code}): {detail}")
        return "resend"

    raise EmailNotConfiguredError(
        "Email OTP delivery is not configured. Set BREVO_API_KEY, SMTP_USER/SMTP_PASSWORD, or RESEND_API_KEY in backend/.env."
    )
