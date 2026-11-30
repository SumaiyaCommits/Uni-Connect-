"use client";

import { useEffect, useState } from "react";
import "./login.css";

export default function OneLoginPage() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [justReset, setJustReset] = useState(false);

  // After a password reset the person is sent here with ?reset=1.
  useEffect(() => {
    setJustReset(new URLSearchParams(window.location.search).get("reset") === "1");
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Login failed. Please try again.");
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

  return (
    <>
      <main className="login-main">
        <section className="login-card" aria-labelledby="login-title">
          <div className="login-eyebrow">Welcome back</div>

          <h1 id="login-title">Login to UniConnect</h1>

          <p className="login-subtitle">
            Enter your details to continue to your university community.
          </p>

          {justReset && (
            <p
              role="status"
              style={{
                margin: "0 0 18px",
                padding: "12px 14px",
                border: "1px solid #bbf7d0",
                borderRadius: 11,
                background: "#f0fdf4",
                color: "#166534",
              }}
            >
              Your password was updated. Please log in.
            </p>
          )}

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

            <div className="login-field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                required
              />
            </div>

            <p style={{ margin: "-6px 0 18px", textAlign: "right", fontSize: "0.88rem" }}>
              <a href="/one_forgot_password" style={{ color: "#2563eb", fontWeight: 700 }}>
                Forgot password?
              </a>
            </p>

            <button className="login-submit-btn" type="submit" disabled={loading}>
              {loading ? "Logging in..." : "Login"}
            </button>

            <p className="login-form-message" role="status" aria-live="polite">
              {message}
            </p>

            <p style={{ margin: "10px 0 0", textAlign: "center", fontSize: "0.9rem", color: "#344b66" }}>
              New to UniConnect?{" "}
              <a href="/one_register_page" style={{ color: "#2563eb", fontWeight: 700 }}>
                Create an account
              </a>
            </p>
          </form>
        </section>
      </main>
    </>
  );
}