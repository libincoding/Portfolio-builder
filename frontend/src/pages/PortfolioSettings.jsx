import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
    Save,
    Image,
    Search,
    BarChart2,
    Globe,
    Server,
    Mail,
    Settings,
    Shield,
    Share2
} from 'lucide-react';
import '../styles/portfolio-settings.css';

const initialSettings = {
    portfolioSettings: {
        mediaLibrary: {
            label: "Media Library",
            permissions: { edit: true, manage: true },
            enabled: true,
            data: { images: [], videos: [], documents: [] }
        },
        seoManagement: {
            label: "SEO Management",
            permissions: { edit: true, manage: true },
            enabled: true,
            data: {
                metaTitle: "",
                metaDescription: "",
                keywords: [],
                openGraph: { title: "", description: "", image: "" }
            }
        },
        analytics: {
            label: "Analytics",
            permissions: { edit: true, manage: true },
            enabled: true,
            data: { googleAnalyticsId: "", enableTracking: false }
        },
        domainManagement: {
            label: "Domain Management",
            permissions: { edit: true, manage: true },
            enabled: true,
            data: { customDomain: "", sslEnabled: true }
        },
        hostingSettings: {
            label: "Hosting Settings",
            permissions: { edit: true, manage: true },
            enabled: true,
            data: { hostingProvider: "", deploymentType: "static", autoDeploy: false }
        },
        contactForm: {
            label: "Contact Form",
            permissions: { edit: true, manage: true },
            enabled: true,
            data: { emailReceiver: "", fields: ["name", "email", "message"], captchaEnabled: false }
        },
        emailSettings: {
            label: "Email Settings",
            permissions: { edit: true, manage: true },
            enabled: true,
            data: { smtpHost: "", smtpPort: 587, fromEmail: "", notificationsEnabled: true }
        },
        integrations: {
            label: "Integrations",
            permissions: { edit: true, manage: true },
            enabled: true,
            data: { github: "", linkedin: "", behance: "", customAPIs: [] }
        },
        accountSecurity: {
            label: "Account & Security",
            permissions: { edit: true, manage: true },
            enabled: true,
            data: { twoFactorAuth: false, lastUpdated: "" }
        }
    },
    saveBehavior: {
        autoSave: true,
        versioning: true,
        persistForFuturePortfolio: true
    }
};

const iconMap = {
    mediaLibrary: Image,
    seoManagement: Search,
    analytics: BarChart2,
    domainManagement: Globe,
    hostingSettings: Server,
    contactForm: Mail,
    emailSettings: Settings,
    integrations: Share2,
    accountSecurity: Shield
};

