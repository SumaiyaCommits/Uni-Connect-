"use client";

import { useState } from "react";
import "../one_login_page/login.css";

export default function ForgotPasswordPage() {
    const [message, setMessage] = useState("");
    const [sent, setSent] = useState(false);
    const [loading, setLoading] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        if (loading) return;
        const form = new FormData(event.currentTarget);
        setLoading(true);
        setMessage("");

        try {
            const response = await fetch("/api/forgot-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: form.get("email") }),
            });
            const data = await response.json();

            if (!response.ok) {
                setMessage(data.error || "Something went wrong. Please try again.");
            } else {
                setMessage(data.message);
                setSent(true);
            }
        } catch {
            setMessage("Something went wrong. Please try again.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="login-main">
            <section className="login-card" aria-labelledby="forgot-title">
                <div className="login-eyebrow">Account help</div>

                <h1 id="forgot-title">Forgot password?</h1>

                <p className="login-subtitle">
                    Enter the email you signed up with and we will send you a link to
                    choose a new password.
                </p>

                {sent ? (
                    <>
                        <p
                            role="status"
                            style={{
                                margin: "0 0 18px",
                                padding: "12px 14px",
                                border: "1px solid #bbf7d0",
                                borderRadius: 11,
                                background: "#f0fdf4",
                                color: "#166534",
                                lineHeight: 1.55,
                            }}
                        >
                            {message}
                        </p>
                        <p style={{ margin: 0, fontSize: "0.9rem", color: "#344b66" }}>
                            No email? Check your spam folder, or{" "}
                            <button
                                type="button"
                                onClick={() => {
                                    setSent(false);
                                    setMessage("");
                                }}
                                style={{ border: 0, background: "none", padding: 0, font: "inherit", color: "#2563eb", fontWeight: 700, cursor: "pointer" }}
                            >
                                try again
                            </button>
                            .
                        </p>
                    </>
                ) : (
                    <form onSubmit={handleSubmit}>
                        <div className="login-field">
                            <label htmlFor="email">Email</label>
                            <input
                                id="email"
                                name="email"
                                type="email"
                                autoComplete="email"
                                placeholder="you@example.com"
                                required
                            />
                        </div>

                        <button className="login-submit-btn" type="submit" disabled={loading}>
                            {loading ? "Sending..." : "Send reset link"}
                        </button>

                        <p className="login-form-message" role="status" aria-live="polite">
                            {message}
                        </p>
                    </form>
                )}

                <p style={{ margin: "18px 0 0", textAlign: "center", fontSize: "0.9rem", color: "#344b66" }}>
                    <a href="/one_login_page" style={{ color: "#2563eb", fontWeight: 700 }}>
                        Back to login
                    </a>
                </p>
            </section>
        </main>
    );
}