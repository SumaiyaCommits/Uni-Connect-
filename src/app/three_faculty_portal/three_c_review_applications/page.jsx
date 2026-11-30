"use client";

import { useCallback, useMemo, useState, useEffect } from "react";
import ApplicationMessages from "../../components/ApplicationMessages";
import "./faculty-applications.css";

function statusClass(status) {
  if (status === "Shortlisted" || status === "Approved") return "fa-shortlisted";
  if (status === "Under review") return "fa-review";
  if (status === "Rejected") return "fa-rejected";
  return "fa-pending";
}

function formatSize(bytes) {
  if (bytes < 1048576) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

// The student's picture, or their initials when they have not added one.
function Avatar({ name, photoUrl, size }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  const base = { width: size, height: size, borderRadius: "50%", flexShrink: 0 };

  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={`${name}'s picture`}
        style={{ ...base, objectFit: "cover" }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={{
        ...base,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#eff6ff",
        color: "#2563eb",
        fontWeight: 800,
        fontSize: Math.round(size * 0.36),
      }}
    >
      {initials}
    </span>
  );
}

export default function FacultyApplicationsPage() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [projectFilter, setProjectFilter] = useState("all");
  const [sortBy, setSortBy] = useState("recent");
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 2800);
    return () => clearTimeout(timer);
  }, [notice]);

  // Load the applications sent to this faculty member's projects.
  const loadApplications = useCallback(async () => {
    try {
      const response = await fetch("/api/applications");
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not load applications.");
      }
      setApplications(data.applications);
    } catch (error) {
      setNotice(error.message || "Could not load applications.");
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
    if (target) setSelected(target);
  }, [deepLinkDone, loading, applications]);

  useEffect(() => {
    if (!selected) return;

    function handleKeyDown(event) {
      if (event.key === "Escape") setSelected(null);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selected]);

  const counts = useMemo(
    () => ({
      pending: applications.filter((a) => a.status === "Pending").length,
      shortlisted: applications.filter((a) => a.status === "Shortlisted").length,
      review: applications.filter((a) => a.status === "Under review").length,
    }),
    [applications]
  );

  // The projects that have received applications, for the project filter.
  const projectOptions = useMemo(() => {
    const seen = new Map();
    applications.forEach((a) => {
      if (!seen.has(a.projectId)) seen.set(a.projectId, a.project);
    });
    return [...seen.entries()]
      .map(([id, title]) => ({ id, title }))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [applications]);

  const visibleApplications = useMemo(() => {
    const term = search.trim().toLowerCase();

    const filtered = applications.filter((a) => {
      const matchesStatus =
        statusFilter === "all" || a.status === statusFilter;
      const matchesProject =
        projectFilter === "all" || a.projectId === projectFilter;

      const searchable = [
        a.name,
        a.project,
        a.sop,
        a.email,
        a.year,
        ...a.skills,
      ]
        .join(" ")
        .toLowerCase();

      return matchesStatus && matchesProject && (!term || searchable.includes(term));
    });

    return filtered.sort((a, b) => {
      if (sortBy === "cgpa") return b.cgpa - a.cgpa;
      if (sortBy === "match") return b.match - a.match;
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return a.date - b.date;
    });
  }, [applications, search, statusFilter, projectFilter, sortBy]);

  // The CSV download follows the project and status filters (the server only
  // ever includes this faculty member's own projects).
  const exportUrl = useMemo(() => {
    const query = new URLSearchParams();
    if (projectFilter !== "all") query.set("project", projectFilter);
    if (statusFilter !== "all") query.set("status", statusFilter);
    const text = query.toString();
    return `/api/applications/export${text ? `?${text}` : ""}`;
  }, [projectFilter, statusFilter]);

  // Saves the new status in the database, then updates the screen.
  async function changeStatus(id, newStatus, { silent = false } = {}) {
    const application = applications.find((a) => a.id === id);
    if (!application) return;

    if (application.status === newStatus) {
      if (!silent) {
        setNotice(
          `${application.name} is already marked ${newStatus.toLowerCase()}.`
        );
      }
      return;
    }

    try {
      const response = await fetch(`/api/applications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not update the application.");
      }

      setApplications((previous) =>
        previous.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
      );
      setSelected((current) =>
        current && current.id === id ? { ...current, status: newStatus } : current
      );

      if (!silent) {
        setNotice(
          `${application.name}'s application marked ${newStatus.toLowerCase()}.`
        );
      }
    } catch (error) {
      if (!silent) {
        setNotice(error.message || "Could not update the application.");
      }
    }
  }

  // Opening a pending application marks it as "Under review".
  function openDetails(application) {
    setSelected(application);
    if (application.status === "Pending") {
      changeStatus(application.id, "Under review", { silent: true });
    }
  }

  return (
    <div className="faculty-applications-page">
      <main className="fa-main">
        <section className="fa-intro">
          <span className="fa-eyebrow">Faculty portal</span>
          <h1>Review Applications</h1>
          <p>
            Review student applications, compare their experience and fit,
            and decide who moves forward.
          </p>
        </section>

        <section className="fa-stats" aria-label="Application status summary">
          <div className="fa-stat">
            <div className="fa-stat-top">
              <span>Pending</span>
              <span className="fa-dot fa-dot-pending" />
            </div>
            <div className="fa-stat-number">{counts.pending}</div>
          </div>

          <div className="fa-stat">
            <div className="fa-stat-top">
              <span>Shortlisted</span>
              <span className="fa-dot fa-dot-shortlisted" />
            </div>
            <div className="fa-stat-number">{counts.shortlisted}</div>
          </div>

          <div className="fa-stat">
            <div className="fa-stat-top">
              <span>Under review</span>
              <span className="fa-dot fa-dot-review" />
            </div>
            <div className="fa-stat-number">{counts.review}</div>
          </div>
        </section>

        <section className="fa-applications-section">
          <div className="fa-toolbar">
            <div className="fa-results-label" aria-live="polite">
              Showing {visibleApplications.length} of {applications.length} applications
            </div>

            <div className="fa-toolbar-controls">
              <input
                className="fa-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search students or projects..."
                aria-label="Search applications"
              />

              <select
                className="fa-select"
                value={projectFilter}
                onChange={(event) => setProjectFilter(event.target.value)}
                aria-label="Filter by project"
              >
                <option value="all">All projects</option>
                {projectOptions.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.title}
                  </option>
                ))}
              </select>

              <select
                className="fa-select"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                aria-label="Filter by application status"
              >
                <option value="all">All statuses</option>
                <option value="Pending">Pending</option>
                <option value="Shortlisted">Shortlisted</option>
                <option value="Under review">Under review</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
              </select>

              <select
                className="fa-select"
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                aria-label="Sort applications"
              >
                <option value="recent">Sort: Most recent</option>
                <option value="cgpa">Sort: Highest CGPA</option>
                <option value="match">Sort: Best skill match</option>
                <option value="name">Sort: Student name</option>
              </select>

              <a
                className="fa-view-btn"
                href={exportUrl}
                download
                style={{
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  whiteSpace: "nowrap",
                  pointerEvents: applications.length === 0 ? "none" : "auto",
                  opacity: applications.length === 0 ? 0.5 : 1,
                }}
                title="Download the applicants (using the project and status filters) as a CSV file"
              >
                Export CSV
              </a>
            </div>
          </div>

          <div className="fa-application-list" aria-live="polite">
            {visibleApplications.length === 0 ? (
              <div className="fa-empty">
                <div className="fa-empty-icon">⌕</div>
                <h2>
                  {loading
                    ? "Loading applications..."
                    : applications.length === 0
                      ? "No applications yet"
                      : "No applications found"}
                </h2>
                <p>
                  {loading
                    ? "Please wait a moment."
                    : applications.length === 0
                      ? "Applications to your projects will appear here."
                      : "Try changing your search or status filter."}
                </p>
                {!loading && applications.length > 0 && (
                  <button
                    className="fa-reset-btn"
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("all");
                      setProjectFilter("all");
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              visibleApplications.map((application) => (
                <article className="fa-application-card" key={application.id}>
                  <div className="fa-card-head">
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <Avatar
                        name={application.name}
                        photoUrl={application.photoUrl}
                        size={46}
                      />
                      <div>
                        <h2 className="fa-student-name">
                          {application.name}
                        </h2>
                        <div className="fa-project-name">
                          Applied to: {application.project}
                        </div>
                        <div className="fa-status-row">
                          <span
                            className={`fa-status ${statusClass(application.status)}`}
                          >
                            {application.status}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      className="fa-view-btn"
                      onClick={() => openDetails(application)}
                    >
                      View details ↗
                    </button>
                  </div>

                  <span className="fa-sop-label">Statement of purpose</span>
                  <p className="fa-sop">{application.sop}</p>

                  <div className="fa-metrics">
                    <div className="fa-metric">
                      <span className="fa-metric-label">Student CGPA</span>
                      <span className="fa-metric-value">
                        {application.cgpa.toFixed(2)} / 4.00
                      </span>
                    </div>

                    <div className="fa-metric">
                      <span className="fa-metric-label">Skill match</span>
                      <span className="fa-metric-value fa-match-value">
                        {application.match}%
                      </span>
                    </div>

                    <div className="fa-metric">
                      <span className="fa-metric-label">CV</span>
                      <span className="fa-metric-value">
                        {application.cv ? "Attached" : "Not uploaded"}
                      </span>
                    </div>
                  </div>

                  <div className="fa-card-footer">
                    <span className="fa-submitted">
                      Submitted {application.date}{" "}
                      {application.date === 1 ? "day" : "days"} ago
                    </span>

                    <div className="fa-decision-actions">
                      <button
                        className="fa-view-btn"
                        onClick={() => changeStatus(application.id, "Shortlisted")}
                      >
                        Shortlist
                      </button>

                      <button
                        className="fa-approve-btn"
                        onClick={() => changeStatus(application.id, "Approved")}
                      >
                        Approve
                      </button>

                      <button
                        className="fa-reject-btn"
                        onClick={() => changeStatus(application.id, "Rejected")}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>
      </main>

      <footer className="fa-footer">
        © 2026 uni-connect · Bringing campus communities together
      </footer>

      {notice && (
        <div className="fa-notice" role="status" aria-live="polite">
          <span className="fa-notice-check">✓</span>
          {notice}
        </div>
      )}

      {selected && (
        <div
          className="fa-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <section
            className="fa-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fa-modal-title"
          >
            <div className="fa-modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <Avatar
                  name={selected.name}
                  photoUrl={selected.photoUrl}
                  size={64}
                />
                <div>
                  <span className="fa-modal-eyebrow">Application details</span>
                  <h2 id="fa-modal-title">{selected.name}</h2>
                  <p className="fa-project-name">
                    Applied to: {selected.project}
                  </p>
                </div>
              </div>

              <button
                className="fa-close-btn"
                onClick={() => setSelected(null)}
                aria-label="Close details"
                autoFocus
              >
                ×
              </button>
            </div>

            <div className="fa-modal-section">
              <h3>Statement of purpose</h3>
              <p>{selected.sop}</p>
            </div>

            <div className="fa-modal-section">
              <h3>Student profile</h3>
              <p>{selected.year}</p>
              <p>
                <a href={`mailto:${selected.email}`}>{selected.email}</a>
              </p>
              <p>
                CGPA: {selected.cgpa.toFixed(2)} / 4.00
                {" · "}
                Skill match: {selected.match}%
              </p>
              <p>
                {selected.cv ? (
                  <a href={`/api/profile/file?kind=cv&u=${selected.studentId}`}>
                    Download CV · {selected.cv.name} ({formatSize(selected.cv.size)})
                  </a>
                ) : (
                  "No CV uploaded."
                )}
              </p>
            </div>

            <div className="fa-modal-section">
              <h3>Relevant skills</h3>
              <div className="fa-skill-list">
                {selected.skills.map((skill) => (
                  <span className="fa-skill-chip" key={skill}>
                    {skill}
                  </span>
                ))}
              </div>
            </div>

            <div className="fa-modal-section">
              <h3>Messages with {selected.name}</h3>
              <ApplicationMessages key={selected.id} applicationId={selected.id} />
            </div>

            <div className="fa-modal-section">
              <h3>Application status</h3>
              <span
                className={`fa-status ${statusClass(selected.status)}`}
              >
                {selected.status}
              </span>
            </div>

            {selected.status !== "Rejected" && (
              <div className="fa-modal-actions">
                <button
                  className="fa-view-btn"
                  onClick={() => changeStatus(selected.id, "Shortlisted")}
                >
                  Shortlist
                </button>
                <button
                  className="fa-approve-btn"
                  onClick={() => changeStatus(selected.id, "Approved")}
                >
                  Approve application
                </button>
                <button
                  className="fa-reject-btn"
                  onClick={() => changeStatus(selected.id, "Rejected")}
                >
                  Reject application
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}