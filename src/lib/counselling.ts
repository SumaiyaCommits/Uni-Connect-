// Shared counselling rules. No database imports, so it is safe anywhere.

export const SLOT_MINUTES = 30;
export const BOOKING_WINDOW_DAYS = 14; // students can book tomorrow .. +14 days

export const STATUSES = ["Pending", "Approved", "On hold", "Rejected", "Cancelled"] as const;
export type Status = (typeof STATUSES)[number];

// Statuses a counsellor is allowed to set. "Cancelled" is only ever set by the student.
export const COUNSELLOR_STATUSES: Status[] = ["Approved", "On hold", "Rejected"];

// A student can cancel while the request is still open.
export const CANCELLABLE_STATUSES: Status[] = ["Pending", "Approved", "On hold"];

export function canCancel(status: string) {
    return (CANCELLABLE_STATUSES as string[]).includes(status);
}

// Sections of the counsellor's appointment list, in the order they are shown.
export const APPOINTMENT_SECTIONS: { status: Status; title: string }[] = [
    { status: "Pending", title: "Awaiting review" },
    { status: "Approved", title: "Approved" },
    { status: "On hold", title: "On hold" },
    { status: "Rejected", title: "Rejected" },
    { status: "Cancelled", title: "Cancelled by student" },
];

// Splits appointments into the sections above, keeping their order. Empty sections are left out.
export function groupByStatus<T extends { status: string }>(items: T[]) {
    return APPOINTMENT_SECTIONS.map((section) => ({
        ...section,
        items: items.filter((item) => item.status === section.status),
    })).filter((section) => section.items.length > 0);
}

export const MAX_NOTE_LENGTH = 1000;
export const MAX_FEEDBACK_LENGTH = 500;

// Plain text from a form: new lines kept, other control characters removed.
function cleanText(raw: unknown) {
    return (typeof raw === "string" ? raw : "")
        .replace(/\r\n?/g, "\n")
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

// A counsellor's note for the student. An empty note is allowed: it removes the note.
export function parseNote(body: Record<string, unknown>): { note?: string; error?: string } {
    if (typeof body.note !== "string") return { error: "Please write a note." };
    const note = cleanText(body.note);
    if (note.length > MAX_NOTE_LENGTH) {
        return { error: `Notes can be at most ${MAX_NOTE_LENGTH} characters.` };
    }
    return { note };
}

// A student's feedback: a whole-number rating from 1 to 5 and an optional comment.
export function parseFeedback(
    body: Record<string, unknown>
): { rating?: number; comment?: string; error?: string } {
    const rating = body.rating;
    if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) {
        return { error: "Please choose a rating from 1 to 5 stars." };
    }
    if (body.comment !== undefined && body.comment !== null && typeof body.comment !== "string") {
        return { error: "Invalid comment." };
    }
    const comment = cleanText(body.comment);
    if (comment.length > MAX_FEEDBACK_LENGTH) {
        return { error: `Comments can be at most ${MAX_FEEDBACK_LENGTH} characters.` };
    }
    return { rating, comment };
}

// Average (one decimal) and number of ratings. Anything that is not 1-5 is ignored.
export function summariseRatings(ratings: unknown[]) {
    const valid = ratings.filter(
        (r): r is number => typeof r === "number" && Number.isFinite(r) && r >= 1 && r <= 5
    );
    if (valid.length === 0) return { average: null as number | null, count: 0 };
    const total = valid.reduce((sum, r) => sum + r, 0);
    return { average: Math.round((total / valid.length) * 10) / 10, count: valid.length };
}

// True once a session's start time has passed (date "YYYY-MM-DD", start "HH:mm", local time).
export function hasStarted(date: string, start: string, now: Date = new Date()) {
    const [y, m, d] = date.split("-").map(Number);
    const [h, min] = start.split(":").map(Number);
    return new Date(y, m - 1, d, h, min).getTime() <= now.getTime();
}

const pad = (n: number) => String(n).padStart(2, "0");

export function toMinutes(time: string) {
    const [h, m] = time.split(":").map(Number);
    return h * 60 + m;
}

export function fromMinutes(total: number) {
    return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

// 30-minute slots between office start and end, e.g. "09:00" to "12:00".
export function generateSlots(officeStart: string, officeEnd: string) {
    const slots: { start: string; end: string }[] = [];
    const last = toMinutes(officeEnd);
    for (let m = toMinutes(officeStart); m + SLOT_MINUTES <= last; m += SLOT_MINUTES) {
        slots.push({ start: fromMinutes(m), end: fromMinutes(m + SLOT_MINUTES) });
    }
    return slots;
}

export function formatLocalDate(d: Date) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Dates open for booking, as "YYYY-MM-DD" (tomorrow up to the window end).
export function upcomingDates() {
    const now = new Date();
    const dates: string[] = [];
    for (let i = 1; i <= BOOKING_WINDOW_DAYS; i++) {
        dates.push(
            formatLocalDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i))
        );
    }
    return dates;
}

// 0 = Sunday ... 6 = Saturday
export function weekdayOf(date: string) {
    const [y, m, d] = date.split("-").map(Number);
    return new Date(y, m - 1, d).getDay();
}

export function initialsOf(name: string) {
    return name
        .replace(/^(dr|mr|ms|mrs|prof)\.?\s+/i, "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("");
}