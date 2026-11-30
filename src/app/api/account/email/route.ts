import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "../../../../lib/mongodb";
import { getSession } from "../../../../lib/session";
import { parseEmailChange } from "../../../../lib/account";
import User from "../../../../models/User";
import PasswordReset from "../../../../models/PasswordReset";

export const runtime = "nodejs";

const TAKEN = "An account with this email already exists.";

// POST: change the login email. Needs the password as proof.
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

    const { value, error } = parseEmailChange(body);
    if (!value) {
        return NextResponse.json({ error }, { status: 400 });
    }

    try {
        await connectDB();
        await User.init(); // make sure the one-account-per-email index exists

        const user = await User.findById(session.userId);
        if (!user) {
            return NextResponse.json({ error: "Account not found." }, { status: 404 });
        }
        if (!(await bcrypt.compare(value.password, user.passwordHash))) {
            return NextResponse.json({ error: "That password is not correct." }, { status: 403 });
        }
        if (value.email === user.email) {
            return NextResponse.json({ error: "That is already your email." }, { status: 400 });
        }
        if (await User.exists({ email: value.email, _id: { $ne: user._id } })) {
            return NextResponse.json({ error: TAKEN }, { status: 409 });
        }

        await User.updateOne({ _id: user._id }, { $set: { email: value.email } });
        // Reset links were sent to the old address, so they must stop working.
        await PasswordReset.deleteMany({ user: user._id });

        return NextResponse.json({ email: value.email });
    } catch (err) {
        // 11000 = the unique index: someone took this email a moment ago.
        if ((err as { code?: number }).code === 11000) {
            return NextResponse.json({ error: TAKEN }, { status: 409 });
        }
        console.error("Change email failed:", err);
        return NextResponse.json({ error: "Could not change your email." }, { status: 500 });
    }
}