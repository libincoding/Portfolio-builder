import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import './termsPrivacy.css';

export default function TermsPage() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    setIsVisible(true);
  }, []);

  return (
    <div
      className="policy-page"
      style={{
        opacity: isVisible ? 1 : 0,
        transform: isVisible ? 'translateY(0)' : 'translateY(30px)',
        transition: 'all 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <div className="policy-particles">
        <span className="particle" />
        <span className="particle" />
        <span className="particle" />
        <span className="particle" />
      </div>
      <div className="policy-container">
        <Link to="/" className="policy-back-link">
          <ArrowLeft size={16} />
          Back to home
        </Link>
        <div className="policy-card">
          <div className="policy-hero">
            <h1 className="policy-title">Terms of Service</h1>
            <p className="policy-subtitle">Last updated: {new Date().toLocaleDateString()}</p>
          </div>
          <div className="policy-section-grid">
            <PolicySection title="1. Acceptance of Terms" delay={0.1}>
              By accessing and using Portfolio Builder (the "Service"), you accept and agree to be bound by these terms.
            </PolicySection>
            <PolicySection title="2. Use License" delay={0.15}>
              Permission is granted to temporarily use Portfolio Builder for personal, non-commercial purposes, including creating and managing portfolios, customizing templates, and exporting data.
            </PolicySection>
            <PolicySection title="3. User Accounts" delay={0.2}>
              Provide accurate, complete, and current information during registration. You are responsible for safeguarding your password and all activity that occurs under your account.
            </PolicySection>
            <PolicySection title="4. Intellectual Property" delay={0.25}>
              The Service and its original content (excluding user-generated content) are owned by Portfolio Builder and protected by international IP laws.
            </PolicySection>
            <PolicySection title="5. User Content" delay={0.3}>
              You retain rights to your content. By using the Service you grant us a worldwide, non-exclusive, royalty-free license to store, display, backup, and provide support for it.
            </PolicySection>
            <PolicySection title="6. Prohibited Uses" delay={0.35}>
              Do not use the Service to violate laws, infringe IP, transmit malicious code, collect data without consent, or impersonate others.
            </PolicySection>
            <PolicySection title="7. Service Modifications" delay={0.4}>
              We may modify, suspend, or discontinue the Service at any time without notice.
            </PolicySection>
            <PolicySection title="8. Limitation of Liability" delay={0.45}>
              Portfolio Builder, its employees, partners, or affiliates are not liable for indirect, incidental, special, consequential, or punitive damages arising from your use of the Service.
            </PolicySection>
            <PolicySection title="9. Disclaimer" delay={0.5}>
              The Service is provided "AS IS" and "AS AVAILABLE" without warranties of any kind.
            </PolicySection>
            <PolicySection title="10. Changes to Terms" delay={0.55}>
              We may update these terms. Continued use after changes constitutes acceptance.
            </PolicySection>
            <PolicySection title="11. Contact Information" delay={0.6}>
              Email us with questions via privacy@portfoliobuilder.com or use the contact form.
            </PolicySection>
          </div>
          <div className="policy-link-grid">
            <Link className="policy-link" to="/privacy">
              Review Privacy Policy
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function PolicySection({ title, children, delay }) {
  return (
    <div
      className="policy-card-section"
      style={{ animation: `fadeInSlide 0.8s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s backwards` }}
    >
      <h2 className="policy-section-title">{title}</h2>
      <div className="policy-section-content">{children}</div>
    </div>
  );
}
