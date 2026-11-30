import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

// One outstanding "forgot password" link for one person. Only the hash of the
// token is stored. The record is deleted when the link is used, and the
// database removes it by itself once it has expired.
const passwordResetSchema = new Schema(
    {
        user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
        tokenHash: { type: String, required: true, unique: true },
        expiresAt: { type: Date, required: true },
    },
    { timestamps: true }
);

passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type PasswordResetDoc = InferSchemaType<typeof passwordResetSchema>;

const PasswordReset: Model<PasswordResetDoc> =
    (mongoose.models.PasswordReset as Model<PasswordResetDoc>) ||
    mongoose.model<PasswordResetDoc>("PasswordReset", passwordResetSchema);

export default PasswordReset;