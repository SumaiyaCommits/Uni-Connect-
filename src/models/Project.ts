import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import {
    DOMAINS,
    PROJECT_STATUSES,
    PROJECT_TYPES,
} from "../lib/projects";

const projectSchema = new Schema(
    {
        faculty: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
        title: { type: String, required: true, trim: true, maxlength: 120 },
        description: { type: String, required: true, trim: true, maxlength: 3000 },
        type: { type: String, enum: PROJECT_TYPES, required: true },
        domain: { type: String, enum: DOMAINS, default: "Other" },
        status: { type: String, enum: PROJECT_STATUSES, default: "pending" },
        course: { type: String, trim: true, default: "" },
        requiredSkills: { type: [String], default: [] },
        minCgpa: { type: Number, min: 0, max: 4, default: 0 },
        availableSlots: { type: Number, min: 1, max: 999, default: 1 },
        archived: { type: Boolean, default: false },
    },
    { timestamps: true }
);

export type ProjectDoc = InferSchemaType<typeof projectSchema>;

const Project: Model<ProjectDoc> =
    (mongoose.models.Project as Model<ProjectDoc>) ||
    mongoose.model<ProjectDoc>("Project", projectSchema);

export default Project;