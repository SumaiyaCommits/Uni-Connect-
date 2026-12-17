// Server-only: removes one account together with everything that hangs off it.
// Used by "delete my account" (Account settings) and by an admin removing a user.
import type mongoose from "mongoose";
import { getChatBucket, getMaterialsBucket, getProfileBucket } from "./gridfs";
import User from "../models/User";
import Project from "../models/Project";
import Application from "../models/Application";
import Appointment from "../models/appointment";
import Material from "../models/Material";
import Notification from "../models/Notification";
import Message from "../models/Message";
import CourseMessage from "../models/CourseMessage";
import PasswordReset from "../models/PasswordReset";

type Id = mongoose.Types.ObjectId;

// A file that is already gone is fine; anything else is logged and skipped so
// one bad file cannot stop the rest of the clean-up.
async function removeFile(bucket: mongoose.mongo.GridFSBucket, id: Id | null | undefined) {
    if (!id) return;
    try {
        await bucket.delete(id);
    } catch (err) {
        console.warn("Could not remove stored file:", String(id), err);
    }
}

// The user record goes last, so if anything fails half-way the account still
// exists and the removal can simply be tried again.
export async function deleteUserAndData(user: {
    _id: Id;
    role: string;
    photoFileId?: Id | null;
    cvFileId?: Id | null;
}) {
    const id = user._id;
    const profileFiles = getProfileBucket();
    const materialFiles = getMaterialsBucket();

    // Course materials they uploaded, and the files behind them.
    const uploads = await Material.find({ uploader: id }).select("fileId").lean();
    for (const upload of uploads) {
        await removeFile(materialFiles, upload.fileId);
    }
    await Material.deleteMany({ uploader: id });

    // Chat messages they wrote, and any files they shared in the chat.
    const sharedFiles = await CourseMessage.find({ sender: id, attachment: { $exists: true, $ne: null } })
        .select("attachment")
        .lean();
    const chatFiles = getChatBucket();
    for (const shared of sharedFiles) {
        await removeFile(chatFiles, shared.attachment?.fileId);
    }
    await CourseMessage.deleteMany({ sender: id });

    if (user.role === "student") {
        const applied = await Application.find({ student: id }).select("_id").lean();
        await Message.deleteMany({ application: { $in: applied.map((a) => a._id) } });
        await Application.deleteMany({ student: id });
        await Appointment.deleteMany({ student: id });
    }

    if (user.role === "faculty") {
        const projects = await Project.find({ faculty: id }).select("_id").lean();
        const projectIds = projects.map((p) => p._id);
        if (projectIds.length > 0) {
            const received = await Application.find({ project: { $in: projectIds } }).select("_id").lean();
            await Message.deleteMany({ application: { $in: received.map((a) => a._id) } });
            await Application.deleteMany({ project: { $in: projectIds } });
        }
        await Project.deleteMany({ faculty: id });
    }

    if (user.role === "counsellor") {
        await Appointment.deleteMany({ counsellor: id });
    }

    await Notification.deleteMany({ user: id });
    await PasswordReset.deleteMany({ user: id });

    await removeFile(profileFiles, user.photoFileId);
    await removeFile(profileFiles, user.cvFileId);

    await User.deleteOne({ _id: id });
}