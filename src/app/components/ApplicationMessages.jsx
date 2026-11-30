"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const MAX_LENGTH = 1000;
const REFRESH_MS = 15000;

function formatTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString([], {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
    });
}

// The conversation about one application, shared by the student and the
// faculty member. It checks for new messages every few seconds while open.
export default function ApplicationMessages({ applicationId }) {
    const [messages, setMessages] = useState([]);
    const [otherName, setOtherName] = useState("");
    const [full, setFull] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [text, setText] = useState("");
    const [sending, setSending] = useState(false);
    const [gone, setGone] = useState(false);
    const listRef = useRef(null);
    const lastCount = useRef(0);

    const load = useCallback(async () => {
        try {
            const response = await fetch(`/api/applications/${applicationId}/messages`, {
                cache: "no-store",
            });
            const data = await response.json().catch(() => ({}));
            if (response.status === 404) {
                setGone(true);
                return;
            }
            if (!response.ok) throw new Error(data.error || "Could not load the messages.");
            setMessages(data.messages);
            setOtherName(data.otherName);
            setFull(Boolean(data.full));
            setError("");
        } catch (err) {
            setError(err.message || "Could not load the messages.");
        } finally {
            setLoading(false);
        }
    }, [applicationId]);

    useEffect(() => {
        setLoading(true);
        setMessages([]);
        setGone(false);
        lastCount.current = 0;
        load();

        const timer = setInterval(() => {
            if (document.visibilityState === "visible") load();
        }, REFRESH_MS);
        return () => clearInterval(timer);
    }, [load]);

    // Scroll to the newest message when the conversation grows.
    useEffect(() => {
        if (messages.length > lastCount.current && listRef.current) {
            listRef.current.scrollTop = listRef.current.scrollHeight;
        }
        lastCount.current = messages.length;
    }, [messages]);

    async function send() {
        const body = text.trim();
        if (!body || sending) return;

        setSending(true);
        setError("");
        try {
            const response = await fetch(`/api/applications/${applicationId}/messages`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text: body }),
            });
            const data = await response.json().catch(() => ({}));
            if (response.status === 404) {
                setGone(true);
                return;
            }
            if (!response.ok) throw new Error(data.error || "Could not send your message.");

            setMessages((previous) => [...previous, data.message]);
            setText("");
        } catch (err) {
            setError(err.message || "Could not send your message.");
        } finally {
            setSending(false);
        }
    }

    function handleKeyDown(event) {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            send();
        }
    }

    if (gone) {
        return (
            <p style={{ margin: 0, fontSize: 14, color: "#6b7280" }}>
                This application is no longer available, so the conversation has been removed.
            </p>
        );
    }

    return (
        <div data-testid="app-messages">
            <div
                ref={listRef}
                aria-live="polite"
                style={{
                    maxHeight: 260,
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    padding: 10,
                    border: "1px solid #e5e7eb",
                    borderRadius: 10,
                    background: "#f9fafb",
                }}
            >
                {loading ? (
                    <span style={{ fontSize: 14, color: "#6b7280" }}>Loading messages...</span>
                ) : messages.length === 0 ? (
                    <span style={{ fontSize: 14, color: "#6b7280" }}>
                        No messages yet. Write the first one below
                        {otherName ? ` to ${otherName}` : ""}.
                    </span>
                ) : (
                    messages.map((message) => (
                        <div
                            key={message.id}
                            style={{
                                alignSelf: message.mine ? "flex-end" : "flex-start",
                                maxWidth: "85%",
                                padding: "8px 12px",
                                borderRadius: 12,
                                background: message.mine ? "#e0e7ff" : "#ffffff",
                                border: message.mine ? "1px solid #c7d2fe" : "1px solid #e5e7eb",
                                color: "#111827",
                            }}
                        >
                            <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 2 }}>
                                {message.mine ? "You" : message.senderName} · {formatTime(message.createdAt)}
                            </div>
                            <div
                                style={{
                                    fontSize: 14,
                                    lineHeight: 1.45,
                                    whiteSpace: "pre-wrap",
                                    overflowWrap: "anywhere",
                                }}
                            >
                                {message.text}
                            </div>
                        </div>
                    ))
                )}
            </div>

            {full ? (
                <p style={{ margin: "10px 0 0", fontSize: 13, color: "#6b7280" }}>
                    This conversation has reached its limit. Please continue by email.
                </p>
            ) : (
                <div style={{ marginTop: 10 }}>
                    <textarea
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                        onKeyDown={handleKeyDown}
                        maxLength={MAX_LENGTH}
                        rows={3}
                        placeholder={otherName ? `Write a message to ${otherName}...` : "Write a message..."}
                        aria-label="Write a message"
                        style={{
                            width: "100%",
                            boxSizing: "border-box",
                            padding: "8px 10px",
                            borderRadius: 10,
                            border: "1px solid #d1d5db",
                            font: "inherit",
                            fontSize: 14,
                            resize: "vertical",
                        }}
                    />
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                            marginTop: 6,
                        }}
                    >
                        <span style={{ fontSize: 12, color: "#6b7280" }}>
                            {text.length}/{MAX_LENGTH} · Ctrl+Enter to send
                        </span>
                        <button
                            type="button"
                            onClick={send}
                            disabled={sending || !text.trim()}
                            style={{
                                padding: "8px 16px",
                                borderRadius: 8,
                                border: "none",
                                background: sending || !text.trim() ? "#a5b4fc" : "#4f46e5",
                                color: "#fff",
                                fontWeight: 600,
                                cursor: sending || !text.trim() ? "not-allowed" : "pointer",
                            }}
                        >
                            {sending ? "Sending..." : "Send"}
                        </button>
                    </div>
                </div>
            )}

            {error && (
                <p role="alert" style={{ margin: "8px 0 0", fontSize: 13, color: "#b91c1c" }}>
                    {error}
                </p>
            )}
        </div>
    );
}