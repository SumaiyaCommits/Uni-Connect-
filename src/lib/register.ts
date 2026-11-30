// Rules for creating an account and for editing account details. No database
// imports, so pages and the API can share them.
import { isSignupRole, type Role, type SignupRole } from "./auth";
import { SLOT_MINUTES, toMinutes } from "./counselling";

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 72; // bcrypt only reads the first 72 bytes

// The details a person can edit later in Account settings. Only the fields
// that belong to their role are present.
export type Details = {
    name: string;
    // Student
    universityId?: string;
    department?: string;
    cgpa?: number;
    // Counsellor
    specialty?: string;
    workDays?: number[];
    officeStart?: string;
    officeEnd?: string;
};

export type Registration = Details & {
    role: SignupRole;
    email: string;
    password: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const STUDENT_ID_PATTERN = /^[A-Za-z0-9-]{1,20}$/;

function text(value: unknown) {
    return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

type Checked<T> = { value?: T; error?: string };

export function parseName(body: Record<string, unknown>): Checked<string> {
    const name = text(body.name);
    if (name.length < 2 || name.length > 80 || !/\p{L}/u.test(name)) {
        return { error: "Please enter your full name (2 to 80 characters)." };
    }
    return { value: name };
}

// Returns the cleaned, lower-case email, or an error message.
export function parseEmail(value: unknown): Checked<string> {
    const email = typeof value === "string" ? value.trim().toLowerCase() : "";
    if (email.length > 120 || !EMAIL_PATTERN.test(email)) {
        return { error: "Please enter a valid email address." };
    }
    return { value: email };
}

// Returns an error message when a new password is not acceptable, otherwise null.
export function passwordProblem(password: string): string | null {
    if (password.length < MIN_PASSWORD) {
        return `Your password must be at least ${MIN_PASSWORD} characters.`;
    }
    if (new TextEncoder().encode(password).length > MAX_PASSWORD) {
        return `Your password is too long (${MAX_PASSWORD} bytes at most).`;
    }
    return null;
}

// The fields that depend on the role. Kept apart so sign-up and Account
// settings use exactly the same rules.
export function parseRoleFields(
    role: Role,
    body: Record<string, unknown>
): Checked<Omit<Details, "name">> {
    const value: Omit<Details, "name"> = {};

    if (role === "student") {
        const universityId = text(body.universityId);
        if (!STUDENT_ID_PATTERN.test(universityId)) {
            return { error: "Enter your student ID using letters, numbers or dashes only." };
        }

        const department = text(body.department);
        if (department.length < 2 || department.length > 60) {
            return { error: "Please enter your department (2 to 60 characters)." };
        }

        const cgpaText = typeof body.cgpa === "number" ? String(body.cgpa) : text(body.cgpa);
        const cgpa = cgpaText === "" ? NaN : Number(cgpaText);
        if (!Number.isFinite(cgpa) || cgpa < 0 || cgpa > 4) {
            return { error: "Enter your CGPA as a number from 0 to 4, for example 3.40." };
        }

        value.universityId = universityId;
        value.department = department;
        value.cgpa = Math.round(cgpa * 100) / 100;
    }

    if (role === "faculty") {
        const department = text(body.department);
        if (department.length < 2 || department.length > 60) {
            return { error: "Please enter your department (2 to 60 characters)." };
        }
        value.department = department;
    }

    if (role === "counsellor") {
        const specialty = text(body.specialty);
        if (specialty.length < 2 || specialty.length > 100) {
            return { error: "Please describe your specialty (2 to 100 characters)." };
        }

        const days = Array.isArray(body.workDays) ? body.workDays : [];
        const workDays = [...new Set(days)]
            .filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6)
            .sort((a, b) => a - b);
        if (workDays.length === 0 || workDays.length !== new Set(days).size) {
            return { error: "Choose at least one day you are available." };
        }

        const officeStart = typeof body.officeStart === "string" ? body.officeStart : "";
        const officeEnd = typeof body.officeEnd === "string" ? body.officeEnd : "";
        if (!TIME_PATTERN.test(officeStart) || !TIME_PATTERN.test(officeEnd)) {
            return { error: "Enter your office start and end times." };
        }
        if (toMinutes(officeEnd) - toMinutes(officeStart) < SLOT_MINUTES) {
            return {
                error: `Office hours must be at least ${SLOT_MINUTES} minutes long, so a student can book a slot.`,
            };
        }

        value.specialty = specialty;
        value.workDays = workDays;
        value.officeStart = officeStart;
        value.officeEnd = officeEnd;
    }

    return { value };
}

// Checks the details form in Account settings (name plus the role's own fields).
export function parseDetails(
    role: Role,
    body: Record<string, unknown>
): Checked<Details> {
    const name = parseName(body);
    if (name.error !== undefined) return { error: name.error };

    const fields = parseRoleFields(role, body);
    if (fields.error !== undefined) return { error: fields.error };

    return { value: { name: name.value as string, ...fields.value } };
}

// Checks the sign-up form. Only the fields that belong to the chosen role are kept.
export function parseRegistration(body: Record<string, unknown>): {
    value?: Registration;
    error?: string;
} {
    const role = body.role;
    // Only student, faculty and counsellor can be chosen. "admin" is rejected here on purpose.
    if (!isSignupRole(role)) {
        return { error: "Please choose whether you are a student, faculty member or counsellor." };
    }

    const name = parseName(body);
    if (name.error !== undefined) return { error: name.error };

    const email = parseEmail(body.email);
    if (email.error !== undefined) return { error: email.error };

    const password = typeof body.password === "string" ? body.password : "";
    const problem = passwordProblem(password);
    if (problem) return { error: problem };
    if (body.confirmPassword !== undefined && body.confirmPassword !== password) {
        return { error: "The two passwords do not match." };
    }

    const fields = parseRoleFields(role, body);
    if (fields.error !== undefined) return { error: fields.error };

    return {
        value: {
            role,
            name: name.value as string,
            email: email.value as string,
            password,
            ...fields.value,
        },
    };
}