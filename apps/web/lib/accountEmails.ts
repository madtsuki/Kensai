import type { Database } from "@kensai/db";
import { issueAuthToken } from "@/lib/authTokens";
import { appBaseUrl, sendEmail, type EmailDelivery } from "@/lib/email";

export async function sendVerificationEmail(db: Database, request: Request, userId: string, email: string): Promise<EmailDelivery> {
  const token = await issueAuthToken(db, userId, "verify-email");
  const link = `${appBaseUrl(request)}/verify-email?token=${encodeURIComponent(token)}`;
  return sendEmail({
    to: email,
    subject: "Verify your Kensai email",
    text: `Confirm this email address for your Kensai account:\n\n${link}\n\nThe link works once and expires in 24 hours. If you didn't sign up, ignore this email.`,
  });
}

export async function sendPasswordResetEmail(db: Database, request: Request, userId: string, email: string): Promise<EmailDelivery> {
  const token = await issueAuthToken(db, userId, "reset-password");
  const link = `${appBaseUrl(request)}/reset-password?token=${encodeURIComponent(token)}`;
  return sendEmail({
    to: email,
    subject: "Reset your Kensai password",
    text: `Someone asked to reset the password for this Kensai account. To pick a new password, open:\n\n${link}\n\nThe link works once and expires in 1 hour. If this wasn't you, ignore this email; your password stays the same.`,
  });
}
