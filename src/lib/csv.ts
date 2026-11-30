// Builds CSV text for spreadsheet programs. No database imports.

// One CSV cell. Values that start with = + - @ could run as a formula when the
// file is opened in Excel, so they get a leading apostrophe (numbers are left alone).
export function csvCell(value: unknown): string {
    if (value === null || value === undefined) return "";
    if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";

    let text = String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    if (/[",\r\n]/.test(text)) text = '"' + text.replace(/"/g, '""') + '"';
    return text;
}

// A header row plus data rows. The leading BOM makes Excel read non-English names correctly.
export function toCsv(header: string[], rows: unknown[][]) {
    const lines = [header, ...rows].map((row) => row.map(csvCell).join(","));
    return "﻿" + lines.join("\r\n") + "\r\n";
}

// "Smart Campus: IoT!" -> "smart-campus-iot", safe to use in a file name.
export function fileSlug(text: string, fallback = "file") {
    const slug = text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40)
        .replace(/-+$/g, "");
    return slug || fallback;
}