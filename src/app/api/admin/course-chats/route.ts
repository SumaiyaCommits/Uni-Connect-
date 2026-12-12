import { NextResponse } from "next/server";
import { connectDB } from "../../../../lib/mongodb";
import { requireAdmin } from "../../../../lib/adminGuard";
import CourseMessage from "../../../../models/CourseMessage";

// GET (admins only): every course chat room with its message count, busiest recent first.
export async function GET() {
    const { denied } = await requireAdmin();
    if (denied) return denied;

    try {
        await connectDB();

        const rows = await CourseMessage.aggregate<{ _id: string; count: number; lastAt: Date }>([
            { $group: { _id: "$course", count: { $sum: 1 }, lastAt: { $max: "$createdAt" } } },
            { $sort: { lastAt: -1 } },
        ]);

        return NextResponse.json({
            rooms: rows.map((r) => ({ course: r._id, count: r.count, lastAt: r.lastAt })),
        });
    } catch (error) {
        console.error("Load course chats failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}