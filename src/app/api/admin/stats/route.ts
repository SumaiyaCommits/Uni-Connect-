import { NextResponse } from "next/server";
import { requireAdmin } from "../../../../lib/adminGuard";
import User from "../../../../models/User";
import Project from "../../../../models/Project";
import Application from "../../../../models/Application";
import Appointment from "../../../../models/appointment";

export const runtime = "nodejs";

// GET: the totals shown on the admin dashboard.
export async function GET() {
    try {
        const { denied } = await requireAdmin();
        if (denied) return denied;

        const [students, faculty, counsellors, admins, pendingFaculty, pendingCounsellors, projects, applications, appointments] =
            await Promise.all([
                User.countDocuments({ role: "student" }),
                User.countDocuments({ role: "faculty" }),
                User.countDocuments({ role: "counsellor" }),
                User.countDocuments({ role: "admin" }),
                User.countDocuments({ role: "faculty", approved: false }),
                User.countDocuments({ role: "counsellor", approved: false }),
                Project.countDocuments({}),
                Application.countDocuments({}),
                Appointment.countDocuments({}),
            ]);

        return NextResponse.json({
            users: { students, faculty, counsellors, admins, total: students + faculty + counsellors + admins },
            pending: { faculty: pendingFaculty, counsellors: pendingCounsellors, total: pendingFaculty + pendingCounsellors },
            projects,
            applications,
            appointments,
        });
    } catch (error) {
        console.error("Admin stats failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}