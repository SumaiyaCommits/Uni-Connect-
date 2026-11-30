"use client";

import { useEffect, useState } from "react";

const PORTALS = {
    student: { home: "/two_student_portal", profile: "/two_student_portal/two_a_profile", title: "Student portal" },
    faculty: { home: "/three_faculty_portal", profile: "/three_faculty_portal/three_a_profile", title: "Faculty portal" },
    counsellor: { home: "/four_counsellor_portal", profile: "/four_counsellor_portal/four_a_profile", title: "Counsellor portal" },
    admin: { home: "/five_admin_portal", profile: "/five_admin_portal", title: "Admin portal", backLabel: "← Back to dashboard" },
};

// What is removed together with the account, shown before the person confirms.
const DELETE_WARNING = {
    student:
        "your applications, your counselling bookings, the course materials you uploaded, your profile picture and your CV",
    faculty:
        "your projects, every application students sent to them, and your profile picture",
    counsellor:
        "your counselling bookings (students will lose their sessions with you) and your profile picture",
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const pageStyle = {
    maxWidth: 760,
    margin: "0 auto",
    padding: "42px 24px 70px",
    color: "#172b4d",
    fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
};

const cardStyle = {
    background: "#fff",
    border: "1px solid #e2ebf7",
    borderRadius: 18,
    padding: 24,
    marginBottom: 22,
    boxShadow: "0 8px 28px #1d4e8c0b",
};

const headingStyle = { margin: "0 0 4px", fontSize: "1.1rem" };
const subStyle = { margin: "0 0 16px", color: "#71839a", fontSize: "0.9rem" };
const labelStyle = { display: "block", margin: "0 0 6px", fontSize: "0.85rem", fontWeight: 650 };
const hintStyle = { margin: "6px 0 0", color: "#71839a", fontSize: "0.82rem" };

const inputStyle = {
    boxSizing: "border-box",
    width: "100%",
    height: 40,
    padding: "0 10px",
    border: "1px solid #d8e2ef",
    borderRadius: 10,
    background: "#fbfdff",
    color: "#172b4d",
    font: "inherit",
};

const primaryButton = {
    border: 0,
    borderRadius: 10,
    padding: "10px 16px",
    background: "#2563eb",
    color: "#fff",
    font: "inherit",
    fontSize: "0.88rem",
    fontWeight: 700,
    cursor: "pointer",
};

const plainButton = {
    ...primaryButton,
    background: "#eff6ff",
    color: "#1d4ed8",
    border: "1px solid #dbeafe",
};

const dangerButton = { ...primaryButton, background: "#be123c" };

const checkboxRow = { display: "inline-flex", alignItems: "center", gap: 6, marginRight: 14, fontSize: "0.9rem" };
const checkboxInput = { width: 16, height: 16, minHeight: 0, margin: 0 };

function Field({ label, hint, children }) {
    return (
        <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>
                {label}
                <div style={{ marginTop: 6, fontWeight: 400 }}>{children}</div>
            </label>
            {hint && <p style={hintStyle}>{hint}</p>}
        </div>
    );
}

function Message({ message }) {
    if (!message) return null;
    return (
        <p
            role={message.ok ? "status" : "alert"}
            style={{
                margin: "12px 0 0",
                padding: "10px 12px",
                borderRadius: 10,
                fontSize: "0.88rem",
                fontWeight: 650,
                color: message.ok ? "#15803d" : "#be123c",
                background: message.ok ? "#f0fdf4" : "#fff1f2",
            }}
        >
            {message.text}
        </p>
    );
}

// Calls the account API. A 401 means the login has expired, so go to the login page.
async function callApi(url, method, body) {
    try {
        const response = await fetch(url, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) {
            window.location.href = "/one_login_page";
        }
        return { ok: response.ok, data };
    } catch {
        return { ok: false, data: { error: "Could not reach the server. Please try again." } };
    }
}

export default function AccountSettings({ role }) {
    const portal = PORTALS[role];

    const [account, setAccount] = useState(null);
    const [loadError, setLoadError] = useState("");

    const [form, setForm] = useState({
        name: "",
        universityId: "",
        department: "",
        cgpa: "",
        specialty: "",
        officeStart: "09:00",
        officeEnd: "17:00",
    });
    const [workDays, setWorkDays] = useState([]);

    const [emailForm, setEmailForm] = useState({ email: "", password: "" });
    const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
    const [showPasswords, setShowPasswords] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deletePassword, setDeletePassword] = useState("");

    const [busy, setBusy] = useState("");
    const [messages, setMessages] = useState({});

    function setMessage(section, ok, text) {
        setMessages((previous) => ({ ...previous, [section]: text ? { ok, text } : null }));
    }

    // Copies the saved account into the details form.
    function fillForm(saved) {
        setAccount(saved);
        setForm({
            name: saved.name,
            universityId: saved.universityId,
            department: saved.department,
            cgpa: saved.cgpa,
            specialty: saved.specialty,
            officeStart: saved.officeStart || "09:00",
            officeEnd: saved.officeEnd || "17:00",
        });
        setWorkDays(saved.workDays);
    }

    useEffect(() => {
        let cancelled = false;

        async function load() {
            try {
                const response = await fetch("/api/account");
                const data = await response.json();
                if (response.status === 401) {
                    window.location.href = "/one_login_page";
                    return;
                }
                if (!response.ok) throw new Error(data.error || "Could not load your account.");
                if (!cancelled) fillForm(data.account);
            } catch (error) {
                if (!cancelled) setLoadError(error.message || "Could not load your account.");
            }
        }

        load();
        return () => {
            cancelled = true;
        };
    }, []);

    function setField(name, value) {
        setForm((previous) => ({ ...previous, [name]: value }));
    }

    function toggleDay(day) {
        setWorkDays((previous) =>
            previous.includes(day) ? previous.filter((d) => d !== day) : [...previous, day]
        );
    }

    async function saveDetails(event) {
        event.preventDefault();
        setBusy("details");
        setMessage("details", true, "");

        const { ok, data } = await callApi("/api/account", "PATCH", { ...form, workDays });
        if (ok) {
            fillForm(data.account);
            setMessage("details", true, "Your details are saved.");
        } else {
            setMessage("details", false, data.error || "Could not save your details.");
        }
        setBusy("");
    }

    async function changeEmail(event) {
        event.preventDefault();
        setBusy("email");
        setMessage("email", true, "");

        const { ok, data } = await callApi("/api/account/email", "POST", emailForm);
        if (ok) {
            setAccount((previous) => ({ ...previous, email: data.email }));
            setEmailForm({ email: "", password: "" });
            setMessage("email", true, "Your email is changed. Use the new address the next time you log in.");
        } else {
            setMessage("email", false, data.error || "Could not change your email.");
        }
        setBusy("");
    }

    async function changePassword(event) {
        event.preventDefault();
        setMessage("password", true, "");

        if (passwordForm.newPassword !== passwordForm.confirmPassword) {
            setMessage("password", false, "The two new passwords do not match.");
            return;
        }

        setBusy("password");
        const { ok, data } = await callApi("/api/account/password", "POST", passwordForm);
        if (ok) {
            setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
            setMessage("password", true, "Your password is changed.");
        } else {
            setMessage("password", false, data.error || "Could not change your password.");
        }
        setBusy("");
    }

    async function deleteAccount(event) {
        event.preventDefault();
        setBusy("delete");
        setMessage("delete", true, "");

        const { ok, data } = await callApi("/api/account", "DELETE", { password: deletePassword });
        if (ok) {
            window.location.href = "/one_login_page";
            return;
        }
        setMessage("delete", false, data.error || "Could not delete your account.");
        setBusy("");
    }

    const ready = Boolean(account);
    const passwordType = showPasswords ? "text" : "password";

    return (
        <main style={pageStyle}>
            <a href={portal.profile} style={{ color: "#1d4ed8", fontSize: "0.9rem", fontWeight: 650, textDecoration: "none" }}>
                {portal.backLabel || "← Back to profile"}
            </a>
            <p style={{ margin: "18px 0 4px", color: "#1d4ed8", fontSize: "0.85rem", fontWeight: 700 }}>
                {portal.title}
            </p>
            <h1 style={{ margin: "0 0 6px", fontSize: "1.9rem" }}>Account settings</h1>
            <p style={{ margin: "0 0 26px", color: "#71839a" }}>
                {role === "admin"
                    ? "Update your name, or change your email or password."
                    : "Update your details, change your email or password, or delete your account."}
            </p>
            {loadError && <Message message={{ ok: false, text: loadError }} />}

            {/* ---------- Details ---------- */}
            <form style={cardStyle} onSubmit={saveDetails}>
                <h2 style={headingStyle}>Your details</h2>
                <p style={subStyle}>These are shown on your profile and to the people you work with.</p>

                <Field label="Full name">
                    <input style={inputStyle} value={form.name} disabled={!ready} maxLength={80}
                        onChange={(e) => setField("name", e.target.value)} />
                </Field>

                {role === "student" && (
                    <>
                        <Field label="Student ID">
                            <input style={inputStyle} value={form.universityId} disabled={!ready} maxLength={20}
                                onChange={(e) => setField("universityId", e.target.value)} />
                        </Field>
                        <Field label="Department">
                            <input style={inputStyle} value={form.department} disabled={!ready} maxLength={60}
                                onChange={(e) => setField("department", e.target.value)} />
                        </Field>
                        <Field label="CGPA" hint="Projects can set a minimum CGPA, so keep this up to date.">
                            <input style={inputStyle} value={form.cgpa} disabled={!ready} inputMode="decimal" placeholder="3.40"
                                onChange={(e) => setField("cgpa", e.target.value)} />
                        </Field>
                    </>
                )}

                {role === "faculty" && (
                    <Field label="Department">
                        <input style={inputStyle} value={form.department} disabled={!ready} maxLength={60}
                            onChange={(e) => setField("department", e.target.value)} />
                    </Field>
                )}

                {role === "counsellor" && (
                    <>
                        <Field label="Specialty">
                            <input style={inputStyle} value={form.specialty} disabled={!ready} maxLength={100}
                                onChange={(e) => setField("specialty", e.target.value)} />
                        </Field>
                        <div style={{ marginBottom: 14 }}>
                            <span style={labelStyle}>Days you are available</span>
                            {DAYS.map((label, day) => (
                                <label key={label} style={checkboxRow}>
                                    <input type="checkbox" style={checkboxInput} checked={workDays.includes(day)}
                                        disabled={!ready} onChange={() => toggleDay(day)} />
                                    {label}
                                </label>
                            ))}
                        </div>
                        <div style={{ display: "flex", gap: 14, marginBottom: 6 }}>
                            <div style={{ flex: 1 }}>
                                <Field label="Office starts">
                                    <input type="time" style={inputStyle} value={form.officeStart} disabled={!ready}
                                        onChange={(e) => setField("officeStart", e.target.value)} />
                                </Field>
                            </div>
                            <div style={{ flex: 1 }}>
                                <Field label="Office ends">
                                    <input type="time" style={inputStyle} value={form.officeEnd} disabled={!ready}
                                        onChange={(e) => setField("officeEnd", e.target.value)} />
                                </Field>
                            </div>
                        </div>
                        <p style={{ ...hintStyle, margin: "0 0 14px" }}>
                            Students book 30-minute slots inside these hours. Sessions that are already booked are not moved.
                        </p>
                    </>
                )}

                <button type="submit" style={{ ...primaryButton, opacity: busy === "details" || !ready ? 0.6 : 1 }}
                    disabled={busy === "details" || !ready}>
                    {busy === "details" ? "Saving…" : "Save details"}
                </button>
                <Message message={messages.details} />
            </form>

            {/* ---------- Email ---------- */}
            <form style={cardStyle} onSubmit={changeEmail}>
                <h2 style={headingStyle}>Email</h2>
                <p style={subStyle}>
                    You log in with <strong>{account ? account.email : "…"}</strong>.
                </p>
                <Field label="New email address" hint="We do not send a confirmation email, so check the address carefully.">
                    <input style={inputStyle} type="email" autoComplete="email" value={emailForm.email} disabled={!ready}
                        onChange={(e) => setEmailForm({ ...emailForm, email: e.target.value })} />
                </Field>
                <Field label="Your password">
                    <input style={inputStyle} type="password" autoComplete="current-password" value={emailForm.password} disabled={!ready}
                        onChange={(e) => setEmailForm({ ...emailForm, password: e.target.value })} />
                </Field>
                <button type="submit" style={{ ...plainButton, opacity: busy === "email" || !ready ? 0.6 : 1 }}
                    disabled={busy === "email" || !ready}>
                    {busy === "email" ? "Changing…" : "Change email"}
                </button>
                <Message message={messages.email} />
            </form>

            {/* ---------- Password ---------- */}
            <form style={cardStyle} onSubmit={changePassword}>
                <h2 style={headingStyle}>Password</h2>
                <p style={subStyle}>Use at least 8 characters.</p>
                <Field label="Current password">
                    <input style={inputStyle} type={passwordType} autoComplete="current-password" value={passwordForm.currentPassword} disabled={!ready}
                        onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })} />
                </Field>
                <Field label="New password">
                    <input style={inputStyle} type={passwordType} autoComplete="new-password" value={passwordForm.newPassword} disabled={!ready}
                        onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} />
                </Field>
                <Field label="Confirm new password">
                    <input style={inputStyle} type={passwordType} autoComplete="new-password" value={passwordForm.confirmPassword} disabled={!ready}
                        onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} />
                </Field>
                <label style={{ ...checkboxRow, marginBottom: 14 }}>
                    <input type="checkbox" style={checkboxInput} checked={showPasswords}
                        onChange={(e) => setShowPasswords(e.target.checked)} />
                    Show passwords
                </label>
                <div>
                    <button type="submit" style={{ ...plainButton, opacity: busy === "password" || !ready ? 0.6 : 1 }}
                        disabled={busy === "password" || !ready}>
                        {busy === "password" ? "Changing…" : "Change password"}
                    </button>
                </div>
                <Message message={messages.password} />
            </form>

            {/* ---------- Delete (admin accounts cannot be deleted here) ---------- */}
            {role !== "admin" && (
                <form
                    style={{ ...cardStyle, borderColor: "#fecdd3" }}
                    onSubmit={deleteAccount}
                >
                    <h2 style={{ ...headingStyle, color: "#be123c" }}>Delete account</h2>
                    <p style={subStyle}>
                        This permanently removes your account together with {DELETE_WARNING[role]}. It cannot be undone.
                    </p>

                    {!deleting ? (
                        <button type="button" style={dangerButton} disabled={!ready} onClick={() => setDeleting(true)}>
                            Delete my account…
                        </button>
                    ) : (
                        <>
                            <Field label="Type your password to confirm">
                                <input style={inputStyle} type="password" autoComplete="current-password" autoFocus value={deletePassword}
                                    onChange={(e) => setDeletePassword(e.target.value)} />
                            </Field>
                            <button type="submit" style={{ ...dangerButton, opacity: busy === "delete" ? 0.6 : 1 }} disabled={busy === "delete"}>
                                {busy === "delete" ? "Deleting…" : "Permanently delete my account"}
                            </button>{" "}
                            <button type="button" style={plainButton} disabled={busy === "delete"}
                                onClick={() => { setDeleting(false); setDeletePassword(""); setMessage("delete", true, ""); }}>
                                Cancel
                            </button>
                        </>
                    )}
                    <Message message={messages.delete} />
                </form>
            )}
        </main>
    );
}