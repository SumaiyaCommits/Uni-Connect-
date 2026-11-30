"use client";

import { useEffect, useState } from "react";
import "../one_login_page/login.css";

export default function ResetPasswordPage() {
    const [token, setToken] = useState("");
    const [checking, setChecking] = useState(true);
    const [valid, setValid] = useState(false);
    const [message, setMessage] = useState("");
    const [loading, setLoading] = useState(false);
    const [done, setDone] = useState(false);

    // Read the token from the link, then ask the server whether it still works.
    useEffect(() => {
        const value = new URLSearchParams(window.location.search).get("token") || "";
        setToken(value);

        async function check() {
            try {
                const response = await fetch(`/api/reset-password?token=${encodeURIComponent(value)}`, {
                    cache: "no-store",
                });
                const data = await response.json();
                setValid(Boolean(data.valid));
            } catch {
                setValid(false);
            } finally {
                setChecking(false);
            }
        }
        check();
    }, []);

    async function handleSubmit(event) {
        event.preventDefault();
        if (loading) return;
        const form = new FormData(event.currentTarget);
        setLoading(true);
        setMessage("");

        try {
            const response = await fetch("/api/reset-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    token,
                    password: form.get("password"),
                    confirm: form.get("confirm"),
                }),
            });
            const data = await response.json();

            if (!response.ok) {
                setMessage(data.error || "Something went wrong. Please try again.");
                // A used or expired link cannot be fixed by retyping the password.
                if (response.status === 400 && /link/i.test(data.error || "")) setValid(false);
            } else {
                setDone(true);
            }
        } catch {
            setMessage("Something went wrong. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    const box = (text, color) => (
        <p
            role="status"
            style={{
                margin: "0 0 18px",
                padding: "12px 14px",
                border: `1px solid ${color.border}`,
                borderRadius: 11,
                background: color.bg,
                color: color.text,
                lineHeight: 1.55,
            }}
        >
            {text}
        </p>
    );

    return (
        <main className="login-main">
            <section className="login-card" aria-labelledby="reset-title">
                <div className="login-eyebrow">Account help</div>

                <h1 id="reset-title">Choose a new password</h1>

                {checking ? (
                    <p className="login-subtitle">Checking your link...</p>
                ) : done ? (
                    <>
                        {box("Your password was updated. You can log in with it now.", {
                            border: "#bbf7d0",
                            bg: "#f0fdf4",
                            text: "#166534",
                        })}
                        <a
                            className="login-submit-btn"
                            href="/one_login_page?reset=1"
                            style={{ display: "block", textAlign: "center", textDecoration: "none", lineHeight: "49px", boxSizing: "border-box" }}
                        >
                            Go to login
                        </a>
                    </>
                ) : !valid ? (
                    <>
                        {box("This reset link is invalid or has expired. Please request a new one.", {
                            border: "#fecdd3",
                            bg: "#fff1f2",
                            text: "#9f1239",
                        })}
                        <a
                            className="login-submit-btn"
                            href="/one_forgot_password"
                            style={{ display: "block", textAlign: "center", textDecoration: "none", lineHeight: "49px", boxSizing: "border-box" }}
                        >
                            Request a new link
                        </a>
                    </>
                ) : (
                    <>
                        <p className="login-subtitle">
                            Use at least 8 characters. After saving, log in with the new password.
                        </p>
                        <form onSubmit={handleSubmit}>
                            <div className="login-field">
                                <label htmlFor="password">New password</label>
                                <input
                                    id="password"
                                    name="password"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={8}
                                    maxLength={72}
                                    required
                                />
                            </div>

                            <div className="login-field">
                                <label htmlFor="confirm">Confirm new password</label>
                                <input
                                    id="confirm"
                                    name="confirm"
                                    type="password"
                                    autoComplete="new-password"
                                    minLength={8}
                                    maxLength={72}
                                    required
                                />
                            </div>

                            <button className="login-submit-btn" type="submit" disabled={loading}>
                                {loading ? "Saving..." : "Save new password"}
                            </button>

                            <p className="login-form-message" role="status" aria-live="polite" style={{ color: "#be123c" }}>
                                {message}
                            </p>
                        </form>
                    </>
                )}
            </section>
        </main>
    );
}