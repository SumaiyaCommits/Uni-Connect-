import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

// A file shared in the chat (the file itself is stored in GridFS, bucket "chatfiles").
const attachmentSchema = new Schema(
    {
        fileId: { type: Schema.Types.ObjectId, required: true },
        name: { type: String, required: true },
        contentType: { type: String, default: "application/octet-stream" },
        size: { type: Number, required: true },
    },
    { _id: false }
);

// One chat message in a course room (the room is the course code, for
// example "CSE327"). Every student can read and write in every room.
// A message has text, a file, or both.
const courseMessageSchema = new Schema(
    {
        course: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
        sender: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
        text: { type: String, trim: true, maxlength: 1000, default: "" },
        attachment: { type: attachmentSchema, default: undefined },
    },
    { timestamps: true }
);

courseMessageSchema.pre("validate", function () {
    if (!this.text && !this.attachment) {
        this.invalidate("text", "A message needs some text or a file.");
    }
});

courseMessageSchema.index({ course: 1, createdAt: -1 });

export type CourseMessageDoc = InferSchemaType<typeof courseMessageSchema>;

const CourseMessage: Model<CourseMessageDoc> =
    (mongoose.models.CourseMessage as Model<CourseMessageDoc>) ||
    mongoose.model<CourseMessageDoc>("CourseMessage", courseMessageSchema);

export default CourseMessage;