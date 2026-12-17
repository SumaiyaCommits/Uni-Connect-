"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import "./student-materials.css";
import {
    ALLOWED_EXTENSIONS,
    MAX_FILE_BYTES,
    formatSize,
    isAllowedFile,
} from "../../../lib/materials";

function formatDate(value) {
    return new Date(value).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

// "9:15 PM" for today, "Dec 11, 9:15 PM" for any other day.
function formatWhen(value) {
    const date = new Date(value);
    const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    if (date.toDateString() === new Date().toDateString()) return time;
    return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${time}`;
}

const CHAT_REFRESH_MS = 5000;

const smallButton = {
    border: "1px solid #bfdbfe",
    borderRadius: 8,
    padding: "7px 14px",
    background: "#eff6ff",
    color: "#1d4ed8",
    font: "inherit",
    fontSize: "0.85rem",
    fontWeight: 700,
    cursor: "pointer",
};

export default function StudentMaterials() {
    const [materials, setMaterials] = useState([]);
    const [courses, setCourses] = useState([]);
    const [chatCounts, setChatCounts] = useState({});
    const [query, setQuery] = useState("");
    const [courseFilter, setCourseFilter] = useState("all");
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    const [title, setTitle] = useState("");
    const [course, setCourse] = useState("");
    const [description, setDescription] = useState("");
    const [file, setFile] = useState(null);
    const [formError, setFormError] = useState("");
    const [uploading, setUploading] = useState(false);
    const [notice, setNotice] = useState("");
    const fileInput = useRef(null);
    const uploadPanel = useRef(null);

    // The course chat that is open (only one at a time).
    const [openChat, setOpenChat] = useState(null);
    const [chatMessages, setChatMessages] = useState([]);
    const [chatLoading, setChatLoading] = useState(false);
    const [chatError, setChatError] = useState("");
    const [chatLoadFailed, setChatLoadFailed] = useState(false);
    const [chatText, setChatText] = useState("");
    const [sending, setSending] = useState(false);
    const [chatFile, setChatFile] = useState(null);
    const chatFileInput = useRef(null);
    const chatList = useRef(null);
    const stickToBottom = useRef(true);

    const loadMaterials = useCallback(async () => {
        try {
            const params = new URLSearchParams();
            if (query.trim()) params.set("q", query.trim());
            if (courseFilter !== "all") params.set("course", courseFilter);

            const response = await fetch(`/api/materials?${params.toString()}`);
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Could not load materials.");

            setMaterials(data.materials);
            setCourses(data.courses);
            setChatCounts(data.chatCounts || {});
            setLoadError("");
        } catch (error) {
            setLoadError(error.message || "Could not load materials.");
        } finally {
            setLoading(false);
        }
    }, [query, courseFilter]);

    // Reload when the search or course filter changes (with a short delay while typing).
    useEffect(() => {
        const timer = setTimeout(loadMaterials, 250);
        return () => clearTimeout(timer);
    }, [loadMaterials]);

    // While a course chat is open, load it now and then refresh it every few seconds.
    useEffect(() => {
        if (!openChat) return undefined;
        let cancelled = false;

        async function refresh(first) {
            try {
                const response = await fetch(
                    `/api/course-chat?course=${encodeURIComponent(openChat)}`
                );
                const data = await response.json();
                if (!response.ok) throw new Error(data.error || "Could not load the chat.");
                if (!cancelled) {
                    setChatMessages(data.messages);
                    setChatError("");
                    setChatLoadFailed(false);
                }
            } catch (error) {
                if (!cancelled && first) {
                    setChatError(error.message || "Could not load the chat.");
                    setChatLoadFailed(true);
                }
            } finally {
                if (!cancelled && first) setChatLoading(false);
            }
        }

        refresh(true);
        const timer = setInterval(() => {
            if (document.visibilityState === "visible") refresh(false);
        }, CHAT_REFRESH_MS);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [openChat]);

    // Keep the newest message in view, unless the student has scrolled up to read.
    useEffect(() => {
        const box = chatList.current;
        if (box && stickToBottom.current) box.scrollTop = box.scrollHeight;
    }, [chatMessages]);

    function handleChatScroll(event) {
        const box = event.currentTarget;
        stickToBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    }

    function toggleChat(code) {
        if (openChat === code) {
            setOpenChat(null);
            return;
        }
        stickToBottom.current = true;
        setChatMessages([]);
        setChatError("");
        setChatLoadFailed(false);
        setChatText("");
        setChatFile(null);
        setChatLoading(true);
        setOpenChat(code);
    }

    // Checks the file chosen for the chat before it is sent.
    function pickChatFile(event) {
        const picked = event.target.files?.[0] || null;
        event.target.value = "";
        if (!picked) return;
        if (!isAllowedFile(picked.name)) {
            setChatError("That file type is not allowed. Use PDF, Word, PowerPoint, Excel, text, zip or an image.");
            return;
        }
        if (picked.size > MAX_FILE_BYTES) {
            setChatError(`That file is larger than ${formatSize(MAX_FILE_BYTES)}.`);
            return;
        }
        setChatError("");
        setChatFile(picked);
    }

    async function sendChat(event) {
        event.preventDefault();
        const text = chatText.trim();
        if ((!text && !chatFile) || sending || !openChat) return;

        setSending(true);
        setChatError("");
        try {
            let response;
            if (chatFile) {
                // A message with a file goes as a form; a text-only message stays plain JSON.
                const form = new FormData();
                form.append("course", openChat);
                form.append("text", text);
                form.append("file", chatFile);
                response = await fetch("/api/course-chat", { method: "POST", body: form });
            } else {
                response = await fetch("/api/course-chat", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ course: openChat, text }),
                });
            }
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Could not send your message.");

            stickToBottom.current = true;
            setChatMessages((list) => [...list, data.message]);
            setChatCounts((counts) => ({ ...counts, [openChat]: (counts[openChat] || 0) + 1 }));
            setChatText("");
            setChatFile(null);
        } catch (error) {
            setChatError(error.message || "Could not send your message.");
        } finally {
            setSending(false);
        }
    }

    function handleChatKey(event) {
        if (event.key === "Enter" && !event.shiftKey) sendChat(event);
    }

    async function deleteChatMessage(message) {
        try {
            const response = await fetch(`/api/course-chat/${message.id}`, { method: "DELETE" });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Could not delete the message.");

            setChatMessages((list) => list.filter((m) => m.id !== message.id));
            setChatCounts((counts) => ({
                ...counts,
                [openChat]: Math.max((counts[openChat] || 1) - 1, 0),
            }));
        } catch (error) {
            setChatError(error.message || "Could not delete the message.");
        }
    }

    // Fills in the course code in the upload form and jumps to it.
    function uploadTo(code) {
        setCourse(code);
        setFormError("");
        uploadPanel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        document.getElementById("sm-title")?.focus({ preventScroll: true });
    }

    // One section per course. Searching shows only courses with a matching file.
    const courseSections = (() => {
        const codes = new Set(materials.map((m) => m.course));
        if (!query.trim()) {
            courses
                .filter((c) => courseFilter === "all" || c === courseFilter)
                .forEach((c) => codes.add(c));
        }
        return [...codes].sort().map((code) => ({
            code,
            items: materials.filter((m) => m.course === code), // oldest first = 1, 2, 3...
        }));
    })();

    function chooseFile(event) {
        const chosen = event.target.files[0] || null;
        setFormError("");

        if (chosen && !isAllowedFile(chosen.name)) {
            setFormError(`That file type is not allowed. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}.`);
            event.target.value = "";
            setFile(null);
            return;
        }
        if (chosen && chosen.size > MAX_FILE_BYTES) {
            setFormError("That file is larger than 10 MB.");
            event.target.value = "";
            setFile(null);
            return;
        }
        setFile(chosen);
    }

    async function handleUpload(event) {
        event.preventDefault();
        setFormError("");

        if (!title.trim()) return setFormError("Please enter a title.");
        if (!course.trim()) return setFormError("Please enter a course code, for example CSE327.");
        if (!file) return setFormError("Please choose a file to upload.");

        const form = new FormData();
        form.append("title", title.trim());
        form.append("course", course.trim());
        form.append("description", description.trim());
        form.append("file", file);

        setUploading(true);
        try {
            const response = await fetch("/api/materials", { method: "POST", body: form });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Upload failed.");

            setNotice(`"${title.trim()}" was uploaded.`);
            setTitle("");
            setCourse("");
            setDescription("");
            setFile(null);
            if (fileInput.current) fileInput.current.value = "";
            loadMaterials();
        } catch (error) {
            setFormError(error.message || "Upload failed.");
        } finally {
            setUploading(false);
        }
    }

    async function handleDelete(item) {
        if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) return;

        try {
            const response = await fetch(`/api/materials/${item.id}`, { method: "DELETE" });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Could not delete.");

            setNotice(`"${item.title}" was deleted.`);
            loadMaterials();
        } catch (error) {
            setNotice(error.message || "Could not delete.");
        }
    }

    return (
        <div className="sm-page">
            <section className="sm-intro">
                <span className="sm-eyebrow">Student portal</span>
                <h1>Course Materials</h1>
                <p>
                    Share notes, slides and past papers with other students. Files are grouped
                    by course, in the order they were uploaded, and every course has its own
                    chat for questions and quick notes.
                </p>
            </section>

            <section className="sm-panel" ref={uploadPanel}>
                <h2>Upload a material</h2>
                <p className="sm-hint">
                    Allowed: {ALLOWED_EXTENSIONS.join(", ")} · up to {formatSize(MAX_FILE_BYTES)}.
                </p>

                <form className="sm-form" onSubmit={handleUpload} noValidate>
                    <div className="sm-row">
                        <div className="sm-field">
                            <label htmlFor="sm-title">Title</label>
                            <input
                                id="sm-title"
                                type="text"
                                value={title}
                                maxLength={120}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="e.g. Week 5 lecture notes"
                            />
                        </div>
                        <div className="sm-field sm-field-small">
                            <label htmlFor="sm-course">Course code</label>
                            <input
                                id="sm-course"
                                type="text"
                                value={course}
                                maxLength={20}
                                onChange={(e) => setCourse(e.target.value)}
                                placeholder="e.g. CSE327"
                            />
                        </div>
                    </div>

                    <div className="sm-field">
                        <label htmlFor="sm-description">
                            Description <span className="sm-optional">(optional)</span>
                        </label>
                        <textarea
                            id="sm-description"
                            rows={2}
                            maxLength={500}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="What is in this file?"
                        />
                    </div>

                    <div className="sm-field">
                        <label htmlFor="sm-file">File</label>
                        <input
                            id="sm-file"
                            type="file"
                            ref={fileInput}
                            accept={ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",")}
                            onChange={chooseFile}
                        />
                        {file && (
                            <span className="sm-file-info">
                                {file.name} · {formatSize(file.size)}
                            </span>
                        )}
                    </div>

                    {formError && (
                        <p className="sm-error" role="alert">
                            {formError}
                        </p>
                    )}

                    <div className="sm-actions">
                        <button className="sm-primary" type="submit" disabled={uploading}>
                            {uploading ? "Uploading..." : "Upload"}
                        </button>
                    </div>
                </form>
            </section>

            <section className="sm-panel">
                <div className="sm-library-head">
                    <h2>Shared materials</h2>
                    <span className="sm-count">{materials.length} files</span>
                </div>

                <div className="sm-toolbar">
                    <input
                        className="sm-search"
                        type="search"
                        placeholder="Search title, course or file name..."
                        aria-label="Search materials"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                    <select
                        className="sm-select"
                        aria-label="Filter by course"
                        value={courseFilter}
                        onChange={(e) => setCourseFilter(e.target.value)}
                    >
                        <option value="all">All courses</option>
                        {courses.map((c) => (
                            <option key={c} value={c}>
                                {c}
                            </option>
                        ))}
                    </select>
                </div>

                {loading ? (
                    <p className="sm-hint">Loading materials...</p>
                ) : loadError ? (
                    <p className="sm-error" role="alert">
                        {loadError}
                    </p>
                ) : courseSections.length === 0 ? (
                    <p className="sm-hint">
                        {query || courseFilter !== "all"
                            ? "No materials match your search."
                            : "Nothing has been shared yet. Be the first to upload!"}
                    </p>
                ) : (
                    <div style={{ display: "grid", gap: 16 }}>
                        {courseSections.map((section) => {
                            const chatOpen = openChat === section.code;
                            const chatTotal = chatCounts[section.code] || 0;
                            return (
                                <section
                                    key={section.code}
                                    aria-label={`${section.code} materials`}
                                    style={{
                                        border: "1px solid #dbe7f5",
                                        borderRadius: 16,
                                        padding: 16,
                                        background: "#ffffff",
                                    }}
                                >
                                    <div
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "space-between",
                                            gap: 12,
                                            flexWrap: "wrap",
                                            marginBottom: 12,
                                        }}
                                    >
                                        <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                                            <h3 style={{ margin: 0, fontSize: "1.2rem", color: "#102a43" }}>
                                                {section.code}
                                            </h3>
                                            <span className="sm-count">
                                                {section.items.length}{" "}
                                                {section.items.length === 1 ? "file" : "files"}
                                            </span>
                                        </div>
                                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                            <button
                                                type="button"
                                                style={smallButton}
                                                onClick={() => uploadTo(section.code)}
                                            >
                                                Upload to {section.code}
                                            </button>
                                            <button
                                                type="button"
                                                style={{
                                                    ...smallButton,
                                                    background: chatOpen ? "#1d4ed8" : "#eff6ff",
                                                    color: chatOpen ? "#ffffff" : "#1d4ed8",
                                                }}
                                                aria-expanded={chatOpen}
                                                onClick={() => toggleChat(section.code)}
                                            >
                                                {chatOpen ? "Hide chat" : "Course chat"}
                                                {chatTotal > 0 && !chatOpen ? ` · ${chatTotal}` : ""}
                                            </button>
                                        </div>
                                    </div>

                                    {section.items.length === 0 ? (
                                        <p className="sm-hint">
                                            No files for this course yet. Use "Upload to {section.code}"
                                            to add the first one.
                                        </p>
                                    ) : (
                                        <div className="sm-list">
                                            {section.items.map((item) => (
                                                <article className="sm-card" key={item.id}>
                                                    <div className="sm-card-main">
                                                        <div className="sm-card-top">
                                                            <span
                                                                className="sm-tag"
                                                                title={`File ${item.serial} of ${section.code}`}
                                                            >
                                                                #{item.serial}
                                                            </span>
                                                            <h3>{item.title}</h3>
                                                        </div>
                                                        {item.description && (
                                                            <p className="sm-description">{item.description}</p>
                                                        )}
                                                        <p className="sm-meta">
                                                            {item.fileName} · {formatSize(item.size)} · Uploaded by{" "}
                                                            {item.mine ? "you" : item.uploadedBy} on{" "}
                                                            {formatDate(item.uploadedAt)} · {item.downloads}{" "}
                                                            {item.downloads === 1 ? "download" : "downloads"}
                                                        </p>
                                                    </div>

                                                    <div className="sm-card-actions">
                                                        <a
                                                            className="sm-primary"
                                                            href={`/api/materials/${item.id}/download`}
                                                        >
                                                            Download
                                                        </a>
                                                        {item.mine && (
                                                            <button
                                                                className="sm-danger"
                                                                type="button"
                                                                onClick={() => handleDelete(item)}
                                                            >
                                                                Delete
                                                            </button>
                                                        )}
                                                    </div>
                                                </article>
                                            ))}
                                        </div>
                                    )}

                                    {chatOpen && (
                                        <div
                                            style={{
                                                marginTop: 14,
                                                paddingTop: 14,
                                                borderTop: "1px solid #edf2f8",
                                                display: "grid",
                                                gap: 10,
                                            }}
                                        >
                                            <div style={{ fontWeight: 800, color: "#102a43" }}>
                                                {section.code} chat
                                                <span
                                                    style={{
                                                        marginLeft: 8,
                                                        fontWeight: 500,
                                                        fontSize: "0.8rem",
                                                        color: "#8293a8",
                                                    }}
                                                >
                                                    Visible to all students. Updates every few seconds.
                                                </span>
                                            </div>

                                            <div
                                                ref={chatList}
                                                onScroll={handleChatScroll}
                                                role="log"
                                                aria-label={`${section.code} chat messages`}
                                                style={{
                                                    height: 280,
                                                    overflowY: "auto",
                                                    display: "flex",
                                                    flexDirection: "column",
                                                    gap: 8,
                                                    padding: 12,
                                                    border: "1px solid #edf2f8",
                                                    borderRadius: 12,
                                                    background: "#f8fbff",
                                                }}
                                            >
                                                {chatLoading ? (
                                                    <p className="sm-hint">Loading chat...</p>
                                                ) : chatLoadFailed ? null : chatMessages.length === 0 ? (
                                                    <p className="sm-hint">
                                                        No messages yet. Ask a question or share a quick note.
                                                    </p>
                                                ) : (
                                                    chatMessages.map((message) => (
                                                        <div
                                                            key={message.id}
                                                            style={{
                                                                alignSelf: message.mine ? "flex-end" : "flex-start",
                                                                maxWidth: "80%",
                                                                padding: "8px 12px",
                                                                borderRadius: 12,
                                                                background: message.mine ? "#dbeafe" : "#ffffff",
                                                                border: "1px solid #e1e9f4",
                                                            }}
                                                        >
                                                            <div
                                                                style={{
                                                                    display: "flex",
                                                                    gap: 8,
                                                                    alignItems: "baseline",
                                                                    fontSize: "0.75rem",
                                                                    color: "#52647a",
                                                                    marginBottom: 2,
                                                                }}
                                                            >
                                                                <strong>{message.mine ? "You" : message.senderName}</strong>
                                                                <span>{formatWhen(message.sentAt)}</span>
                                                                {message.mine && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => deleteChatMessage(message)}
                                                                        style={{
                                                                            border: "none",
                                                                            background: "none",
                                                                            padding: 0,
                                                                            color: "#be123c",
                                                                            font: "inherit",
                                                                            fontSize: "0.75rem",
                                                                            cursor: "pointer",
                                                                        }}
                                                                    >
                                                                        Delete
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {message.text && (
                                                                <div
                                                                    style={{
                                                                        whiteSpace: "pre-wrap",
                                                                        overflowWrap: "anywhere",
                                                                        fontSize: "0.92rem",
                                                                        color: "#172b4d",
                                                                    }}
                                                                >
                                                                    {message.text}
                                                                </div>
                                                            )}
                                                            {message.attachment && (
                                                                <a
                                                                    href={`/api/course-chat/${message.id}/file`}
                                                                    download={message.attachment.name}
                                                                    style={{
                                                                        display: "flex",
                                                                        gap: 8,
                                                                        alignItems: "center",
                                                                        marginTop: message.text ? 6 : 0,
                                                                        padding: "7px 10px",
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
                                                                    <span style={{ flex: 1 }}>
                                                                        {message.attachment.name}
                                                                        <span style={{ fontWeight: 500, color: "#52647a" }}>
                                                                            {" "}
                                                                            · {formatSize(message.attachment.size)}
                                                                        </span>
                                                                    </span>
                                                                    <span>Download</span>
                                                                </a>
                                                            )}
                                                        </div>
                                                    ))
                                                )}
                                            </div>

                                            {chatError && (
                                                <p className="sm-error" role="alert">
                                                    {chatError}
                                                </p>
                                            )}

                                            <form onSubmit={sendChat} style={{ display: "grid", gap: 8 }}>
                                                <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                                                    <textarea
                                                        rows={2}
                                                        maxLength={1000}
                                                        value={chatText}
                                                        onChange={(e) => setChatText(e.target.value)}
                                                        onKeyDown={handleChatKey}
                                                        placeholder={`Message ${section.code} students... (Enter to send, Shift+Enter for a new line)`}
                                                        aria-label={`Write a message in the ${section.code} chat`}
                                                        style={{
                                                            flex: 1,
                                                            resize: "vertical",
                                                            padding: "10px 12px",
                                                            border: "1px solid #d4e0ee",
                                                            borderRadius: 10,
                                                            font: "inherit",
                                                        }}
                                                    />
                                                    <button
                                                        className="sm-primary"
                                                        type="submit"
                                                        disabled={sending || (!chatText.trim() && !chatFile)}
                                                    >
                                                        {sending ? "Sending..." : "Send"}
                                                    </button>
                                                </div>
                                                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                                                    <input
                                                        ref={chatFileInput}
                                                        type="file"
                                                        hidden
                                                        accept={ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",")}
                                                        onChange={pickChatFile}
                                                        aria-label={`Attach a file to the ${section.code} chat`}
                                                    />
                                                    <button
                                                        type="button"
                                                        style={smallButton}
                                                        disabled={sending}
                                                        onClick={() => chatFileInput.current?.click()}
                                                    >
                                                        Attach file
                                                    </button>
                                                    {chatFile ? (
                                                        <span
                                                            style={{
                                                                display: "inline-flex",
                                                                gap: 8,
                                                                alignItems: "center",
                                                                padding: "5px 10px",
                                                                border: "1px solid #bfdbfe",
                                                                borderRadius: 8,
                                                                background: "#eff6ff",
                                                                fontSize: "0.85rem",
                                                                color: "#172b4d",
                                                                overflowWrap: "anywhere",
                                                            }}
                                                        >
                                                            {chatFile.name} · {formatSize(chatFile.size)}
                                                            <button
                                                                type="button"
                                                                disabled={sending}
                                                                onClick={() => setChatFile(null)}
                                                                style={{
                                                                    border: "none",
                                                                    background: "none",
                                                                    padding: 0,
                                                                    color: "#be123c",
                                                                    font: "inherit",
                                                                    fontSize: "0.8rem",
                                                                    cursor: "pointer",
                                                                }}
                                                            >
                                                                Remove
                                                            </button>
                                                        </span>
                                                    ) : (
                                                        <span style={{ fontSize: "0.78rem", color: "#8293a8" }}>
                                                            PDF, Word, PowerPoint, Excel, text, zip or image, up to{" "}
                                                            {formatSize(MAX_FILE_BYTES)}
                                                        </span>
                                                    )}
                                                </div>
                                            </form>
                                        </div>
                                    )}
                                </section>
                            );
                        })}
                    </div>
                )}
            </section>

            {notice && (
                <div className="sm-notice" role="status">
                    <span>{notice}</span>
                    <button type="button" onClick={() => setNotice("")} aria-label="Dismiss">
                        ×
                    </button>
                </div>
            )}
        </div>
    );
}