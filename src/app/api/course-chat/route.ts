import { NextResponse } from "next/server";
import { connectDB } from "../../../lib/mongodb";
import { getSession } from "../../../lib/session";
import { parseMessageText } from "../../../lib/messages";
import { ADMIN_CHAT_LIMIT, CHAT_PAGE_SIZE, isCourseCode } from "../../../lib/materials";
import { requireAdmin } from "../../../lib/adminGuard";
import User from "../../../models/User";
import Material from "../../../models/Material";
import CourseMessage from "../../../models/CourseMessage";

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
            })),
        });
    } catch (error) {
        console.error("Load course chat failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}

// POST { course, text }: a student writes in a course's chat.
export async function POST(request: Request) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (session.role !== "student") {
        return NextResponse.json({ error: "Students only." }, { status: 403 });
    }

    let body: Record<string, unknown> = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const course = (typeof body.course === "string" ? body.course : "").trim().toUpperCase();
    if (!isCourseCode(course)) {
        return NextResponse.json({ error: "Invalid course." }, { status: 400 });
    }
    const { text, error } = parseMessageText(body);
    if (text === undefined) {
        return NextResponse.json({ error }, { status: 400 });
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

        const message = await CourseMessage.create({ course, sender: session.userId, text });

        return NextResponse.json(
            {
                message: {
                    id: String(message._id),
                    text: message.text,
                    sentAt: message.createdAt,
                    senderName: session.name || "You",
                    mine: true,
                },
            },
            { status: 201 }
        );
    } catch (err) {
        console.error("Send course message failed:", err);
        return NextResponse.json({ error: "Could not send your message." }, { status: 500 });
    }
}