// Password-reset tokens. Only the SHA-256 hash is stored in the database, so a
// leaked database does not leak working reset links. Server-side only.
import { createHash, randomBytes } from "node:crypto";

export const RESET_TTL_MS = 60 * 60 * 1000; // a link works for 1 hour
export const RESET_COOLDOWN_MS = 60 * 1000; // at most one email per minute per account

// A new random token (sent in the email) and its hash (stored).
export function newResetToken() {
    const token = randomBytes(32).toString("base64url"); // 43 characters
    return { token, tokenHash: hashToken(token) };
}

export function hashToken(token: string) {
    return createHash("sha256").update(token).digest("hex");
}

// Quick shape check, so obviously wrong values never reach the database.
export function looksLikeToken(value: unknown): value is string {
    return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}