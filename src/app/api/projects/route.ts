import { NextResponse } from "next/server";
import { connectDB } from "../../../lib/mongodb";
import { getSession } from "../../../lib/session";
import { initialsOf } from "../../../lib/counselling";
import {
    PROJECT_DEFAULTS,
    categoryOf,
    parseProjectInput,
} from "../../../lib/projects";
import User from "../../../models/User";
import Project from "../../../models/Project";
import Application from "../../../models/Application";

// GET: faculty see their own projects; students see the open opportunities.
export async function GET() {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    try {
        await connectDB();

        if (session.role === "faculty") {
            const projects = await Project.find({ faculty: session.userId })
                .sort({ createdAt: -1 })
                .lean();

            const counts = await Application.aggregate<{ _id: unknown; total: number }>([
                { $match: { project: { $in: projects.map((p) => p._id) } } },
                { $group: { _id: "$project", total: { $sum: 1 } } },
            ]);
            const applicants = new Map(counts.map((c) => [String(c._id), c.total]));

            return NextResponse.json({
                projects: projects.map((p) => ({
                    id: String(p._id),
                    title: p.title,
                    description: p.description,
                    type: p.type,
                    domain: p.domain ?? "Other",
                    status: p.status ?? "pending",
                    course: p.course ?? "",
                    requiredSkills: p.requiredSkills ?? [],
                    minCgpa: p.minCgpa ?? 0,
                    availableSlots: p.availableSlots ?? 1,
                    archived: Boolean(p.archived),
                    applicants: applicants.get(String(p._id)) ?? 0,
                })),
            });
        }

        if (session.role === "student") {
            const projects = await Project.find({
                archived: false,
                status: { $ne: "complete" },
            })
                .sort({ createdAt: -1 })
                .lean();

            const faculty = await User.find({
                _id: { $in: projects.map((p) => p.faculty) },
            }).lean();
            const facultyById = new Map(faculty.map((f) => [String(f._id), f]));

            const mine = await Application.find({
                student: session.userId,
                project: { $in: projects.map((p) => p._id) },
            }).lean();
            const applied = new Set(mine.map((a) => String(a.project)));

            return NextResponse.json({
                projects: projects.map((p) => {
                    const owner = facultyById.get(String(p.faculty));
                    return {
                        id: String(p._id),
                        title: p.title,
                        description: p.description,
                        tag: p.type,
                        type: categoryOf(p.type),
                        domain: p.domain ?? "Other",
                        course: p.course ?? "",
                        requiredSkills: p.requiredSkills ?? [],
                        minCgpa: p.minCgpa ?? 0,
                        availableSlots: p.availableSlots ?? 1,
                        facultyName: owner?.name ?? "Faculty",
                        faculty: owner ? initialsOf(owner.name) : "F",
                        applied: applied.has(String(p._id)),
                    };
                }),
            });
        }

        return NextResponse.json({ error: "Not available for this role." }, { status: 403 });
    } catch (error) {
        console.error("List projects failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}

// POST: a faculty member creates a project.
export async function POST(request: Request) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (session.role !== "faculty") {
        return NextResponse.json({ error: "Only faculty can create projects." }, { status: 403 });
    }

    let body: Record<string, unknown> = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const { value, error } = parseProjectInput(body, false);
    if (error) {
        return NextResponse.json({ error }, { status: 400 });
    }

    try {
        await connectDB();
        const project = await Project.create({
            ...PROJECT_DEFAULTS,
            ...value,
            faculty: session.userId,
        });
        return NextResponse.json({ id: String(project._id) }, { status: 201 });
    } catch (err) {
        console.error("Create project failed:", err);
        return NextResponse.json({ error: "Could not save the project." }, { status: 500 });
    }
}