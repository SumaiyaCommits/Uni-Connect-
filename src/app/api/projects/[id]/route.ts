import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../lib/mongodb";
import { getSession } from "../../../../lib/session";
import { parseProjectInput } from "../../../../lib/projects";
import Project from "../../../../models/Project";

// PATCH: a faculty member edits, archives or restores THEIR OWN project.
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
        return NextResponse.json({ error: "Invalid project." }, { status: 400 });
    }

    let body: Record<string, unknown> = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const { value, error } = parseProjectInput(body, true);
    if (error) {
        return NextResponse.json({ error }, { status: 400 });
    }
    if (Object.keys(value).length === 0) {
        return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
    }

    try {
        await connectDB();

        // Only the faculty member who owns the project can change it.
        const updated = await Project.findOneAndUpdate(
            { _id: id, faculty: session.userId },
            { $set: value },
            { new: true }
        );

        if (!updated) {
            return NextResponse.json({ error: "Project not found." }, { status: 404 });
        }
        return NextResponse.json({ id });
    } catch (err) {
        console.error("Update project failed:", err);
        return NextResponse.json({ error: "Could not update the project." }, { status: 500 });
    }
}