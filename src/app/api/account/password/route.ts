import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "../../../../lib/mongodb";
import { getSession } from "../../../../lib/session";
import { parsePasswordChange } from "../../../../lib/account";
import User from "../../../../models/User";
import PasswordReset from "../../../../models/PasswordReset";

export const runtime = "nodejs";

// POST: change the password. Needs the current password as proof.
export async function POST(request: Request) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    let body: Record<string, unknown> = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const { value, error } = parsePasswordChange(body);
    if (!value) {
        return NextResponse.json({ error }, { status: 400 });
    }

    try {
        await connectDB();
        const user = await User.findById(session.userId);
        if (!user) {
            return NextResponse.json({ error: "Account not found." }, { status: 404 });
        }
        if (!(await bcrypt.compare(value.currentPassword, user.passwordHash))) {
            return NextResponse.json(
                { error: "Your current password is not correct." },
                { status: 403 }
            );
        }

        const passwordHash = await bcrypt.hash(value.newPassword, 10);
        await User.updateOne({ _id: user._id }, { $set: { passwordHash } });
        // Any "forgot password" link sent earlier must stop working.
        await PasswordReset.deleteMany({ user: user._id });

        return NextResponse.json({ ok: true });
    } catch (err) {
        console.error("Change password failed:", err);
        return NextResponse.json({ error: "Could not change your password." }, { status: 500 });
    }
}