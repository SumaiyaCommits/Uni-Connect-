import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../lib/mongodb";
import { getSession } from "../../../../lib/session";
import { toCsv, fileSlug } from "../../../../lib/csv";
import { APPLICATION_STATUSES } from "../../../../lib/projects";
import Project from "../../../../models/Project";
import Application from "../../../../models/Application";
import User from "../../../../models/User";

export const runtime = "nodejs";

const HEADER = [
    "Project",
    "Student name",
    "Student ID",
    "Email",
    "Department",
    "CGPA",
    "Skill match %",
    "Skills",
    "Status",
    "Applied on",
    "CV uploaded",
    "Statement",
];

// GET ?project=<id>&status=<status> (both optional): a faculty member downloads
// the applicants to THEIR projects as a CSV file for Excel or Google Sheets.
export async function GET(request: Request) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }
    if (session.role !== "faculty") {
        return NextResponse.json({ error: "Faculty only." }, { status: 403 });
    }

    const params = new URL(request.url).searchParams;
    const projectId = params.get("project");
    const status = params.get("status");

    if (projectId && !mongoose.isValidObjectId(projectId)) {
        return NextResponse.json({ error: "Invalid project." }, { status: 400 });
    }
    if (status && !(APPLICATION_STATUSES as readonly string[]).includes(status)) {
        return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }

    try {
        await connectDB();

        // Only this faculty member's own projects, whatever the URL says.
        const projects = await Project.find({
            faculty: session.userId,
            ...(projectId ? { _id: projectId } : {}),
        }).lean();
        if (projectId && projects.length === 0) {
            return NextResponse.json({ error: "Project not found." }, { status: 404 });
        }
        const titleById = new Map(projects.map((p) => [String(p._id), p.title]));

        const applications = await Application.find({
            project: { $in: projects.map((p) => p._id) },
            ...(status ? { status: status as (typeof APPLICATION_STATUSES)[number] } : {}),
        })
            .sort({ createdAt: -1 })
            .lean();
        const students = await User.find({ _id: { $in: applications.map((a) => a.student) } }).lean();
        const studentById = new Map(students.map((s) => [String(s._id), s]));

        const rows = applications.map((a) => {
            const s = studentById.get(String(a.student));
            return [
                titleById.get(String(a.project)) ?? "",
                s?.name ?? "Unknown student",
                s?.universityId ?? "",
                s?.email ?? "",
                s?.department ?? "",
                typeof s?.cgpa === "number" ? s.cgpa.toFixed(2) : "",
                a.matchPercent ?? 0,
                (a.skills ?? []).join("; "),
                a.status,
                a.createdAt ? new Date(a.createdAt).toISOString().slice(0, 10) : "",
                s?.cvFileId ? "Yes" : "No",
                a.statement,
            ];
        });

        const stamp = new Date().toISOString().slice(0, 10);
        const label = projectId ? fileSlug(projects[0].title, "project") : "all-projects";
        const filename = `applicants-${label}${status ? "-" + fileSlug(status) : ""}-${stamp}.csv`;

        return new NextResponse(toCsv(HEADER, rows), {
            headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": `attachment; filename="${filename}"`,
                "Cache-Control": "no-store",
            },
        });
    } catch (error) {
        console.error("Export applications failed:", error);
        return NextResponse.json({ error: "Could not create the file." }, { status: 500 });
    }
}
