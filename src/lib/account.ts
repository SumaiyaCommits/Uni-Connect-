// Rules and shapes for Account settings. No database imports.
import type { Role } from "./auth";
import { parseEmail, passwordProblem } from "./register";

type Checked<T> = { value?: T; error?: string };

export type Account = {
    role: Role;
    name: string;
    email: string;
    universityId: string;
    department: string;
    cgpa: string; // shown in a text box, so kept as text
    specialty: string;
    workDays: number[];
    officeStart: string;
    officeEnd: string;
};

type AccountSource = {
    role: Role;
    name: string;
    email: string;
    universityId?: string | null;
    department?: string | null;
    cgpa?: number | null;
    specialty?: string | null;
    workDays?: number[] | null;
    officeStart?: string | null;
    officeEnd?: string | null;
};

// What the Account settings page needs to fill its forms. No password data.
export function buildAccount(user: AccountSource): Account {
    return {
        role: user.role,
        name: user.name,
        email: user.email,
        universityId: user.universityId ?? "",
        department: user.department ?? "",
        cgpa: typeof user.cgpa === "number" ? user.cgpa.toFixed(2) : "",
        specialty: user.specialty ?? "",
        workDays: user.workDays ? [...user.workDays] : [],
        officeStart: user.officeStart ?? "",
        officeEnd: user.officeEnd ?? "",
    };
}

function str(value: unknown) {
    return typeof value === "string" ? value : "";
}

// Change password: needs the current password and a new one typed twice.
export function parsePasswordChange(body: Record<string, unknown>): Checked<{
    currentPassword: string;
    newPassword: string;
}> {
    const currentPassword = str(body.currentPassword);
    const newPassword = str(body.newPassword);

    if (!currentPassword) {
        return { error: "Please enter your current password." };
    }
    const problem = passwordProblem(newPassword);
    if (problem) {
        return { error: problem.replace("Your password", "Your new password") };
    }
    if (body.confirmPassword !== undefined && body.confirmPassword !== newPassword) {
        return { error: "The two new passwords do not match." };
    }
    if (newPassword === currentPassword) {
        return { error: "Your new password must be different from the current one." };
    }
    return { value: { currentPassword, newPassword } };
}

// Change email: needs the new address and the current password.
export function parseEmailChange(body: Record<string, unknown>): Checked<{
    email: string;
    password: string;
}> {
    const email = parseEmail(body.email);
    if (email.error !== undefined) return { error: email.error };

    const password = str(body.password);
    if (!password) {
        return { error: "Please enter your password to confirm." };
    }
    return { value: { email: email.value as string, password } };
}

// Delete account: only the password is needed.
export function parseDeleteRequest(body: Record<string, unknown>): Checked<{
    password: string;
}> {
    const password = str(body.password);
    if (!password) {
        return { error: "Please enter your password to delete your account." };
    }
    return { value: { password } };
}