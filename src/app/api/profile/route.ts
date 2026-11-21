import { NextResponse } from "next/server";
import { connectDB } from "../../../lib/mongodb";
import { getSession } from "../../../lib/session";
import { buildProfile, parseProfileInput } from "../../../lib/profile";
import User from "../../../models/User";

// GET: the logged-in user's own profile.
export async function GET() {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    try {
        await connectDB();
        const user = await User.findById(session.userId)
            .select("-passwordHash")
            .lean();
        if (!user) {
            return NextResponse.json({ error: "Account not found." }, { status: 404 });
        }
        return NextResponse.json({ profile: buildProfile(user) });
    } catch (error) {
        console.error("Load profile failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}

// PATCH: save the fields the user is allowed to change (gender, contact
// number, and skills for students or office hours for faculty).
export async function PATCH(request: Request) {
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

    const { value, error } = parseProfileInput(session.role, body);
    if (error) {
        return NextResponse.json({ error }, { status: 400 });
    }
    if (Object.keys(value).length === 0) {
        return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
    }

    try {
        await connectDB();
        const user = await User.findByIdAndUpdate(
            session.userId,
            { $set: value },
            { new: true }
        )
            .select("-passwordHash")
            .lean();
        if (!user) {
            return NextResponse.json({ error: "Account not found." }, { status: 404 });
        }
        return NextResponse.json({ profile: buildProfile(user) });
    } catch (err) {
        console.error("Save profile failed:", err);
        return NextResponse.json({ error: "Could not save your profile." }, { status: 500 });
    }
}