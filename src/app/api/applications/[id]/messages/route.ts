import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../../lib/mongodb";
import { getSession } from "../../../../../lib/session";
import { notify } from "../../../../../lib/notify";
import { clip } from "../../../../../lib/notifications";
import { MAX_THREAD_SIZE, parseMessageText } from "../../../../../lib/messages";
import Application from "../../../../../models/Application";
import Project from "../../../../../models/Project";
import User from "../../../../../models/User";
import Message from "../../../../../models/Message";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

// Finds the application and checks the logged-in person belongs to it: the
// student who applied, or the faculty member who owns the project. Anyone
// else gets "not found", so the existence of an application is not revealed.
async function openThread(id: string, session: { userId: string; role: string }) {
    if (!mongoose.isValidObjectId(id)) {
        return { error: NextResponse.json({ error: "Invalid application." }, { status: 400 }) };
    }
    if (session.role !== "student" && session.role !== "faculty") {
        return { error: NextResponse.json({ error: "Not available for this role." }, { status: 403 }) };
    }

    const application = await Application.findById(id).lean();
    const notFound = NextResponse.json({ error: "Application not found." }, { status: 404 });
    if (!application) return { error: notFound };

    const project = await Project.findById(application.project).select("faculty title").lean();
    if (!project) return { error: notFound };

    const isStudent = session.role === "student" && String(application.student) === session.userId;
    const isFaculty = session.role === "faculty" && String(project.faculty) === session.userId;
    if (!isStudent && !isFaculty) return { error: notFound };

    return { application, project, otherId: isStudent ? project.faculty : application.student };
}

// GET: the conversation, oldest message first.
export async function GET(_request: Request, { params }: Context) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    const { id } = await params;

    try {
        await connectDB();
        const thread = await openThread(id, session);
        if (thread.error) return thread.error;

        const messages = await Message.find({ application: id })
            .sort({ createdAt: 1 })
            .limit(MAX_THREAD_SIZE)
            .lean();
        const people = await User.find({
            _id: { $in: [session.userId, thread.otherId] },
        })
            .select("name")
            .lean();
        const names = new Map(people.map((p) => [String(p._id), p.name]));

        return NextResponse.json(
            {
                otherName: names.get(String(thread.otherId)) ?? "the other person",
                full: messages.length >= MAX_THREAD_SIZE,
                messages: messages.map((m) => ({
                    id: String(m._id),
                    mine: String(m.sender) === session.userId,
                    senderName: names.get(String(m.sender)) ?? "Unknown",
                    text: m.text,
                    createdAt: m.createdAt,
                })),
            },
            { headers: { "Cache-Control": "no-store" } }
        );
    } catch (error) {
        console.error("Load messages failed:", error);
        return NextResponse.json({ error: "Could not load the messages." }, { status: 500 });
    }
}

// POST { text }: send a message to the other person on this application.
export async function POST(request: Request, { params }: Context) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    const { id } = await params;

    let body: Record<string, unknown> = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const { text, error } = parseMessageText(body);
    if (!text) {
        return NextResponse.json({ error }, { status: 400 });
    }

    try {
        await connectDB();
        const thread = await openThread(id, session);
        if (thread.error) return thread.error;

        if ((await Message.countDocuments({ application: id })) >= MAX_THREAD_SIZE) {
            return NextResponse.json(
                { error: "This conversation has reached its limit. Please continue by email." },
                { status: 409 }
            );
        }

        const message = await Message.create({ application: id, sender: session.userId, text });

        // Tell the other person. One unread pointer to the conversation is enough,
        // so a burst of messages does not fill their bell.
        const link =
            session.role === "student"
                ? `/three_faculty_portal/three_c_review_applications?application=${id}`
                : `/two_student_portal/two_c_my_applications?application=${id}`;
        await notify(thread.otherId, {
            type: "message",
            title: "New message",
            message: `${session.name || "Someone"} wrote: ${clip(text, 110)}`,
            link,
            skipIfUnread: true,
        });

        return NextResponse.json(
            {
                message: {
                    id: String(message._id),
                    mine: true,
                    senderName: session.name,
                    text: message.text,
                    createdAt: message.createdAt,
                },
            },
            { status: 201 }
        );
    } catch (err) {
        console.error("Send message failed:", err);
        return NextResponse.json({ error: "Could not send your message." }, { status: 500 });
    }
}
