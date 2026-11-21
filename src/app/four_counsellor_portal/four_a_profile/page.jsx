"use client";

import { useEffect, useRef, useState } from "react";
import "./counsellor-profile.css";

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

export default function CounsellorProfilePage() {
  // `profile` is what is saved in the database. The fields below are the
  // edits on screen, which are saved when "Save profile" is pressed.
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [contactVisible, setContactVisible] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const noticeTimer = useRef(null);
  const photoInput = useRef(null);
  const ready = Boolean(profile);

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  function showNotice(message) {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(""), 3000);
  }

  // Copies a saved profile into the editable fields.
  function fillForm(saved) {
    setProfile(saved);
    setGender(saved.gender);
    setPhone(saved.phone);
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
        body: JSON.stringify({ gender, phone }),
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

  function handleDrop(event) {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files[0];
    if (file && ready) handlePhoto(file);
  }

  return (
    <div className="cp-page">
      <section>
        <div className="cp-eyebrow">Counsellor portal</div>
        <h1>Counsellor Profile</h1>
        <p className="cp-intro">
          Share your academic background and contact information with the
          uni-connect community.
        </p>
        {loadError && (
          <p style={{ color: "#be123c", fontWeight: 650 }}>{loadError}</p>
        )}
      </section>

      <div className="cp-profile-layout">
        <aside>
          <section className="cp-panel">
            <h2>Profile picture</h2>
            <p className="cp-panel-subtitle">
              Add a photo so students and colleagues can recognize you.
            </p>

            <label
              className={`cp-dropzone${dragOver ? " cp-dragover" : ""}`}
              htmlFor="photo-input"
              tabIndex={0}
              role="button"
              aria-label="Upload profile picture"
              onDragEnter={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setDragOver(false);
              }}
              onDrop={handleDrop}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  photoInput.current?.click();
                }
              }}
            >
              <div className="cp-avatar">
                {profile?.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.photoUrl} alt="Your profile picture" />
                ) : (
                  <span>{profile?.initials || "CO"}</span>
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
              <span className="cp-upload-btn">
                {profile?.photoUrl ? "Change picture" : "Upload picture"}
              </span>
            </label>

            <input
              className="cp-hidden-input"
              type="file"
              id="photo-input"
              accept="image/png,image/jpeg,image/webp"
              ref={photoInput}
              disabled={!ready || uploading}
              onChange={(e) => {
                handlePhoto(e.target.files[0]);
                e.target.value = "";
              }}
            />

            {profile?.photoUrl && (
              <p className="cp-helper">
                <button
                  className="cp-secondary-btn"
                  type="button"
                  onClick={removePhoto}
                >
                  Remove picture
                </button>
              </p>
            )}

            <p className="cp-helper">
              JPG, PNG, or WEBP, up to 2 MB · Saved to your account.
            </p>
          </section>
        </aside>

        <div>
          <section className="cp-panel">
            <div className="cp-section-heading">
              <h2>Personal information</h2>
            </div>

            <div className="cp-profile-grid">
              <div className="cp-field">
                <span className="cp-field-label">Full name</span>
                <div className="cp-field-value">
                  {profile?.name ?? "Loading…"}
                </div>
              </div>

              <div className="cp-field">
                <span className="cp-field-label">Gender</span>
                <select
                  style={inputStyle}
                  value={gender}
                  disabled={!ready}
                  onChange={(e) => setGender(e.target.value)}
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

              <div className="cp-field">
                <span className="cp-field-label">Counsellor Initial</span>
                <div className="cp-field-value">{profile?.initials ?? "…"}</div>
              </div>

              <div className="cp-field">
                <span className="cp-field-label">Email address</span>
                <div className="cp-field-value">
                  {profile?.email ?? "Loading…"}
                </div>
              </div>

              <div className="cp-field">
                <span className="cp-field-label">Specialty</span>
                <div className="cp-field-value">
                  {profile ? profile.specialty || "Not provided" : "Loading…"}
                </div>
              </div>

              <div className="cp-field">
                <span className="cp-field-label">Contact number</span>
                <div className="cp-contact-line">
                  {contactVisible ? (
                    <input
                      style={inputStyle}
                      type="tel"
                      value={phone}
                      maxLength={20}
                      placeholder="01712345678"
                      onChange={(e) => setPhone(e.target.value)}
                      aria-label="Contact number"
                    />
                  ) : (
                    <span className="cp-field-value">
                      {phone ? "••••••••••" : "Not provided"}
                    </span>
                  )}
                  <button
                    className="cp-visibility-toggle"
                    type="button"
                    aria-pressed={contactVisible}
                    onClick={() => setContactVisible((v) => !v)}
                  >
                    <span>{contactVisible ? "◎" : "◉"}</span>
                    <span>{contactVisible ? "Hide" : "Show / edit"}</span>
                  </button>
                </div>
              </div>

              <div className="cp-field">
                <span className="cp-field-label">Office hours</span>
                <div className="cp-field-value">
                  {profile ? profile.officeHours || "Not set" : "Loading…"}
                </div>
                <p className="cp-field-description">
                  This comes from your counselling schedule, which students
                  use to book sessions.
                </p>
              </div>
            </div>

            <p className="cp-helper" style={{ textAlign: "left", marginTop: 14 }}>
              Change your name, email, specialty, office hours and password in{" "}
              <a href="/four_counsellor_portal/four_b_account" style={{ color: "#1d4ed8", fontWeight: 650 }}>Account settings</a>. Gender and
              contact number are saved when you press Save profile.
            </p>
          </section>

          <div className="cp-save-row">
            <button
              className="cp-secondary-btn"
              type="button"
              onClick={discardChanges}
              disabled={!ready || saving}
              style={!ready || saving ? disabledStyle : undefined}
            >
              Discard changes
            </button>
            <button
              className="cp-primary-btn"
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

      <div
        className={`cp-notice${notice ? " cp-show" : ""}`}
        role="status"
        aria-live="polite"
      >
        {notice}
      </div>
    </div>
  );
}