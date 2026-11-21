import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "../../../../lib/mongodb";
import { getSession } from "../../../../lib/session";
import { getProfileBucket } from "../../../../lib/gridfs";
import { cleanFileName } from "../../../../lib/materials";
import {
    MAX_CV_BYTES,
    MAX_PHOTO_BYTES,
    buildProfile,
    isCvFile,
    isPhotoFile,
    photoContentType,
} from "../../../../lib/profile";
import User from "../../../../models/User";
import Project from "../../../../models/Project";
import Application from "../../../../models/Application";

export const runtime = "nodejs";

type Kind = "photo" | "cv";

function kindOf(value: unknown): Kind | null {
    return value === "photo" || value === "cv" ? value : null;
}

// GET ?kind=photo&u=<userId>: any logged-in user can see a profile picture.
// GET ?kind=cv: a student downloads their own CV. A faculty member can
// download it with &u=<studentId>, but only for a student who applied to
// one of their projects.
export async function GET(request: Request) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    const params = new URL(request.url).searchParams;
    const kind = kindOf(params.get("kind"));
    if (!kind) {
        return NextResponse.json({ error: "Unknown file." }, { status: 400 });
    }
    if (kind === "cv" && session.role === "counsellor") {
        return NextResponse.json({ error: "Not available for this role." }, { status: 403 });
    }

    const requested = params.get("u");
    const validRequested =
        requested && mongoose.isValidObjectId(requested) ? requested : null;
    const facultyOpensCv = kind === "cv" && session.role === "faculty";

    if (facultyOpensCv && !validRequested) {
        return NextResponse.json({ error: "Choose a student." }, { status: 400 });
    }

    // Pictures can belong to anyone. A CV belongs to its student; a student
    // always gets their own, and a faculty member gets the one they asked for.
    let ownerId = session.userId;
    if (validRequested && (kind === "photo" || facultyOpensCv)) {
        ownerId = validRequested;
    }

    try {
        await connectDB();

        if (facultyOpensCv) {
            const projects = await Project.find({ faculty: session.userId })
                .select("_id")
                .lean();
            const applied = await Application.exists({
                student: ownerId,
                project: { $in: projects.map((p) => p._id) },
            });
            if (!applied) {
                return NextResponse.json(
                    { error: "You can only open the CV of a student who applied to one of your projects." },
                    { status: 403 }
                );
            }
        }

        const user = await User.findById(ownerId)
            .select("photoFileId cvFileId cvName")
            .lean();
        const fileId = kind === "photo" ? user?.photoFileId : user?.cvFileId;
        if (!fileId) {
            return NextResponse.json({ error: "No file." }, { status: 404 });
        }

        const bucket = getProfileBucket();
        const stored = await bucket.find({ _id: fileId }).toArray();
        if (stored.length === 0) {
            return NextResponse.json({ error: "The file is missing." }, { status: 404 });
        }

        const stream = Readable.toWeb(
            bucket.openDownloadStream(fileId)
        ) as unknown as ReadableStream;

        const headers: Record<string, string> = {
            "Content-Length": String(stored[0].length),
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        };

        if (kind === "photo") {
            headers["Content-Type"] = photoContentType(stored[0].filename);
            // The picture address changes on every upload, so it can be cached.
            headers["Cache-Control"] = "private, max-age=3600";
        } else {
            headers["Content-Type"] = "application/octet-stream";
            headers["Content-Disposition"] =
                `attachment; filename*=UTF-8''${encodeURIComponent(user?.cvName || stored[0].filename)}`;
            headers["Cache-Control"] = "private, no-store";
        }

        return new Response(stream, { headers });
    } catch (error) {
        console.error("Profile file download failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}

// POST (form data: kind, file): upload or replace your picture or CV.
export async function POST(request: Request) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    let form: FormData;
    try {
        form = await request.formData();
    } catch {
        return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
    }

    const kind = kindOf(form.get("kind"));
    const file = form.get("file");
    if (!kind) {
        return NextResponse.json({ error: "Unknown file." }, { status: 400 });
    }
    if (kind === "cv" && session.role !== "student") {
        return NextResponse.json({ error: "Only students can upload a CV." }, { status: 403 });
    }
    if (!(file instanceof File) || file.size === 0) {
        return NextResponse.json({ error: "Please choose a file." }, { status: 400 });
    }

    if (kind === "photo") {
        if (!isPhotoFile(file.name) || !file.type.startsWith("image/")) {
            return NextResponse.json(
                { error: "Please choose a JPG, PNG or WEBP picture." },
                { status: 400 }
            );
        }
        if (file.size > MAX_PHOTO_BYTES) {
            return NextResponse.json({ error: "That picture is larger than 2 MB." }, { status: 413 });
        }
    } else {
        if (!isCvFile(file.name)) {
            return NextResponse.json(
                { error: "Please choose a PDF, DOC, DOCX, PPT, PPTX, ZIP or TXT file." },
                { status: 400 }
            );
        }
        if (file.size > MAX_CV_BYTES) {
            return NextResponse.json({ error: "That file is larger than 10 MB." }, { status: 413 });
        }
    }

    try {
        await connectDB();

        const fileName = cleanFileName(file.name);
        const buffer = Buffer.from(await file.arrayBuffer());
        const bucket = getProfileBucket();

        const fileId = await new Promise<mongoose.Types.ObjectId>((resolve, reject) => {
            const upload = bucket.openUploadStream(fileName, {
                metadata: { owner: session.userId, kind },
            });
            upload.on("error", reject);
            upload.on("finish", () => resolve(upload.id as mongoose.Types.ObjectId));
            upload.end(buffer);
        });

        try {
            const before = await User.findById(session.userId)
                .select("photoFileId cvFileId")
                .lean();

            const update =
                kind === "photo"
                    ? { photoFileId: fileId }
                    : { cvFileId: fileId, cvName: fileName, cvSize: file.size };

            const user = await User.findByIdAndUpdate(
                session.userId,
                { $set: update },
                { new: true }
            )
                .select("-passwordHash")
                .lean();
            if (!user) throw new Error("Account not found.");

            // Remove the file this one replaces, so old uploads do not pile up.
            const old = kind === "photo" ? before?.photoFileId : before?.cvFileId;
            if (old) await bucket.delete(old).catch(() => { });

            return NextResponse.json({ profile: buildProfile(user) });
        } catch (error) {
            await bucket.delete(fileId).catch(() => { }); // do not leave an orphan file
            throw error;
        }
    } catch (error) {
        console.error("Profile upload failed:", error);
        return NextResponse.json({ error: "Upload failed. Please try again." }, { status: 500 });
    }
}

// DELETE ?kind=photo|cv: remove your picture or CV.
export async function DELETE(request: Request) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "Please log in." }, { status: 401 });
    }

    const kind = kindOf(new URL(request.url).searchParams.get("kind"));
    if (!kind) {
        return NextResponse.json({ error: "Unknown file." }, { status: 400 });
    }
    if (kind === "cv" && session.role !== "student") {
        return NextResponse.json({ error: "Students only." }, { status: 403 });
    }

    try {
        await connectDB();

        const before = await User.findById(session.userId)
            .select("photoFileId cvFileId")
            .lean();
        const old = kind === "photo" ? before?.photoFileId : before?.cvFileId;

        const unset =
            kind === "photo"
                ? { photoFileId: "" }
                : { cvFileId: "", cvName: "", cvSize: "" };

        const user = await User.findByIdAndUpdate(
            session.userId,
            { $unset: unset },
            { new: true }
        )
            .select("-passwordHash")
            .lean();
        if (!user) {
            return NextResponse.json({ error: "Account not found." }, { status: 404 });
        }

        if (old) await getProfileBucket().delete(old).catch(() => { });

        return NextResponse.json({ profile: buildProfile(user) });
    } catch (error) {
        console.error("Profile file delete failed:", error);
        return NextResponse.json({ error: "Server error." }, { status: 500 });
    }
}