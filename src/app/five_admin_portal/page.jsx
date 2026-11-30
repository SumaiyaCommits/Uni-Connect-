"use client";

import { useCallback, useEffect, useState } from "react";
import AdminUserRow from "../components/AdminUserRow";
import { approveUser, loadStats, loadUsers, removeUser } from "../components/adminActions";

const pageStyle = {
    maxWidth: 960,
    margin: "0 auto",
    padding: "42px 24px 70px",
    color: "#172b4d",
    fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
};

function StatCard({ label, value, accent }) {
    return (
        <div
            style={{
                background: "#fff",
                border: `1px solid ${accent ? "#fde3a7" : "#e2ebf7"}`,
                borderRadius: 16,
                padding: "16px 18px",
                boxShadow: "0 8px 28px #1d4e8c0b",
            }}
        >
            <div style={{ fontSize: "1.9rem", fontWeight: 750, color: accent ? "#b45309" : "#172b4d" }}>{value}</div>
            <div style={{ color: "#71839a", fontSize: "0.85rem" }}>{label}</div>
        </div>
    );
}

export default function AdminDashboard() {
    const [stats, setStats] = useState(null);
    const [waiting, setWaiting] = useState(null);
    const [error, setError] = useState("");
    const [busyId, setBusyId] = useState("");

    const load = useCallback(async () => {
        const [statsResult, usersResult] = await Promise.all([loadStats(), loadUsers("?status=pending")]);
        if (!statsResult.ok) return setError(statsResult.error);
        if (!usersResult.ok) return setError(usersResult.error);
        setStats(statsResult.data);
        setWaiting(usersResult.data.users);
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

    return (
        <div style={pageStyle}>
            <p style={{ margin: "0 0 4px", color: "#1d4ed8", fontSize: "0.85rem", fontWeight: 700 }}>Admin portal</p>
            <h1 style={{ margin: "0 0 6px", fontSize: "1.9rem" }}>Dashboard</h1>
            <p style={{ margin: "0 0 26px", color: "#71839a" }}>
                Approve new faculty and counsellor accounts, and see how much the portal is used.
            </p>

            {error && (
                <p role="alert" style={{ color: "#9f1239", background: "#fff1f2", borderRadius: 10, padding: "10px 14px" }}>
                    {error}
                </p>
            )}

            <section aria-label="Totals" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14, marginBottom: 34 }}>
                <StatCard label="Waiting for approval" value={stats ? stats.pending.total : "–"} accent />
                <StatCard label="Students" value={stats ? stats.users.students : "–"} />
                <StatCard label="Faculty" value={stats ? stats.users.faculty : "–"} />
                <StatCard label="Counsellors" value={stats ? stats.users.counsellors : "–"} />
                <StatCard label="Research projects" value={stats ? stats.projects : "–"} />
                <StatCard label="Applications" value={stats ? stats.applications : "–"} />
                <StatCard label="Counselling bookings" value={stats ? stats.appointments : "–"} />
            </section>

            <section aria-label="Accounts waiting for approval">
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                    <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Waiting for approval</h2>
                    <a href="/five_admin_portal/five_a_users" style={{ color: "#1d4ed8", fontSize: "0.9rem", fontWeight: 650, textDecoration: "none" }}>
                        Manage all users →
                    </a>
                </div>

                {waiting === null && !error && <p style={{ color: "#71839a" }}>Loading…</p>}
                {waiting && waiting.length === 0 && (
                    <p style={{ color: "#71839a", background: "#fff", border: "1px solid #e2ebf7", borderRadius: 14, padding: "18px 16px" }}>
                        Nobody is waiting. New faculty and counsellor sign-ups will show up here.
                    </p>
                )}
                {waiting && waiting.length > 0 && (
                    <ul style={{ margin: 0, padding: 0 }}>
                        {waiting.map((user) => (
                            <AdminUserRow
                                key={user.id}
                                user={user}
                                busy={busyId === user.id}
                                onApprove={(u) => act(u, approveUser)}
                                onRemove={(u) => act(u, removeUser)}
                            />
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}