export default function PortfolioSettings() {
    const _navigate = useNavigate();
    const location = useLocation();
    const [settings, setSettings] = useState(initialSettings);
    const [activeTab, setActiveTab] = useState(location.state?.activeTab || 'mediaLibrary');
    const [toast, setToast] = useState('');

    const handleSettingChange = (section, field, value, nestedField = null) => {
        setSettings(prev => {
            // Deep copy the state to ensure immutability
            const newSettings = {
                ...prev,
                portfolioSettings: {
                    ...prev.portfolioSettings,
                    [section]: {
                        ...prev.portfolioSettings[section],
                        data: { ...prev.portfolioSettings[section].data },
                        permissions: { ...prev.portfolioSettings[section].permissions }
                    }
                }
            };

            if (field === 'permissions') {
                // value is expected to be an object like { edit: true }
                newSettings.portfolioSettings[section].permissions = {
                    ...newSettings.portfolioSettings[section].permissions,
                    ...value
                };
            } else if (field === 'enabled') {
                newSettings.portfolioSettings[section].enabled = value;
            } else if (nestedField) {
                // Handle nested data fields (e.g., openGraph.title)
                // Ensure the nested object is also copied
                newSettings.portfolioSettings[section].data[field] = {
                    ...prev.portfolioSettings[section].data[field]
                };
                newSettings.portfolioSettings[section].data[field][nestedField] = value;
            } else {
                // Handle direct data fields
                newSettings.portfolioSettings[section].data[field] = value;
            }

            return newSettings;
        });
    };

    const handleSave = () => {
        console.log('Saving settings:', settings);
        setToast('Settings saved successfully!');
        setTimeout(() => setToast(''), 3000);
    };

    const renderSpecificFields = (key, data) => {
        switch (key) {
            case 'mediaLibrary':
                return (
                    <div className="placeholder-box">
                        <p>Media Library Manager would go here (Upload/Grid view)</p>
                        <div className="stats">
                            <span>{data.images.length} Images</span>
                            <span>{data.videos.length} Videos</span>
                            <span>{data.documents.length} Docs</span>
                        </div>
                    </div>
                );
            case 'seoManagement':
                return (
                    <div className="form-grid">
                        <div className="form-group">
                            <label>Meta Title</label>
                            <input
                                type="text"
                                value={data.metaTitle}
                                onChange={(e) => handleSettingChange(key, 'metaTitle', e.target.value)}
                            />
                        </div>
                        <div className="form-group">
                            <label>Meta Description</label>
                            <textarea
                                value={data.metaDescription}
                                onChange={(e) => handleSettingChange(key, 'metaDescription', e.target.value)}
                            />
                        </div>
                        <div className="form-group">
                            <label>Open Graph Title</label>
                            <input
                                type="text"
                                value={data.openGraph.title}
                                onChange={(e) => handleSettingChange(key, 'openGraph', e.target.value, 'title')}
                            />
                        </div>
                    </div>
                );
            case 'analytics':
                return (
                    <div className="form-grid">
                        <div className="form-group">
                            <label>Google Analytics ID</label>
                            <input
                                type="text"
                                value={data.googleAnalyticsId}
                                onChange={(e) => handleSettingChange(key, 'googleAnalyticsId', e.target.value)}
                                placeholder="UA-XXXXXXXXX-X"
                            />
                        </div>
                        <div className="form-group checkbox">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={data.enableTracking}
                                    onChange={(e) => handleSettingChange(key, 'enableTracking', e.target.checked)}
                                />
                                Enable Tracking
                            </label>
                        </div>
                    </div>
                );
            case 'domainManagement':
                return (
                    <div className="form-grid">
                        <div className="form-group">
                            <label>Custom Domain</label>
                            <input
                                type="text"
                                value={data.customDomain}
                                onChange={(e) => handleSettingChange(key, 'customDomain', e.target.value)}
                                placeholder="www.example.com"
                            />
                        </div>
                        <div className="form-group checkbox">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={data.sslEnabled}
                                    onChange={(e) => handleSettingChange(key, 'sslEnabled', e.target.checked)}
                                />
                                Enable SSL
                            </label>
                        </div>
                    </div>
                );
            case 'hostingSettings':
                return (
                    <div className="form-grid">
                        <div className="form-group">
                            <label>Hosting Provider</label>
                            <select
                                value={data.hostingProvider}
                                onChange={(e) => handleSettingChange(key, 'hostingProvider', e.target.value)}
                            >
                                <option value="">Select Provider</option>
                                <option value="vercel">Vercel</option>
                                <option value="netlify">Netlify</option>
                                <option value="github-pages">GitHub Pages</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label>Deployment Type</label>
                            <select
                                value={data.deploymentType}
                                onChange={(e) => handleSettingChange(key, 'deploymentType', e.target.value)}
                            >
                                <option value="static">Static</option>
                                <option value="ssr">SSR</option>
                            </select>
                        </div>
                        <div className="form-group checkbox">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={data.autoDeploy}
                                    onChange={(e) => handleSettingChange(key, 'autoDeploy', e.target.checked)}
                                />
                                Auto Deploy
                            </label>
                        </div>
                    </div>
                );
            case 'contactForm':
                return (
                    <div className="form-grid">
                        <div className="form-group">
                            <label>Email Receiver</label>
                            <input
                                type="email"
                                value={data.emailReceiver}
                                onChange={(e) => handleSettingChange(key, 'emailReceiver', e.target.value)}
                            />
                        </div>
                        <div className="form-group checkbox">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={data.captchaEnabled}
                                    onChange={(e) => handleSettingChange(key, 'captchaEnabled', e.target.checked)}
                                />
                                Enable Captcha
                            </label>
                        </div>
                    </div>
                );
            case 'emailSettings':
                return (
                    <div className="form-grid">
                        <div className="form-group">
                            <label>SMTP Host</label>
                            <input
                                type="text"
                                value={data.smtpHost}
                                onChange={(e) => handleSettingChange(key, 'smtpHost', e.target.value)}
                            />
                        </div>
                        <div className="form-group">
                            <label>SMTP Port</label>
                            <input
                                type="number"
                                value={data.smtpPort}
                                onChange={(e) => handleSettingChange(key, 'smtpPort', e.target.value)}
                            />
                        </div>
                        <div className="form-group">
                            <label>From Email</label>
                            <input
                                type="email"
                                value={data.fromEmail}
                                onChange={(e) => handleSettingChange(key, 'fromEmail', e.target.value)}
                            />
                        </div>
                    </div>
                );
            case 'integrations':
                return (
                    <div className="form-grid">
                        <div className="form-group">
                            <label>GitHub URL</label>
                            <input
                                type="text"
                                value={data.github}
                                onChange={(e) => handleSettingChange(key, 'github', e.target.value)}
                            />
                        </div>
                        <div className="form-group">
                            <label>LinkedIn URL</label>
                            <input
                                type="text"
                                value={data.linkedin}
                                onChange={(e) => handleSettingChange(key, 'linkedin', e.target.value)}
                            />
                        </div>
                    </div>
                );
            case 'accountSecurity':
                return (
                    <div className="form-grid">
                        <div className="form-group checkbox">
                            <label>
                                <input
                                    type="checkbox"
                                    checked={data.twoFactorAuth}
                                    onChange={(e) => handleSettingChange(key, 'twoFactorAuth', e.target.checked)}
                                />
                                Enable Two-Factor Authentication
                            </label>
                        </div>
                    </div>
                );
            default:
                return <p>Configuration not available.</p>;
        }
    };

    const renderContent = () => {
        const sectionKey = activeTab;
        const sectionData = settings.portfolioSettings[sectionKey];

        if (!sectionData) return null;

        return (
            <div className="settings-content-panel">
                <div className="panel-header">
                    <h2>{sectionData.label}</h2>
                    <div className="panel-controls">
                        <label className="toggle-label">
                            <input
                                type="checkbox"
                                checked={sectionData.enabled}
                                onChange={(e) => handleSettingChange(sectionKey, 'enabled', e.target.checked)}
                            />
                            <span className="toggle-slider"></span>
                            Enabled
                        </label>
                    </div>
                </div>

                <div className="permissions-group">
                    <h3>Permissions</h3>
                    <div className="checkbox-group">
                        <label>
                            <input
                                type="checkbox"
                                checked={sectionData.permissions.edit}
                                onChange={(e) => handleSettingChange(sectionKey, 'permissions', { edit: e.target.checked })}
                            />
                            Edit
                        </label>
                        <label>
                            <input
                                type="checkbox"
                                checked={sectionData.permissions.manage}
                                onChange={(e) => handleSettingChange(sectionKey, 'permissions', { manage: e.target.checked })}
                            />
                            Manage
                        </label>
                    </div>
                </div>

                <div className="data-fields">
                    <h3>Configuration</h3>
                    {renderSpecificFields(sectionKey, sectionData.data)}
                </div>
            </div>
        );
    };

    return (
        <div className="settings-container">
            <aside className="settings-sidebar">
                <div className="sidebar-header">
                    <Link to="/dashboard" className="back-link">← Back to Dashboard</Link>
                    <h1>Settings</h1>
                </div>
                <nav className="settings-nav">
                    {Object.entries(settings.portfolioSettings).map(([key, value]) => {
                        const Icon = iconMap[key] || Settings;
                        return (
                            <button
                                key={key}
                                className={`nav-item ${activeTab === key ? 'active' : ''}`}
                                onClick={() => setActiveTab(key)}
                            >
                                <Icon size={18} />
                                <span>{value.label}</span>
                            </button>
                        );
                    })}
                </nav>
            </aside>

            <main className="settings-main">
                {toast && <div className="toast-notification">{toast}</div>}
                {renderContent()}

                <div className="global-actions">
                    <button className="btn-save" onClick={handleSave}>
                        <Save size={18} />
                        Save All Changes
                    </button>
                </div>
            </main>
        </div>
    );
}
