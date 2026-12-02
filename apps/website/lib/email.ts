/**
 * Transactional email. With RESEND_API_KEY set, mail goes out through Resend
 * (https://resend.com) from EMAIL_FROM. Without a key, local and preview
 * environments print the message to the server console instead; production
 * refuses, so links never leak into production logs.
 */
export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
}

export type EmailDelivery = "sent" | "logged" | "failed";

export async function sendEmail(message: EmailMessage): Promise<EmailDelivery> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (process.env.VERCEL_ENV === "production") {
      console.error("Email provider not configured (RESEND_API_KEY); message not sent:", message.subject);
      return "failed";
    }
    console.info(`[email] to=${message.to} subject="${message.subject}"\n${message.text}`);
    return "logged";
  }
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "Kensai <notifications@madtsuki.com>",
        to: [message.to],
        subject: message.subject,
        text: message.text,
      }),
    });
    if (!response.ok) {
      console.error("Email send failed", response.status, await response.text());
      return "failed";
    }
    return "sent";
  } catch (error) {
    console.error("Email send failed", error);
    return "failed";
  }
}

/**
 * Base URL for links in emails. Prefers configured URLs over the request's Host
 * header, so a forged Host can't point reset links at another site.
 */
export function appBaseUrl(request: Request): string {
  return configuredBaseUrl() ?? new URL(request.url).origin;
}

/** The site's base URL from the environment, or undefined to fall back to the request. */
export function configuredBaseUrl(): string | undefined {
  const configured = process.env.AUTH_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/+$/, "");
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return undefined;
}
