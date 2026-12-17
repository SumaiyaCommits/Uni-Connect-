import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../lib/mongodb";
import { getSession } from "../../../../lib/session";
import { requireAdmin } from "../../../../lib/adminGuard";
import { getChatBucket } from "../../../../lib/gridfs";
import CourseMessage from "../../../../models/CourseMessage";

export const runtime = "nodejs";

// DELETE: a student removes a chat message THEY wrote; an admin can remove any message.
// A file shared in the message is removed with it.
export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    const isAdmin = session.role === "admin";
    if (session.role !== "student" && !isAdmin) {
        return NextResponse.json({ error: "Students and admins only." }, { status: 403 });
    }
    if (isAdmin) {
        const { denied } = await requireAdmin();
        if (denied) return denied;
    }

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Invalid message." }, { status: 400 });
    }

    try {
        await connectDB();

        const message = await CourseMessage.findById(id).lean();
        if (!message) {
            return NextResponse.json({ error: "Message not found." }, { status: 404 });
        }
        if (!isAdmin && String(message.sender) !== session.userId) {
            return NextResponse.json(
                { error: "You can only delete your own messages." },
                { status: 403 }
            );
        }

        await CourseMessage.deleteOne(isAdmin ? { _id: id } : { _id: id, sender: session.userId });
        if (message.attachment?.fileId) {
            await getChatBucket().delete(message.attachment.fileId).catch(() => { });
        }
        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error("Delete course message failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}