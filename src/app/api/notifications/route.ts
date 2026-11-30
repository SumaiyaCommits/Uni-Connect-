import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../lib/mongodb";
import { getSession } from "../../../lib/session";
import Notification from "../../../models/Notification";

export const runtime = "nodejs";

const LIST_SIZE = 30;

// GET: the newest notifications for the logged-in user, plus how many are unread.
export async function GET() {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    try {
        await connectDB();
        const [items, unreadCount] = await Promise.all([
            Notification.find({ user: session.userId })
                .sort({ createdAt: -1 })
                .limit(LIST_SIZE)
                .lean(),
            Notification.countDocuments({ user: session.userId, read: false }),
        ]);

        return NextResponse.json(
            {
                unreadCount,
                notifications: items.map((n) => ({
                    id: String(n._id),
                    type: n.type,
                    title: n.title,
                    message: n.message,
                    link: n.link ?? "",
                    read: n.read,
                    createdAt: n.createdAt,
                })),
            },
            { headers: { "Cache-Control": "no-store" } }
        );
    } catch (error) {
        console.error("Load notifications failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}

// PATCH { id } marks one notification as read, PATCH { all: true } marks every one.
export async function PATCH(request: Request) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    let body: { id?: unknown; all?: unknown } = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const one = typeof body.id === "string" && mongoose.isValidObjectId(body.id) ? body.id : null;
    if (!one && body.all !== true) {
        return NextResponse.json({ error: "Nothing to mark." }, { status: 400 });
    }

    try {
        await connectDB();
        // Always limited to the logged-in user's own notifications.
        await Notification.updateMany(
            one ? { _id: one, user: session.userId } : { user: session.userId, read: false },
            { $set: { read: true } }
        );
        const unreadCount = await Notification.countDocuments({ user: session.userId, read: false });
        return NextResponse.json({ unreadCount });
    } catch (error) {
        console.error("Mark notifications failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}