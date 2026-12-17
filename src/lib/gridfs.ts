// GridFS stores the uploaded files inside MongoDB itself, so the files and
// the data live together and everyone on Atlas later sees the same files.
import mongoose from "mongoose";

export function getMaterialsBucket() {
    const db = mongoose.connection.db;
    if (!db) throw new Error("Database is not connected.");
    return new mongoose.mongo.GridFSBucket(db, { bucketName: "materials" });
}

// Files attached to course chat messages.
export function getChatBucket() {
    const db = mongoose.connection.db;
    if (!db) throw new Error("Database is not connected.");
    return new mongoose.mongo.GridFSBucket(db, { bucketName: "chatfiles" });
}

// Profile pictures and student CVs.
export function getProfileBucket() {
    const db = mongoose.connection.db;
    if (!db) throw new Error("Database is not connected.");
    return new mongoose.mongo.GridFSBucket(db, { bucketName: "profiles" });
}