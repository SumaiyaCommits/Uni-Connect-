// Server-only: the check every admin route starts with.
import { NextResponse } from "next/server";
import { connectDB } from "./mongodb";
import { getSession } from "./session";
import User from "../models/User";

// Returns { session } for a real, current admin, or { denied } with the response to send.
// The database is checked too (not only the cookie), because these routes delete accounts.
export async function requireAdmin() {
    const session = await getSession();
    if (!session) {
        return { denied: NextResponse.json({ error: "Please log in." }, { status: 401 }) };
    }
    if (session.role !== "admin") {
        return { denied: NextResponse.json({ error: "Admins only." }, { status: 403 }) };
    }

    await connectDB();
    if (!(await User.exists({ _id: session.userId, role: "admin" }))) {
        return { denied: NextResponse.json({ error: "Admins only." }, { status: 403 }) };
    }
    return { session };
}