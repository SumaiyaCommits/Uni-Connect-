"use client";

import { useEffect, useState } from "react";
import "./apply-modal.css";

// onSubmit({ reason, skills }) should return an error message (text) when the
// application was refused, or nothing when it was accepted.
export default function ApplyModal({ opportunity, defaultSkills = "", onClose, onSubmit }) {
  const [reason, setReason] = useState("");
  const [skills, setSkills] = useState(defaultSkills);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Close with the Escape key.
  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    if (reason.trim().length < 20) {
      setError("Please write at least 20 characters about why you are interested.");
      return;
    }

    setSubmitting(true);
    setError("");
    const message = await onSubmit({
      reason: reason.trim(),
      skills: skills.trim(),
    });

    // On success the dashboard closes this window; on failure show why.
    if (message) {
      setError(message);
      setSubmitting(false);
    }
  }

  const required = opportunity.requiredSkills || [];

  return (
    <div className="student-modal-backdrop" onClick={onClose}>
      <section
        className="student-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="apply-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="student-modal-top">
          <span className="student-tag">{opportunity.tag}</span>
          <button
            className="student-modal-close"
            type="button"
            onClick={onClose}
            aria-label="Close application form"
          >
            ×
          </button>
        </div>

        <h2 id="apply-modal-title">Apply: {opportunity.title}</h2>

        <p className="student-faculty">
          Faculty: <strong>{opportunity.facultyName}</strong>
        </p>
        <p className="student-description">
          Minimum CGPA: <strong>{Number(opportunity.minCgpa).toFixed(2)}</strong>
          {required.length > 0 && (
            <>
              {" "}
              · Required skills: <strong>{required.join(", ")}</strong>
            </>
          )}
        </p>

        <form className="apply-form" onSubmit={handleSubmit} noValidate>
          <label className="apply-label" htmlFor="apply-reason">
            Why are you interested?
          </label>
          <textarea
            id="apply-reason"
            className="apply-input"
            rows={4}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError("");
            }}
            placeholder="Tell the faculty member why you are a good fit..."
          />

          <label className="apply-label" htmlFor="apply-skills">
            Your relevant skills <span className="apply-optional">(separate with commas)</span>
          </label>
          <input
            id="apply-skills"
            className="apply-input"
            type="text"
            value={skills}
            onChange={(e) => setSkills(e.target.value)}
            placeholder="e.g. Python, React, data analysis"
          />

          {error && (
            <p className="apply-error" role="alert">
              {error}
            </p>
          )}

          <div className="apply-actions">
            <button
              className="student-details-button"
              type="button"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              className="student-apply-button"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Submitting..." : "Submit application"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}