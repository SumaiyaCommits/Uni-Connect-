import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../lib/mongodb";
import { getSession } from "../../../../lib/session";
import { notify } from "../../../../lib/notify";
import Project from "../../../../models/Project";
import Application from "../../../../models/Application";
import Message from "../../../../models/Message";
import { WITHDRAWABLE_STATUSES, canWithdraw } from "../../../../lib/applications";

// Statuses a faculty member is allowed to set.
const FACULTY_STATUSES = ["Under review", "Shortlisted", "Approved", "Rejected"];

// PATCH: a faculty member updates an application sent to THEIR project.
export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (session.role !== "faculty") {
        return NextResponse.json({ error: "Faculty only." }, { status: 403 });
    }

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Invalid application." }, { status: 400 });
    }

    let body: { status?: unknown } = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    const status = String(body.status);
    if (!FACULTY_STATUSES.includes(status)) {
        return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }

    try {
        await connectDB();

        const application = await Application.findById(id);
        if (!application) {
            return NextResponse.json({ error: "Application not found." }, { status: 404 });
        }

        // Only the faculty member who owns the project may decide.
        const project = await Project.findOne({
            _id: application.project,
            faculty: session.userId,
        }).lean();
        if (!project) {
            return NextResponse.json({ error: "Application not found." }, { status: 404 });
        }

        // Do not approve more students than the project has slots for.
        if (status === "Approved" && application.status !== "Approved") {
            const approved = await Application.countDocuments({
                project: project._id,
                status: "Approved",
            });
            if (approved >= (project.availableSlots ?? 1)) {
                return NextResponse.json(
                    { error: "All slots for this project are already filled." },
                    { status: 409 }
                );
            }
        }

        const previous = application.status;
        application.status = status as (typeof application)["status"];
        await application.save();

        if (previous !== status) {
            await notify(application.student, {
                type: "application",
                title: "Application update",
                message: `Your application to "${project.title}" is now ${status}.`,
                link: "/two_student_portal/two_c_my_applications",
            });
        }

        return NextResponse.json({ id, status: application.status });
    } catch (error) {
        console.error("Update application failed:", error);
        return NextResponse.json({ error: "Could not update the application." }, { status: 500 });
    }
}

// DELETE: a student withdraws THEIR OWN application, until a decision is made.
// The record is removed, so the student can apply to the project again later.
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
        return NextResponse.json({ error: "Invalid application." }, { status: 400 });
    }

    try {
        await connectDB();

        const application = await Application.findOne({ _id: id, student: session.userId }).lean();
        if (!application) {
            return NextResponse.json({ error: "Application not found." }, { status: 404 });
        }
        if (!canWithdraw(application.status)) {
            return NextResponse.json(
                { error: "This application has already been decided, so it cannot be withdrawn." },
                { status: 409 }
            );
        }

        // The status check is repeated so a decision made a moment ago is not undone.
        const removed = await Application.findOneAndDelete({
            _id: id,
            student: session.userId,
            status: { $in: WITHDRAWABLE_STATUSES },
        });
        if (!removed) {
            return NextResponse.json(
                { error: "This application was just decided, so it cannot be withdrawn." },
                { status: 409 }
            );
        }

        await Message.deleteMany({ application: id });

        const project = await Project.findById(application.project).select("faculty title").lean();
        if (project) {
            await notify(project.faculty, {
                type: "application",
                title: "Application withdrawn",
                message: `${session.name || "A student"} withdrew their application to "${project.title}".`,
                link: "/three_faculty_portal/three_c_review_applications",
            });
        }

        return NextResponse.json({ id });
    } catch (error) {
        console.error("Withdraw application failed:", error);
        return NextResponse.json({ error: "Could not withdraw the application." }, { status: 500 });
    }
}