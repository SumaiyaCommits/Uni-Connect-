import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "../../../lib/mongodb";
import { notify } from "../../../lib/notify";
import { passwordProblem } from "../../../lib/register";
import { hashToken, looksLikeToken } from "../../../lib/resetToken";
import { clientIp, tooMany } from "../../../lib/rateLimit";
import User from "../../../models/User";
import PasswordReset from "../../../models/PasswordReset";

export const runtime = "nodejs";

const INVALID = "This reset link is invalid or has expired. Please request a new one.";

// GET ?token=...: is this link still usable? (so the page can say so before asking for a password)
export async function GET(request: Request) {
    const token = new URL(request.url).searchParams.get("token");
    if (!looksLikeToken(token)) {
        return NextResponse.json({ valid: false });
    }

    try {
        await connectDB();
        const record = await PasswordReset.findOne({ tokenHash: hashToken(token) }).lean();
        const valid = Boolean(record && record.expiresAt.getTime() > Date.now());
        return NextResponse.json({ valid }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        console.error("Check reset link failed:", error);
        return NextResponse.json({ error: "Server error. Please try again later." }, { status: 500 });
    }
}

// POST { token, password, confirm }: sets the new password. A link works once.
export async function POST(request: Request) {
    if (tooMany(`reset:${clientIp(request)}`, 10, 15 * 60 * 1000)) {
        return NextResponse.json(
            { error: "Too many attempts. Please wait a few minutes and try again." },
            { status: 429 }
        );
    }

    let body: Record<string, unknown> = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    if (!looksLikeToken(body.token)) {
        return NextResponse.json({ error: INVALID }, { status: 400 });
    }
    const password = typeof body.password === "string" ? body.password : "";
    if (password !== body.confirm) {
        return NextResponse.json({ error: "The two passwords do not match." }, { status: 400 });
    }
    const problem = passwordProblem(password);
    if (problem) {
        return NextResponse.json({ error: problem }, { status: 400 });
    }

    try {
        await connectDB();

        const record = await PasswordReset.findOne({ tokenHash: hashToken(body.token) }).lean();
        if (!record || record.expiresAt.getTime() <= Date.now()) {
            return NextResponse.json({ error: INVALID }, { status: 400 });
        }

        // Using the link deletes it first, so two people (or two clicks) cannot both use it.
        const used = await PasswordReset.findOneAndDelete({ _id: record._id });
        if (!used) {
            return NextResponse.json({ error: INVALID }, { status: 400 });
        }

        const user = await User.findById(record.user).select("_id").lean();
        if (!user) {
            return NextResponse.json({ error: INVALID }, { status: 400 });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        await User.findOneAndUpdate({ _id: user._id }, { passwordHash });
        await PasswordReset.deleteMany({ user: user._id });

        await notify(user._id, {
            type: "account",
            title: "Password changed",
            message: "Your password was reset with an email link. If this was not you, change it again from Account settings.",
        });

        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error("Reset password failed:", error);
        return NextResponse.json({ error: "Server error. Please try again later." }, { status: 500 });
    }
}