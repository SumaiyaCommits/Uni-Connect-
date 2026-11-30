"use client";

import { useState } from "react";
import "../one_login_page/login.css";

const ROLES = [
    { value: "student", label: "Student" },
    { value: "faculty", label: "Faculty" },
    { value: "counsellor", label: "Counsellor" },
];

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const selectStyle = {
    boxSizing: "border-box",
    width: "100%",
    minHeight: 49,
    padding: "12px 14px",
    border: "1px solid #d8e2ef",
    borderRadius: 11,
    background: "#fbfdff",
    color: "#172b4d",
    font: "inherit",
};

const hintStyle = {
    margin: "6px 0 0",
    color: "#71839a",
    fontSize: "0.82rem",
};

export default function RegisterPage() {
    const [role, setRole] = useState("student");
    const [form, setForm] = useState({
        name: "",
        email: "",
        password: "",
        confirmPassword: "",
        universityId: "",
        department: "",
        cgpa: "",
        specialty: "",
        officeStart: "09:00",
        officeEnd: "17:00",
    });
    const [workDays, setWorkDays] = useState([1, 3]);
    const [showPasswords, setShowPasswords] = useState(false);
    const [message, setMessage] = useState("");
    const [loading, setLoading] = useState(false);
    // Set after faculty and counsellor sign-ups: the account exists but waits for an admin.
    const [pending, setPending] = useState("");

    function setField(name, value) {
        setForm((previous) => ({ ...previous, [name]: value }));
    }

    function toggleDay(day) {
        setWorkDays((previous) =>
            previous.includes(day)
                ? previous.filter((d) => d !== day)
                : [...previous, day]
        );
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setMessage("");

        if (form.password !== form.confirmPassword) {
            setMessage("The two passwords do not match.");
            return;
        }
        if (role === "counsellor" && workDays.length === 0) {
            setMessage("Choose at least one day you are available.");
            return;
        }

        setLoading(true);

        try {
            const response = await fetch("/api/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...form, role, workDays }),
            });
            const data = await response.json();

            if (!response.ok) {
                setMessage(data.error || "Could not create your account.");
                setLoading(false);
                return;
            }

            if (data.pending) {
                setPending(data.message || "Your account is waiting for an admin to approve it.");
                setLoading(false);
                return;
            }

            // Full page load so the top bar picks up the new login cookie.
            window.location.href = data.redirect;
        } catch {
            setMessage("Something went wrong. Please try again.");
            setLoading(false);
        }
    }

    if (pending) {
        return (
            <main className="login-main">
                <section
                    className="login-card"
                    style={{ width: "min(100%, 560px)" }}
                    aria-labelledby="pending-title"
                >
                    <div className="login-eyebrow">Almost there</div>
                    <h1 id="pending-title">Waiting for approval</h1>
                    <p className="login-subtitle" role="status">
                        {pending}
                    </p>
                    <a
                        className="login-submit-btn"
                        href="/one_login_page"
                        style={{ display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none", boxSizing: "border-box" }}
                    >
                        Back to login
                    </a>
                </section>
            </main>
        );
    }

    return (
        <main className="login-main">
            <section
                className="login-card"
                style={{ width: "min(100%, 560px)" }}
                aria-labelledby="register-title"
            >
                <div className="login-eyebrow">Create your account</div>

                <h1 id="register-title">Join UniConnect</h1>

                <p className="login-subtitle">
                    Choose your role and fill in your details to get started.
                </p>

                <form onSubmit={handleSubmit}>
                    <div className="login-field">
                        <label id="role-label">I am a</label>
                        <div
                            role="group"
                            aria-labelledby="role-label"
                            style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}
                        >
                            {ROLES.map((option) => {
                                const active = role === option.value;
                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => {
                                            setRole(option.value);
                                            setMessage("");
                                        }}
                                        style={{
                                            minHeight: 46,
                                            border: `1px solid ${active ? "#2563eb" : "#d8e2ef"}`,
                                            borderRadius: 11,
                                            background: active ? "#eff6ff" : "#fbfdff",
                                            color: active ? "#1d4ed8" : "#344b66",
                                            font: "inherit",
                                            fontWeight: 750,
                                            cursor: "pointer",
                                        }}
                                    >
                                        {option.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="login-field">
                        <label htmlFor="name">Full name</label>
                        <input
                            id="name"
                            type="text"
                            autoComplete="name"
                            placeholder="Your full name"
                            maxLength={80}
                            value={form.name}
                            onChange={(event) => setField("name", event.target.value)}
                            required
                        />
                    </div>

                    <div className="login-field">
                        <label htmlFor="email">Email</label>
                        <input
                            id="email"
                            type="email"
                            autoComplete="email"
                            placeholder="you@example.com"
                            maxLength={120}
                            value={form.email}
                            onChange={(event) => setField("email", event.target.value)}
                            required
                        />
                    </div>

                    {role === "student" && (
                        <>
                            <div className="login-field">
                                <label htmlFor="universityId">Student ID</label>
                                <input
                                    id="universityId"
                                    type="text"
                                    placeholder="e.g. 011221234"
                                    maxLength={20}
                                    value={form.universityId}
                                    onChange={(event) => setField("universityId", event.target.value)}
                                    required
                                />
                            </div>

                            <div className="login-field">
                                <label htmlFor="department">Department</label>
                                <input
                                    id="department"
                                    type="text"
                                    placeholder="e.g. CSE"
                                    maxLength={60}
                                    value={form.department}
                                    onChange={(event) => setField("department", event.target.value)}
                                    required
                                />
                            </div>

                            <div className="login-field">
                                <label htmlFor="cgpa">CGPA</label>
                                <input
                                    id="cgpa"
                                    type="number"
                                    min="0"
                                    max="4"
                                    step="0.01"
                                    placeholder="e.g. 3.40"
                                    value={form.cgpa}
                                    onChange={(event) => setField("cgpa", event.target.value)}
                                    required
                                />
                                <p style={hintStyle}>
                                    Some projects ask for a minimum CGPA. Please enter your real result.
                                </p>
                            </div>
                        </>
                    )}

                    {role === "faculty" && (
                        <div className="login-field">
                            <label htmlFor="department">Department</label>
                            <input
                                id="department"
                                type="text"
                                placeholder="e.g. Computer Science & Engineering"
                                maxLength={60}
                                value={form.department}
                                onChange={(event) => setField("department", event.target.value)}
                                required
                            />
                        </div>
                    )}

                    {role === "counsellor" && (
                        <>
                            <div className="login-field">
                                <label htmlFor="specialty">Specialty</label>
                                <input
                                    id="specialty"
                                    type="text"
                                    placeholder="e.g. Academic planning and wellbeing"
                                    maxLength={100}
                                    value={form.specialty}
                                    onChange={(event) => setField("specialty", event.target.value)}
                                    required
                                />
                            </div>

                            <div className="login-field">
                                <label id="days-label">Days you are available</label>
                                <div role="group" aria-labelledby="days-label">
                                    {DAYS.map((day, index) => (
                                        <label
                                            key={day}
                                            style={{
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: 6,
                                                margin: "0 14px 8px 0",
                                                fontWeight: 600,
                                                cursor: "pointer",
                                            }}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={workDays.includes(index)}
                                                onChange={() => toggleDay(index)}
                                                style={{ width: "auto", minHeight: 0 }}
                                            />
                                            {day}
                                        </label>
                                    ))}
                                </div>
                            </div>

                            <div
                                className="login-field"
                                style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}
                            >
                                <div>
                                    <label htmlFor="officeStart">Office starts</label>
                                    <input
                                        id="officeStart"
                                        type="time"
                                        value={form.officeStart}
                                        onChange={(event) => setField("officeStart", event.target.value)}
                                        required
                                    />
                                </div>
                                <div>
                                    <label htmlFor="officeEnd">Office ends</label>
                                    <input
                                        id="officeEnd"
                                        type="time"
                                        value={form.officeEnd}
                                        onChange={(event) => setField("officeEnd", event.target.value)}
                                        required
                                    />
                                </div>
                                <p style={{ ...hintStyle, gridColumn: "1 / -1", margin: 0 }}>
                                    Students book 30-minute sessions inside these hours.
                                </p>
                            </div>
                        </>
                    )}

                    <div className="login-field">
                        <label htmlFor="password">Password</label>
                        <input
                            id="password"
                            type={showPasswords ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder="At least 8 characters"
                            maxLength={72}
                            minLength={8}
                            value={form.password}
                            onChange={(event) => setField("password", event.target.value)}
                            required
                        />
                    </div>

                    <div className="login-field">
                        <label htmlFor="confirmPassword">Confirm password</label>
                        <input
                            id="confirmPassword"
                            type={showPasswords ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder="Type the password again"
                            maxLength={72}
                            value={form.confirmPassword}
                            onChange={(event) => setField("confirmPassword", event.target.value)}
                            required
                        />
                        <label
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                margin: "10px 0 0",
                                fontWeight: 600,
                                cursor: "pointer",
                            }}
                        >
                            <input
                                type="checkbox"
                                checked={showPasswords}
                                onChange={(event) => setShowPasswords(event.target.checked)}
                                style={{ width: "auto", minHeight: 0 }}
                            />
                            Show passwords
                        </label>
                    </div>

                    {role !== "student" && (
                        <p style={hintStyle}>
                            {role === "faculty" ? "Faculty" : "Counsellor"} accounts are checked by an admin.
                            You will be able to log in once yours is approved.
                        </p>
                    )}

                    <button className="login-submit-btn" type="submit" disabled={loading}>
                        {loading ? "Creating account..." : "Create account"}
                    </button>

                    <p className="login-form-message" role="status" aria-live="polite" style={{ color: "#be123c" }}>
                        {message}
                    </p>

                    <p style={{ margin: "10px 0 0", textAlign: "center", fontSize: "0.9rem", color: "#344b66" }}>
                        Already have an account?{" "}
                        <a href="/one_login_page" style={{ color: "#2563eb", fontWeight: 700 }}>
                            Log in
                        </a>
                    </p>
                </form>
            </section>
        </main>
    );
}