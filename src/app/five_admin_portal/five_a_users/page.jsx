"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AdminUserRow from "../../components/AdminUserRow";
import { approveUser, loadUsers, removeUser } from "../../components/adminActions";

const pageStyle = {
    maxWidth: 960,
    margin: "0 auto",
    padding: "42px 24px 70px",
    color: "#172b4d",
    fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
};

const fieldStyle = {
    boxSizing: "border-box",
    height: 40,
    padding: "0 10px",
    border: "1px solid #d8e2ef",
    borderRadius: 10,
    background: "#fbfdff",
    color: "#172b4d",
    font: "inherit",
};

export default function AdminUsersPage() {
    const [users, setUsers] = useState(null);
    const [limited, setLimited] = useState(false);
    const [error, setError] = useState("");
    const [busyId, setBusyId] = useState("");
    const [search, setSearch] = useState("");
    const [role, setRole] = useState("all");
    const [status, setStatus] = useState("all");

    const load = useCallback(async () => {
        const result = await loadUsers();
        if (!result.ok) return setError(result.error);
        setUsers(result.data.users);
        setLimited(Boolean(result.data.limited));
        setError("");
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    async function act(user, action) {
        setBusyId(user.id);
        setError("");
        const result = await action(user.id);
        await load(); // refresh first: a successful reload clears the error line
        if (!result.ok) setError(result.error);
        setBusyId("");
    }

    const shown = useMemo(() => {
        if (!users) return [];
        const text = search.trim().toLowerCase();
        return users.filter(
            (u) =>
                (role === "all" || u.role === role) &&
                (status === "all" || (status === "pending" ? !u.approved : u.approved)) &&
                (!text || u.name.toLowerCase().includes(text) || u.email.toLowerCase().includes(text))
        );
    }, [users, search, role, status]);

    return (
        <div style={pageStyle}>
            <a href="/five_admin_portal" style={{ color: "#1d4ed8", fontSize: "0.9rem", fontWeight: 650, textDecoration: "none" }}>
                ← Back to dashboard
            </a>
            <h1 style={{ margin: "18px 0 6px", fontSize: "1.9rem" }}>Users</h1>
            <p style={{ margin: "0 0 22px", color: "#71839a" }}>
                Every account in the portal. Removing an account also deletes the data that belongs to it.
            </p>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 18 }}>
                <input
                    aria-label="Search by name or email"
                    placeholder="Search by name or email"
                    style={{ ...fieldStyle, flex: "1 1 220px" }}
                    value={search}
                    maxLength={100}
                    onChange={(e) => setSearch(e.target.value)}
                />
                <select aria-label="Filter by role" style={fieldStyle} value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="all">All roles</option>
                    <option value="student">Students</option>
                    <option value="faculty">Faculty</option>
                    <option value="counsellor">Counsellors</option>
                    <option value="admin">Admins</option>
                </select>
                <select aria-label="Filter by status" style={fieldStyle} value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="all">Any status</option>
                    <option value="pending">Waiting for approval</option>
                    <option value="approved">Approved</option>
                </select>
            </div>

            {error && (
                <p role="alert" style={{ color: "#9f1239", background: "#fff1f2", borderRadius: 10, padding: "10px 14px" }}>
                    {error}
                </p>
            )}
            {users === null && !error && <p style={{ color: "#71839a" }}>Loading…</p>}
            {users && (
                <p style={{ color: "#71839a", fontSize: "0.85rem", margin: "0 0 10px" }}>
                    Showing {shown.length} of {users.length}
                    {limited ? " (only the newest 500 accounts are loaded)" : ""}
                </p>
            )}
            {users && shown.length === 0 && (
                <p style={{ color: "#71839a", background: "#fff", border: "1px solid #e2ebf7", borderRadius: 14, padding: "18px 16px" }}>
                    No accounts match.
                </p>
            )}
            <ul style={{ margin: 0, padding: 0 }}>
                {shown.map((user) => (
                    <AdminUserRow
                        key={user.id}
                        user={user}
                        busy={busyId === user.id}
                        onApprove={(u) => act(u, approveUser)}
                        onRemove={(u) => act(u, removeUser)}
                    />
                ))}
            </ul>
        </div>
    );
}