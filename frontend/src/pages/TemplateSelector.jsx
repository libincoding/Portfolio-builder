import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import TemplateModal from '../components/TemplateModal.jsx';
import { quickCreateTemplates } from '../templates/quickCreateTemplates.js';
import '../styles/quick-create.css';

const PENDING_TEMPLATE_KEY = 'portfolioBuilder:pendingQuickTemplate';

export default function TemplateSelector() {
	const navigate = useNavigate();
	const templates = useMemo(() => quickCreateTemplates, []);
	const [activeTemplate, setActiveTemplate] = useState(null);

	const handleQuickApply = (templateId) => {
		try {
			window.localStorage.setItem(PENDING_TEMPLATE_KEY, templateId);
		} catch {
			/* ignore */
		}
		navigate('/quick-create');
	};

	return (
		<div className="page-container quick-create-page template-selector-page">
			<Navbar />
			<div className="page-content">
				<section className="card-surface template-selector-hero">
					<div className="eyebrow">Templates</div>
					<h1 className="page-title">Choose a premium layout</h1>
					<p className="page-subtitle">
						Pick a curated template and jump straight into the builder with a polished starting point.
					</p>
				</section>

				<section className="template-grid">
					{templates.map((template) => (
						<article className="template-card" key={template.id}>
							<div
								className="template-card-media"
								style={{
									backgroundImage: template.previewImage
										? `linear-gradient(135deg, rgba(8,8,16,0.7), rgba(8,8,16,0.2)), url(${template.previewImage})`
										: undefined,
								}}
							>
								<span className="template-card-accent" style={{ background: template.accent }} />
							</div>
							<div className="template-card-body">
								<div className="template-card-title">
									<h3>{template.name}</h3>
									<span className="template-card-label">{template.stats?.[1]?.value || 'Premium'}</span>
								</div>
								<p className="template-card-description">{template.description}</p>
								<div className="template-card-badges">
									{template.badges.slice(0, 4).map((badge) => (
										<span key={badge} className="template-badge">{badge}</span>
									))}
								</div>
								<div className="template-card-actions">
									<button type="button" className="btn btn-secondary" onClick={() => setActiveTemplate(template)}>
										Details
									</button>
									<button type="button" className="btn btn-primary" onClick={() => handleQuickApply(template.id)}>
										Quick Apply
									</button>
								</div>
							</div>
						</article>
					))}
				</section>
			</div>

			<TemplateModal
				template={activeTemplate}
				onClose={() => setActiveTemplate(null)}
				onSelect={() => {
					if (!activeTemplate) return;
					handleQuickApply(activeTemplate.id);
				}}
			/>
		</div>
	);
}
