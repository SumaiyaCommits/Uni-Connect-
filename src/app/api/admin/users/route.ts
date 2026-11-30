import { NextResponse } from "next/server";
import { requireAdmin } from "../../../../lib/adminGuard";
import { isApproved } from "../../../../lib/admin";
import { isRole } from "../../../../lib/auth";
import User from "../../../../models/User";

export const runtime = "nodejs";

const LIMIT = 500;

// GET ?role=faculty&status=pending&q=text: accounts for the admin to review.
export async function GET(request: Request) {
    try {
        const { denied } = await requireAdmin();
        if (denied) return denied;

        const params = new URL(request.url).searchParams;
        const role = params.get("role") ?? "";
        const status = params.get("status") ?? "";
        const q = (params.get("q") ?? "").trim().slice(0, 100);

        const filter: Record<string, unknown> = {};
        if (isRole(role)) filter.role = role;
        if (status === "pending") filter.approved = false;
        if (status === "approved") filter.approved = { $ne: false };
        if (q) {
            const text = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
            filter.$or = [{ name: text }, { email: text }];
        }

        const users = await User.find(filter)
            .select("name email role approved department universityId specialty createdAt")
            .sort({ createdAt: -1 })
            .limit(LIMIT)
            .lean();

        return NextResponse.json({
            users: users.map((u) => ({
                id: String(u._id),
                name: u.name,
                email: u.email,
                role: u.role,
                approved: isApproved(u),
                detail: u.department || u.specialty || "",
                universityId: u.universityId || "",
                createdAt: u.createdAt,
            })),
            limited: users.length === LIMIT,
        });
    } catch (error) {
        console.error("Admin users failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}