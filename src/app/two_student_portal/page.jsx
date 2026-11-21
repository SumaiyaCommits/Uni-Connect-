"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import "./student-portal.css";
import ApplyModal from "./two_d_apply_modal/ApplyModal";

export default function TwoStudentPortal() {
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [faculty, setFaculty] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [selected, setSelected] = useState(null);
  const [applying, setApplying] = useState(null);
  const [notice, setNotice] = useState("");
  const [profileSkills, setProfileSkills] = useState("");

  // Load the open projects from the database.
  const loadOpportunities = useCallback(async () => {
    try {
      const response = await fetch("/api/projects");
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not load opportunities.");
      }
      setOpportunities(data.projects);
      setLoadError("");
    } catch (error) {
      setLoadError(error.message || "Could not load opportunities.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOpportunities();
  }, [loadOpportunities]);

  // The skills saved on the student's profile are filled into the apply window.
  useEffect(() => {
    fetch("/api/profile")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.profile) setProfileSkills(data.profile.skills.join(", "));
      })
      .catch(() => { });
  }, []);

  const facultyOptions = useMemo(
    () => [...new Set(opportunities.map((item) => item.facultyName))].sort(),
    [opportunities]
  );

  const filteredOpportunities = useMemo(() => {
    const query = search.trim().toLowerCase();

    return opportunities.filter((item) => {
      const text = [
        item.title,
        item.description,
        item.facultyName,
        item.tag,
        item.domain,
        item.requiredSkills.join(" "),
      ]
        .join(" ")
        .toLowerCase();

      return (
        text.includes(query) &&
        (type === "all" || item.type === type) &&
        (faculty === "all" || item.facultyName === faculty)
      );
    });
  }, [opportunities, search, type, faculty]);

  function clearFilters() {
    setSearch("");
    setType("all");
    setFaculty("all");
  }

  // Sends the application to the database. Returns an error message when the
  // server refuses it, so the apply window can show the reason.
  async function submitApplication({ reason, skills }) {
    try {
      const response = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: applying.id,
          statement: reason,
          skills,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        return data.error || "Could not submit your application.";
      }

      setNotice(`Your application for "${applying.title}" was submitted.`);
      setApplying(null);
      loadOpportunities();
      return undefined;
    } catch {
      return "Something went wrong. Please try again.";
    }
  }

  return (
    <div className="student-dashboard">
      <main className="student-main">
        <header className="student-heading">
          <div>
            <span className="student-eyebrow">Student portal</span>
            <h1>Student Dashboard</h1>
            <p className="student-intro">
              Explore research opportunities, discover capstone projects,
              and find your next collaboration.
            </p>
          </div>

          <div className="student-count">
            {filteredOpportunities.length} opportunities
          </div>
        </header>

        <section className="student-search-panel">
          <div className="student-search-wrap">
            <span className="student-search-icon" aria-hidden="true">
              ⌕
            </span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search projects or research..."
              aria-label="Search opportunities"
            />
          </div>

          <button
            className="student-filter-button"
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
          >
            ☷ Filter
          </button>
        </section>

        {showFilters && (
          <section className="student-filter-options">
            <div>
              <label htmlFor="opportunity-type">Opportunity type</label>
              <select
                id="opportunity-type"
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="all">All opportunities</option>
                <option value="capstone">Capstone project</option>
                <option value="research">Research</option>
                <option value="assistantship">
                  Research assistantship
                </option>
              </select>
            </div>

            <div>
              <label htmlFor="opportunity-faculty">Faculty</label>
              <select
                id="opportunity-faculty"
                value={faculty}
                onChange={(event) => setFaculty(event.target.value)}
              >
                <option value="all">All faculty</option>
                {facultyOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <button
              className="student-clear-button"
              type="button"
              onClick={clearFilters}
            >
              Clear filters
            </button>
          </section>
        )}

        <section className="student-cards-grid">
          {filteredOpportunities.map((item) => (
            <article className="student-project-card" key={item.id}>
              <div className="student-card-top">
                <span className="student-tag">{item.tag}</span>
                <span className="student-status">Open</span>
              </div>

              <h2>{item.title}</h2>

              <p className="student-faculty">
                Faculty: <strong>{item.facultyName}</strong>
              </p>

              <p className="student-description">{item.description}</p>

              <p className="student-faculty">
                Minimum CGPA: <strong>{item.minCgpa.toFixed(2)}</strong>
              </p>

              <div className="student-card-actions">
                <button
                  className="student-details-button"
                  type="button"
                  onClick={() => setSelected(item)}
                >
                  Details
                </button>

                <button
                  className="student-apply-button"
                  type="button"
                  disabled={item.applied}
                  onClick={() => setApplying(item)}
                >
                  {item.applied ? "Applied" : "Apply"}
                </button>
              </div>
            </article>
          ))}
        </section>

        {loadError && (
          <div className="student-empty-state" role="alert">
            <strong>Could not load opportunities</strong>
            <p>{loadError}</p>
          </div>
        )}

        {!loadError && filteredOpportunities.length === 0 && (
          <div className="student-empty-state">
            <strong>
              {loading
                ? "Loading opportunities..."
                : opportunities.length === 0
                  ? "No opportunities have been published yet"
                  : "No matching opportunities found"}
            </strong>
            {!loading && opportunities.length > 0 && (
              <>
                <p>Try another search or clear your filters.</p>
                <button
                  className="student-details-button"
                  type="button"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              </>
            )}
          </div>
        )}
      </main>

      <footer className="student-footer">
        © 2026 uni-connect · Bringing campus communities together
      </footer>

      {selected && (
        <div
          className="student-modal-backdrop"
          onClick={() => setSelected(null)}
        >
          <section
            className="student-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="opportunity-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="student-modal-top">
              <span className="student-tag">{selected.tag}</span>
              <button
                className="student-modal-close"
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close details"
              >
                ×
              </button>
            </div>

            <h2 id="opportunity-title">{selected.title}</h2>
            <p className="student-faculty">
              Faculty: <strong>{selected.facultyName}</strong>
            </p>
            <p className="student-description">{selected.description}</p>
            <p className="student-modal-type">Type: {selected.tag}</p>
            <p className="student-modal-type">Domain: {selected.domain}</p>
            <p className="student-modal-type">
              Minimum CGPA: {selected.minCgpa.toFixed(2)} · Slots:{" "}
              {selected.availableSlots}
            </p>
            {selected.requiredSkills.length > 0 && (
              <p className="student-modal-type">
                Required skills: {selected.requiredSkills.join(", ")}
              </p>
            )}

            <button
              className="student-apply-button"
              type="button"
              disabled={selected.applied}
              onClick={() => {
                setApplying(selected);
                setSelected(null);
              }}
            >
              {selected.applied ? "Already applied" : "Apply for opportunity"}
            </button>
          </section>
        </div>
      )}

      {applying && (
        <ApplyModal
          opportunity={applying}
          defaultSkills={profileSkills}
          onClose={() => setApplying(null)}
          onSubmit={submitApplication}
        />
      )}

      {notice && (
        <div className="student-toast" role="status">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}