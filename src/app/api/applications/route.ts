import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../lib/mongodb";
import { getSession } from "../../../lib/session";
import { notify } from "../../../lib/notify";
import { initialsOf } from "../../../lib/counselling";
import {
    MAX_STATEMENT,
    MIN_STATEMENT,
    daysAgo,
    matchPercent,
    parseSkills,
} from "../../../lib/applications";
import User from "../../../models/User";
import Project from "../../../models/Project";
import Application from "../../../models/Application";

// GET: a student sees their own applications; a faculty member sees the
// applications sent to THEIR projects.
export async function GET() {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    try {
        await connectDB();

        if (session.role === "student") {
            const mine = await Application.find({ student: session.userId })
                .sort({ createdAt: -1 })
                .lean();
            const projects = await Project.find({
                _id: { $in: mine.map((a) => a.project) },
            }).lean();
            const projectById = new Map(projects.map((p) => [String(p._id), p]));
            const owners = await User.find({
                _id: { $in: projects.map((p) => p.faculty) },
            }).lean();
            const ownerById = new Map(owners.map((o) => [String(o._id), o]));

            return NextResponse.json({
                applications: mine.map((a) => {
                    const project = projectById.get(String(a.project));
                    const owner = project ? ownerById.get(String(project.faculty)) : undefined;
                    return {
                        id: String(a._id),
                        projectId: String(a.project),
                        title: project?.title ?? "Project removed",
                        tag: project?.type ?? "",
                        facultyName: owner?.name ?? "Faculty",
                        faculty: owner ? initialsOf(owner.name) : "F",
                        date: a.createdAt.toISOString().slice(0, 10),
                        status: a.status,
                        message: a.statement,
                    };
                }),
            });
        }

        if (session.role === "faculty") {
            const projects = await Project.find({ faculty: session.userId }).lean();
            const projectById = new Map(projects.map((p) => [String(p._id), p]));

            const received = await Application.find({
                project: { $in: projects.map((p) => p._id) },
            })
                .sort({ createdAt: -1 })
                .lean();
            const students = await User.find({
                _id: { $in: received.map((a) => a.student) },
            }).lean();
            const studentById = new Map(students.map((s) => [String(s._id), s]));

            return NextResponse.json({
                applications: received.map((a) => {
                    const student = studentById.get(String(a.student));
                    return {
                        id: String(a._id),
                        projectId: String(a.project),
                        project: projectById.get(String(a.project))?.title ?? "Project",
                        studentId: String(a.student),
                        photoUrl: student?.photoFileId
                            ? `/api/profile/file?kind=photo&u=${String(a.student)}&v=${String(student.photoFileId)}`
                            : "",
                        cv:
                            student?.cvFileId && student.cvName
                                ? { name: student.cvName, size: student.cvSize ?? 0 }
                                : null,
                        name: student?.name ?? "Unknown student",
                        email: student?.email ?? "",
                        year: student?.department ?? "",
                        cgpa: student?.cgpa ?? 0,
                        match: a.matchPercent ?? 0,
                        date: daysAgo(a.createdAt),
                        sop: a.statement,
                        skills: a.skills ?? [],
                        status: a.status,
                    };
                }),
            });
        }

        return NextResponse.json({ error: "Not available for this role." }, { status: 403 });
    } catch (error) {
        console.error("List applications failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}

// POST: a student applies to a project.
export async function POST(request: Request) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (session.role !== "student") {
        return NextResponse.json({ error: "Only students can apply." }, { status: 403 });
    }

    let body: { projectId?: unknown; statement?: unknown; skills?: unknown } = {};
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const projectId = typeof body.projectId === "string" ? body.projectId : "";
    const statement = typeof body.statement === "string" ? body.statement.trim() : "";
    const parsed = parseSkills(body.skills);

    if (!mongoose.isValidObjectId(projectId)) {
        return NextResponse.json({ error: "Invalid project." }, { status: 400 });
    }
    if (statement.length < MIN_STATEMENT || statement.length > MAX_STATEMENT) {
        return NextResponse.json(
            { error: `Please write between ${MIN_STATEMENT} and ${MAX_STATEMENT} characters about why you are interested.` },
            { status: 400 }
        );
    }
    if (parsed.error) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    try {
        await connectDB();
        await Application.init(); // make sure the one-application-per-project index exists

        const project = await Project.findById(projectId).lean();
        if (!project || project.archived || project.status === "complete") {
            return NextResponse.json({ error: "This project is no longer open." }, { status: 404 });
        }

        const student = await User.findById(session.userId).lean();
        const cgpa = student?.cgpa ?? 0;
        const minCgpa = project.minCgpa ?? 0;
        if (cgpa < minCgpa) {
            return NextResponse.json(
                { error: `This project requires a CGPA of at least ${minCgpa.toFixed(2)}. Yours is ${cgpa.toFixed(2)}.` },
                { status: 403 }
            );
        }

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

        const application = await Application.create({
            project: project._id,
            student: session.userId,
            statement,
            skills: parsed.skills,
            matchPercent: matchPercent(parsed.skills, project.requiredSkills ?? []),
            status: "Pending",
        });

        await notify(project.faculty, {
            type: "application",
            title: "New application",
            message: `${student?.name ?? session.name} applied to "${project.title}".`,
            link: "/three_faculty_portal/three_c_review_applications",
        });

        return NextResponse.json(
            { id: String(application._id), status: application.status },
            { status: 201 }
        );
    } catch (error) {
        // 11000 = the unique index: this student already applied to this project.
        if ((error as { code?: number }).code === 11000) {
            return NextResponse.json(
                { error: "You have already applied to this project." },
                { status: 409 }
            );
        }
        console.error("Apply failed:", error);
        return NextResponse.json({ error: "Could not submit the application." }, { status: 500 });
    }
}