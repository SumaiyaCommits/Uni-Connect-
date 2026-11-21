// Rules for creating an account. No database imports, so pages and the API can share them.
import { isRole, type Role } from "./auth";
import { SLOT_MINUTES, toMinutes } from "./counselling";

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 72; // bcrypt only reads the first 72 bytes

export type Registration = {
    role: Role;
    name: string;
    email: string;
    password: string;
    inviteCode: string;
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

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const STUDENT_ID_PATTERN = /^[A-Za-z0-9-]{1,20}$/;

function text(value: unknown) {
    return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

// Checks the sign-up form. Only the fields that belong to the chosen role are kept.
export function parseRegistration(body: Record<string, unknown>): {
    value?: Registration;
    error?: string;
} {
    const role = body.role;
    if (!isRole(role)) {
        return { error: "Please choose whether you are a student, faculty member or counsellor." };
    }

    const name = text(body.name);
    if (name.length < 2 || name.length > 80 || !/\p{L}/u.test(name)) {
        return { error: "Please enter your full name (2 to 80 characters)." };
    }

    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (email.length > 120 || !EMAIL_PATTERN.test(email)) {
        return { error: "Please enter a valid email address." };
    }

    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < MIN_PASSWORD) {
        return { error: `Your password must be at least ${MIN_PASSWORD} characters.` };
    }
    if (new TextEncoder().encode(password).length > MAX_PASSWORD) {
        return { error: `Your password is too long (${MAX_PASSWORD} bytes at most).` };
    }
    if (body.confirmPassword !== undefined && body.confirmPassword !== password) {
        return { error: "The two passwords do not match." };
    }

    const value: Registration = {
        role,
        name,
        email,
        password,
        inviteCode: typeof body.inviteCode === "string" ? body.inviteCode.trim() : "",
    };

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