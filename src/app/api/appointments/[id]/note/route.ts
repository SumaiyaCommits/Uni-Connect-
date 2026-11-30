import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../../lib/mongodb";
import { getSession } from "../../../../../lib/session";
import { notify } from "../../../../../lib/notify";
import { describeSlot } from "../../../../../lib/notifications";
import { parseNote } from "../../../../../lib/counselling";
import Appointment from "../../../../../models/appointment";

// PUT { note }: a counsellor writes (or clears, with "") the note the student
// sees on one of THEIR approved sessions.
export async function PUT(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (session.role !== "counsellor") {
        return NextResponse.json({ error: "Counsellors only." }, { status: 403 });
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
    const { note, error } = parseNote(body);
    if (note === undefined) {
        return NextResponse.json({ error }, { status: 400 });
    }

    try {
        await connectDB();

        const current = await Appointment.findOne({ _id: id, counsellor: session.userId }).lean();
        if (!current) {
            return NextResponse.json({ error: "Appointment not found." }, { status: 404 });
        }
        if (current.status !== "Approved") {
            return NextResponse.json(
                { error: "Notes can only be added to approved sessions." },
                { status: 409 }
            );
        }

        // The status is checked again so a change made in between is not overwritten.
        const updated = await Appointment.findOneAndUpdate(
            { _id: id, counsellor: session.userId, status: "Approved" },
            { note },
            { new: true }
        );
        if (!updated) {
            return NextResponse.json(
                { error: "This appointment was just changed. Please refresh and try again." },
                { status: 409 }
            );
        }

        if (note && note !== (current.note ?? "")) {
            await notify(current.student, {
                type: "booking",
                title: "Counselling note",
                message: `${session.name || "Your counsellor"} left a note for your session on ${describeSlot(current.date, current.start)}.`,
                link: "/two_student_portal/student-counselling",
            });
        }

        return NextResponse.json({ note: updated.note ?? "" });
    } catch (err) {
        console.error("Save note failed:", err);
        return NextResponse.json({ error: "Could not save the note." }, { status: 500 });
    }
}