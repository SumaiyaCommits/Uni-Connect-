// Sends email through any SMTP account (for example Gmail with an app password).
// Server-side only. Settings come from .env.local:
//   SMTP_HOST, SMTP_PORT (default 587), SMTP_USER, SMTP_PASS, MAIL_FROM, SMTP_SECURE=true (optional)
// Without SMTP_HOST nothing is sent: in development the email is printed in the
// terminal instead (handy for testing); in production an error is logged.

type Env = Record<string, string | undefined>;

// SMTP options from the environment, or null when SMTP is not set up.
export function smtpOptions(env: Env = process.env) {
    const host = env.SMTP_HOST?.trim();
    if (!host) return null;

    const port = Number(env.SMTP_PORT) || 587;
    const user = env.SMTP_USER?.trim();
    return {
        host,
        port,
        secure: env.SMTP_SECURE === "true" || port === 465,
        ...(user ? { auth: { user, pass: env.SMTP_PASS ?? "" } } : {}),
    };
}

// The site address used inside emailed links. In production it must be set
// (APP_URL=https://your-site), because the Host header of a request can be forged.
// Outside production the address of the current request is good enough.
export function siteUrl(request: Request, env: Env = process.env) {
    const configured = env.APP_URL?.trim().replace(/\/+$/, "");
    if (configured) return configured;
    if (env.NODE_ENV === "production") return null;
    return new URL(request.url).origin;
}

export type Mail = { to: string; subject: string; text: string };

export async function sendMail(mail: Mail, env: Env = process.env) {
    const options = smtpOptions(env);

    if (!options) {
        if (env.NODE_ENV === "production") {
            console.error("Email not sent: SMTP_HOST is not set in the environment.");
        } else {
            // The text may contain a reset link, so it is only ever printed outside production.
            console.log(`\n--- Email (SMTP not set up, printed here instead) ---\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n----------------------------------------------------\n`);
        }
        return;
    }

    const { default: nodemailer } = await import("nodemailer");
    const transport = nodemailer.createTransport(options);
    await transport.sendMail({
        from: env.MAIL_FROM?.trim() || env.SMTP_USER?.trim() || "UniConnect <no-reply@uniconnect.local>",
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
    });
}