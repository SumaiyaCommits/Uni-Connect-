import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "../../../lib/mongodb";
import { getSession } from "../../../lib/session";
import {
    SESSION_COOKIE,
    SESSION_MAX_AGE,
    createSessionToken,
} from "../../../lib/auth";
import { initialsOf } from "../../../lib/counselling";
import { parseDetails } from "../../../lib/register";
import { buildAccount, parseDeleteRequest } from "../../../lib/account";
import { deleteUserAndData } from "../../../lib/deleteAccount";
import User from "../../../models/User";

export const runtime = "nodejs";

// GET: the logged-in user's own account details, to fill the forms.
export async function GET() {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    try {
        await connectDB();
        const user = await User.findById(session.userId).select("-passwordHash").lean();
        if (!user) {
            return NextResponse.json({ error: "Account not found." }, { status: 404 });
        }
        return NextResponse.json({ account: buildAccount(user) });
    } catch (error) {
        console.error("Load account failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}

// PATCH: save name and the role's own details (student ID, department, CGPA,
// specialty, office hours). Email and password have their own routes.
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

    const { value, error } = parseDetails(session.role, body);
    if (!value) {
        return NextResponse.json({ error }, { status: 400 });
    }

    try {
        await connectDB();

        if (
            session.role === "student" &&
            (await User.exists({
                role: "student",
                universityId: value.universityId,
                _id: { $ne: session.userId },
            }))
        ) {
            return NextResponse.json(
                { error: "Another student account already uses this ID." },
                { status: 409 }
            );
        }

        const changes: Record<string, unknown> = { ...value };
        if (session.role === "counsellor") {
            changes.initials = initialsOf(value.name);
        }

        const user = await User.findByIdAndUpdate(
            session.userId,
            { $set: changes },
            { new: true }
        )
            .select("-passwordHash")
            .lean();
        if (!user) {
            return NextResponse.json({ error: "Account not found." }, { status: 404 });
        }

        const response = NextResponse.json({ account: buildAccount(user) });

        // The name is kept inside the login cookie, so refresh it when it changes.
        if (user.name !== session.name) {
            const token = await createSessionToken({
                userId: session.userId,
                role: user.role,
                name: user.name,
            });
            response.cookies.set(SESSION_COOKIE, token, {
                httpOnly: true,
                sameSite: "lax",
                secure: process.env.NODE_ENV === "production",
                path: "/",
                maxAge: SESSION_MAX_AGE,
            });
        }

        return response;
    } catch (err) {
        console.error("Save account failed:", err);
        return NextResponse.json({ error: "Could not save your details." }, { status: 500 });
    }
}

// DELETE: permanently remove the account and everything that hangs off it.
// The password must be sent again. The user record goes last, so if anything
// fails half-way the person can still log in and try again.
export async function DELETE(request: Request) {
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

    if (session.role === "admin") {
        return NextResponse.json({ error: "Admin accounts cannot be deleted here." }, { status: 403 });
    }

    const { value, error } = parseDeleteRequest(body);
    if (!value) {
        return NextResponse.json({ error }, { status: 400 });
    }

    try {
        await connectDB();
        const user = await User.findById(session.userId);
        if (!user) {
            return NextResponse.json({ error: "Account not found." }, { status: 404 });
        }
        if (!(await bcrypt.compare(value.password, user.passwordHash))) {
            return NextResponse.json({ error: "That password is not correct." }, { status: 403 });
        }

        await deleteUserAndData(user);

        const response = NextResponse.json({ ok: true });
        response.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
        return response;
    } catch (err) {
        console.error("Delete account failed:", err);
        return NextResponse.json(
            { error: "Could not delete your account. Please try again." },
            { status: 500 }
        );
    }
}