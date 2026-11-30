import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

// One message in the conversation about an application, between the student
// who applied and the faculty member who owns the project.
const messageSchema = new Schema(
    {
        application: { type: Schema.Types.ObjectId, ref: "Application", required: true, index: true },
        sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
        text: { type: String, required: true, trim: true, maxlength: 1000 },
    },
    { timestamps: true }
);

export type MessageDoc = InferSchemaType<typeof messageSchema>;

const Message: Model<MessageDoc> =
    (mongoose.models.Message as Model<MessageDoc>) ||
    mongoose.model<MessageDoc>("Message", messageSchema);

export default Message;