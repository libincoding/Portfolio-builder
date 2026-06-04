import React from 'react';

export default function UserPortfolios({ portfolios = [], onView }) {
  return (
    <section className="user-portfolios card-surface">
      <header>
        <h2>Saved portfolios</h2>
        <p>Each creation is stored locally. Tap any entry for a detailed preview.</p>
      </header>
      {portfolios.length === 0 ? (
        <p style={{ color: '#cbd5e1' }}>No portfolios yet. Select a template to begin.</p>
      ) : (
        <div className="portfolio-grid">
          {portfolios.map((portfolio) => {
            const createdAt = portfolio.createdAt
              ? new Date(portfolio.createdAt).toLocaleDateString()
              : 'Unknown date';
            return (
              <article className="portfolio-card" key={portfolio.id}>
                <div>
                  <h3>{portfolio.title || 'Untitled portfolio'}</h3>
                  <p>{portfolio.template?.name}</p>
                  <span className="portfolio-count">{createdAt}</span>
                </div>
                <div className="portfolio-actions">
                  <button type="button" className="view-btn" onClick={() => onView?.(portfolio)}>
                    Open viewer
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}