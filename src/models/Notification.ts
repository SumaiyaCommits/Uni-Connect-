import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const notificationSchema = new Schema(
    {
        user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
        type: { type: String, required: true, trim: true, maxlength: 30 },
        title: { type: String, required: true, trim: true, maxlength: 80 },
        message: { type: String, required: true, trim: true, maxlength: 240 },
        // A page inside the site, opened when the notification is clicked.
        link: { type: String, trim: true, maxlength: 200, default: "" },
        read: { type: Boolean, default: false },
    },
    { timestamps: true }
);

// Newest first for one person.
notificationSchema.index({ user: 1, createdAt: -1 });

// Old notifications clean themselves up after 60 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

export type NotificationDoc = InferSchemaType<typeof notificationSchema>;

const Notification: Model<NotificationDoc> =
    (mongoose.models.Notification as Model<NotificationDoc>) ||
    mongoose.model<NotificationDoc>("Notification", notificationSchema);

export default Notification;