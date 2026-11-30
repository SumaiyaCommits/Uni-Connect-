// Shared notification helpers. No database imports, so pages can use them too.

export const MAX_TITLE = 80;
export const MAX_MESSAGE = 240;

// Only links inside the site are allowed ("/two_student_portal/..."), never another website.
export function safeLink(link: unknown) {
    return typeof link === "string" && link.startsWith("/") && !link.startsWith("//") && !link.includes("\\")
        ? link.slice(0, 200)
        : "";
}

export function clip(text: string, max: number) {
    const clean = text.replace(/\s+/g, " ").trim();
    return clean.length > max ? clean.slice(0, max - 1).trimEnd() + "…" : clean;
}

// "just now", "5m ago", "3h ago", "2d ago", then a short date.
export function timeAgo(value: string | Date, now: number = Date.now()) {
    const then = new Date(value).getTime();
    if (!Number.isFinite(then)) return "";
    const seconds = Math.max(0, Math.floor((now - then) / 1000));
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(then).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// "Wed, Nov 25 at 1:00 PM" from "2026-11-25" and "13:00".
export function describeSlot(date: string, start: string) {
    const [y, m, d] = date.split("-").map(Number);
    const [h, min] = start.split(":").map(Number);
    const day = new Date(y, m - 1, d).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
    });
    return `${day} at ${h % 12 || 12}:${String(min).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}