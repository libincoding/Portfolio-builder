import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import '../styles/quick-create.css';

const PROFILE_KEY = 'portfolioBuilder:userProfile:v1';

const readProfile = () => {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(PROFILE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const writeProfile = (profile) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
};

const splitLines = (value) =>
  String(value || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

export default function EditAllSections() {
  const navigate = useNavigate();
  const existing = useMemo(() => readProfile(), []);

  const [toast, setToast] = useState(null);
  const [aboutBio, setAboutBio] = useState(existing?.about?.bio || '');
  const [aboutHighlightsText, setAboutHighlightsText] = useState(
    Array.isArray(existing?.about?.highlights) ? existing.about.highlights.join('\n') : ''
  );
  const [skillsText, setSkillsText] = useState(
    Array.isArray(existing?.skills) ? existing.skills.join('\n') : ''
  );
  const [experienceText, setExperienceText] = useState(existing?.experienceText || '');

  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleSave = useCallback(
    (event) => {
      event.preventDefault();
      const profile = {
        about: {
          bio: aboutBio.trim(),
          highlights: splitLines(aboutHighlightsText),
        },
        skills: splitLines(skillsText),
        experienceText: experienceText.trim(),
        updatedAt: new Date().toISOString(),
      };
      writeProfile(profile);
      setToast({ type: 'success', message: 'Saved. Builder will use this info.' });
    },
    [aboutBio, aboutHighlightsText, experienceText, skillsText]
  );

  return (
    <div className="page-container quick-create-page">
      <Navbar />
      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}

      <div className="page-content quick-create-content" style={{ maxWidth: 980 }}>
        <section className="quickcreate-hero card-surface">
          <div>
            <p className="eyebrow">All Edit</p>
            <h1 className="page-title">Edit your About, Skills & Experience</h1>
            <p className="page-subtitle">
              This information is remembered and auto-filled when you create/edit a portfolio in the Builder.
            </p>
          </div>
        </section>

        <form className="card-surface" style={{ padding: 18, display: 'grid', gap: 16 }} onSubmit={handleSave}>
          <div style={{ display: 'grid', gap: 10 }}>
            <h2 style={{ margin: 0 }}>About Me</h2>
            <label className="full-width" style={{ display: 'grid', gap: 8 }}>
              Bio
              <textarea
                rows={6}
                value={aboutBio}
                onChange={(e) => setAboutBio(e.target.value)}
                placeholder="Write 4–6 lines about you, what you do, and what you want."
              />
            </label>
            <label className="full-width" style={{ display: 'grid', gap: 8 }}>
              Highlights (one per line)
              <textarea
                rows={5}
                value={aboutHighlightsText}
                onChange={(e) => setAboutHighlightsText(e.target.value)}
                placeholder="Example:\nReact + UI\nNode/Express APIs\nProblem-solving"
              />
            </label>
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            <h2 style={{ margin: 0 }}>Skills</h2>
            <label className="full-width" style={{ display: 'grid', gap: 8 }}>
              Skills (one per line)
              <textarea
                rows={6}
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="Example:\nReact\nJavaScript\nNode.js\nMongoDB"
              />
            </label>
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            <h2 style={{ margin: 0 }}>Experience</h2>
            <label className="full-width" style={{ display: 'grid', gap: 8 }}>
              Experience (free text)
              <textarea
                rows={8}
                value={experienceText}
                onChange={(e) => setExperienceText(e.target.value)}
                placeholder="Example:\nIntern — Company (2025)\n- Built...\n- Improved..."
              />
            </label>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" type="submit">
              Save
            </button>
            <button className="btn btn-outline" type="button" onClick={() => navigate('/dashboard')}>
              Back to Dashboard
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
