import { NextResponse } from "next/server";
import { connectDB } from "../../../lib/mongodb";
import { parseEmail } from "../../../lib/register";
import { RESET_COOLDOWN_MS, RESET_TTL_MS, newResetToken } from "../../../lib/resetToken";
import { clientIp, tooMany } from "../../../lib/rateLimit";
import { sendMail, siteUrl } from "../../../lib/mailer";
import User from "../../../models/User";
import PasswordReset from "../../../models/PasswordReset";

export const runtime = "nodejs";

// The same answer whether or not the email belongs to an account, so this
// form cannot be used to find out who is registered.
const ANSWER = {
    ok: true,
    message: "If an account exists for that email, we have sent a link to reset the password. It works for 1 hour.",
};

// POST { email }: emails a one-hour reset link.
export async function POST(request: Request) {
    if (tooMany(`forgot:${clientIp(request)}`, 5, 15 * 60 * 1000)) {
        return NextResponse.json(
            { error: "Too many requests. Please wait a few minutes and try again." },
            { status: 429 }
        );
    }

    let body: Record<string, unknown> = {};
    try {
        body = await request.json();
    } catch {
        // handled below
    }
    const email = parseEmail(body.email);
    if (!email.value) {
        return NextResponse.json({ error: email.error }, { status: 400 });
    }

    try {
        await connectDB();
        const user = await User.findOne({ email: email.value }).lean();
        if (!user) return NextResponse.json(ANSWER);

        // One email a minute per account, so the form cannot be used to flood someone's inbox.
        const recent = await PasswordReset.exists({
            user: user._id,
            createdAt: { $gt: new Date(Date.now() - RESET_COOLDOWN_MS) },
        });
        if (recent) return NextResponse.json(ANSWER);

        const origin = siteUrl(request);
        if (!origin) {
            console.error("Password reset not sent: set APP_URL in the production environment.");
            return NextResponse.json(ANSWER);
        }

        // A newer link replaces any older one.
        await PasswordReset.deleteMany({ user: user._id });
        const { token, tokenHash } = newResetToken();
        await PasswordReset.create({
            user: user._id,
            tokenHash,
            expiresAt: new Date(Date.now() + RESET_TTL_MS),
        });

        const link = `${origin}/one_reset_password?token=${token}`;
        // Not awaited on purpose: the response time must not reveal whether the account exists.
        sendMail({
            to: user.email,
            subject: "Reset your UniConnect password",
            text:
                `Hello ${user.name},\n\n` +
                `We received a request to reset your UniConnect password. Open this link to choose a new one (it works for 1 hour):\n\n${link}\n\n` +
                `If you did not ask for this, you can ignore this email. Your password stays the same.\n`,
        }).catch((error) => console.error("Could not send the reset email:", error));

        return NextResponse.json(ANSWER);
    } catch (error) {
        console.error("Forgot password failed:", error);
        return NextResponse.json({ error: "Server error. Please try again later." }, { status: 500 });
    }
}