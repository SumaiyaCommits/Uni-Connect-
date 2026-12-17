"use client";

import { useCallback, useEffect, useState } from "react";
import { formatSize } from "../../../lib/materials";

const pageStyle = {
    maxWidth: 960,
    margin: "0 auto",
    padding: "42px 24px 70px",
    color: "#172b4d",
    fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
};

const cardStyle = {
    background: "#fff",
    border: "1px solid #e2ebf7",
    borderRadius: 14,
    padding: "14px 16px",
};

const smallButton = {
    border: "1px solid #d8e2ef",
    borderRadius: 8,
    padding: "5px 12px",
    background: "#fff",
    color: "#172b4d",
    font: "inherit",
    fontSize: "0.8rem",
    fontWeight: 700,
    cursor: "pointer",
};

function formatWhen(value) {
    return new Date(value).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
}

async function getJson(url, fallback) {
    try {
        const res = await fetch(url, { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        return res.ok ? { ok: true, data } : { ok: false, error: data.error || fallback };
    } catch {
        return { ok: false, error: "Could not reach the server. Check your connection and try again." };
    }
}

export default function AdminCourseChatsPage() {
    const [rooms, setRooms] = useState(null);
    const [course, setCourse] = useState("");
    const [messages, setMessages] = useState(null);
    const [error, setError] = useState("");
    const [confirmId, setConfirmId] = useState("");
    const [busyId, setBusyId] = useState("");

    const loadRooms = useCallback(async () => {
        const result = await getJson("/api/admin/course-chats", "Could not load the course chats.");
        if (!result.ok) return setError(result.error);
        setRooms(result.data.rooms);
        setError("");
    }, []);

    const loadMessages = useCallback(async (code) => {
        const result = await getJson(
            `/api/course-chat?course=${encodeURIComponent(code)}`,
            "Could not load this chat."
        );
        if (!result.ok) return setError(result.error);
        setMessages(result.data.messages);
        setError("");
    }, []);

    useEffect(() => {
        loadRooms();
    }, [loadRooms]);

    async function openRoom(code) {
        setCourse(code);
        setMessages(null);
        setConfirmId("");
        await loadMessages(code);
    }

    async function refresh() {
        await loadRooms();
        if (course) await loadMessages(course);
    }

    async function deleteMessage(message) {
        setBusyId(message.id);
        setError("");
        try {
            const res = await fetch(`/api/course-chat/${message.id}`, { method: "DELETE" });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || "Could not delete this message.");
            setMessages((list) => list.filter((m) => m.id !== message.id));
            setConfirmId("");
            await loadRooms();
        } catch (err) {
            setError(err.message || "Could not delete this message.");
        } finally {
            setBusyId("");
        }
    }

    return (
        <div style={pageStyle}>
            <a href="/five_admin_portal" style={{ color: "#1d4ed8", fontSize: "0.9rem", fontWeight: 650, textDecoration: "none" }}>
                ← Back to dashboard
            </a>
            <h1 style={{ margin: "18px 0 6px", fontSize: "1.9rem" }}>Course chats</h1>
            <p style={{ margin: "0 0 22px", color: "#71839a" }}>
                The chat of every course in Course Materials. Delete a message that does not belong; it is removed for
                everyone and cannot be undone.
            </p>

            {error && (
                <p role="alert" style={{ color: "#9f1239", background: "#fff1f2", borderRadius: 10, padding: "10px 14px" }}>
                    {error}
                </p>
            )}
            {rooms === null && !error && <p style={{ color: "#71839a" }}>Loading…</p>}
            {rooms && rooms.length === 0 && (
                <p style={{ ...cardStyle, color: "#71839a" }}>No one has written in a course chat yet.</p>
            )}

            {rooms && rooms.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 18 }}>
                    {rooms.map((room) => (
                        <button
                            key={room.course}
                            type="button"
                            aria-pressed={course === room.course}
                            onClick={() => openRoom(room.course)}
                            style={{
                                ...smallButton,
                                padding: "8px 14px",
                                fontSize: "0.9rem",
                                background: course === room.course ? "#1d4ed8" : "#fff",
                                color: course === room.course ? "#fff" : "#172b4d",
                                borderColor: course === room.course ? "#1d4ed8" : "#d8e2ef",
                            }}
                        >
                            {room.course} · {room.count}
                        </button>
                    ))}
                    <button type="button" onClick={refresh} style={{ ...smallButton, marginLeft: "auto" }}>
                        Refresh
                    </button>
                </div>
            )}

            {course && (
                <section aria-label={`${course} chat messages`} style={{ display: "grid", gap: 10 }}>
                    <h2 style={{ margin: 0, fontSize: "1.2rem" }}>{course}</h2>
                    {messages === null && !error && <p style={{ color: "#71839a" }}>Loading…</p>}
                    {messages && messages.length === 0 && (
                        <p style={{ ...cardStyle, color: "#71839a" }}>No messages left in this chat.</p>
                    )}
                    {messages && messages.length > 0 && (
                        <p style={{ margin: 0, fontSize: "0.85rem", color: "#71839a" }}>
                            Showing the newest {messages.length} {messages.length === 1 ? "message" : "messages"}, oldest first.
                        </p>
                    )}
                    {messages &&
                        messages.map((message) => (
                            <article key={message.id} style={cardStyle}>
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "baseline", marginBottom: 6 }}>
                                    <strong>{message.senderName}</strong>
                                    <span style={{ color: "#71839a", fontSize: "0.82rem" }}>{message.senderEmail}</span>
                                    <span style={{ color: "#8293a8", fontSize: "0.82rem" }}>{formatWhen(message.sentAt)}</span>
                                    <span style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}>
                                        {confirmId === message.id ? (
                                            <>
                                                <span style={{ fontSize: "0.82rem", color: "#9f1239", fontWeight: 700 }}>Delete this message?</span>
                                                <button
                                                    type="button"
                                                    disabled={busyId === message.id}
                                                    onClick={() => deleteMessage(message)}
                                                    style={{ ...smallButton, background: "#be123c", borderColor: "#be123c", color: "#fff" }}
                                                >
                                                    {busyId === message.id ? "Deleting…" : "Yes, delete"}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyId === message.id}
                                                    onClick={() => setConfirmId("")}
                                                    style={smallButton}
                                                >
                                                    Keep
                                                </button>
                                            </>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => setConfirmId(message.id)}
                                                style={{ ...smallButton, color: "#be123c", borderColor: "#fecdd3", background: "#fff1f2" }}
                                            >
                                                Delete
                                            </button>
                                        )}
                                    </span>
                                </div>
                                {message.text && (
                                    <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{message.text}</div>
                                )}
                                {message.attachment && (
                                    <a
                                        href={`/api/course-chat/${message.id}/file`}
                                        download={message.attachment.name}
                                        style={{
                                            display: "inline-flex",
                                            gap: 8,
                                            alignItems: "center",
                                            marginTop: message.text ? 8 : 0,
                                            padding: "6px 10px",
                                            border: "1px solid #bfdbfe",
                                            borderRadius: 8,
                                            background: "#eff6ff",
                                            color: "#1d4ed8",
                                            fontSize: "0.85rem",
                                            fontWeight: 650,
                                            textDecoration: "none",
                                            overflowWrap: "anywhere",
                                        }}
                                    >
                                        {message.attachment.name} · {formatSize(message.attachment.size)} · Download
                                    </a>
                                )}
                            </article>
                        ))}
                </section>
            )}
        </div>
    );
}