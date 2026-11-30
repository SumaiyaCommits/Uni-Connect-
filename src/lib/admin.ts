// Rules for the admin role. No database imports, so pages can use them too.
import type { Role } from "./auth";

// Roles whose new accounts wait for an admin before they can log in.
export const APPROVAL_ROLES: Role[] = ["faculty", "counsellor"];

export function needsApproval(role: Role) {
    return APPROVAL_ROLES.includes(role);
}

// Accounts without the field (older ones, students, admins) are approved.
export function isApproved(user: { approved?: boolean | null }) {
    return user.approved !== false;
}

export const PENDING_MESSAGE =
    "Your account was created and is waiting for an admin to approve it. You will be able to log in after that.";

// What gets deleted together with each kind of account (shown before an admin confirms).
export const REMOVAL_WARNING: Record<string, string> = {
    student: "their applications, counselling bookings, uploaded course materials, profile picture and CV",
    faculty: "their projects, every application students sent to them, and their profile picture",
    counsellor: "their counselling bookings (students lose their sessions with them) and their profile picture",
};