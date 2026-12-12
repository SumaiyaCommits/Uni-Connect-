import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../lib/mongodb";
import { getSession } from "../../../../lib/session";
import CourseMessage from "../../../../models/CourseMessage";

// DELETE: a student removes a chat message THEY wrote.
export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (session.role !== "student") {
        return NextResponse.json({ error: "Students only." }, { status: 403 });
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
        if (String(message.sender) !== session.userId) {
            return NextResponse.json(
                { error: "You can only delete your own messages." },
                { status: 403 }
            );
        }

        await CourseMessage.deleteOne({ _id: id, sender: session.userId });
        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error("Delete course message failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}