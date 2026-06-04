import React from 'react';

export default function TemplateModal({ template, onClose, onSelect }) {
  if (!template) return null;

  return (
    <div className="template-modal">
      <div className="modal-content">
        <button className="modal-close" onClick={onClose} aria-label="Close template details">
          ×
        </button>
        <div className="modal-header">
          <div className="template-accent-large" style={{ background: template.accent }} />
          <div>
            <h2>{template.name}</h2>
            <p className="modal-subtitle">{template.description}</p>
          </div>
        </div>
        <div
          className="template-preview-image"
          style={{
            backgroundImage: template.previewImage
              ? `linear-gradient(145deg, rgba(10,10,20,0.8), rgba(10,10,20,0.2)), url(${template.previewImage})`
              : undefined,
          }}
        />
        <p className="modal-subtitle" style={{ marginBottom: '1rem' }}>
          {template.detailedDescription}
        </p>
        <div className="modal-details">
          <div className="detail-section">
            <h3>Key Features</h3>
            <ul className="feature-list">
              {template.features.map((feature, index) => (
                <li key={`${feature}-${index}`}>✓ {feature}</li>
              ))}
            </ul>
          </div>
          <div className="detail-section">
            <h3>Best for</h3>
            <div className="bestfor-tags">
              {template.bestFor.map((profession) => (
                <span className="profession-tag" key={profession}>
                  {profession}
                </span>
              ))}
            </div>
          </div>
          <div className="detail-section">
            <h3>Template stats</h3>
            <div className="stats-grid">
              {template.stats.map((stat) => (
                <div key={stat.label} className="stat-item">
                  <div className="stat-value">{stat.value}</div>
                  <div className="stat-label">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="btn-primary" onClick={onSelect} type="button">
            Select this template
          </button>
        </div>
      </div>
    </div>
  );
}