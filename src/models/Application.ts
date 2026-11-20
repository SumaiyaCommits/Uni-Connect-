import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { APPLICATION_STATUSES } from "../lib/projects";

const applicationSchema = new Schema(
    {
        project: { type: Schema.Types.ObjectId, ref: "Project", required: true, index: true },
        student: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
        statement: { type: String, required: true, trim: true, maxlength: 1500 },
        skills: { type: [String], default: [] },
        matchPercent: { type: Number, min: 0, max: 100, default: 0 },
        status: { type: String, enum: APPLICATION_STATUSES, default: "Pending" },
    },
    { timestamps: true }
);

// A student can apply to each project only once.
applicationSchema.index({ project: 1, student: 1 }, { unique: true });

export type ApplicationDoc = InferSchemaType<typeof applicationSchema>;

const Application: Model<ApplicationDoc> =
    (mongoose.models.Application as Model<ApplicationDoc>) ||
    mongoose.model<ApplicationDoc>("Application", applicationSchema);

export default Application;