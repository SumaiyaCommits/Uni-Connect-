import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import type mongoose from "mongoose";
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
import { getMaterialsBucket, getProfileBucket } from "../../../lib/gridfs";
import User from "../../../models/User";
import Project from "../../../models/Project";
import Application from "../../../models/Application";
import Appointment from "../../../models/appointment";
import Material from "../../../models/Material";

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

// A file that is already gone is fine; anything else is logged and skipped so
// one bad file cannot stop the rest of the clean-up.
async function removeFile(
    bucket: mongoose.mongo.GridFSBucket,
    id: mongoose.Types.ObjectId | null | undefined
) {
    if (!id) return;
    try {
        await bucket.delete(id);
    } catch (err) {
        console.warn("Could not remove stored file:", String(id), err);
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

        const id = user._id;
        const profileFiles = getProfileBucket();
        const materialFiles = getMaterialsBucket();

        // Course materials they uploaded, and the files behind them.
        const uploads = await Material.find({ uploader: id }).select("fileId").lean();
        for (const upload of uploads) {
            await removeFile(materialFiles, upload.fileId);
        }
        await Material.deleteMany({ uploader: id });

        if (user.role === "student") {
            await Application.deleteMany({ student: id });
            await Appointment.deleteMany({ student: id });
        }

        if (user.role === "faculty") {
            const projects = await Project.find({ faculty: id }).select("_id").lean();
            const projectIds = projects.map((p) => p._id);
            if (projectIds.length > 0) {
                await Application.deleteMany({ project: { $in: projectIds } });
            }
            await Project.deleteMany({ faculty: id });
        }

        if (user.role === "counsellor") {
            await Appointment.deleteMany({ counsellor: id });
        }

        await removeFile(profileFiles, user.photoFileId);
        await removeFile(profileFiles, user.cvFileId);

        await User.deleteOne({ _id: id });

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