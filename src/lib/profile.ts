// Rules for profiles. No database imports, so pages and the API can share them.
import type { Role } from "./auth";
import { parseSkills } from "./applications";
import { extensionOf } from "./materials";
import { initialsOf } from "./counselling";

export const GENDERS = ["Female", "Male", "Other", "Prefer not to say"];

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
export const PHOTO_EXTENSIONS = ["png", "jpg", "jpeg", "webp"];

export const MAX_CV_BYTES = 10 * 1024 * 1024; // 10 MB
export const CV_EXTENSIONS = ["pdf", "doc", "docx", "ppt", "pptx", "zip", "txt"];

export const MAX_OFFICE_HOURS = 80;

export function isPhotoFile(name: string) {
    return PHOTO_EXTENSIONS.includes(extensionOf(name));
}

export function isCvFile(name: string) {
    return CV_EXTENSIONS.includes(extensionOf(name));
}

// The picture is served with a type taken from its extension, never from
// what the browser claimed, so a renamed file cannot be served as a web page.
export function photoContentType(name: string) {
    const ext = extensionOf(name);
    if (ext === "png") return "image/png";
    if (ext === "webp") return "image/webp";
    return "image/jpeg";
}

export type ProfileInput = {
    gender?: string;
    phone?: string;
    skills?: string[];
    officeHours?: string;
};

// Checks the fields a user is allowed to change, depending on their role.
// Fields not sent are left out, so they stay as they are in the database.
export function parseProfileInput(
    role: Role,
    body: Record<string, unknown>
): { value: ProfileInput; error?: string } {
    const value: ProfileInput = {};

    if (body.gender !== undefined) {
        const gender = String(body.gender).trim();
        if (gender !== "" && !GENDERS.includes(gender)) {
            return { value, error: "Please choose a gender from the list." };
        }
        value.gender = gender;
    }

    if (body.phone !== undefined) {
        const phone = String(body.phone).trim();
        if (phone !== "" && !/^\+?[0-9][0-9 \-]{6,18}$/.test(phone)) {
            return {
                value,
                error: "Enter a valid contact number, for example 01712345678.",
            };
        }
        value.phone = phone;
    }

    if (body.skills !== undefined) {
        if (role !== "student") {
            return { value, error: "Only students have skills." };
        }
        const parsed = parseSkills(body.skills);
        if (parsed.error) return { value, error: parsed.error };
        value.skills = parsed.skills;
    }

    if (body.officeHours !== undefined) {
        if (role !== "faculty") {
            return { value, error: "Only faculty set free-text office hours." };
        }
        const hours = String(body.officeHours).trim().replace(/\s+/g, " ");
        if (hours.length > MAX_OFFICE_HOURS) {
            return {
                value,
                error: `Office hours are too long (${MAX_OFFICE_HOURS} characters max).`,
            };
        }
        value.officeHours = hours;
    }

    return { value };
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function to12Hour(time: string) {
    const [h, m] = time.split(":").map(Number);
    const suffix = h >= 12 ? "PM" : "AM";
    const hour = h % 12 === 0 ? 12 : h % 12;
    return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

// Counsellor hours come from their booking schedule, e.g. "Mon, Wed · 1:00 PM–5:00 PM".
export function formatSchedule(
    workDays?: number[] | null,
    officeStart?: string | null,
    officeEnd?: string | null
) {
    if (!workDays || workDays.length === 0 || !officeStart || !officeEnd) return "";
    const days = [...workDays]
        .sort((a, b) => a - b)
        .map((d) => DAY_NAMES[d])
        .filter(Boolean)
        .join(", ");
    return `${days} · ${to12Hour(officeStart)}–${to12Hour(officeEnd)}`;
}

// The fields of a user record that the profile uses (a lean Mongoose result).
export type ProfileSource = {
    _id: unknown;
    name: string;
    email: string;
    role: Role;
    department?: string | null;
    universityId?: string | null;
    cgpa?: number | null;
    skills?: string[] | null;
    cvFileId?: unknown;
    cvName?: string | null;
    cvSize?: number | null;
    officeHours?: string | null;
    initials?: string | null;
    specialty?: string | null;
    workDays?: number[] | null;
    officeStart?: string | null;
    officeEnd?: string | null;
    gender?: string | null;
    phone?: string | null;
    photoFileId?: unknown;
};

// What the profile pages receive. The password hash never goes in here.
export function buildProfile(user: ProfileSource) {
    const id = String(user._id);
    return {
        id,
        role: user.role,
        name: user.name,
        email: user.email,
        initials: user.initials || initialsOf(user.name),
        gender: user.gender ?? "",
        phone: user.phone ?? "",
        department: user.department ?? "",
        universityId: user.universityId ?? "",
        cgpa: typeof user.cgpa === "number" ? user.cgpa : null,
        skills: user.skills ?? [],
        specialty: user.specialty ?? "",
        officeHours:
            user.role === "counsellor"
                ? formatSchedule(user.workDays, user.officeStart, user.officeEnd)
                : user.officeHours ?? "",
        // The address changes when a new picture is uploaded, so browsers do not show the old one.
        photoUrl: user.photoFileId
            ? `/api/profile/file?kind=photo&u=${id}&v=${String(user.photoFileId)}`
            : "",
        cv:
            user.cvFileId && user.cvName
                ? { name: user.cvName, size: user.cvSize ?? 0 }
                : null,
    };
}

export type Profile = ReturnType<typeof buildProfile>;