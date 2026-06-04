import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import CanvasEditor from '../components/canvasEditor/CanvasEditor.jsx';
import '../components/canvasEditor/canvasEditor.css';
import './PortfolioVisualEditorPage.css';
import { scopedDocumentKey } from '../utils/storageScope.js';
import { generateBackgroundVariations } from '../utils/aiSmartElements.js';

const DOC_PREFIX = 'portfolioBuilder:visualEditor:v1';

const createId = (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const readJson = (key) => {
	try {
		const raw = window.localStorage.getItem(key);
		if (!raw) return null;
		return JSON.parse(raw);
	} catch {
		return null;
	}
};

const writeJson = (key, value) => {
	try {
		window.localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// ignore
	}
};

const DEFAULT_CANVAS = { widthPx: 1200, heightPx: 1800 };

const initialDoc = (id) => ({
	id,
	pages: [
		{
			id: 'page_1',
			name: 'Page 1',
			blocks: [],
			elements: [],
			background: null,
		},
	],
	activePageId: 'page_1',
	canvas: { ...DEFAULT_CANVAS },
	assets: { images: [] },
	updatedAt: new Date().toISOString(),
});

const buildBlockProps = (type) => {
	switch (type) {
		case 'hero':
			return {
				title: 'Your Name',
				subtitle: 'Full Stack Developer',
				description: 'I build clean UIs and scalable web apps.',
			};
		case 'about':
			return {
				heading: 'About',
				bio: 'Write a short bio about yourself, your focus, and what you enjoy working on.',
			};
		case 'skills':
			return {
				heading: 'Skills',
				skills: ['React', 'JavaScript', 'Node.js', 'MongoDB', 'CSS'],
			};
		case 'projects':
			return {
				heading: 'Projects',
				projects: [
					{ id: createId('project'), title: 'Project One', description: 'A short description of what you built.' },
					{ id: createId('project'), title: 'Project Two', description: 'A short description of what you built.' },
				],
			};
		case 'experience':
			return {
				heading: 'Experience',
				items: [
					{ id: createId('exp'), role: 'Role — Company', period: '2024–Present', details: 'What you did, impact, and tools used.' },
				],
			};
		default:
			return {};
	}
};

const buildElement = ({ type, canvas, seed = {}, x, y }) => {
	const id = createId(type);
	const baseX = Number.isFinite(x) ? x : canvas.widthPx * 0.08;
	const baseY = Number.isFinite(y) ? y : canvas.heightPx * 0.08;

	if (type === 'text') {
		const variant = seed.variant || 'heading';
		const w = variant === 'heading' ? 720 : variant === 'subheading' ? 560 : 520;
		const h = variant === 'heading' ? 90 : variant === 'subheading' ? 70 : 120;
		return {
			id,
			type: 'text',
			x: clamp(baseX, 0, canvas.widthPx - 20),
			y: clamp(baseY, 0, canvas.heightPx - 20),
			w,
			h,
			rotation: 0,
			zIndex: 20,
			props: {
				variant,
				text:
					seed.text ||
					(variant === 'body' ? 'Paragraph text' : variant === 'subheading' ? 'Subheading' : 'Heading'),
				fontFamily: 'Inter, sans-serif',
				color: '#0f172a',
			},
		};
	}

	if (type === 'shape') {
		return {
			id,
			type: 'shape',
			x: clamp(baseX, 0, canvas.widthPx - 20),
			y: clamp(baseY, 0, canvas.heightPx - 20),
			w: seed.w ?? 240,
			h: seed.h ?? 160,
			rotation: 0,
			zIndex: 10,
			props: {
				shape: seed.shape || 'rect',
				sides: seed.sides ?? 6,
				fill: seed.fill || 'rgba(99, 102, 241, 0.18)',
				borderWidth: seed.borderWidth ?? 0,
				borderColor: seed.borderColor || 'rgba(15, 23, 42, 0.25)',
				opacity: seed.opacity ?? 1,
				radius: seed.radius ?? 14,
			},
		};
	}

	if (type === 'frame') {
		return {
			id,
			type: 'frame',
			x: clamp(baseX, 0, canvas.widthPx - 20),
			y: clamp(baseY, 0, canvas.heightPx - 20),
			w: seed.w ?? 360,
			h: seed.h ?? 240,
			rotation: 0,
			zIndex: 15,
			props: {
				src: seed.src || '',
				alt: seed.alt || '',
				imageMeta: seed.imageMeta,
				radius: seed.radius ?? 18,
				borderWidth: 1,
				borderColor: 'rgba(15, 23, 42, 0.12)',
				shadow: '0 12px 32px rgba(2, 6, 23, 0.15)',
				position: 'center',
				scale: 1,
			},
		};
	}

	if (type === 'image') {
		return {
			id,
			type: 'image',
			x: clamp(baseX, 0, canvas.widthPx - 20),
			y: clamp(baseY, 0, canvas.heightPx - 20),
			w: seed.w ?? 420,
			h: seed.h ?? 280,
			rotation: 0,
			zIndex: 15,
			props: {
				src: seed.src || '',
				alt: seed.alt || '',
				imageMeta: seed.imageMeta,
				radius: seed.radius ?? 14,
				shadow: '0 10px 28px rgba(2, 6, 23, 0.18)',
				fit: 'cover',
				position: 'center',
			},
		};
	}

	return null;
};

const deepCopy = (v) => {
	try {
		return structuredClone(v);
	} catch {
		return JSON.parse(JSON.stringify(v));
	}
};

function TabButton({ active, label, onClick }) {
	return (
		<button type="button" className={`vpe-tab ${active ? 'active' : ''}`} onClick={onClick}>
			{label}
		</button>
	);
}

function BlockPreview({ block }) {
	if (!block) return null;
	const p = block.props || {};
	if (block.type === 'hero') {
		return (
			<section className="vpe-block vpe-hero">
				<h1>{p.title || 'Your Name'}</h1>
				<h3>{p.subtitle || 'Professional Title'}</h3>
				<p>{p.description || 'A short headline about what you do.'}</p>
			</section>
		);
	}
	if (block.type === 'about') {
		return (
			<section className="vpe-block">
				<h2>{p.heading || 'About'}</h2>
				<p>{p.bio || ''}</p>
			</section>
		);
	}
	if (block.type === 'skills') {
		return (
			<section className="vpe-block">
				<h2>{p.heading || 'Skills'}</h2>
				<div className="vpe-chips">
					{(p.skills || []).slice(0, 24).map((s, i) => (
						<span key={`${s}-${i}`} className="vpe-chip">
							{s}
						</span>
					))}
				</div>
			</section>
		);
	}
	if (block.type === 'projects') {
		return (
			<section className="vpe-block">
				<h2>{p.heading || 'Projects'}</h2>
				<div className="vpe-grid">
					{(p.projects || []).slice(0, 6).map((proj) => (
						<div key={proj.id} className="vpe-card">
							<strong>{proj.title}</strong>
							<p>{proj.description}</p>
						</div>
					))}
				</div>
			</section>
		);
	}
	if (block.type === 'experience') {
		return (
			<section className="vpe-block">
				<h2>{p.heading || 'Experience'}</h2>
				<div className="vpe-stack">
					{(p.items || []).slice(0, 6).map((it) => (
						<div key={it.id} className="vpe-row">
							<div>
								<strong>{it.role}</strong>
								<div className="vpe-muted">{it.period}</div>
								<p>{it.details}</p>
							</div>
						</div>
					))}
				</div>
			</section>
		);
	}
	return (
		<section className="vpe-block">
			<strong>{block.type}</strong>
		</section>
	);
}

export default function PortfolioVisualEditorPage() {
	const { id: portfolioId } = useParams();
	const docKey = useMemo(() => scopedDocumentKey(DOC_PREFIX, portfolioId || 'default'), [portfolioId]);

	const [activeTab, setActiveTab] = useState('Design');
	const [previewMode, setPreviewMode] = useState(false);
	const [saveState, setSaveState] = useState({ dirty: false, lastSavedAt: '' });

	const [doc, setDoc] = useState(() => {
		const loaded = readJson(docKey);
		if (loaded && typeof loaded === 'object' && Array.isArray(loaded.pages)) return loaded;
		return initialDoc(portfolioId || 'default');
	});

	const saveTimer = useRef(null);
	useEffect(() => {
		setDoc(() => {
			const loaded = readJson(docKey);
			if (loaded && typeof loaded === 'object' && Array.isArray(loaded.pages)) return loaded;
			return initialDoc(portfolioId || 'default');
		});
		setSaveState({ dirty: false, lastSavedAt: '' });
	}, [docKey, portfolioId]);

	useEffect(() => {
		if (typeof window === 'undefined') return;
		setSaveState((s) => ({ ...s, dirty: true }));
		if (saveTimer.current) window.clearTimeout(saveTimer.current);
		saveTimer.current = window.setTimeout(() => {
			const next = { ...doc, updatedAt: new Date().toISOString() };
			writeJson(docKey, next);
			setSaveState({ dirty: false, lastSavedAt: new Date().toLocaleTimeString() });
		}, 650);
		return () => {
			if (saveTimer.current) window.clearTimeout(saveTimer.current);
		};
	}, [doc, docKey]);

	const activePage = useMemo(() => {
		return doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0];
	}, [doc.activePageId, doc.pages]);

	const [selectedElementIds, setSelectedElementIds] = useState([]);

	const updateDoc = useCallback((updater) => {
		setDoc((prev) => {
			const next = typeof updater === 'function' ? updater(prev) : updater;
			return next;
		});
	}, []);

	const setActivePageId = useCallback(
		(pageId) => {
			updateDoc((prev) => ({ ...prev, activePageId: pageId }));
			setSelectedElementIds([]);
		},
		[updateDoc]
	);

	const addPage = useCallback(() => {
		const id = createId('page');
		updateDoc((prev) => {
			const pages = prev.pages.concat({ id, name: `Page ${prev.pages.length + 1}`, blocks: [], elements: [], background: null });
			return { ...prev, pages, activePageId: id };
		});
		setSelectedElementIds([]);
		setActiveTab('Pages');
	}, [updateDoc]);

	const duplicatePage = useCallback(
		(pageId) => {
			updateDoc((prev) => {
				const idx = prev.pages.findIndex((p) => p.id === pageId);
				if (idx < 0) return prev;
				const original = prev.pages[idx];
				const copy = deepCopy(original);
				copy.id = createId('page');
				copy.name = `${original.name || 'Page'} Copy`;
				const pages = prev.pages.slice();
				pages.splice(idx + 1, 0, copy);
				return { ...prev, pages, activePageId: copy.id };
			});
			setSelectedElementIds([]);
		},
		[updateDoc]
	);

	const addSection = useCallback(
		(type) => {
			updateDoc((prev) => {
				const pages = prev.pages.map((p) => {
					if (p.id !== prev.activePageId) return p;
					const block = { id: createId('block'), type, props: buildBlockProps(type) };
					return { ...p, blocks: (p.blocks || []).concat(block) };
				});
				return { ...prev, pages };
			});
		},
		[updateDoc]
	);

	const addElement = useCallback(
		(type, seed) => {
			updateDoc((prev) => {
				const canvas = prev.canvas || DEFAULT_CANVAS;
				const el = buildElement({ type, canvas, seed });
				if (!el) return prev;
				const pages = prev.pages.map((p) => (p.id === prev.activePageId ? { ...p, elements: (p.elements || []).concat(el) } : p));
				return { ...prev, pages };
			});
		},
		[updateDoc]
	);

	const onSelectElement = useCallback(
		(id, multi) => {
			setSelectedElementIds((prev) => {
				if (multi) {
					return prev.includes(id) ? prev.filter((x) => x !== id) : prev.concat(id);
				}
				return [id];
			});
		},
		[]
	);

	const onUpdateElement = useCallback(
		(nextEl) => {
			updateDoc((prev) => {
				const pages = prev.pages.map((p) => {
					if (p.id !== prev.activePageId) return p;
					const elements = (p.elements || []).map((el) => (el.id === nextEl.id ? { ...el, ...nextEl } : el));
					return { ...p, elements };
				});
				return { ...prev, pages };
			});
		},
		[updateDoc]
	);

	const onUpdateElementProps = useCallback(
		(id, patch) => {
			updateDoc((prev) => {
				const pages = prev.pages.map((p) => {
					if (p.id !== prev.activePageId) return p;
					const elements = (p.elements || []).map((el) => {
						if (el.id !== id) return el;
						return { ...el, props: { ...(el.props || {}), ...(patch || {}) } };
					});
					return { ...p, elements };
				});
				return { ...prev, pages };
			});
		},
		[updateDoc]
	);

	const handleUploadFiles = useCallback(
		async (files) => {
			const list = Array.from(files || []).slice(0, 20);
			const reads = await Promise.all(
				list.map(
					(file) =>
						new Promise((resolve) => {
							const reader = new FileReader();
							reader.onload = () => resolve({ file, dataUrl: String(reader.result || '') });
							reader.onerror = () => resolve({ file, dataUrl: '' });
							reader.readAsDataURL(file);
						})
				)
			);

			const metas = await Promise.all(
				reads.map(
					(r) =>
						new Promise((resolve) => {
							if (!r.dataUrl) return resolve(null);
							const img = new Image();
							img.onload = () => resolve({ widthPx: img.naturalWidth, heightPx: img.naturalHeight });
							img.onerror = () => resolve(null);
							img.src = r.dataUrl;
						})
				)
			);

			updateDoc((prev) => {
				const nextImages = reads
					.map((r, i) => {
						if (!r.dataUrl) return null;
						const meta = metas[i];
						return {
							id: createId('img'),
							name: r.file?.name || 'image',
							uri: r.dataUrl,
							widthPx: meta?.widthPx,
							heightPx: meta?.heightPx,
							createdAt: new Date().toISOString(),
						};
					})
					.filter(Boolean);

				const images = (prev.assets?.images || []).concat(nextImages);
				return { ...prev, assets: { ...(prev.assets || {}), images } };
			});
			setActiveTab('Uploads');
		},
		[updateDoc]
	);

	const onDropAsset = useCallback(
		(raw, point) => {
			let payload = null;
			try {
				payload = JSON.parse(raw);
			} catch {
				payload = null;
			}
			if (!payload || payload.kind !== 'image' || !payload.uri) return;
			updateDoc((prev) => {
				const canvas = prev.canvas || DEFAULT_CANVAS;
				const w = clamp(Math.round((payload.widthPx || 420) * 0.5), 180, canvas.widthPx);
				const h = clamp(Math.round((payload.heightPx || 280) * 0.5), 140, canvas.heightPx);
				const el = buildElement({
					type: 'image',
					canvas,
					seed: {
						src: payload.uri,
						alt: payload.name,
						imageMeta: payload.widthPx && payload.heightPx ? { widthPx: payload.widthPx, heightPx: payload.heightPx } : undefined,
						w,
						h,
					},
					x: point?.x ?? canvas.widthPx * 0.1,
					y: point?.y ?? canvas.heightPx * 0.1,
				});
				if (!el) return prev;
				const pages = prev.pages.map((p) => (p.id === prev.activePageId ? { ...p, elements: (p.elements || []).concat(el) } : p));
				return { ...prev, pages };
			});
		},
		[updateDoc]
	);

	const [aiPrompt, setAiPrompt] = useState('');
	const [aiStyle, setAiStyle] = useState('minimal');
	const [aiTheme, setAiTheme] = useState('dark');
	const [aiResults, setAiResults] = useState([]);
	const [aiError, setAiError] = useState('');

	const runAi = useCallback(() => {
		setAiError('');
		const res = generateBackgroundVariations({
			prompt: aiPrompt,
			theme: aiTheme,
			style: aiStyle,
			width: 1600,
			height: 900,
			count: 4,
		});
		if (!res.ok) {
			setAiResults([]);
			setAiError(res.reason || 'Unable to generate backgrounds.');
			return;
		}
		setAiResults(res.variations || []);
	}, [aiPrompt, aiStyle, aiTheme]);

	const applyBackground = useCallback(
		(variation) => {
			if (!variation?.asset?.uri) return;
			updateDoc((prev) => {
				const pages = prev.pages.map((p) => {
					if (p.id !== prev.activePageId) return p;
					return {
						...p,
						background: {
							asset: { uri: variation.asset.uri },
							style: { opacity: 1, blur: 0, overlayOpacity: 0 },
						},
					};
				});
				return { ...prev, pages };
			});
		},
		[updateDoc]
	);

	const canvas = doc.canvas || DEFAULT_CANVAS;
	const showSelected = previewMode ? [] : selectedElementIds;

	return (
		<div className="vpe-root">
			<div className="vpe-topbar">
				<div className="vpe-title">
					<div className="vpe-title__name">Visual Portfolio Editor</div>
					<div className="vpe-title__meta">Portfolio: {portfolioId || 'default'}</div>
				</div>
				<div className="vpe-actions">
					<div className={`vpe-save ${saveState.dirty ? 'dirty' : 'saved'}`}>
						{saveState.dirty ? 'Saving…' : saveState.lastSavedAt ? `Saved ${saveState.lastSavedAt}` : 'Saved'}
					</div>
					<button type="button" className="vpe-btn" onClick={() => setPreviewMode((s) => !s)}>
						{previewMode ? 'Exit Preview' : 'Preview'}
					</button>
				</div>
			</div>

			<div className="vpe-shell">
				<aside className={`vpe-panel ${previewMode ? 'hidden' : ''}`}>
					<div className="vpe-tabs">
						<TabButton active={activeTab === 'Design'} label="Design" onClick={() => setActiveTab('Design')} />
						<TabButton active={activeTab === 'Pages'} label="Pages" onClick={() => setActiveTab('Pages')} />
						<TabButton active={activeTab === 'Sections'} label="Sections" onClick={() => setActiveTab('Sections')} />
						<TabButton active={activeTab === 'Text'} label="Text" onClick={() => setActiveTab('Text')} />
						<TabButton active={activeTab === 'Elements'} label="Elements" onClick={() => setActiveTab('Elements')} />
						<TabButton active={activeTab === 'Uploads'} label="Uploads" onClick={() => setActiveTab('Uploads')} />
						<TabButton active={activeTab === 'AI Tools'} label="AI Tools" onClick={() => setActiveTab('AI Tools')} />
					</div>

					<div className="vpe-panel-body">
						{activeTab === 'Design' ? (
							<div className="vpe-group">
								<div className="vpe-group-title">Canvas</div>
								<div className="vpe-row">
									<label className="vpe-label">
										Width
										<input
											type="number"
											min={640}
											max={2400}
											value={Math.round(canvas.widthPx)}
											onChange={(e) =>
												updateDoc((prev) => ({
													...prev,
													canvas: { ...(prev.canvas || DEFAULT_CANVAS), widthPx: clamp(Number(e.target.value) || 1200, 640, 2400) },
												}))
										}
										/>
									</label>
									<label className="vpe-label">
										Height
										<input
											type="number"
											min={720}
											max={4000}
											value={Math.round(canvas.heightPx)}
											onChange={(e) =>
												updateDoc((prev) => ({
													...prev,
													canvas: { ...(prev.canvas || DEFAULT_CANVAS), heightPx: clamp(Number(e.target.value) || 1800, 720, 4000) },
												}))
										}
										/>
									</label>
								</div>
								<div className="vpe-muted">Tip: Use 1200×1800 for a single scroll page.</div>
							</div>
						) : null}

						{activeTab === 'Pages' ? (
							<div className="vpe-group">
								<div className="vpe-group-title">Pages</div>
								<div className="vpe-pages">
									{doc.pages.map((p, i) => (
										<div key={p.id} className={`vpe-page ${p.id === doc.activePageId ? 'active' : ''}`}>
											<button type="button" className="vpe-page-main" onClick={() => setActivePageId(p.id)}>
												<div className="vpe-page-name">{p.name || `Page ${i + 1}`}</div>
												<div className="vpe-page-meta">{(p.blocks || []).length} sections · {(p.elements || []).length} elements</div>
											</button>
											<button type="button" className="vpe-page-dup" onClick={() => duplicatePage(p.id)}>
												Duplicate
											</button>
										</div>
									))}
								</div>
								<button type="button" className="vpe-btn vpe-btn--primary" onClick={addPage}>
									Add Page
								</button>
							</div>
						) : null}

						{activeTab === 'Sections' ? (
							<div className="vpe-group">
								<div className="vpe-group-title">Add Section</div>
								<div className="vpe-grid2">
									{['hero', 'about', 'skills', 'projects', 'experience'].map((t) => (
										<button key={t} type="button" className="vpe-tile" onClick={() => addSection(t)}>
											{t[0].toUpperCase() + t.slice(1)}
										</button>
									))}
								</div>
								<div className="vpe-muted">Sections are stacked content blocks in the page preview.</div>
							</div>
						) : null}

						{activeTab === 'Text' ? (
							<div className="vpe-group">
								<div className="vpe-group-title">Text</div>
								<div className="vpe-grid2">
									<button type="button" className="vpe-tile" onClick={() => addElement('text', { variant: 'heading' })}>
										Heading
									</button>
									<button type="button" className="vpe-tile" onClick={() => addElement('text', { variant: 'subheading' })}>
										Subheading
									</button>
									<button type="button" className="vpe-tile" onClick={() => addElement('text', { variant: 'body' })}>
										Paragraph
									</button>
								</div>
								<div className="vpe-muted">Click text on canvas to edit inline.</div>
							</div>
						) : null}

						{activeTab === 'Elements' ? (
							<div className="vpe-group">
								<div className="vpe-group-title">Elements</div>
								<div className="vpe-grid2">
									<button type="button" className="vpe-tile" onClick={() => addElement('shape', { shape: 'rect' })}>
										Rectangle
									</button>
									<button type="button" className="vpe-tile" onClick={() => addElement('shape', { shape: 'circle' })}>
										Circle
									</button>
									<button type="button" className="vpe-tile" onClick={() => addElement('shape', { shape: 'polygon', sides: 6 })}>
										Polygon
									</button>
									<button type="button" className="vpe-tile" onClick={() => addElement('frame', {})}>
										Frame
									</button>
								</div>
								<div className="vpe-muted">Drag, resize, rotate, and layer elements on the canvas.</div>
							</div>
						) : null}

						{activeTab === 'Uploads' ? (
							<div className="vpe-group">
								<div className="vpe-group-title">Uploads</div>
								<label className="vpe-upload">
									<input
										type="file"
										accept="image/*"
										multiple
										onChange={(e) => handleUploadFiles(e.target.files)}
									/>
									<span>Upload images</span>
								</label>
								<div className="vpe-assets">
									{(doc.assets?.images || []).map((img) => (
										<div
											key={img.id}
											className="vpe-asset"
											draggable
											onDragStart={(e) => {
												e.dataTransfer.setData(
													'application/x-portfolio-asset',
													JSON.stringify({ kind: 'image', uri: img.uri, name: img.name, widthPx: img.widthPx, heightPx: img.heightPx })
												);
											}}
											role="button"
											tabIndex={0}
											onClick={() => addElement('image', { src: img.uri, alt: img.name, imageMeta: img.widthPx && img.heightPx ? { widthPx: img.widthPx, heightPx: img.heightPx } : undefined })}
										>
											<img src={img.uri} alt={img.name || ''} />
											<div className="vpe-asset-name">{img.name || 'image'}</div>
										</div>
									))}
								</div>
								<div className="vpe-muted">Drag an image onto the canvas to place it.</div>
							</div>
						) : null}

						{activeTab === 'AI Tools' ? (
							<div className="vpe-group">
								<div className="vpe-group-title">AI Backgrounds</div>
								<label className="vpe-label">
									Prompt
									<textarea rows={3} value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="Example: subtle futuristic gradient with soft blobs" />
								</label>
								<div className="vpe-row">
									<label className="vpe-label">
										Style
										<select value={aiStyle} onChange={(e) => setAiStyle(e.target.value)}>
											<option value="minimal">Minimal</option>
											<option value="creative">Creative</option>
											<option value="corporate">Corporate</option>
											<option value="futuristic">Futuristic</option>
										</select>
									</label>
									<label className="vpe-label">
										Theme
										<select value={aiTheme} onChange={(e) => setAiTheme(e.target.value)}>
											<option value="dark">Dark</option>
											<option value="light">Light</option>
										</select>
									</label>
								</div>
								<button type="button" className="vpe-btn vpe-btn--primary" onClick={runAi}>
									Generate
								</button>
								{aiError ? <div className="vpe-error">{aiError}</div> : null}
								<div className="vpe-ai-grid">
									{aiResults.map((v) => (
										<button key={v.id} type="button" className="vpe-ai-card" onClick={() => applyBackground(v)}>
											<img src={v.asset.uri} alt="AI background" />
											<div className="vpe-ai-meta">Apply</div>
										</button>
									))}
								</div>
								<div className="vpe-muted">These are safe, local SVG backgrounds (no network calls).</div>
							</div>
						) : null}
					</div>
				</aside>

				<main className="vpe-canvas-wrap">
					<div className="vpe-canvas-shell">
						<div className="vpe-canvas" style={{ width: canvas.widthPx, height: canvas.heightPx }}>
							{activePage?.background?.asset?.uri ? (
								<div className="vpe-bg" aria-hidden="true">
									<img src={activePage.background.asset.uri} alt="" />
								</div>
							) : null}

							<div className="vpe-content" aria-label="Portfolio preview">
								{(activePage?.blocks || []).length === 0 && (activePage?.elements || []).length === 0 ? (
									<div className="vpe-empty">
										<div className="vpe-empty-title">Canvas is empty</div>
										<div className="vpe-empty-sub">Add Sections or Elements from the left panel.</div>
									</div>
								) : null}
								{(activePage?.blocks || []).map((b) => (
									<BlockPreview key={b.id} block={b} />
								))}
							</div>

							<div className="vpe-elements-layer">
								<CanvasEditor
									canvasWidth={canvas.widthPx}
									canvasHeight={canvas.heightPx}
									zoom={1}
									elements={activePage?.elements || []}
									selectedElementIds={showSelected}
									onSelectElement={previewMode ? () => {} : onSelectElement}
									onUpdateElement={previewMode ? () => {} : onUpdateElement}
									onUpdateElementProps={previewMode ? () => {} : onUpdateElementProps}
									onCanvasPointerDown={() => {
										setSelectedElementIds([]);
									}}
									onDropAsset={previewMode ? null : onDropAsset}
									readOnly={previewMode}
								/>
							</div>
						</div>
					</div>
				</main>
			</div>
		</div>
	);
}
