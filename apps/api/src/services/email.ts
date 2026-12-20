// Minimal transactional email helper.
// Uses Resend when RESEND_API_KEY is set; otherwise logs the message to the console
// so password-reset links work in local development without an email provider.
import { logger } from "../utils/logger.js";

export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "Helix <onboarding@resend.dev>";
  if (!apiKey) {
    logger.info("email_dev", { to, subject, html });
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, html }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Email send failed: ${res.status} ${text}`);
  }
}
