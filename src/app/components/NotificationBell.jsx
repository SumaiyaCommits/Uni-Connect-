"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { safeLink, timeAgo } from "../../lib/notifications";

const POLL_MS = 30000;

const iconButton = {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 36,
    height: 36,
    border: "1px solid #d8e2ef",
    borderRadius: 10,
    background: "#fff",
    color: "#172b4d",
    cursor: "pointer",
};

export default function NotificationBell() {
    const [items, setItems] = useState([]);
    const [unread, setUnread] = useState(0);
    const [open, setOpen] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [place, setPlace] = useState({ top: 60, left: 12, width: 340, maxHeight: 480 });
    const buttonRef = useRef(null);
    const panelRef = useRef(null);

    const load = useCallback(async () => {
        try {
            const response = await fetch("/api/notifications", { cache: "no-store" });
            if (!response.ok) return;
            const data = await response.json();
            setItems(data.notifications);
            setUnread(data.unreadCount);
            setLoaded(true);
        } catch {
            // the bell is a convenience; try again at the next refresh
        }
    }, []);

    // Check now, then every 30 seconds while the tab is visible, and when it is focused again.
    useEffect(() => {
        load();
        const timer = setInterval(() => {
            if (document.visibilityState === "visible") load();
        }, POLL_MS);
        window.addEventListener("focus", load);
        return () => {
            clearInterval(timer);
            window.removeEventListener("focus", load);
        };
    }, [load]);

    // Close on a click elsewhere, on Escape, or when the page scrolls.
    useEffect(() => {
        if (!open) return undefined;

        function onPointer(event) {
            if (panelRef.current?.contains(event.target) || buttonRef.current?.contains(event.target)) return;
            setOpen(false);
        }
        function onKey(event) {
            if (event.key === "Escape") setOpen(false);
        }
        function onScroll(event) {
            if (!panelRef.current?.contains(event.target)) setOpen(false);
        }

        document.addEventListener("mousedown", onPointer);
        document.addEventListener("keydown", onKey);
        window.addEventListener("scroll", onScroll, true);
        return () => {
            document.removeEventListener("mousedown", onPointer);
            document.removeEventListener("keydown", onKey);
            window.removeEventListener("scroll", onScroll, true);
        };
    }, [open]);

    function toggle() {
        if (!open) {
            // The panel is fixed to the screen so no header can clip it. Its right
            // edge lines up with the bell, then it is kept inside the window.
            const rect = buttonRef.current.getBoundingClientRect();
            const width = Math.min(360, window.innerWidth - 24);
            const top = rect.bottom + 8;
            setPlace({
                top,
                left: Math.min(Math.max(12, rect.right - width), window.innerWidth - width - 12),
                width,
                maxHeight: Math.max(200, Math.min(480, window.innerHeight - top - 12)),
            });
            load();
        }
        setOpen((value) => !value);
    }

    async function markRead(body) {
        try {
            const response = await fetch("/api/notifications", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            const data = await response.json().catch(() => ({}));
            if (response.ok && typeof data.unreadCount === "number") setUnread(data.unreadCount);
        } catch {
            // the next refresh shows the real state
        }
    }

    function markAll() {
        setItems((current) => current.map((item) => ({ ...item, read: true })));
        setUnread(0);
        markRead({ all: true });
    }

    async function openItem(item) {
        if (!item.read) {
            setItems((current) => current.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
            setUnread((count) => Math.max(0, count - 1));
            await markRead({ id: item.id });
        }
        const link = safeLink(item.link);
        setOpen(false);
        if (link) window.location.href = link;
    }

    return (
        <div style={{ position: "relative", display: "inline-flex" }}>
            <button
                ref={buttonRef}
                type="button"
                style={iconButton}
                aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={toggle}
            >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                {unread > 0 && (
                    <span
                        data-testid="unread-badge"
                        style={{
                            position: "absolute",
                            top: -6,
                            right: -6,
                            minWidth: 18,
                            height: 18,
                            padding: "0 5px",
                            borderRadius: 99,
                            background: "#be123c",
                            color: "#fff",
                            fontSize: 11,
                            fontWeight: 700,
                            lineHeight: "18px",
                            textAlign: "center",
                            boxSizing: "border-box",
                        }}
                    >
                        {unread > 99 ? "99+" : unread}
                    </span>
                )}
            </button>

            {open && (
                <div
                    ref={panelRef}
                    role="dialog"
                    aria-label="Notifications"
                    style={{
                        position: "fixed",
                        top: place.top,
                        left: place.left,
                        zIndex: 1000,
                        width: place.width,
                        maxHeight: place.maxHeight,
                        display: "flex",
                        flexDirection: "column",
                        background: "#fff",
                        border: "1px solid #e2ebf7",
                        borderRadius: 14,
                        boxShadow: "0 18px 48px #102a4326",
                        color: "#172b4d",
                        fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "12px 14px",
                            borderBottom: "1px solid #edf2f8",
                        }}
                    >
                        <strong style={{ fontSize: "0.95rem" }}>Notifications</strong>
                        <button
                            type="button"
                            onClick={markAll}
                            disabled={unread === 0}
                            style={{
                                border: 0,
                                background: "transparent",
                                color: "#1d4ed8",
                                font: "inherit",
                                fontSize: "0.82rem",
                                fontWeight: 650,
                                cursor: unread === 0 ? "default" : "pointer",
                                opacity: unread === 0 ? 0.4 : 1,
                            }}
                        >
                            Mark all as read
                        </button>
                    </div>

                    <div style={{ overflowY: "auto" }}>
                        {!loaded ? (
                            <p style={{ margin: 0, padding: 18, color: "#71839a", fontSize: "0.9rem" }}>Loading…</p>
                        ) : items.length === 0 ? (
                            <p style={{ margin: 0, padding: 18, color: "#71839a", fontSize: "0.9rem" }}>
                                You have no notifications yet.
                            </p>
                        ) : (
                            items.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => openItem(item)}
                                    style={{
                                        display: "flex",
                                        gap: 10,
                                        width: "100%",
                                        padding: "12px 14px",
                                        border: 0,
                                        borderBottom: "1px solid #f1f5fa",
                                        background: item.read ? "#fff" : "#f3f8ff",
                                        color: "inherit",
                                        font: "inherit",
                                        textAlign: "left",
                                        cursor: "pointer",
                                    }}
                                >
                                    <span
                                        aria-hidden="true"
                                        style={{
                                            flex: "none",
                                            width: 8,
                                            height: 8,
                                            marginTop: 6,
                                            borderRadius: 99,
                                            background: item.read ? "transparent" : "#2563eb",
                                        }}
                                    />
                                    <span style={{ flex: 1, minWidth: 0 }}>
                                        <span style={{ display: "block", fontSize: "0.88rem", fontWeight: item.read ? 600 : 750 }}>
                                            {item.title}
                                        </span>
                                        <span style={{ display: "block", marginTop: 2, fontSize: "0.84rem", color: "#44576f" }}>
                                            {item.message}
                                        </span>
                                        <span style={{ display: "block", marginTop: 4, fontSize: "0.76rem", color: "#71839a" }}>
                                            {timeAgo(item.createdAt)}
                                        </span>
                                    </span>
                                </button>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}