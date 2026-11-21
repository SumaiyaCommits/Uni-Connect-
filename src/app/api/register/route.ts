import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { connectDB } from "../../../lib/mongodb";
import {
    PORTAL_PATH,
    SESSION_COOKIE,
    SESSION_MAX_AGE,
    createSessionToken,
} from "../../../lib/auth";
import { initialsOf } from "../../../lib/counselling";
import { parseRegistration } from "../../../lib/register";
import User from "../../../models/User";

export const runtime = "nodejs";

// Faculty and counsellors need the invite code set in .env. Students sign up freely.
const INVITE_CODE_ENV = {
    faculty: "FACULTY_INVITE_CODE",
    counsellor: "COUNSELLOR_INVITE_CODE",
} as const;

function sameCode(given: string, expected: string) {
    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
    let body: Record<string, unknown> = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const { value, error } = parseRegistration(body);
    if (!value) {
        return NextResponse.json({ error }, { status: 400 });
    }

    if (value.role === "faculty" || value.role === "counsellor") {
        const label = value.role === "faculty" ? "Faculty" : "Counsellor";
        const expected = process.env[INVITE_CODE_ENV[value.role]]?.trim();

        // Closed on purpose when no code is set, so a missing setting never opens sign-up.
        if (!expected) {
            return NextResponse.json(
                { error: `${label} sign-up is not open yet. The invite code has not been set on the server.` },
                { status: 403 }
            );
        }
        if (!sameCode(value.inviteCode, expected)) {
            return NextResponse.json({ error: "That invite code is not valid." }, { status: 403 });
        }
    }

    try {
        await connectDB();
        await User.init(); // make sure the one-account-per-email index exists

        if (await User.exists({ email: value.email })) {
            return NextResponse.json(
                { error: "An account with this email already exists. Try logging in instead." },
                { status: 409 }
            );
        }
        if (
            value.role === "student" &&
            (await User.exists({ role: "student", universityId: value.universityId }))
        ) {
            return NextResponse.json(
                { error: "A student account with this ID already exists." },
                { status: 409 }
            );
        }

        const passwordHash = await bcrypt.hash(value.password, 10);

        const user = await User.create({
            name: value.name,
            email: value.email,
            passwordHash,
            role: value.role,
            ...(value.role === "student" && {
                universityId: value.universityId,
                department: value.department,
                cgpa: value.cgpa,
            }),
            ...(value.role === "faculty" && { department: value.department }),
            ...(value.role === "counsellor" && {
                initials: initialsOf(value.name),
                specialty: value.specialty,
                workDays: value.workDays,
                officeStart: value.officeStart,
                officeEnd: value.officeEnd,
            }),
        });

        // Log the new user straight in, the same way the login route does.
        const token = await createSessionToken({
            userId: user._id.toString(),
            role: user.role,
            name: user.name,
        });

        const response = NextResponse.json(
            { role: user.role, redirect: PORTAL_PATH[user.role] },
            { status: 201 }
        );

        response.cookies.set(SESSION_COOKIE, token, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
            maxAge: SESSION_MAX_AGE,
        });

        return response;
    } catch (err) {
        // 11000 = the unique index: someone registered this email a moment ago.
        if ((err as { code?: number }).code === 11000) {
            return NextResponse.json(
                { error: "An account with this email already exists. Try logging in instead." },
                { status: 409 }
            );
        }
        console.error("Register failed:", err);
        return NextResponse.json(
            { error: "Could not create your account. Please try again." },
            { status: 500 }
        );
    }
}