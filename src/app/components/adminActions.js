// Calls made by the admin pages. Each returns { ok: true } or { ok: false, error }.
async function call(url, options, fallback) {
    try {
        const res = await fetch(url, options);
        const data = await res.json().catch(() => ({}));
        return res.ok ? { ok: true, data } : { ok: false, error: data.error || fallback, status: res.status };
    } catch {
        return { ok: false, error: "Could not reach the server. Check your connection and try again." };
    }
}

export function loadUsers(query = "") {
    return call(`/api/admin/users${query}`, { cache: "no-store" }, "Could not load the accounts.");
}

export function loadStats() {
    return call("/api/admin/stats", { cache: "no-store" }, "Could not load the totals.");
}

export function approveUser(id) {
    return call(
        `/api/admin/users/${id}`,
        { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approved: true }) },
        "Could not approve this account."
    );
}

export function removeUser(id) {
    return call(`/api/admin/users/${id}`, { method: "DELETE" }, "Could not remove this account.");
}