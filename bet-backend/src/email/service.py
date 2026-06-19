"""Email service for sending notifications."""
from typing import List, Optional, Dict
from datetime import datetime
import asyncio
import logging
from src.config import settings

logger = logging.getLogger(__name__)

SMTP_TIMEOUT_SECONDS = 15


class EmailService:
    """Email service for sending notifications."""

    @staticmethod
    async def _send_email(
        to: str,
        subject: str,
        html_content: str
    ) -> bool:
        """Internal method to send email using configured provider."""
        try:
            if settings.email_provider == "sendgrid":
                return await EmailService._send_via_sendgrid(to, subject, html_content)
            else:
                return await EmailService._send_via_smtp(to, subject, html_content)
        except Exception as e:
            logger.error(f"Failed to send email to {to}: {e}")
            # For MVP, log error but don't fail the request
            return False

    @staticmethod
    async def _send_via_sendgrid(
        to: str,
        subject: str,
        html_content: str
    ) -> bool:
        """Send email via SendGrid."""
        try:
            from sendgrid import SendGridAPIClient
            from sendgrid.helpers.mail import Mail

            if not settings.sendgrid_api_key:
                logger.warning("SendGrid API key not configured, skipping email")
                return False

            message = Mail(
                from_email=settings.email_from,
                to_emails=to,
                subject=subject,
                html_content=html_content
            )

            sg = SendGridAPIClient(settings.sendgrid_api_key)
            response = sg.send(message)
            logger.info(f"Email sent via SendGrid to {to}, status: {response.status_code}")
            return True
        except Exception as e:
            logger.error(f"SendGrid error: {e}")
            return False

    @staticmethod
    def _send_via_smtp_sync(
        to: str,
        subject: str,
        html_content: str
    ) -> bool:
        """Blocking SMTP send — runs in a thread via the async wrapper."""
        import smtplib
        from email.mime.text import MIMEText
        from email.mime.multipart import MIMEMultipart

        smtp_user = settings.effective_smtp_user
        smtp_password = settings.effective_smtp_password
        if not smtp_user or not smtp_password:
            logger.warning("SMTP credentials not configured, skipping email")
            return False

        msg = MIMEMultipart()
        msg['From'] = settings.email_from or smtp_user
        msg['To'] = to
        msg['Subject'] = subject
        msg.attach(MIMEText(html_content, 'html'))

        if settings.smtp_port == 465:
            server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=SMTP_TIMEOUT_SECONDS)
        else:
            server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=SMTP_TIMEOUT_SECONDS)
            server.starttls()
        server.login(smtp_user, smtp_password)
        server.send_message(msg)
        server.quit()

        logger.info(f"Email sent via SMTP to {to}")
        return True

    @staticmethod
    async def _send_via_smtp(
        to: str,
        subject: str,
        html_content: str
    ) -> bool:
        """Send email via SMTP in a background thread so we don't block the event loop."""
        try:
            return await asyncio.to_thread(
                EmailService._send_via_smtp_sync, to, subject, html_content
            )
        except Exception as e:
            logger.error(f"SMTP error: {e}")
            return False

    @staticmethod
    def _generate_html_template(
        title: str,
        greeting: str,
        message: str,
        details: List[str],
        reason: Optional[str] = None
    ) -> str:
        """Generate HTML email template."""
        details_html = "\n".join([f"<li>{detail}</li>" for detail in details])
        reason_html = f"<p><strong>Reason:</strong> {reason}</p>" if reason else ""
        
        return f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
                .header {{ background-color: #4CAF50; color: white; padding: 20px; text-align: center; }}
                .content {{ padding: 20px; background-color: #f9f9f9; }}
                .details {{ background-color: white; padding: 15px; margin: 10px 0; border-left: 4px solid #4CAF50; }}
                ul {{ list-style-type: none; padding: 0; }}
                li {{ padding: 5px 0; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>{title}</h1>
                </div>
                <div class="content">
                    <p>{greeting},</p>
                    <p>{message}</p>
                    {reason_html}
                    <div class="details">
                        <ul>
                            {details_html}
                        </ul>
                    </div>
                    <p>Best regards,<br>EPAM Cab Booking System</p>
                </div>
            </div>
        </body>
        </html>
        """

    @staticmethod
    async def send_booking_confirmation_email(
        employee_email: str,
        employee_name: str,
        booking_details: Dict
    ) -> bool:
        """Send booking confirmation email."""
        html_content = EmailService._generate_html_template(
            title="Cab Booking Confirmed",
            greeting=f"Hello {employee_name}",
            message="Your cab booking has been confirmed:",
            details=[
                f"Date: {booking_details.get('slot_date')}",
                f"Time: {booking_details.get('slot_time')}",
                f"Direction: {booking_details.get('direction', '').replace('_', ' ').title()}",
                f"Cab Number: {booking_details.get('cab_number')}",
                f"Cab Type: {booking_details.get('cab_type')}"
            ]
        )
        
        return await EmailService._send_email(
            to=employee_email,
            subject="Cab Booking Confirmed - EPAM Transport Portal",
            html_content=html_content
        )

    @staticmethod
    async def send_cancellation_email(
        employee_email: str,
        employee_name: str,
        booking_details: Dict,
        reason: str = "Your booking has been cancelled"
    ) -> bool:
        """Send cancellation email."""
        html_content = EmailService._generate_html_template(
            title="Cab Booking Cancelled",
            greeting=f"Hello {employee_name}",
            message="Your cab booking has been cancelled.",
            reason=reason,
            details=[
                f"Date: {booking_details.get('slot_date')}",
                f"Time: {booking_details.get('slot_time')}"
            ]
        )
        
        return await EmailService._send_email(
            to=employee_email,
            subject="Cab Booking Cancelled - EPAM Transport Portal",
            html_content=html_content
        )

    @staticmethod
    async def send_update_email(
        employee_email: str,
        employee_name: str,
        booking_details: Dict,
        updates: List[Dict]
    ) -> bool:
        """Send booking update email."""
        update_list = []
        for update in updates:
            update_list.append(
                f"{update.get('field', 'Unknown')}: {update.get('old_value', 'N/A')} → {update.get('new_value', 'N/A')}"
            )
        
        html_content = EmailService._generate_html_template(
            title="Cab Booking Updated",
            greeting=f"Hello {employee_name}",
            message="Your cab booking has been updated:",
            details=update_list
        )
        
        return await EmailService._send_email(
            to=employee_email,
            subject="Cab Booking Updated - EPAM Transport Portal",
            html_content=html_content
        )

    @staticmethod
    async def send_reminder_email(
        employee_email: str,
        employee_name: str,
        booking_details: Dict
    ) -> bool:
        """Send reminder email."""
        html_content = EmailService._generate_html_template(
            title="Cab Booking Reminder",
            greeting=f"Hello {employee_name}",
            message="This is a reminder for your upcoming cab booking:",
            details=[
                f"Date: {booking_details.get('slot_date')}",
                f"Time: {booking_details.get('slot_time')}",
                f"Direction: {booking_details.get('direction', '').replace('_', ' ').title()}",
                f"Cab Number: {booking_details.get('cab_number')}"
            ]
        )
        
        return await EmailService._send_email(
            to=employee_email,
            subject="Cab Booking Reminder - EPAM Transport Portal",
            html_content=html_content
        )

    @staticmethod
    async def send_otp_email(to: str, code: str) -> bool:
        """Send OTP code email for passwordless login."""
        html_content = EmailService._generate_html_template(
            title="Your Login Code",
            greeting="Hello",
            message="Your one-time login code is:",
            details=[f"<strong>{code}</strong>", "This code expires in 10 minutes."]
        )
        return await EmailService._send_email(
            to=to,
            subject="Your Login Code - EPAM Transport Portal",
            html_content=html_content
        )
