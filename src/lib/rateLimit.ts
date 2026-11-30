// A small in-memory limiter for sensitive forms (kept per server process; it
// resets when the server restarts). No database imports.

const hits = new Map<string, number[]>();

// Records one attempt and says whether the caller has gone over the limit.
export function tooMany(key: string, max: number, windowMs: number, now: number = Date.now()) {
    const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);
    recent.push(now);
    hits.set(key, recent);

    // Keep memory bounded: drop everything stale once in a while.
    if (hits.size > 5000) {
        for (const [k, times] of hits) {
            if (times.every((time) => now - time >= windowMs)) hits.delete(k);
        }
    }
    return recent.length > max;
}

// Best-effort client address (behind a proxy the first forwarded address is the visitor).
export function clientIp(request: Request) {
    const forwarded = request.headers.get("x-forwarded-for");
    return (forwarded ? forwarded.split(",")[0].trim() : "") || request.headers.get("x-real-ip") || "unknown";
}