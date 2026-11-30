"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ApplicationMessages from "../../components/ApplicationMessages";
import "./my-applications.css";
import { canWithdraw } from "../../../lib/applications";

// The style names the page already uses for each status.
function statusKey(status) {
  const keys = {
    Pending: "pending",
    "Under review": "pending",
    Shortlisted: "shortlisted",
    Approved: "approved",
    Rejected: "rejected",
  };
  return keys[status] || "pending";
}

const statusMessages = {
  Pending: "Your application is awaiting review.",
  "Under review": "The faculty member is reviewing your application.",
  Shortlisted:
    "Congratulations! Your application has been shortlisted. Watch for further updates.",
  Approved:
    "Your application has been approved. Contact the faculty supervisor for next steps.",
  Rejected:
    "This application was not selected. You can explore other opportunities and apply again.",
};

function initialsOf(title) {
  return title
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function formatDate(dateString) {
  return new Date(dateString + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function MyApplicationsPage() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("recent");
  const [showFilters, setShowFilters] = useState(false);
  const [notice, setNotice] = useState("");
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [confirmingWithdraw, setConfirmingWithdraw] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  // Load this student's applications from the database.
  const loadApplications = useCallback(async () => {
    try {
      const response = await fetch("/api/applications");
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not load your applications.");
      }

      setApplications(
        data.applications.map((item) => ({
          id: item.id,
          shortId: `APP-${item.id.slice(-6).toUpperCase()}`,
          title: item.title,
          initials: initialsOf(item.title),
          category: item.tag,
          faculty: item.facultyName,
          date: item.date,
          status: item.status,
          statement: item.message,
        }))
      );
    } catch (error) {
      setNotice(error.message || "Could not load your applications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  // A notification can link straight to one application (?application=<id>).
  const [deepLinkDone, setDeepLinkDone] = useState(false);
  useEffect(() => {
    if (deepLinkDone || loading) return;
    setDeepLinkDone(true);

    const id = new URLSearchParams(window.location.search).get("application");
    const target = id && applications.find((a) => a.id === id);
    if (target) setSelectedApplication(target);
  }, [deepLinkDone, loading, applications]);

  const filteredApplications = useMemo(() => {
    const query = search.trim().toLowerCase();

    return applications
      .filter((app) => {
        const matchesSearch = [
          app.title,
          app.shortId,
          app.category,
          app.faculty,
          app.status,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);

        return matchesSearch && (status === "all" || app.status === status);
      })
      .sort((a, b) => {
        if (sort === "title") return a.title.localeCompare(b.title);
        if (sort === "oldest") return a.date.localeCompare(b.date);
        return b.date.localeCompare(a.date);
      });
  }, [applications, search, status, sort]);

  function clearFilters() {
    setSearch("");
    setStatus("all");
    setSort("recent");
  }

  function closeDetails() {
    setSelectedApplication(null);
    setConfirmingWithdraw(false);
  }

  // Takes the application back. The list is reloaded if the server refuses,
  // for example because the faculty member decided a moment ago.
  async function withdrawApplication() {
    if (!selectedApplication || withdrawing) return;
    const target = selectedApplication;
    setWithdrawing(true);

    try {
      const response = await fetch(`/api/applications/${target.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not withdraw the application.");

      setApplications((current) => current.filter((app) => app.id !== target.id));
      setNotice(`Your application to "${target.title}" was withdrawn. You can apply again any time.`);
    } catch (error) {
      setNotice(error.message || "Could not withdraw the application.");
      loadApplications();
    } finally {
      setWithdrawing(false);
      closeDetails();
    }
  }

  return (
    <main className="my-applications-page">
      <section className="applications-heading">
        <div>
          <span className="applications-eyebrow">Student portal</span>
          <h1>My Applications</h1>
          <p>Track your applications and stay up to date on every decision.</p>
        </div>

        <div className="applications-count">
          {filteredApplications.length}{" "}
          {filteredApplications.length === 1 ? "application" : "applications"}
        </div>
      </section>

      <section className="applications-search-panel">
        <div className="applications-search-wrap">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            placeholder="Search applications..."
            aria-label="Search applications"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <button
          type="button"
          className="applications-filter-button"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((value) => !value)}
        >
          ☷ Filter
        </button>

        <a
          href="/two_student_portal"
          className="applications-primary-button"
          style={{ display: "inline-flex", alignItems: "center", textDecoration: "none", borderRadius: 10, fontWeight: 700 }}
        >
          ＋ Find opportunities
        </a>
      </section>

      {showFilters && (
        <section className="applications-filters">
          <div>
            <label htmlFor="application-status">Application status</label>
            <select
              id="application-status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="Pending">Pending</option>
              <option value="Under review">Under review</option>
              <option value="Shortlisted">Shortlisted</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          <div>
            <label htmlFor="application-sort">Sort by</label>
            <select
              id="application-sort"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              <option value="recent">Most recent</option>
              <option value="oldest">Oldest first</option>
              <option value="title">Application name</option>
            </select>
          </div>

          <button
            type="button"
            className="applications-clear-button"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </section>
      )}

      <section className="applications-list" aria-label="Student applications">
        {filteredApplications.map((app) => (
          <article className="application-card" key={app.id}>
            <div className="application-card-icon">{app.initials}</div>

            <div className="application-card-info">
              <div className="application-card-meta">
                <span className="application-category">{app.category}</span>
                <span className="application-submitted">
                  Submitted {formatDate(app.date)}
                </span>
              </div>

              <h2>{app.title}</h2>

              <p>
                Faculty: <strong>{app.faculty}</strong>
                <span className="application-meta-dot"> · </span>
                Application ID: <strong>{app.shortId}</strong>
              </p>
            </div>

            <div className="application-card-side">
              <span className={`application-status ${statusKey(app.status)}`}>
                <span />
                {app.status}
              </span>

              <button
                type="button"
                className="application-details-button"
                onClick={() => setSelectedApplication(app)}
              >
                View details
              </button>
            </div>
          </article>
        ))}

        {filteredApplications.length === 0 && (
          <div className="applications-empty-state">
            <strong>
              {loading
                ? "Loading your applications..."
                : applications.length === 0
                  ? "You have not applied to anything yet"
                  : "No applications found"}
            </strong>
            {!loading && applications.length === 0 && (
              <p>Browse the dashboard and apply to a project to see it here.</p>
            )}
            {!loading && applications.length > 0 && (
              <>
                <p>Try another search or adjust your filters.</p>
                <button
                  type="button"
                  className="applications-clear-button"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {selectedApplication && (
        <div
          className="applications-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeDetails();
            }
          }}
        >
          <section
            className="applications-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="application-details-title"
          >
            <button
              type="button"
              className="applications-modal-close"
              aria-label="Close dialog"
              onClick={closeDetails}
            >
              ×
            </button>

            <span className="applications-eyebrow">Application details</span>
            <h2 id="application-details-title">
              {selectedApplication.title}
            </h2>
            <p className="applications-modal-intro">
              Application ID: {selectedApplication.shortId}
            </p>

            <div className="application-detail-row">
              <strong>Status</strong>
              <span
                className={`application-status ${statusKey(selectedApplication.status)}`}
              >
                <span />
                {selectedApplication.status}
              </span>
            </div>

            <div className="application-detail-row">
              <strong>Submitted</strong>
              <span>{formatDate(selectedApplication.date)}</span>
            </div>

            <div className="application-detail-row">
              <strong>Faculty</strong>
              <span>{selectedApplication.faculty}</span>
            </div>

            <p className="application-detail-message">
              {statusMessages[selectedApplication.status]}
            </p>

            <div className="application-detail-row">
              <strong>Your statement</strong>
              <span>{selectedApplication.statement}</span>
            </div>

            <div style={{ margin: "16px 0" }}>
              <strong style={{ display: "block", marginBottom: 8 }}>
                Messages with {selectedApplication.faculty}
              </strong>
              <ApplicationMessages
                key={selectedApplication.id}
                applicationId={selectedApplication.id}
              />
            </div>

            <div className="applications-modal-actions">
              {canWithdraw(selectedApplication.status) && !confirmingWithdraw && (
                <button
                  type="button"
                  className="applications-clear-button"
                  onClick={() => setConfirmingWithdraw(true)}
                >
                  Withdraw application
                </button>
              )}

              {confirmingWithdraw && (
                <>
                  <span style={{ alignSelf: "center", fontSize: "0.9rem", fontWeight: 650 }}>
                    Withdraw this application?
                  </span>
                  <button
                    type="button"
                    disabled={withdrawing}
                    onClick={withdrawApplication}
                    style={{
                      border: 0,
                      borderRadius: 10,
                      padding: "10px 15px",
                      background: "#be123c",
                      color: "#fff",
                      font: "inherit",
                      fontWeight: 700,
                      cursor: "pointer",
                      opacity: withdrawing ? 0.6 : 1,
                    }}
                  >
                    {withdrawing ? "Withdrawing..." : "Yes, withdraw"}
                  </button>
                  <button
                    type="button"
                    className="applications-clear-button"
                    disabled={withdrawing}
                    onClick={() => setConfirmingWithdraw(false)}
                  >
                    Keep it
                  </button>
                </>
              )}

              <button
                type="button"
                className="applications-primary-button"
                onClick={closeDetails}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}

      {notice && (
        <div className="applications-notice" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notice">
            ×
          </button>
        </div>
      )}
    </main>
  );
}