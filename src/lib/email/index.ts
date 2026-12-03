import nodemailer from "nodemailer";
import { prisma } from "@/lib/db";

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: EmailAttachment[];
}

export interface SendEmailResult {
  sent: boolean;
  provider: "resend" | "smtp" | "console";
  messageId?: string;
}

async function logEmailOutcome(params: {
  toEmail: string;
  subject: string;
  provider: string;
  status: "sent" | "failed";
  error?: string;
}) {
  if (process.env.VITEST) return;
  try {
    await prisma.emailLog.create({
      data: {
        toEmail: params.toEmail.toLowerCase(),
        subject: params.subject.slice(0, 200),
        provider: params.provider,
        status: params.status,
        error: params.error ? params.error.slice(0, 500) : null,
      },
    });
  } catch {
    // Do not break mail delivery if logging fails
  }
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const providerMode = (process.env.EMAIL_PROVIDER ?? "smtp").toLowerCase();
  const from = process.env.EMAIL_FROM ?? "CitrusLabs <no-reply@citruslabs.local>";

  if (providerMode === "resend" && process.env.RESEND_API_KEY) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
          attachments: input.attachments?.map((att) => ({
            filename: att.filename,
            content: att.content.toString("base64"),
          })),
        }),
      });

      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`Resend email failed [HTTP ${res.status}]: ${errBody}`);
      }

      const json = (await res.json()) as { id?: string };
      await logEmailOutcome({
        toEmail: input.to,
        subject: input.subject,
        provider: "resend",
        status: "sent",
      });
      return { sent: true, provider: "resend", messageId: json.id };
    } catch (err) {
      await logEmailOutcome({
        toEmail: input.to,
        subject: input.subject,
        provider: "resend",
        status: "failed",
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT ?? 587);

  if (smtpPort === 25) {
    throw new Error("SMTP port 25 is forbidden. Use port 587 (STARTTLS) or 465 (TLS).");
  }

  if (smtpHost && process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: process.env.SMTP_SECURE === "true" || smtpPort === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      const info = await transporter.sendMail({
        from,
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
        attachments: input.attachments?.map((att) => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType,
        })),
      });

      await logEmailOutcome({
        toEmail: input.to,
        subject: input.subject,
        provider: "smtp",
        status: "sent",
      });
      return { sent: true, provider: "smtp", messageId: info.messageId };
    } catch (err) {
      await logEmailOutcome({
        toEmail: input.to,
        subject: input.subject,
        provider: "smtp",
        status: "failed",
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  // Safe development fallback when no mail credentials are configured
  console.info(
    `[email:console] to=${input.to} subject="${input.subject}" attachments=${input.attachments?.length ?? 0}`
  );
  await logEmailOutcome({
    toEmail: input.to,
    subject: input.subject,
    provider: "console",
    status: "sent",
  });
  return { sent: true, provider: "console" };
}
