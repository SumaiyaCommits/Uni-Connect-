"use client";

import { useEffect, useRef, useState } from "react";
import "./faculty-profile.css";

const GENDERS = ["Female", "Male", "Other", "Prefer not to say"];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

const inputStyle = {
  width: "100%",
  height: 40,
  padding: "0 10px",
  border: "1px solid #d8e2ef",
  borderRadius: 10,
  background: "#fbfdff",
  color: "#172b4d",
  font: "inherit",
};

const disabledStyle = { opacity: 0.55, cursor: "not-allowed" };

export default function FacultyProfilePage() {
  // `profile` is what is saved in the database. The fields below are the
  // edits on screen, which are saved when "Save profile" is pressed.
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [officeHours, setOfficeHours] = useState("");
  const [contactVisible, setContactVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const fileInputRef = useRef(null);
  const noticeTimerRef = useRef(null);
  const ready = Boolean(profile);

  useEffect(() => {
    return () => window.clearTimeout(noticeTimerRef.current);
  }, []);

  function showNotice(message) {
    window.clearTimeout(noticeTimerRef.current);
    setNotice(message);

    noticeTimerRef.current = window.setTimeout(() => {
      setNotice("");
    }, 3000);
  }

  // Copies a saved profile into the editable fields.
  function fillForm(saved) {
    setProfile(saved);
    setGender(saved.gender);
    setPhone(saved.phone);
    setOfficeHours(saved.officeHours);
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/profile");
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load your profile.");
        if (!cancelled) fillForm(data.profile);
      } catch (error) {
        if (!cancelled) setLoadError(error.message || "Could not load your profile.");
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveProfile() {
    if (!profile || saving) return;
    setSaving(true);

    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gender, phone, officeHours }),
      });
      const data = await response.json();

      if (!response.ok) {
        showNotice(data.error || "Could not save your profile.");
        return;
      }

      fillForm(data.profile);
      showNotice("Profile saved.");
    } catch {
      showNotice("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function discardChanges() {
    if (!profile) return;
    fillForm(profile);
    setContactVisible(false);
    showNotice("Changes discarded.");
  }

  // The picture is saved as soon as it is chosen.
  async function uploadPhoto(file) {
    setUploading(true);

    try {
      const form = new FormData();
      form.append("kind", "photo");
      form.append("file", file);

      const response = await fetch("/api/profile/file", {
        method: "POST",
        body: form,
      });
      const data = await response.json();

      if (!response.ok) {
        showNotice(data.error || "Upload failed.");
        return;
      }

      setProfile(data.profile); // keeps any unsaved edits in the form
      showNotice("Profile picture saved.");
    } catch {
      showNotice("Something went wrong. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  async function removePhoto() {
    try {
      const response = await fetch("/api/profile/file?kind=photo", {
        method: "DELETE",
      });
      const data = await response.json();

      if (!response.ok) {
        showNotice(data.error || "Could not remove the picture.");
        return;
      }

      setProfile(data.profile);
      showNotice("Profile picture removed.");
    } catch {
      showNotice("Something went wrong. Please try again.");
    }
  }

  function handlePhoto(file) {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showNotice("Please choose an image file.");
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      showNotice("That picture is larger than 2 MB.");
      return;
    }

    uploadPhoto(file);
  }

  function handleFileChange(event) {
    handlePhoto(event.target.files?.[0]);
    event.target.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    event.currentTarget.classList.remove("fprof-dragover");
    if (ready) handlePhoto(event.dataTransfer.files?.[0]);
  }

  function handleDragOver(event) {
    event.preventDefault();
    event.currentTarget.classList.add("fprof-dragover");
  }

  function handleDragLeave(event) {
    event.currentTarget.classList.remove("fprof-dragover");
  }

  async function handleLogout() {
    try {
      await fetch("/api/logout", { method: "POST" });
    } finally {
      // Full reload so the server re-reads the (now cleared) cookie.
      window.location.href = "/one_login_page";
    }
  }

  return (
    <div className="faculty-profile-page">
      <main className="fprof-main">
        <section className="fprof-intro">
          <div className="fprof-eyebrow">Faculty portal</div>

          <h1>Faculty Profile</h1>

          <p className="fprof-intro-text">
            Share your academic background and contact information with
            the uni-connect community.
          </p>

          {loadError && (
            <p style={{ color: "#be123c", fontWeight: 650 }}>{loadError}</p>
          )}
        </section>

        <div className="fprof-layout">
          <aside className="fprof-sidebar">
            <section className="fprof-panel">
              <h2>Profile picture</h2>

              <p className="fprof-panel-subtitle">
                Add a photo so students and colleagues can recognize you.
              </p>

              <div
                className="fprof-dropzone"
                role="button"
                tabIndex={0}
                aria-label="Upload profile picture"
                onClick={() => ready && fileInputRef.current?.click()}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    if (ready) fileInputRef.current?.click();
                  }
                }}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <div className="fprof-avatar">
                  {profile?.photoUrl ? (
                    <img src={profile.photoUrl} alt="Your profile picture" />
                  ) : (
                    <span>{profile?.initials || "FA"}</span>
                  )}
                </div>

                <strong>
                  {uploading
                    ? "Uploading…"
                    : profile?.photoUrl
                      ? "Your picture"
                      : "Drop your photo here"}
                </strong>

                <span>or choose a picture from your device</span>

                <span className="fprof-upload-btn">
                  {profile?.photoUrl ? "Change picture" : "Upload picture"}
                </span>
              </div>

              <input
                ref={fileInputRef}
                className="fprof-hidden-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={!ready || uploading}
                onChange={handleFileChange}
                aria-label="Choose a profile picture"
              />

              {profile?.photoUrl && (
                <p className="fprof-helper fprof-centered">
                  <button
                    type="button"
                    className="fprof-secondary-btn"
                    onClick={removePhoto}
                  >
                    Remove picture
                  </button>
                </p>
              )}

              <p className="fprof-helper fprof-centered">
                JPG, PNG, or WEBP, up to 2 MB · Saved to your account.
              </p>
            </section>
          </aside>

          <div className="fprof-content">
            <section className="fprof-panel">
              <div className="fprof-section-heading">
                <h2>Personal information</h2>
              </div>

              <div className="fprof-grid">
                <div className="fprof-field">
                  <span className="fprof-field-label">Full name</span>
                  <div className="fprof-field-value">
                    {profile?.name ?? "Loading…"}
                  </div>
                </div>

                <div className="fprof-field">
                  <span className="fprof-field-label">Gender</span>
                  <select
                    style={inputStyle}
                    value={gender}
                    disabled={!ready}
                    onChange={(event) => setGender(event.target.value)}
                    aria-label="Gender"
                  >
                    <option value="">Not provided</option>
                    {GENDERS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fprof-field">
                  <span className="fprof-field-label">Faculty Initial</span>
                  <div className="fprof-field-value">
                    {profile?.initials ?? "…"}
                  </div>
                </div>

                <div className="fprof-field">
                  <span className="fprof-field-label">Email address</span>
                  <div className="fprof-field-value">
                    {profile?.email ?? "Loading…"}
                  </div>
                </div>

                <div className="fprof-field">
                  <span className="fprof-field-label">Department</span>
                  <div className="fprof-field-value">
                    {profile ? profile.department || "Not provided" : "Loading…"}
                  </div>
                </div>

                <div className="fprof-field">
                  <span className="fprof-field-label">
                    Contact number
                  </span>

                  <div className="fprof-contact-line">
                    {contactVisible ? (
                      <input
                        style={inputStyle}
                        type="tel"
                        value={phone}
                        maxLength={20}
                        placeholder="01712345678"
                        onChange={(event) => setPhone(event.target.value)}
                        aria-label="Contact number"
                      />
                    ) : (
                      <span className="fprof-field-value">
                        {phone ? "••••••••••" : "Not provided"}
                      </span>
                    )}

                    <button
                      className="fprof-visibility-toggle"
                      type="button"
                      aria-pressed={contactVisible}
                      onClick={() =>
                        setContactVisible((previous) => !previous)
                      }
                    >
                      <span aria-hidden="true">
                        {contactVisible ? "◎" : "◉"}
                      </span>
                      {contactVisible ? "Hide" : "Show / edit"}
                    </button>
                  </div>
                </div>

                <div className="fprof-field">
                  <span className="fprof-field-label">Office hours</span>
                  <input
                    style={inputStyle}
                    type="text"
                    value={officeHours}
                    maxLength={80}
                    disabled={!ready}
                    placeholder="e.g. Sun–Thu, 10:00 AM–12:00 PM"
                    onChange={(event) => setOfficeHours(event.target.value)}
                    aria-label="Office hours"
                  />
                </div>
              </div>

              <p className="fprof-helper fprof-info-note">
                Change your name, email, department and password in{" "}
                <a href="/three_faculty_portal/three_e_account" style={{ color: "#1d4ed8", fontWeight: 650 }}>Account settings</a>. Gender,
                contact number and office hours are saved when you press Save
                profile.
              </p>
            </section>

            <div className="fprof-save-row">
              <button
                className="fprof-secondary-btn"
                type="button"
                onClick={discardChanges}
                disabled={!ready || saving}
                style={!ready || saving ? disabledStyle : undefined}
              >
                Discard changes
              </button>

              <button
                className="fprof-primary-btn"
                type="button"
                onClick={saveProfile}
                disabled={!ready || saving}
                style={!ready || saving ? disabledStyle : undefined}
              >
                {saving ? "Saving…" : "Save profile"}
              </button>
            </div>
          </div>
        </div>

        <section className="fprof-prototype-links">
          <span>Faculty quick links</span>

          <button
            type="button"
            onClick={() => {
              window.location.href = "/three_faculty_portal/three_d_create_project";
            }}
          >
            Create new project
          </button>

          <button
            type="button"
            onClick={() => {
              window.location.href = "/three_faculty_portal/three_c_review_applications";
            }}
          >
            Applications
          </button>

          <button type="button" onClick={handleLogout}>
            Logout
          </button>
        </section>
      </main>

      {notice && (
        <div className="fprof-notice" role="status" aria-live="polite">
          <span className="fprof-notice-check" aria-hidden="true">
            ✓
          </span>

          <span>{notice}</span>

          <button
            type="button"
            className="fprof-notice-close"
            aria-label="Dismiss notification"
            onClick={() => setNotice("")}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}