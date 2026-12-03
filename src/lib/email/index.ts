import nodemailer from "nodemailer";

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

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const providerMode = (process.env.EMAIL_PROVIDER ?? "smtp").toLowerCase();
  const from = process.env.EMAIL_FROM ?? "CitrusLabs <no-reply@citruslabs.local>";

  if (providerMode === "resend" && process.env.RESEND_API_KEY) {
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
    return { sent: true, provider: "resend", messageId: json.id };
  }

  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT ?? 587);

  if (smtpPort === 25) {
    throw new Error("SMTP port 25 is forbidden. Use port 587 (STARTTLS) or 465 (TLS).");
  }

  if (smtpHost && process.env.SMTP_USER && process.env.SMTP_PASS) {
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

    return { sent: true, provider: "smtp", messageId: info.messageId };
  }

  // Safe development fallback when no mail credentials are configured
  console.info(
    `[email:console] to=${input.to} subject="${input.subject}" attachments=${input.attachments?.length ?? 0}`
  );
  return { sent: true, provider: "console" };
}
