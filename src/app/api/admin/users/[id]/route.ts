import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { requireAdmin } from "../../../../../lib/adminGuard";
import { APPROVAL_ROLES } from "../../../../../lib/admin";
import { deleteUserAndData } from "../../../../../lib/deleteAccount";
import { sendMail, siteUrl } from "../../../../../lib/mailer";
import { notify } from "../../../../../lib/notify";
import User from "../../../../../models/User";

export const runtime = "nodejs";

// PATCH { approved: true }: lets a waiting faculty or counsellor account log in.
export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Invalid account." }, { status: 400 });
    }

    try {
        const { denied } = await requireAdmin();
        if (denied) return denied;

        let body: Record<string, unknown> = {};
        try {
            body = await request.json();
        } catch {
            // handled below
        }
        if (body.approved !== true) {
            return NextResponse.json({ error: "Only approving is supported." }, { status: 400 });
        }

        // One atomic step, so two admins clicking at once cannot both "approve".
        const user = await User.findOneAndUpdate(
            { _id: id, role: { $in: APPROVAL_ROLES }, approved: false },
            { $set: { approved: true } },
            { new: true }
        );
        if (!user) {
            const exists = await User.exists({ _id: id });
            return NextResponse.json(
                { error: exists ? "That account does not need approval." : "Account not found." },
                { status: exists ? 409 : 404 }
            );
        }

        await notify(user._id, {
            type: "account",
            title: "Account approved",
            message: "An admin approved your account. Welcome to UniConnect!",
        });

        const origin = siteUrl(request);
        sendMail({
            to: user.email,
            subject: "Your UniConnect account was approved",
            text:
                `Hello ${user.name},\n\nAn admin approved your UniConnect account. You can log in now` +
                (origin ? `:\n\n${origin}/one_login_page\n` : ".\n"),
        }).catch((error) => console.error("Could not send the approval email:", error));

        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error("Approve account failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}

// DELETE: removes a student, faculty or counsellor account and everything that belongs to it.
// Used both to reject a waiting sign-up and to remove an existing account.
export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Invalid account." }, { status: 400 });
    }

    try {
        const { session, denied } = await requireAdmin();
        if (denied) return denied;

        if (id === session.userId) {
            return NextResponse.json({ error: "You cannot remove your own account." }, { status: 400 });
        }

        const user = await User.findById(id);
        if (!user) {
            return NextResponse.json({ error: "Account not found." }, { status: 404 });
        }
        if (user.role === "admin") {
            return NextResponse.json({ error: "Admin accounts cannot be removed here." }, { status: 403 });
        }

        const wasWaiting = user.approved === false;
        const { email, name } = user;
        await deleteUserAndData(user);

        if (wasWaiting) {
            sendMail({
                to: email,
                subject: "Your UniConnect sign-up was not approved",
                text: `Hello ${name},\n\nYour UniConnect sign-up was not approved, so the account has been removed.\n`,
            }).catch((error) => console.error("Could not send the rejection email:", error));
        }

        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error("Remove account failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}