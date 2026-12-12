"use client";

import { useCallback, useEffect, useState } from "react";
import "./student-counselling.css";
import "./my-sessions.css";
import { canCancel, hasStarted, MAX_FEEDBACK_LENGTH } from "../../../lib/counselling";
import StarRating, { RatingSummary } from "../../components/StarRating";

function formatDate(value) {
  return new Date(value + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatShortDate(value) {
  return new Date(value + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatTime(value) {
  const [h, m] = value.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

function statusClass(status) {
  if (status === "Approved") return "counselling-status-approved";
  if (status === "On hold") return "counselling-status-hold";
  if (status === "Rejected") return "counselling-status-rejected";
  if (status === "Cancelled") return ""; // grey, set inline where it is shown
  return "counselling-status-pending";
}

export default function StudentCounselling() {
  const [dates, setDates] = useState([]);
  const [date, setDate] = useState("");
  const [counsellors, setCounsellors] = useState([]);
  const [mySessions, setMySessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [pending, setPending] = useState(null); // { counsellor, slot }
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [confirmCancelId, setConfirmCancelId] = useState(null); // row asking "are you sure?"
  const [cancellingId, setCancellingId] = useState(null);
  const [feedbackFor, setFeedbackFor] = useState(null); // session whose rating form is open
  const [draftRating, setDraftRating] = useState(0);
  const [draftComment, setDraftComment] = useState("");
  const [savingFeedback, setSavingFeedback] = useState(false);

  const loadAvailability = useCallback(async (wantedDate) => {
    setLoadError("");
    try {
      const query = wantedDate ? `?date=${encodeURIComponent(wantedDate)}` : "";
      const response = await fetch(`/api/counselling/availability${query}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load times.");
      setDates(data.dates);
      setDate(data.date || "");
      setCounsellors(data.counsellors);
    } catch (error) {
      setLoadError(error.message || "Could not load times.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMySessions = useCallback(async () => {
    try {
      const response = await fetch("/api/appointments");
      const data = await response.json();
      if (response.ok) setMySessions(data.appointments);
    } catch {
      // the list is a convenience; ignore errors here
    }
  }, []);

  useEffect(() => {
    loadAvailability();
    loadMySessions();
  }, [loadAvailability, loadMySessions]);

  function changeDate(value) {
    setDate(value);
    loadAvailability(value);
  }

  async function confirmBooking() {
    if (!pending || submitting) return;
    setSubmitting(true);

    try {
      const response = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          counsellorId: pending.counsellor.id,
          date,
          start: pending.slot.start,
        }),
      });
      const data = await response.json();

      if (response.ok) {
        setNotice(
          `Request sent to ${pending.counsellor.name} for ${formatTime(pending.slot.start)} on ${formatDate(date)}. It is waiting for approval.`
        );
      } else {
        setNotice(data.error || "Could not book that slot.");
      }
    } catch {
      setNotice("Something went wrong. Please try again.");
    } finally {
      setPending(null);
      setSubmitting(false);
      // Refresh so the slot shows its real, current state.
      loadAvailability(date);
      loadMySessions();
    }
  }

  // Cancels one of the student's bookings. The slot becomes bookable again.
  async function cancelSession(item) {
    if (cancellingId) return;
    setCancellingId(item.id);

    try {
      const response = await fetch(`/api/appointments/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Cancelled" }),
      });
      const data = await response.json().catch(() => ({}));

      setNotice(
        response.ok
          ? `Your session with ${item.counsellorName} on ${formatShortDate(item.date)} at ${formatTime(item.start)} was cancelled. The slot is open again.`
          : data.error || "Could not cancel that session."
      );
    } catch {
      setNotice("Something went wrong. Please try again.");
    } finally {
      setCancellingId(null);
      setConfirmCancelId(null);
      loadMySessions();
      loadAvailability(date);
    }
  }

  function openFeedback(item) {
    setFeedbackFor(item.id);
    setDraftRating(item.rating || 0);
    setDraftComment(item.feedback || "");
  }

  // Sends (or updates) the student's rating of an approved session.
  async function saveFeedback(item) {
    if (savingFeedback || !draftRating) return;
    setSavingFeedback(true);

    try {
      const response = await fetch(`/api/appointments/${item.id}/feedback`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: draftRating, comment: draftComment }),
      });
      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        setNotice(`Thank you! Your feedback was sent to ${item.counsellorName}.`);
        setFeedbackFor(null);
        loadMySessions();
        loadAvailability(date);
      } else {
        setNotice(data.error || "Could not save your feedback.");
      }
    } catch {
      setNotice("Something went wrong. Please try again.");
    } finally {
      setSavingFeedback(false);
    }
  }

  return (
    <main className="counselling-page">
      <section className="counselling-intro">
        <span className="counselling-eyebrow">Student portal</span>
        <h1>Student Counselling</h1>
        <p>
          Choose a date to see counsellor availability and request a time that
          works for you. A counsellor will approve or decline your request.
        </p>
      </section>

      <section className="counselling-panel">
        <div className="counselling-panel-heading">
          <div className="counselling-icon">▦</div>
          <div>
            <h2>Choose a counselling date</h2>
            <p>Select a date to view the available counsellors and session times.</p>
          </div>
        </div>

        <div className="counselling-date-field">
          <label htmlFor="counselling-date">Counselling date</label>
          <select
            id="counselling-date"
            value={date}
            onChange={(event) => changeDate(event.target.value)}
            disabled={loading || dates.length === 0}
          >
            {dates.map((item) => (
              <option key={item} value={item}>
                {formatDate(item)}
              </option>
            ))}
          </select>
        </div>
      </section>

      {loading && (
        <section className="counselling-panel">
          <p>Loading available times...</p>
        </section>
      )}

      {loadError && (
        <section className="counselling-panel">
          <p role="alert">{loadError}</p>
        </section>
      )}

      {!loading && !loadError && counsellors.length === 0 && (
        <section className="counselling-panel">
          <p>No counsellors are available in the next two weeks.</p>
        </section>
      )}

      {counsellors.map((counsellor) => {
        const availableCount = counsellor.slots.filter((s) => s.available).length;

        return (
          <section className="counselling-panel" key={counsellor.id}>
            <div className="counsellor-head">
              <div className="counselling-avatar">{counsellor.initials}</div>
              <div className="counsellor-info">
                <h2>{counsellor.name}</h2>
                <p>Student Counsellor · {counsellor.specialty}</p>
                <div style={{ marginTop: 4 }}>
                  <RatingSummary
                    average={counsellor.rating?.average}
                    count={counsellor.rating?.count}
                  />
                </div>
              </div>
              <span className="counselling-availability">
                {availableCount} slots available
              </span>
            </div>

            <div className="counselling-slots-heading">
              <h3>Session time slots</h3>
              <span>{formatDate(date)}</span>
            </div>

            <div className="counselling-slot-list">
              {counsellor.slots.map((slot) => (
                <div
                  className="counselling-slot-row"
                  key={`${counsellor.id}|${slot.start}`}
                >
                  <div className="counselling-slot-time">
                    <div className="counselling-time-icon">◷</div>
                    <div>
                      <strong>
                        {formatTime(slot.start)} – {formatTime(slot.end)}
                      </strong>
                      <span>30-minute counselling session</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!slot.available}
                    className={
                      slot.available
                        ? "counselling-book-btn"
                        : "counselling-unavailable-btn"
                    }
                    onClick={() => setPending({ counsellor, slot })}
                  >
                    {slot.available
                      ? "Book Now"
                      : slot.mine
                        ? "Your booking"
                        : "Slot not available"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        );
      })}

      <section className="counselling-panel">
        <div className="counselling-slots-heading">
          <h3>My counselling requests</h3>
          <span>{mySessions.length} total</span>
        </div>

        {mySessions.length === 0 ? (
          <p className="counselling-hint">You have not booked any sessions yet.</p>
        ) : (
          <div className="counselling-session-list">
            {mySessions.map((item) => (
              <div
                className="counselling-session-row"
                key={item.id}
                style={{ flexWrap: "wrap" }}
              >
                <div>
                  <strong>{item.counsellorName}</strong>
                  <span>
                    {formatShortDate(item.date)} · {formatTime(item.start)} –{" "}
                    {formatTime(item.end)}
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    flexWrap: "wrap",
                    gap: 10,
                  }}
                >
                  {canCancel(item.status) && !hasStarted(item.date, item.start) && (
                    confirmCancelId === item.id ? (
                      <>
                        <span>Cancel this session?</span>
                        <button
                          type="button"
                          disabled={cancellingId === item.id}
                          onClick={() => cancelSession(item)}
                          style={{
                            border: 0,
                            borderRadius: 8,
                            padding: "6px 12px",
                            background: "#be123c",
                            color: "#fff",
                            font: "inherit",
                            fontSize: "0.82rem",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          {cancellingId === item.id ? "Cancelling..." : "Yes, cancel"}
                        </button>
                        <button
                          type="button"
                          disabled={cancellingId === item.id}
                          onClick={() => setConfirmCancelId(null)}
                          style={{
                            border: "1px solid #d8e2ef",
                            borderRadius: 8,
                            padding: "6px 12px",
                            background: "#fff",
                            color: "#172b4d",
                            font: "inherit",
                            fontSize: "0.82rem",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          Keep it
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(item.id)}
                        style={{
                          border: "1px solid #fecdd3",
                          borderRadius: 8,
                          padding: "6px 12px",
                          background: "#fff",
                          color: "#be123c",
                          font: "inherit",
                          fontSize: "0.82rem",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        Cancel session
                      </button>
                    )
                  )}
                  <span
                    className={`counselling-status ${statusClass(item.status)}`}
                    style={
                      item.status === "Cancelled"
                        ? { background: "#eef2f7", color: "#5b6b7f" }
                        : undefined
                    }
                  >
                    {item.status}
                  </span>
                </div>

                {item.status === "Approved" && (
                  <div
                    style={{
                      flexBasis: "100%",
                      display: "grid",
                      gap: 12,
                      paddingTop: 12,
                      borderTop: "1px solid #edf2f8",
                    }}
                  >
                    {item.note && (
                      <div
                        style={{
                          padding: "10px 12px",
                          border: "1px solid #cfe2ff",
                          borderRadius: 10,
                          background: "#f0f7ff",
                        }}
                      >
                        <div
                          style={{ fontSize: 12, fontWeight: 700, color: "#1d4ed8", marginBottom: 4 }}
                        >
                          Note from {item.counsellorName}
                        </div>
                        <div
                          style={{
                            fontSize: 14,
                            color: "#172b4d",
                            whiteSpace: "pre-wrap",
                            overflowWrap: "anywhere",
                          }}
                        >
                          {item.note}
                        </div>
                      </div>
                    )}

                    {feedbackFor === item.id ? (
                      <div style={{ display: "grid", gap: 8 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "#172b4d" }}>
                          How was your session?
                        </div>
                        <StarRating value={draftRating} onChange={setDraftRating} />
                        <textarea
                          value={draftComment}
                          onChange={(event) => setDraftComment(event.target.value)}
                          maxLength={MAX_FEEDBACK_LENGTH}
                          rows={3}
                          placeholder="Optional: tell your counsellor what was helpful..."
                          aria-label="Feedback comment"
                          style={{
                            width: "100%",
                            boxSizing: "border-box",
                            padding: "8px 10px",
                            border: "1px solid #d8e2ef",
                            borderRadius: 10,
                            font: "inherit",
                            fontSize: 14,
                            resize: "vertical",
                          }}
                        />
                        <div style={{ fontSize: 12, color: "#71839a" }}>
                          Your counsellor will see your rating and comment, along with your name.
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            onClick={() => saveFeedback(item)}
                            disabled={!draftRating || savingFeedback}
                            style={{
                              border: 0,
                              borderRadius: 8,
                              padding: "7px 14px",
                              background: !draftRating || savingFeedback ? "#9db8e8" : "#2563eb",
                              color: "#fff",
                              font: "inherit",
                              fontSize: "0.85rem",
                              fontWeight: 700,
                              cursor: !draftRating || savingFeedback ? "not-allowed" : "pointer",
                            }}
                          >
                            {savingFeedback ? "Sending..." : "Send feedback"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setFeedbackFor(null)}
                            disabled={savingFeedback}
                            style={{
                              border: "1px solid #d8e2ef",
                              borderRadius: 8,
                              padding: "7px 14px",
                              background: "#fff",
                              color: "#172b4d",
                              font: "inherit",
                              fontSize: "0.85rem",
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : item.rating ? (
                      <div style={{ display: "grid", gap: 4 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: "#172b4d" }}>
                            Your feedback
                          </span>
                          <StarRating value={item.rating} size={18} />
                          {hasStarted(item.date, item.start) && (
                            <button
                              type="button"
                              onClick={() => openFeedback(item)}
                              style={{
                                border: 0,
                                background: "transparent",
                                color: "#2563eb",
                                font: "inherit",
                                fontSize: "0.85rem",
                                fontWeight: 700,
                                cursor: "pointer",
                                padding: 0,
                              }}
                            >
                              Edit
                            </button>
                          )}
                        </div>
                        {item.feedback && (
                          <div
                            style={{
                              fontSize: 14,
                              color: "#42556d",
                              whiteSpace: "pre-wrap",
                              overflowWrap: "anywhere",
                            }}
                          >
                            {item.feedback}
                          </div>
                        )}
                      </div>
                    ) : !hasStarted(item.date, item.start) ? (
                      <div style={{ fontSize: 13, color: "#71839a" }}>
                        You can rate this session after it has started.
                      </div>
                    ) : (
                      <div>
                        <button
                          type="button"
                          onClick={() => openFeedback(item)}
                          style={{
                            border: "1px solid #bfdbfe",
                            borderRadius: 8,
                            padding: "7px 14px",
                            background: "#eff6ff",
                            color: "#1d4ed8",
                            font: "inherit",
                            fontSize: "0.85rem",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          ★ Rate this session
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {notice && (
        <div className="counselling-notice" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}

      {pending && (
        <div
          className="counselling-modal-backdrop"
          onClick={() => !submitting && setPending(null)}
        >
          <section
            className="counselling-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="counselling-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="counselling-modal-title">Confirm counselling session</h2>
            <p>
              Request a session with {pending.counsellor.name} on{" "}
              {formatDate(date)} from {formatTime(pending.slot.start)} to{" "}
              {formatTime(pending.slot.end)}?
            </p>
            <p className="counselling-modal-hint">
              The counsellor will approve or decline your request. You can
              follow its status under "My counselling requests".
            </p>
            <div className="counselling-modal-actions">
              <button
                className="counselling-cancel-btn"
                type="button"
                onClick={() => setPending(null)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                className="counselling-confirm-btn"
                type="button"
                onClick={confirmBooking}
                disabled={submitting}
              >
                {submitting ? "Booking..." : "Confirm booking"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}