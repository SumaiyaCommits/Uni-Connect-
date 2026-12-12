import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

// One chat message in a course room (the room is the course code, for
// example "CSE327"). Every student can read and write in every room.
const courseMessageSchema = new Schema(
    {
        course: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
        sender: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
        text: { type: String, required: true, trim: true, maxlength: 1000 },
    },
    { timestamps: true }
);

courseMessageSchema.index({ course: 1, createdAt: -1 });

export type CourseMessageDoc = InferSchemaType<typeof courseMessageSchema>;

const CourseMessage: Model<CourseMessageDoc> =
    (mongoose.models.CourseMessage as Model<CourseMessageDoc>) ||
    mongoose.model<CourseMessageDoc>("CourseMessage", courseMessageSchema);

export default CourseMessage;