import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../../lib/mongodb";
import { getSession } from "../../../../../lib/session";
import { requireAdmin } from "../../../../../lib/adminGuard";
import { getChatBucket } from "../../../../../lib/gridfs";
import CourseMessage from "../../../../../models/CourseMessage";

export const runtime = "nodejs";

// GET: download the file shared in a chat message.
// Any student can download it (the chat is open to all students); admins can too.
export async function GET(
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
        if (!message || !message.attachment) {
            return NextResponse.json({ error: "File not found." }, { status: 404 });
        }

        const bucket = getChatBucket();
        const stored = await bucket.find({ _id: message.attachment.fileId }).toArray();
        if (stored.length === 0) {
            return NextResponse.json({ error: "The file is missing." }, { status: 404 });
        }

        const stream = Readable.toWeb(
            bucket.openDownloadStream(message.attachment.fileId)
        ) as unknown as ReadableStream;

        return new Response(stream, {
            headers: {
                "Content-Type": message.attachment.contentType || "application/octet-stream",
                "Content-Length": String(stored[0].length),
                // "attachment" makes the browser save the file instead of opening it.
                "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(message.attachment.name)}`,
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "private, no-store",
            },
        });
    } catch (error) {
        console.error("Chat file download failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}