import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const userSchema = new Schema(
    {
        name: { type: String, required: true, trim: true },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
        },
        passwordHash: { type: String, required: true },
        // Faculty and counsellor sign-ups start with approved: false until an admin
        // approves them. Accounts without this field (older ones, students) count as approved.
        approved: { type: Boolean },
        role: {
            type: String,
            enum: ["student", "faculty", "counsellor", "admin"],
            required: true,
        },
        department: { type: String, trim: true },

        // Students
        universityId: { type: String, trim: true },
        cgpa: { type: Number },
        skills: { type: [String], default: undefined },
        cvFileId: { type: Schema.Types.ObjectId }, // GridFS file in "profiles"
        cvName: { type: String },
        cvSize: { type: Number },

        // Faculty: free-text office hours, e.g. "Sun-Thu, 10:00 AM-12:00 PM"
        officeHours: { type: String, trim: true, maxlength: 80 },

        // Counsellors: weekly availability (0 = Sunday ... 6 = Saturday)
        initials: { type: String, trim: true },
        specialty: { type: String, trim: true },
        workDays: { type: [Number], default: undefined },
        officeStart: { type: String }, // "HH:mm", 24-hour
        officeEnd: { type: String },

        // Everyone
        gender: { type: String, trim: true, maxlength: 20 },
        phone: { type: String, trim: true, maxlength: 20 },
        photoFileId: { type: Schema.Types.ObjectId }, // GridFS file in "profiles"
    },
    { timestamps: true }
);

export type UserDoc = InferSchemaType<typeof userSchema>;

const User: Model<UserDoc> =
    (mongoose.models.User as Model<UserDoc>) ||
    mongoose.model<UserDoc>("User", userSchema);

export default User;