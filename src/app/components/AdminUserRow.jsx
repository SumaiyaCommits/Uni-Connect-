"use client";

import { useState } from "react";
import { REMOVAL_WARNING } from "../../lib/admin";

const ROLE_LABEL = { student: "Student", faculty: "Faculty", counsellor: "Counsellor", admin: "Admin" };
const ROLE_COLOR = {
    student: { bg: "#eaf1ff", fg: "#1d4ed8" },
    faculty: { bg: "#e8f7ee", fg: "#15803d" },
    counsellor: { bg: "#f3ecff", fg: "#7e22ce" },
    admin: { bg: "#fff3e0", fg: "#b45309" },
};

const badge = (colors) => ({
    display: "inline-block",
    marginLeft: 8,
    padding: "2px 9px",
    borderRadius: 999,
    background: colors.bg,
    color: colors.fg,
    fontSize: "0.74rem",
    fontWeight: 700,
    verticalAlign: "middle",
});

const button = (bg, fg, border) => ({
    border: `1px solid ${border}`,
    borderRadius: 9,
    padding: "7px 14px",
    background: bg,
    color: fg,
    font: "inherit",
    fontSize: "0.85rem",
    fontWeight: 650,
    cursor: "pointer",
});

function signedUp(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? ""
        : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// One account in the admin lists. Removing asks for a second click that says what will be deleted.
// props: user, busy (true while a request for this user is running), onApprove(user), onRemove(user)
export default function AdminUserRow({ user, busy, onApprove, onRemove }) {
    const [confirming, setConfirming] = useState(false);
    const waiting = !user.approved;
    const colors = ROLE_COLOR[user.role] || ROLE_COLOR.student;
    const info = [user.email, user.detail, user.universityId ? `ID ${user.universityId}` : ""].filter(Boolean).join(" · ");

    return (
        <li
            style={{
                listStyle: "none",
                background: "#fff",
                border: `1px solid ${waiting ? "#fde3a7" : "#e2ebf7"}`,
                borderRadius: 14,
                padding: "14px 16px",
                marginBottom: 10,
                display: "flex",
                flexWrap: "wrap",
                gap: 12,
                alignItems: "center",
                justifyContent: "space-between",
            }}
        >
            <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                <strong style={{ overflowWrap: "anywhere" }}>{user.name}</strong>
                <span style={badge(colors)}>{ROLE_LABEL[user.role] || user.role}</span>
                {waiting && <span style={badge({ bg: "#fff3e0", fg: "#b45309" })}>Waiting for approval</span>}
                <div style={{ color: "#71839a", fontSize: "0.85rem", marginTop: 3, overflowWrap: "anywhere" }}>{info}</div>
                <div style={{ color: "#9aa9bb", fontSize: "0.78rem", marginTop: 2 }}>Signed up {signedUp(user.createdAt)}</div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {user.role === "admin" ? (
                    <span style={{ color: "#9aa9bb", fontSize: "0.85rem" }}>Admin account</span>
                ) : confirming ? (
                    <>
                        <button
                            type="button"
                            style={button("#be123c", "#fff", "#be123c")}
                            disabled={busy}
                            onClick={() => { setConfirming(false); onRemove(user); }}
                        >
                            {waiting ? "Yes, reject" : "Yes, remove"}
                        </button>
                        <button type="button" style={button("#fff", "#172b4d", "#d8e2ef")} disabled={busy} onClick={() => setConfirming(false)}>
                            Keep
                        </button>
                    </>
                ) : (
                    <>
                        {waiting && (
                            <button type="button" style={button("#1d4ed8", "#fff", "#1d4ed8")} disabled={busy} onClick={() => onApprove(user)}>
                                {busy ? "Working…" : "Approve"}
                            </button>
                        )}
                        <button type="button" style={button("#fff", "#be123c", "#fecdd3")} disabled={busy} onClick={() => setConfirming(true)}>
                            {waiting ? "Reject" : "Remove"}
                        </button>
                    </>
                )}
            </div>

            {confirming && (
                <p role="alert" style={{ flexBasis: "100%", margin: 0, color: "#9f1239", background: "#fff1f2", borderRadius: 10, padding: "9px 12px", fontSize: "0.86rem" }}>
                    {waiting
                        ? `Reject ${user.name}'s sign-up? The account is deleted and they are told by email.`
                        : `Remove ${user.name}? This permanently deletes ${REMOVAL_WARNING[user.role]}. It cannot be undone.`}
                </p>
            )}
        </li>
    );
}