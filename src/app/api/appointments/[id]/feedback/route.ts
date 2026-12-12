import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../../lib/mongodb";
import { getSession } from "../../../../../lib/session";
import { notify } from "../../../../../lib/notify";
import { describeSlot } from "../../../../../lib/notifications";
import { hasStarted, parseFeedback } from "../../../../../lib/counselling";
import Appointment from "../../../../../models/appointment";

// PUT { rating, comment? }: a student rates one of THEIR OWN approved sessions,
// once the session has started. Sending it again replaces the earlier rating.
export async function PUT(
    request: Request,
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
        return NextResponse.json({ error: "Invalid appointment." }, { status: 400 });
    }

    let body: Record<string, unknown> = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    const { rating, comment, error } = parseFeedback(body);
    if (rating === undefined) {
        return NextResponse.json({ error }, { status: 400 });
    }

    try {
        await connectDB();

        const current = await Appointment.findOne({ _id: id, student: session.userId }).lean();
        if (!current) {
            return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
        }
        if (current.status !== "Approved") {
            return NextResponse.json(
                { error: "You can only rate approved sessions." },
                { status: 409 }
            );
        }
        if (!hasStarted(current.date, current.start)) {
            return NextResponse.json(
                { error: "You can rate this session after it has started." },
                { status: 409 }
            );
        }

        const updated = await Appointment.findOneAndUpdate(
            { _id: id, student: session.userId, status: "Approved" },
            { rating, feedback: comment ?? "" },
            { new: true }
        );
        if (!updated) {
            return NextResponse.json(
                { error: "This session was just changed. Please refresh and try again." },
                { status: 409 }
            );
        }

        if (current.rating !== rating || (current.feedback ?? "") !== (comment ?? "")) {
            await notify(current.counsellor, {
                type: "feedback",
                title: "New session feedback",
                message: `${session.name || "A student"} rated your session on ${describeSlot(current.date, current.start)} ${rating}/5.`,
                link: "/four_counsellor_portal",
            });
        }

        return NextResponse.json({ rating: updated.rating ?? rating, feedback: updated.feedback ?? "" });
    } catch (err) {
        console.error("Save feedback failed:", err);
        return NextResponse.json({ error: "Could not save your feedback." }, { status: 500 });
    }
}