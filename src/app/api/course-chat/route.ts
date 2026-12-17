import { NextResponse } from "next/server";
import { connectDB } from "../../../lib/mongodb";
import { getSession } from "../../../lib/session";
import { parseMessageText } from "../../../lib/messages";
import {
    ADMIN_CHAT_LIMIT,
    CHAT_PAGE_SIZE,
    MAX_FILE_BYTES,
    cleanFileName,
    isAllowedFile,
    isCourseCode,
} from "../../../lib/materials";
import { getChatBucket } from "../../../lib/gridfs";
import { requireAdmin } from "../../../lib/adminGuard";
import User from "../../../models/User";
import Material from "../../../models/Material";
import CourseMessage from "../../../models/CourseMessage";

export const runtime = "nodejs";

// GET ?course=CSE327: the latest messages in that course's chat, oldest first.
// Students read the chat; admins read it too (with each sender's email) so they can moderate it.
export async function GET(request: Request) {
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

    const course = (new URL(request.url).searchParams.get("course") ?? "").trim().toUpperCase();
    if (!isCourseCode(course)) {
        return NextResponse.json({ error: "Invalid course." }, { status: 400 });
    }

    try {
        await connectDB();

        const latest = await CourseMessage.find({ course })
            .sort({ createdAt: -1, _id: -1 })
            .limit(isAdmin ? ADMIN_CHAT_LIMIT : CHAT_PAGE_SIZE)
            .lean();
        latest.reverse();

        const senders = await User.find({ _id: { $in: latest.map((m) => m.sender) } })
            .select("name email")
            .lean();
        const people = new Map(senders.map((u) => [String(u._id), u]));

        return NextResponse.json({
            messages: latest.map((m) => ({
                id: String(m._id),
                text: m.text,
                sentAt: m.createdAt,
                senderName: people.get(String(m.sender))?.name ?? "A student",
                ...(isAdmin ? { senderEmail: people.get(String(m.sender))?.email ?? "" } : {}),
                mine: String(m.sender) === session.userId,
                ...(m.attachment
                    ? { attachment: { name: m.attachment.name, size: m.attachment.size } }
                    : {}),
            })),
        });
    } catch (error) {
        console.error("Load course chat failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}

// POST: a student writes in a course's chat, with text, a file, or both.
//   - JSON { course, text }                         for a text-only message
//   - multipart form (course, text, file)           for a message with a file
export async function POST(request: Request) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (session.role !== "student") {
        return NextResponse.json({ error: "Students only." }, { status: 403 });
    }

    let rawCourse = "";
    let rawText = "";
    let file: File | null = null;

    if ((request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
        let form: FormData;
        try {
            form = await request.formData();
        } catch {
            return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
        }
        rawCourse = String(form.get("course") ?? "");
        rawText = String(form.get("text") ?? "");
        const picked = form.get("file");
        if (picked instanceof File && picked.size > 0) file = picked;
    } else {
        let body: Record<string, unknown> = {};
        try {
            body = await request.json();
        } catch {
            return NextResponse.json({ error: "Invalid request." }, { status: 400 });
        }
        rawCourse = typeof body.course === "string" ? body.course : "";
        rawText = typeof body.text === "string" ? body.text : "";
    }

    const course = rawCourse.trim().toUpperCase();
    if (!isCourseCode(course)) {
        return NextResponse.json({ error: "Invalid course." }, { status: 400 });
    }

    // Text is needed unless a file is attached.
    let text = "";
    if (rawText.trim() || !file) {
        const parsed = parseMessageText({ text: rawText });
        if (parsed.text === undefined) {
            return NextResponse.json({ error: parsed.error }, { status: 400 });
        }
        text = parsed.text;
    }

    if (file) {
        if (file.size > MAX_FILE_BYTES) {
            return NextResponse.json({ error: "That file is larger than 10 MB." }, { status: 413 });
        }
        if (!isAllowedFile(file.name)) {
            return NextResponse.json(
                { error: "That file type is not allowed. Use PDF, Word, PowerPoint, Excel, text, zip or an image." },
                { status: 400 }
            );
        }
    }

    try {
        await connectDB();

        // A chat room exists only for a course that has materials or earlier messages,
        // so nobody can create rooms by typing random names.
        const known =
            (await Material.exists({ course })) || (await CourseMessage.exists({ course }));
        if (!known) {
            return NextResponse.json({ error: "That course was not found." }, { status: 404 });
        }

        let attachment:
            | { fileId: import("mongoose").Types.ObjectId; name: string; contentType: string; size: number }
            | undefined;
        const bucket = file ? getChatBucket() : null;

        if (file && bucket) {
            const name = cleanFileName(file.name);
            const contentType = file.type || "application/octet-stream";
            const buffer = Buffer.from(await file.arrayBuffer());
            const fileId = await new Promise<import("mongoose").Types.ObjectId>((resolve, reject) => {
                const upload = bucket.openUploadStream(name, {
                    metadata: { sender: session.userId, contentType },
                });
                upload.on("error", reject);
                upload.on("finish", () => resolve(upload.id as import("mongoose").Types.ObjectId));
                upload.end(buffer);
            });
            attachment = { fileId, name, contentType, size: file.size };
        }

        let message;
        try {
            message = await CourseMessage.create({
                course,
                sender: session.userId,
                text,
                ...(attachment ? { attachment } : {}),
            });
        } catch (error) {
            if (attachment && bucket) await bucket.delete(attachment.fileId).catch(() => { }); // no orphan file
            throw error;
        }

        return NextResponse.json(
            {
                message: {
                    id: String(message._id),
                    text: message.text,
                    sentAt: message.createdAt,
                    senderName: session.name || "You",
                    mine: true,
                    ...(attachment ? { attachment: { name: attachment.name, size: attachment.size } } : {}),
                },
            },
            { status: 201 }
        );
    } catch (err) {
        console.error("Send course message failed:", err);
        return NextResponse.json({ error: "Could not send your message." }, { status: 500 });
    }
}