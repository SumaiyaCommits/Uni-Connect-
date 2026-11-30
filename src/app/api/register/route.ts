import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { connectDB } from "../../../lib/mongodb";
import {
    PORTAL_PATH,
    SESSION_COOKIE,
    SESSION_MAX_AGE,
    createSessionToken,
} from "../../../lib/auth";
import { PENDING_MESSAGE, needsApproval } from "../../../lib/admin";
import { initialsOf } from "../../../lib/counselling";
import { notify } from "../../../lib/notify";
import { parseRegistration } from "../../../lib/register";
import User from "../../../models/User";

export const runtime = "nodejs";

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
            // Faculty and counsellors cannot log in until an admin approves them.
            ...(needsApproval(value.role) && { approved: false }),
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

        if (needsApproval(value.role)) {
            // Tell every admin there is someone to review. If this fails the account
            // is still created (admins also see it on their dashboard).
            try {
                const admins = await User.find({ role: "admin" }).select("_id").lean();
                const label = value.role === "faculty" ? "faculty" : "counsellor";
                await Promise.all(
                    admins.map((admin) =>
                        notify(admin._id, {
                            type: "account",
                            title: "New account to approve",
                            message: `${user.name} signed up as ${label} and is waiting for approval.`,
                            link: "/five_admin_portal",
                            skipIfUnread: true,
                        })
                    )
                );
            } catch (notifyError) {
                console.warn("Could not notify the admins:", notifyError);
            }
            return NextResponse.json({ role: user.role, pending: true, message: PENDING_MESSAGE }, { status: 201 });
        }

        // Students are logged straight in, the same way the login route does.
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