import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Shield, Database, Eye, Lock, UserCheck, Mail } from 'lucide-react';
import './termsPrivacy.css';

export default function PrivacyPage() {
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
            <div className="flex-row">
              <Shield size={36} color="#a855f7" className="policy-icon" />
              <h1 className="policy-title">Privacy Policy</h1>
            </div>
            <p className="policy-subtitle">Last updated: {new Date().toLocaleDateString()}</p>
          </div>

          <div className="policy-notice">
            <p>
              Your privacy is important to us. This Privacy Policy explains how Portfolio Builder collects, uses, and
              protects your personal information when you use our Service.
            </p>
          </div>

          <div className="policy-section-grid">
            <IconSection icon={<Database size={20} />} title="1. Information We Collect" delay={0.1}>
              <h3>Personal Information</h3>
              <p className="policy-section-content">
                When you register for an account, we may collect:
                <ul>
                  <li>Name and email address</li>
                  <li>Profile information you choose to provide</li>
                  <li>Portfolio content (projects, skills, experience)</li>
                </ul>
              </p>
              <h3>Usage Data</h3>
              <p className="policy-section-content">
                We automatically collect certain information about your device and how you interact with our Service:
                <ul>
                  <li>Browser type and version</li>
                  <li>Operating system</li>
                  <li>IP address</li>
                  <li>Pages visited and time spent</li>
                  <li>Referring website addresses</li>
                </ul>
              </p>
            </IconSection>
            <IconSection icon={<Eye size={20} />} title="2. How We Use Your Information" delay={0.15}>
              <p className="policy-section-content">
                We use the collected information for various purposes:
                <ul>
                  <li>To provide and maintain our Service</li>
                  <li>To notify you about changes to our Service</li>
                  <li>To provide customer support</li>
                  <li>To gather analysis or valuable information to improve our Service</li>
                  <li>To monitor usage and detect technical issues</li>
                  <li>To send newsletters and marketing communications (with consent)</li>
                </ul>
              </p>
            </IconSection>
            <IconSection icon={<Lock size={20} />} title="3. Data Security" delay={0.2}>
              <p className="policy-section-content">
                We implement appropriate technical and organizational security measures to protect your personal
                information:
                <ul>
                  <li>Encryption of data in transit and at rest</li>
                  <li>Regular security audits and updates</li>
                  <li>Secure authentication protocols</li>
                  <li>Limited access to personal data</li>
                </ul>
                <span>
                  While we strive to protect your personal information, no method of transmission over the Internet or
                  electronic storage is 100% secure.
                </span>
              </p>
            </IconSection>
            <IconSection icon={<UserCheck size={20} />} title="4. Your Data Rights" delay={0.25}>
              <p className="policy-section-content">
                You have the following rights regarding your personal data:
                <ul>
                  <li>Access: Request copies of your personal data</li>
                  <li>Rectification: Request correction of inaccurate data</li>
                  <li>Erasure: Request deletion of your personal data</li>
                  <li>Restriction: Request restriction of processing your data</li>
                  <li>Portability: Request transfer of your data to another service</li>
                  <li>Objection: Object to our processing of your personal data</li>
                </ul>
                Contact us using the information below to exercise these rights.
              </p>
            </IconSection>
            <IconSection icon={<Shield size={20} />} title="5. Data Retention" delay={0.3}>
              <p className="policy-section-content">
                We retain your personal information only for as long as necessary to fulfill the purposes outlined in this
                policy, comply with legal obligations, resolve disputes, and enforce agreements.
              </p>
            </IconSection>
            <IconSection icon={<Database size={20} />} title="6. Cookies and Tracking" delay={0.35}>
              <p className="policy-section-content">
                We use cookies and similar tracking technologies for session management, personalization preferences, and analytics.
              </p>
            </IconSection>
            <IconSection icon={<Lock size={20} />} title="7. Third-Party Services" delay={0.4}>
              <p className="policy-section-content">
                Third parties may assist with service delivery, analytics, or support. They only access data to perform their tasks and must respect your privacy.
              </p>
            </IconSection>
            <IconSection icon={<UserCheck size={20} />} title="8. Children's Privacy" delay={0.45}>
              <p className="policy-section-content">
                The Service does not address anyone under the age of 13. Please contact us if you believe your child provided personal data.
              </p>
            </IconSection>
            <IconSection icon={<Shield size={20} />} title="9. Changes to This Privacy Policy" delay={0.5}>
              <p className="policy-section-content">
                We may update this policy from time to time. We will notify you by posting the new policy on this page and updating the "Last updated" date.
              </p>
            </IconSection>
            <IconSection icon={<Mail size={20} />} title="10. Contact Us" delay={0.55}>
              <p className="policy-section-content">
                Email us at privacy@portfoliobuilder.com or use the contact form on the website.
              </p>
            </IconSection>
          </div>
          <div className="policy-link-grid">
            <Link className="policy-link" to="/terms">
              Read Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function IconSection({ icon, title, children, delay }) {
  return (
    <div
      className="policy-card-section"
      style={{ animation: `fadeInSlide 0.8s cubic-bezier(0.16, 1, 0.3, 1) ${delay}s backwards` }}
    >
      <div className="policy-section-icon">{icon}</div>
      <h2 className="policy-section-title">{title}</h2>
      <div className="policy-section-content">{children}</div>
    </div>
  );
}
