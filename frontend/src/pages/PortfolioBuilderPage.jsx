import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Layout,
  Type,
  Layers,
  Files,
  FileText,
  Upload,
  ChevronLeft,
  ZoomIn,
  ZoomOut,
  Undo,
  Redo,
  Download,
  Trash2,
  Copy,
  Share2,
  History,
  Save,
  ListPlus,
  Grid,
  Plus,
  AlignLeft,
  AlignCenter,
  AlignRight,
  X,
  Settings,
  Eye,
  EyeOff,
  GripVertical,
  Sparkles,
  HelpCircle,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { HistoryManager, setupKeyboardShortcuts } from '../utils/historyManager';
import { getQuickCreateTemplateByType, quickCreateTemplateToType } from '../templates/quickCreateTemplates.js';
import { scopedDocumentKey, getStorageNamespace } from '../utils/storageScope.js';
import { importPptxHybrid, importPptxToEditablePages } from '../utils/pptxImport.js';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { generateBackgroundVariations } from '../utils/aiSmartElements.js';
import CanvasEditor from '../components/canvasEditor/CanvasEditor';
import '../components/canvasEditor/canvasEditor.css';
import '../styles/builder-preview.css';
import { checkSupabaseStatus, createShareToken, listTemplates, listVersions, saveTemplate, saveVersion } from '../services/builderLibraryService.js';
import { isSupabaseConfigured } from '../lib/supabaseClient.js';
import { apiRequest } from '../services/apiClient.js';
import { savePortfolioToDashboard } from '../services/portfolioService.js';
import useConfirm from '../hooks/useConfirm.jsx';
import useAuth from '../hooks/useAuth.js';
import PromptSuggestionChips from '../components/ai/PromptSuggestionChips.jsx';
import SkillTagInput from '../components/ai/SkillTagInput.jsx';

// --- Constants & Helpers ---

const STORAGE_PREFIX = 'portfolioBuilder:document:v1';
const AI_RESULTS_KEY = 'portfolioBuilder:aiBackgrounds:v1';
const AI_SAVED_KEY = 'portfolioBuilder:aiBackgrounds:saved:v1';
const PENDING_TEMPLATE_KEY = 'portfolioBuilder:pendingQuickTemplate';

const IDB_DB_NAME = 'portfolioBuilder';
const IDB_DB_VERSION = 1;
const IDB_DOC_STORE = 'builderDocuments';
const IDB_AUDIT_STORE = 'builderSaveAudit';

let idbOpenPromise = null;
let localStorageWriteBlocked = false;

const openPersistenceDb = () => {
  if (typeof window === 'undefined' || !window.indexedDB) return Promise.resolve(null);
  if (idbOpenPromise) return idbOpenPromise;
  idbOpenPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_DB_NAME, IDB_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_DOC_STORE)) db.createObjectStore(IDB_DOC_STORE);
        if (!db.objectStoreNames.contains(IDB_AUDIT_STORE)) db.createObjectStore(IDB_AUDIT_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbOpenPromise;
};

const idbGet = async (storeName, key) => {
  const db = await openPersistenceDb();
  if (!db) return null;
  return await new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

const idbSet = async (storeName, key, value) => {
  const db = await openPersistenceDb();
  if (!db) return false;
  return await new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
};

const appendAuditEntry = async (entry) => {
  const key = `audit_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  await idbSet(IDB_AUDIT_STORE, key, { ...(entry || {}), key });
};

const safeReadLocal = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const safeWriteLocal = (key, value) => {
  if (localStorageWriteBlocked) return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    localStorageWriteBlocked = true;
    return false;
  }
};

const createId = (prefix) => {
  const rand = Math.random().toString(36).substr(2, 9);
  return `${prefix}_${Date.now()}_${rand}`;
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const isHexColor = (value) => /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(value || '').trim());
const safeHex = (value, fallback = '#6366f1') => (isHexColor(value) ? String(value).trim() : fallback);

const hexToRgba = (hex, alpha) => {
  const raw = String(hex || '').trim();
  const a = clamp(Number(alpha), 0, 1);
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) return `rgba(0,0,0,${a})`;
  const h = raw.slice(1);
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
};

const normalizeSkillItem = (item, idx = 0) => {
  if (!item) return { id: createId('skill'), name: `Skill ${idx + 1}`, level: 70 };
  if (typeof item === 'string') return { id: createId('skill'), name: item, level: 78 };
  return {
    id: item.id || createId('skill'),
    name: item.name || item.title || `Skill ${idx + 1}`,
    level: clamp(Number(item.level ?? item.proficiency ?? 78), 0, 100),
  };
};
const normalizeProjectItem = (item, idx = 0) => {
  if (!item) return { id: createId('project'), title: `Project ${idx + 1}`, description: '', techStack: [], link: '' };
  return {
    id: item.id || createId('project'),
    title: item.title || `Project ${idx + 1}`,
    description: item.description || item.summary || '',
    techStack: Array.isArray(item.techStack) ? item.techStack : [],
    link: item.link || item.url || '',
  };
};

const normalizeTimelineItem = (item, prefix, idx = 0) => {
  if (!item) return { id: createId(prefix), role: `${prefix} ${idx + 1}`, company: '', period: '', details: '' };
  const role = item.role || item.program || `${prefix} ${idx + 1}`;
  const company = item.company || item.institute || item.institution || '';
  return {
    id: item.id || createId(prefix),
    role,
    program: item.program || role,
    institute: item.institute || item.institution || company,
    company,
    period: item.period || item.range || '',
    details: item.details || item.description || '',
  };
};

const normalizeDocumentStructure = (incoming) => {
  if (!incoming) return { ...INITIAL_DOC };
  const doc = { ...incoming };
  doc.pages = (doc.pages || []).map((page, pageIndex) => {
    const normalizedBlocks = (page?.blocks || []).map((block) => {
      const props = block?.props || {};
      if (block.type === 'skills') {
        const skills = Array.isArray(props.skills) ? props.skills.map((s, i) => normalizeSkillItem(s, i)) : [];
        return { ...block, props: { ...props, skills } };
      }
      if (block.type === 'projects') {
        const projects = Array.isArray(props.projects) ? props.projects.map((p, i) => normalizeProjectItem(p, i)) : [];
        return { ...block, props: { ...props, projects } };
      }
      if (block.type === 'experience') {
        const items = Array.isArray(props.items) ? props.items.map((p, i) => normalizeTimelineItem(p, 'exp', i)) : [];
        return { ...block, props: { ...props, items } };
      }
      if (block.type === 'education') {
        const items = Array.isArray(props.items) ? props.items.map((p, i) => normalizeTimelineItem(p, 'edu', i)) : [];
        return { ...block, props: { ...props, items } };
      }
      return { ...block, props };
    });

    const normalizedElements = Array.isArray(page?.elements) ? page.elements.map((el) => ({ ...el, props: el?.props || {} })) : [];

    return {
      id: page?.id || `page_${pageIndex + 1}`,
      blocks: normalizedBlocks,
      elements: normalizedElements,
      background: page?.background,
      size: page?.size,
      canvas: page?.canvas,
      orientation: page?.orientation,
      imported: page?.imported,
    };
  });

  if (!doc.theme) doc.theme = INITIAL_DOC.theme;
  if (!doc.assets) doc.assets = { images: [] };
  if (!doc.assets.images) doc.assets.images = [];
  if (!doc.quickCreateTemplate) doc.quickCreateTemplate = 'A';
  if (!doc.canvas) doc.canvas = { preset: 'A4' };
  if (doc.importMode !== 'legacy' && doc.importMode !== 'hybrid') doc.importMode = 'legacy';
  if (!doc.importedDocs) doc.importedDocs = [];
  doc.importedDocs = Array.isArray(doc.importedDocs)
    ? doc.importedDocs.map((entry) => ({
      ...entry,
      pageIds: Array.isArray(entry?.pageIds) ? entry.pageIds : [],
    }))
    : [];
  doc.activePageId = doc.activePageId || doc.pages[0]?.id || 'page_1';

  return doc;
};

const CANVAS_PRESETS = {
  A4: { label: 'A4', widthPx: 210 * 3.78, heightPx: 297 * 3.78 },
  WEB: { label: 'Web', widthPx: 1200, heightPx: 1800 },
  WIDE_16_9: { label: '16:9', widthPx: 1280, heightPx: 720 },
  CUSTOM: { label: 'Custom', widthPx: 1280, heightPx: 720 },
};

const PAGE_SIZE_PRESETS = {
  Auto: { label: 'Auto (Detect from file)', widthPx: null, heightPx: null },
  'A4-Portrait': { label: 'A4 Portrait', widthPx: 794, heightPx: 1123 },
  'A4-Landscape': { label: 'A4 Landscape', widthPx: 1123, heightPx: 794 },
  'A3-Portrait': { label: 'A3 Portrait', widthPx: 1123, heightPx: 1587 },
  'A3-Landscape': { label: 'A3 Landscape', widthPx: 1587, heightPx: 1123 },
  'A2-Portrait': { label: 'A2 Portrait', widthPx: 1587, heightPx: 2245 },
  'A2-Landscape': { label: 'A2 Landscape', widthPx: 2245, heightPx: 1587 },
  'A1-Portrait': { label: 'A1 Portrait', widthPx: 2245, heightPx: 3179 },
  'A1-Landscape': { label: 'A1 Landscape', widthPx: 3179, heightPx: 2245 },
  Custom: { label: 'Custom Size', widthPx: null, heightPx: null },
};

const getPageSizePresetPx = (preset, custom) => {
  const key = PAGE_SIZE_PRESETS[preset] ? preset : 'Auto';
  if (key === 'Auto') return null;
  if (key === 'Custom') {
    const widthPx = Number(custom?.widthPx);
    const heightPx = Number(custom?.heightPx);
    if (Number.isFinite(widthPx) && Number.isFinite(heightPx) && widthPx > 0 && heightPx > 0) {
      return { preset: key, widthPx, heightPx };
    }
    return null;
  }
  const p = PAGE_SIZE_PRESETS[key];
  return { preset: key, widthPx: p.widthPx, heightPx: p.heightPx };
};

const getCanvasPresetPx = (preset, custom) => {
  const key = CANVAS_PRESETS[preset] ? preset : 'A4';
  if (key === 'CUSTOM') {
    const widthPx = Number(custom?.widthPx);
    const heightPx = Number(custom?.heightPx);
    if (Number.isFinite(widthPx) && Number.isFinite(heightPx) && widthPx > 0 && heightPx > 0) {
      return { preset: key, widthPx, heightPx };
    }
  }
  const p = CANVAS_PRESETS[key];
  return { preset: key, widthPx: p.widthPx, heightPx: p.heightPx };
};

const INITIAL_DOC = {
  id: '',
  pages: [
    {
      id: 'page_1',
      blocks: [],
      elements: []
    }
  ],
  activePageId: 'page_1',
  importMode: 'legacy',
  canvas: { preset: 'A4' },
  theme: {
    font: 'Inter',
    primaryColor: '#6366f1',
    backgroundColor: '#ffffff'
  },
  quickCreateTemplate: 'A',
  professionTemplate: 'developer',
  assets: { images: [] },
  importedDocs: [],
  updatedAt: new Date().toISOString()
};

const BLOCK_LABELS = {
  hero: 'Hero',
  about: 'About',
  skills: 'Skills',
  projects: 'Projects',
  education: 'Education',
  experience: 'Experience',
  contact: 'Contact',
  text: 'Text',
  image: 'Image',
  divider: 'Divider',
  spacer: 'Spacer'
};

const PROFESSION_TEMPLATES = {
  developer: {
    label: 'Developer (MERN)',
    defaultOrder: ['hero', 'about', 'skills', 'projects', 'experience', 'education', 'contact'],
  },
  designer: {
    label: 'Designer',
    defaultOrder: ['hero', 'about', 'projects', 'skills', 'experience', 'contact'],
  },
  student: {
    label: 'Student / Fresher',
    defaultOrder: ['hero', 'about', 'skills', 'projects', 'education', 'contact'],
  },
  freelancer: {
    label: 'Freelancer',
    defaultOrder: ['hero', 'about', 'projects', 'skills', 'contact'],
  },
};

const buildDefaultProps = (type, seed = {}) => {
  switch (type) {
    case 'hero':
      return {
        title: seed.title || 'Your Name',
        tagline: seed.tagline || 'Creative Professional',
        focus: seed.focus || 'Full Stack Developer',
        avatarUrl: seed.avatarUrl || '',
        summary: seed.summary || 'A short summary about who you are and what you build.',
      };
    case 'about':
      return {
        bio: seed.bio || 'I am a passionate developer with a knack for building scalable applications.',
        highlights: ['Problem Solver', 'Team Player', 'Fast Learner'],
        color: seed.color || '#334155',
        fontSize: seed.fontSize || 16,
      };
    case 'skills':
      return {
        skills: [
          { id: createId('skill'), name: 'React', level: 88 },
          { id: createId('skill'), name: 'JavaScript', level: 86 },
          { id: createId('skill'), name: 'Node.js', level: 80 },
          { id: createId('skill'), name: 'CSS', level: 82 },
          { id: createId('skill'), name: 'HTML', level: 84 },
        ],
      };
    case 'projects':
      return {
        projects: [
          {
            id: createId('project'),
            title: 'Project Alpha',
            description: 'A revolutionary app that solves real-world problems.',
            techStack: ['React', 'Firebase'],
            link: '',
          },
        ],
      };
    case 'education':
      return {
        items: [
          {
            id: createId('edu'),
            program: 'B.Sc. Computer Science',
            institute: 'Tech University',
            period: '2020 - 2024',
            details: 'Graduated with Honors.',
          },
        ],
      };
    case 'experience':
      return {
        items: [
          {
            id: createId('exp'),
            role: 'Software Engineer',
            company: 'Tech Corp',
            period: '2024 - Present',
            details: 'Developing scalable frontend architectures.',
          },
        ],
      };
    case 'contact':
      return {
        email: 'hello@example.com',
        phone: '+1 234 567 890',
        linkedin: '',
        github: '',
        website: '',
      };
    case 'text':
      return {
        text: seed.text || 'Add your text here',
        style: seed.style || 'p', // h1, h2, p
      };
    case 'image':
      return {
        src: seed.src || 'https://via.placeholder.com/400x300',
        caption: seed.caption || '',
        width: '100%'
      };
    default:
      return {};
  }
};

const buildDefaultElementProps = (type, seed = {}) => {
  switch (type) {
    case 'text':
      return {
        variant: seed.variant || 'heading',
        text: seed.text || (seed.variant === 'body' ? 'Body text' : seed.variant === 'subheading' ? 'Subheading' : 'Heading'),
        fontFamily: seed.fontFamily || 'Inter, sans-serif',
        fontSize: seed.fontSize,
        fontWeight: seed.fontWeight,
        color: seed.color || '#0f172a',
        letterSpacing: seed.letterSpacing ?? 0,
        lineHeight: seed.lineHeight ?? 1.2,
        textAlign: seed.textAlign || 'left',
        paddingTop: Number.isFinite(seed.paddingTop) ? seed.paddingTop : 5,
        paddingRight: Number.isFinite(seed.paddingRight) ? seed.paddingRight : 10,
        paddingBottom: Number.isFinite(seed.paddingBottom) ? seed.paddingBottom : 5,
        paddingLeft: Number.isFinite(seed.paddingLeft) ? seed.paddingLeft : 10,
        verticalAlign: seed.verticalAlign || 'top',
      };
    case 'image':
      return {
        src: seed.src || '',
        alt: seed.alt || '',
        imageMeta: seed.imageMeta,
        radius: seed.radius ?? 14,
        shadow: seed.shadow ?? '0 10px 28px rgba(2, 6, 23, 0.18)',
        fit: seed.fit || 'cover',
        position: seed.position || 'center',
      };
    case 'frame':
      return {
        src: seed.src || '',
        alt: seed.alt || '',
        radius: seed.radius ?? 18,
        borderWidth: seed.borderWidth ?? 1,
        borderColor: seed.borderColor || 'rgba(15, 23, 42, 0.12)',
        shadow: seed.shadow ?? '0 12px 32px rgba(2, 6, 23, 0.15)',
        position: seed.position || 'center',
        scale: seed.scale ?? 1,
      };
    case 'shape':
      return {
        shape: seed.shape || 'rect',
        sides: seed.sides ?? 6,
        fill: seed.fill || 'rgba(99, 102, 241, 0.18)',
        borderWidth: seed.borderWidth ?? 0,
        borderColor: seed.borderColor || 'rgba(15, 23, 42, 0.25)',
        opacity: seed.opacity ?? 1,
        radius: seed.radius ?? 16,
        shadow: seed.shadow ?? '0 12px 34px rgba(2, 6, 23, 0.14)',
      };
    case 'line':
      return {
        orientation: seed.orientation || 'horizontal',
        thickness: seed.thickness ?? 2,
        color: seed.color || 'rgba(15, 23, 42, 0.25)',
      };
    case 'button':
      return {
        label: seed.label || 'Button',
        background: seed.background || '#6366f1',
        color: seed.color || '#ffffff',
        radius: seed.radius ?? 12,
        fontFamily: seed.fontFamily || 'Inter, sans-serif',
        fontSize: seed.fontSize ?? 14,
        fontWeight: seed.fontWeight ?? 700,
        letterSpacing: seed.letterSpacing ?? 0,
        borderWidth: seed.borderWidth ?? 0,
        borderColor: seed.borderColor || 'rgba(99, 102, 241, 0.65)',
        shadow: seed.shadow ?? '0 12px 30px rgba(99, 102, 241, 0.24)',
      };
    case 'card':
      return {
        title: seed.title || 'Card Title',
        text: seed.text || 'Drop content here later. This is a visual container.',
        background: seed.background || 'rgba(255, 255, 255, 0.92)',
        radius: seed.radius ?? 18,
        padding: seed.padding ?? 16,
        shadow: seed.shadow ?? '0 16px 40px rgba(2, 6, 23, 0.14)',
        titleColor: seed.titleColor || '#0f172a',
        textColor: seed.textColor || 'rgba(15, 23, 42, 0.72)',
        titleSize: seed.titleSize ?? 16,
        textSize: seed.textSize ?? 13,
      };
    case 'icon':
      return {
        name: seed.name || 'Star',
        color: seed.color || '#6366f1',
      };
    case 'grid':
      return {
        columns: seed.columns ?? 3,
        gap: seed.gap ?? 12,
        count: seed.count ?? 6,
        padding: seed.padding ?? 10,
        radius: seed.radius ?? 18,
      };
    case 'background':
      return {
        opacity: seed.opacity ?? 1,
        radius: seed.radius ?? 0,
        background: seed.background || { type: 'gradient', gradient: 'linear-gradient(135deg, rgba(99, 102, 241, 0.85), rgba(168, 85, 247, 0.85))' },
      };
    case 'section':
      return {
        label: seed.label || 'Section',
        hint: seed.hint || 'Drop elements into this container later.',
        background: seed.background || 'rgba(255, 255, 255, 0.92)',
        radius: seed.radius ?? 18,
        padding: seed.padding ?? 18,
        shadow: seed.shadow ?? '0 16px 40px rgba(2, 6, 23, 0.12)',
      };
    case 'group':
      return {
        label: seed.label || 'Group',
        radius: seed.radius ?? 18,
        children: Array.isArray(seed.children) ? seed.children : [],
      };
    default:
      return {};
  }
};

const buildDefaultElementBox = (type) => {
  switch (type) {
    case 'text':
      return { x: 120, y: 120, w: 420, h: 90 };
    case 'image':
    case 'frame':
      return { x: 120, y: 240, w: 380, h: 240 };
    case 'shape':
      return { x: 140, y: 160, w: 240, h: 160 };
    case 'line':
      return { x: 140, y: 180, w: 420, h: 18 };
    case 'button':
      return { x: 140, y: 200, w: 160, h: 44 };
    case 'card':
      return { x: 120, y: 200, w: 420, h: 200 };
    case 'icon':
      return { x: 140, y: 140, w: 72, h: 72 };
    case 'grid':
      return { x: 120, y: 220, w: 520, h: 260 };
    case 'background':
      return { x: 0, y: 0, w: 1000, h: 1000 };
    case 'section':
      return { x: 120, y: 220, w: 560, h: 260 };
    case 'group':
      return { x: 140, y: 240, w: 520, h: 260 };
    default:
      return { x: 120, y: 120, w: 320, h: 180 };
  }
};

// --- Helper Components ---

const ToolButton = ({ icon, label, isActive, onClick }) => (
  <button
    className={`tool-button ${isActive ? 'active' : ''}`}
    onClick={onClick}
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 6,
      padding: '12px 4px',
      background: isActive ? 'rgba(99, 102, 241, 0.1)' : 'transparent',
      border: 'none',
      color: isActive ? '#818cf8' : '#94a3b8',
      cursor: 'pointer',
      borderRadius: 8,
      width: '100%',
      transition: 'all 0.2s ease'
    }}
  >
    {React.createElement(icon, { size: 20 })}
    <span style={{ fontSize: 10, fontWeight: 500 }}>{label}</span>
  </button>
);

const SidebarPanel = ({ title, children, onClose }) => (
  <div
    className="pb-sidebar-panel"
    role="complementary"
    aria-label={title}
    style={{
      position: 'absolute',
      left: 72, // Sidebar width
      top: 0,
      bottom: 0,
      width: 320,
      background: '#1e1e2e',
      borderRight: '1px solid rgba(255,255,255,0.1)',
      zIndex: 20,
      display: 'flex',
      flexDirection: 'column',
      animation: 'slideIn 0.2s ease-out'
    }}
  >
    <div style={{
      padding: '16px 20px',
      borderBottom: '1px solid rgba(255,255,255,0.05)',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center'
    }}>
      <h3 style={{ margin: 0, fontSize: 16, color: '#f8fafc' }}>{title}</h3>
      {onClose && (
        <button aria-label="Close panel" onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
          <X size={16} />
        </button>
      )}
    </div>
    <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
      {children}
    </div>
  </div>
);

const BlockPreview = ({ label, onClick }) => (
  <div
    onClick={onClick}
    style={{
      padding: 12,
      background: 'rgba(255,255,255,0.05)',
      borderRadius: 8,
      cursor: 'pointer',
      marginBottom: 8,
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      border: '1px solid transparent',
      transition: 'all 0.2s'
    }}
    onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(99, 102, 241, 0.5)'}
    onMouseLeave={e => e.currentTarget.style.borderColor = 'transparent'}
  >
    <div style={{
      width: 32, height: 32,
      background: 'rgba(99, 102, 241, 0.2)',
      borderRadius: 6,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: '#818cf8', fontWeight: 'bold', fontSize: 12
    }}>
      {label.charAt(0)}
    </div>
    <span style={{ color: '#e2e8f0', fontSize: 14 }}>{label}</span>
  </div>
);

const PageThumb = ({ page, index, active, onSelect, onDuplicate, onDelete }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: page.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.7 : 1,
  };
  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        borderRadius: 12,
        border: active ? '1px solid rgba(99, 102, 241, 0.9)' : '1px solid rgba(255,255,255,0.12)',
        background: active ? 'rgba(99, 102, 241, 0.12)' : 'rgba(255,255,255,0.04)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          cursor: 'pointer',
        }}
        onClick={onSelect}
      >
        <div
          {...attributes}
          {...listeners}
          style={{
            width: 20,
            height: 20,
            borderRadius: 6,
            display: 'grid',
            placeItems: 'center',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.1)',
            cursor: 'grab',
          }}
        >
          <GripVertical size={14} style={{ color: '#94a3b8' }} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 13, color: '#e2e8f0' }}>Page {index + 1}</div>
          <div style={{ fontSize: 11, color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {(page.blocks?.length || 0)} sections · {(page.elements?.length || 0)} elements
          </div>
          {page.imported ? (
            <div style={{ marginTop: 4, fontSize: 10, color: '#a5b4fc', fontWeight: 700 }}>
              Imported {String(page.imported.kind || '').toUpperCase()}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={(e) => {
            e.stopPropagation();
            onDuplicate?.();
          }}
          title="Duplicate"
        >
          <Copy size={14} />
        </button>
        <button
          type="button"
          className="icon-btn danger"
          onClick={(e) => {
            e.stopPropagation();
            onDelete?.();
          }}
          title="Delete"
          disabled={false}
        >
          <Trash2 size={14} />
        </button>
      </div>
      <div style={{ padding: 10, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div
          style={{
            width: '100%',
            height: 88,
            borderRadius: 10,
            background: 'rgba(0,0,0,0.22)',
            border: '1px solid rgba(255,255,255,0.08)',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div style={{ position: 'absolute', inset: 10, borderRadius: 8, background: 'rgba(255,255,255,0.06)' }} />
        </div>
      </div>
    </div>
  );
};

const BlockRow = ({ block, index, active, canMoveDown, onSelect, onToggleVisibility, onMoveUp, onMoveDown }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.75 : 1,
  };
  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 10px',
        background: active ? 'rgba(99, 102, 241, 0.2)' : 'rgba(255,255,255,0.05)',
        borderRadius: 6,
        border: active ? '1px solid #6366f1' : '1px solid transparent',
      }}
      onClick={onSelect}
    >
      <div
        {...attributes}
        {...listeners}
        style={{
          width: 20,
          height: 20,
          borderRadius: 6,
          display: 'grid',
          placeItems: 'center',
          background: 'rgba(255,255,255,0.06)',
          border: '1px solid rgba(255,255,255,0.1)',
          cursor: 'grab',
        }}
      >
        <GripVertical size={14} style={{ color: '#64748b' }} />
      </div>
      <span style={{ flex: 1, fontSize: 13, color: '#e2e8f0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {BLOCK_LABELS[block.type]} <span style={{ color: '#64748b', fontSize: 11 }}>#{index + 1}</span>
      </span>

      <button
        onClick={(e) => { e.stopPropagation(); onToggleVisibility?.(); }}
        className="icon-btn"
        style={{ width: 24, height: 24, color: block.visible === false ? '#64748b' : '#818cf8' }}
      >
        {block.visible === false ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <button
          onClick={(e) => { e.stopPropagation(); onMoveUp?.(); }}
          disabled={index === 0}
          style={{ border: 'none', background: 'none', padding: 0, color: '#94a3b8', cursor: index === 0 ? 'default' : 'pointer', opacity: index === 0 ? 0.3 : 1 }}
        >
          <ChevronLeft size={10} style={{ transform: 'rotate(90deg)' }} />
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onMoveDown?.(); }}
          disabled={!canMoveDown}
          style={{ border: 'none', background: 'none', padding: 0, color: '#94a3b8', cursor: canMoveDown ? 'pointer' : 'default', opacity: canMoveDown ? 1 : 0.3 }}
        >
          <ChevronLeft size={10} style={{ transform: 'rotate(-90deg)' }} />
        </button>
      </div>
    </div>
  );
};

const SortableBlockCard = ({ block, isActive, isSelected, onSelect, children }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
    disabled: !isActive,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.7 : 1,
  };
  return (
    <div
      ref={setNodeRef}
      onClick={onSelect}
      style={{
        ...style,
        marginBottom: 24,
        border: !isSelected && isActive ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(99, 102, 241, 0.7)',
        boxShadow:
          isSelected && isActive
            ? '0 16px 40px rgba(99, 102, 241, 0.16)'
            : '0 8px 30px rgba(15, 23, 42, 0.35)',
        cursor: isActive ? 'default' : 'default',
        touchAction: isActive ? 'none' : undefined,
        userSelect: isActive ? 'none' : undefined,
        position: 'relative',
        borderRadius: 16,
        background: 'rgba(255,255,255,0.04)',
        backdropFilter: 'blur(6px)',
        opacity: block.visible === false ? 0.4 : 1,
        filter: block.visible === false ? 'grayscale(100%)' : 'none',
        transition: 'box-shadow 0.2s ease, border-color 0.2s ease, transform 0.2s ease',
      }}
      className="builder-section-card"
    >
      {isActive ? (
        <div className="builder-section-handle" aria-hidden={false}>
          <span>
            <GripVertical size={14} />
            {BLOCK_LABELS[block.type] || 'Section'}
          </span>
          <button
            type="button"
            {...attributes}
            {...listeners}
            onClick={(e) => e.stopPropagation()}
            title="Drag to reorder"
            aria-label="Drag to reorder"
          >
            <GripVertical size={14} />
          </button>
        </div>
      ) : null}
      {children}
    </div>
  );
};

// --- Property Editor Components ---

const EditorField = ({ label, children, hint }) => (
  <div style={{ display: 'grid', gap: 6, marginBottom: 16 }}>
    <label style={{ fontWeight: 600, fontSize: 12, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</label>
    {children}
    {hint ? <small style={{ color: '#64748b', fontSize: 11 }}>{hint}</small> : null}
  </div>
);

const TextInput = (props) => (
  <input
    {...props}
    style={{
      width: '100%',
      padding: '8px 12px',
      borderRadius: 6,
      border: '1px solid rgba(255,255,255,0.1)',
      background: 'rgba(0,0,0,0.2)',
      color: '#e2e8f0',
      outline: 'none',
      fontSize: 14,
      ...props.style
    }}
  />
);

const TextArea = (props) => (
  <textarea
    {...props}
    style={{
      width: '100%',
      padding: '8px 12px',
      borderRadius: 6,
      border: '1px solid rgba(255,255,255,0.1)',
      background: 'rgba(0,0,0,0.2)',
      color: '#e2e8f0',
      outline: 'none',
      fontSize: 14,
      minHeight: 80,
      resize: 'vertical',
      fontFamily: 'inherit',
      ...props.style
    }}
  />
);

const SmallButton = ({ children, onClick, variant = 'outline', disabled, style, ...rest }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    {...rest}
    style={{
      padding: '4px 10px',
      borderRadius: 4,
      border: variant === 'primary' ? 'none' : '1px solid rgba(255,255,255,0.2)',
      background: variant === 'primary' ? '#6366f1' : 'transparent',
      color: variant === 'primary' ? '#fff' : '#e2e8f0',
      fontSize: 12,
      cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.5 : 1,
      ...style
    }}
  >
    {children}
  </button>
);

// --- Main Page Component ---

export default function PortfolioBuilderPage() {
  const { id: portfolioId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  // State
  const [doc, setDoc] = useState(() => ({ ...INITIAL_DOC, id: portfolioId || '' }));
  const [activeTab, setActiveTab] = useState('design');
  const [selectedBlockId, setSelectedBlockId] = useState(null);
  const [selectedElementIds, setSelectedElementIds] = useState([]);
  const [cropElementId, setCropElementId] = useState(null);
  const [zoom, setZoom] = useState(0.8);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [showPageStack, setShowPageStack] = useState(false);
  const [exportAllMenuOpen, setExportAllMenuOpen] = useState(false);
  const [sidebarSaveMenuOpen, setSidebarSaveMenuOpen] = useState(false);
  const [isSavingToDashboard, setIsSavingToDashboard] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [importStatus, setImportStatus] = useState(null);
  const [importPageSizePreset, setImportPageSizePreset] = useState('Auto');
  const [importCustomPageSize, setImportCustomPageSize] = useState({ widthPx: 794, heightPx: 1123 });
  const [saveStatus, setSaveStatus] = useState({ state: 'saved', at: null, error: '' });
  const [historyFlags, setHistoryFlags] = useState({ canUndo: false, canRedo: false });
  const [isNarrow, setIsNarrow] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [versions, setVersions] = useState([]);
  const [supabaseStatus, setSupabaseStatus] = useState({ configured: isSupabaseConfigured, ok: null, reason: '' });
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [bulkImportText, setBulkImportText] = useState('');
  const [bulkImportType, setBulkImportType] = useState('skills');
  const [aiTool, setAiTool] = useState('background');
  const [aiPrompt, setAiPrompt] = useState('Modern developer portfolio background with dark gradient and subtle geometric shapes');
  const [aiThemeMode, setAiThemeMode] = useState('dark');
  const [aiStyleMode, setAiStyleMode] = useState('minimal');
  const [aiColorPreference, setAiColorPreference] = useState('');
  const [aiNoiseLevel, setAiNoiseLevel] = useState(0.15);
  const [aiVariationCount, setAiVariationCount] = useState(3);
  const [aiPatternDensity, setAiPatternDensity] = useState(0.55);
  const [aiVignetteStrength, setAiVignetteStrength] = useState(0.28);
  const [aiTextSafeZone, setAiTextSafeZone] = useState(true);
  const [aiResults, setAiResults] = useState([]);
  const [aiError, setAiError] = useState('');
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiLastGeneratedAt, setAiLastGeneratedAt] = useState(null);
  const [aiSizePreset, setAiSizePreset] = useState('canvas');
  const [aiCustomSize, setAiCustomSize] = useState({ width: 1600, height: 900 });
  const [aiSavedResults, setAiSavedResults] = useState([]);
  const [textToolActive, setTextToolActive] = useState(false);
  const [textToolColor, setTextToolColor] = useState('#0f172a');
  const [textDrawRect, setTextDrawRect] = useState(null);
  const [magicForm, setMagicForm] = useState({
    name: 'Your Name',
    role: 'Full Stack Developer',
    tagline: 'I build clean, scalable web experiences.',
    summary: 'Focused on modern JavaScript, UI polish, and fast delivery.',
    skills: 'React, JavaScript, Node.js, CSS',
    projects: 'Project Alpha - A portfolio-friendly project description.\nProject Beta - Another polished project summary.',
    theme: 'dark',
    style: 'minimal',
  });

  const exportAllMenuRef = useRef(null);
  const sidebarSaveMenuRef = useRef(null);
  const [magicDrafts, setMagicDrafts] = useState([]);
  const { confirm, ConfirmDialog } = useConfirm();

  // Refs
  const historyRef = useRef(new HistoryManager());
  const canvasRef = useRef(null);
  const saveTimerRef = useRef(0);
  const docRef = useRef(null);
  const pageBackgroundRef = useRef(null);
  const textDrawRef = useRef(null);
  const safeDoc = doc || { ...INITIAL_DOC, id: portfolioId || '' };
  const storageNamespace = getStorageNamespace();
  const canvasPreset = safeDoc.canvas?.preset || 'A4';
  const canvasPx = getCanvasPresetPx(canvasPreset, safeDoc.canvas?.custom);

  useEffect(() => {
    docRef.current = doc;
  }, [doc]);

  useEffect(() => {
    if (!exportAllMenuOpen) return undefined;
    const onPointerDown = (e) => {
      const root = exportAllMenuRef.current;
      if (!root) return;
      if (root.contains(e.target)) return;
      setExportAllMenuOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setExportAllMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [exportAllMenuOpen]);

  useEffect(() => {
    if (!sidebarSaveMenuOpen) return undefined;
    const onPointerDown = (e) => {
      const root = sidebarSaveMenuRef.current;
      if (!root) return;
      if (root.contains(e.target)) return;
      setSidebarSaveMenuOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSidebarSaveMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sidebarSaveMenuOpen]);

  useEffect(() => {
    if (activeTab !== 'text' && textToolActive) {
      setTextToolActive(false);
      setTextDrawRect(null);
      textDrawRef.current = null;
    }
  }, [activeTab, textToolActive]);

  // Hydrate stored AI backgrounds and saved variations
  useEffect(() => {
    try {
      const raw = localStorage.getItem(AI_RESULTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.results)) {
          setAiResults(parsed.results);
          setAiLastGeneratedAt(parsed.lastGeneratedAt || null);
        }
      }
    } catch {
      /* ignore */
    }
    try {
      const rawSaved = localStorage.getItem(AI_SAVED_KEY);
      if (rawSaved) {
        const parsedSaved = JSON.parse(rawSaved);
        if (Array.isArray(parsedSaved)) setAiSavedResults(parsedSaved);
      }
    } catch {
      /* ignore */
    }
  }, []);

  // Initialize
  useEffect(() => {
    let cancelled = false;
    const migrateAndNormalize = (loaded) => {
      if (!loaded || typeof loaded !== 'object') return null;
      const nextLoaded = { ...loaded };
      if (!nextLoaded.pages) {
        nextLoaded.pages = [{ id: 'page_1', blocks: nextLoaded.blocks || [] }];
        nextLoaded.activePageId = 'page_1';
        delete nextLoaded.blocks;
      }
      nextLoaded.pages = (nextLoaded.pages || []).map((p, idx) => ({
        id: p?.id || `page_${idx + 1}`,
        blocks: Array.isArray(p?.blocks) ? p.blocks : [],
        elements: Array.isArray(p?.elements) ? p.elements : [],
        background: p?.background,
        canvas: p?.canvas,
        imported: p?.imported,
      }));
      if (!nextLoaded.assets) nextLoaded.assets = { images: [] };
      if (!Array.isArray(nextLoaded.assets.images)) nextLoaded.assets.images = [];
      if (!nextLoaded.quickCreateTemplate) nextLoaded.quickCreateTemplate = 'A';
      if (!nextLoaded.canvas) nextLoaded.canvas = { preset: 'A4' };
      return normalizeDocumentStructure(nextLoaded);
    };

    (async () => {
      const key = scopedDocumentKey(STORAGE_PREFIX, portfolioId);

      const localDoc = safeReadLocal(key);
      if (localDoc) {
        const normalized = migrateAndNormalize(localDoc);
        if (normalized && !cancelled) {
          setDoc(normalized);
          historyRef.current.addState(normalized);
          setHistoryFlags({ canUndo: historyRef.current.canUndo(), canRedo: historyRef.current.canRedo() });
          await idbSet(IDB_DOC_STORE, key, normalized);
          return;
        }
      }

      const idbDoc = await idbGet(IDB_DOC_STORE, key);
      if (idbDoc) {
        const normalized = migrateAndNormalize(idbDoc) || migrateAndNormalize({ ...INITIAL_DOC, id: portfolioId });
        if (!cancelled) {
          setDoc(normalized);
          historyRef.current.addState(normalized);
          setHistoryFlags({ canUndo: historyRef.current.canUndo(), canRedo: historyRef.current.canRedo() });
          safeWriteLocal(key, normalized);
          return;
        }
      }

      let remote = null;
      try {
        remote = await apiRequest(`/api/builder-docs/${encodeURIComponent(portfolioId)}`, { method: 'GET' }, { auth: true });
      } catch {
        remote = null;
      }
      if (remote?.doc) {
        const normalized = migrateAndNormalize(remote.doc);
        if (normalized && !cancelled) {
          setDoc(normalized);
          historyRef.current.addState(normalized);
          setHistoryFlags({ canUndo: historyRef.current.canUndo(), canRedo: historyRef.current.canRedo() });
          safeWriteLocal(key, normalized);
          await idbSet(IDB_DOC_STORE, key, normalized);
          return;
        }
      }

      const newDoc = normalizeDocumentStructure({ ...INITIAL_DOC, id: portfolioId });
      try {
        const pendingTemplateId = window.localStorage.getItem(PENDING_TEMPLATE_KEY);
        if (pendingTemplateId) {
          newDoc.quickCreateTemplate = quickCreateTemplateToType(pendingTemplateId);
          window.localStorage.removeItem(PENDING_TEMPLATE_KEY);
        }
      } catch {
        void 0;
      }

      if (!cancelled) {
        setDoc(newDoc);
        historyRef.current.addState(newDoc);
        setHistoryFlags({ canUndo: historyRef.current.canUndo(), canRedo: historyRef.current.canRedo() });
      }
      safeWriteLocal(key, newDoc);
      await idbSet(IDB_DOC_STORE, key, newDoc);
    })();

    return () => {
      cancelled = true;
    };
  }, [portfolioId]);

  const refreshTemplates = useCallback(async () => {
    try {
      const list = await listTemplates();
      setTemplates(Array.isArray(list) ? list : []);
    } catch (error) {
      console.debug('Failed to load templates, using local storage', error.message || error);
    }
  }, []);

  const refreshVersions = useCallback(async () => {
    if (!portfolioId) return;
    try {
      const list = await listVersions(portfolioId);
      setVersions(Array.isArray(list) ? list : []);
    } catch (error) {
      console.debug('Failed to load versions, using local storage', error.message || error);
    }
  }, [portfolioId]);

  useEffect(() => {
    refreshTemplates();
  }, [refreshTemplates]);

  useEffect(() => {
    let cancelled = false;
    checkSupabaseStatus()
      .then((res) => {
        if (!cancelled) setSupabaseStatus(res);
      })
      .catch((err) => {
        // Silently handle expected Supabase check failures
        if (!cancelled) {
          setSupabaseStatus({
            configured: isSupabaseConfigured,
            ok: false,
            reason: err?.message || 'Supabase check failed.'
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!doc) return;
    refreshVersions();
  }, [doc, refreshVersions]);

  useEffect(() => {
    const mql = window.matchMedia?.('(max-width: 980px)');
    if (!mql) return;
    const apply = () => setIsNarrow(Boolean(mql.matches));
    apply();
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', apply);
      return () => mql.removeEventListener('change', apply);
    }
    mql.addListener(apply);
    return () => mql.removeListener(apply);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.durationMs ?? 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    try {
      localStorage.setItem(
        AI_RESULTS_KEY,
        JSON.stringify({ results: aiResults, lastGeneratedAt: aiLastGeneratedAt })
      );
    } catch {
      /* ignore */
    }
  }, [aiResults, aiLastGeneratedAt]);

  useEffect(() => {
    try {
      localStorage.setItem(AI_SAVED_KEY, JSON.stringify(aiSavedResults));
    } catch {
      /* ignore */
    }
  }, [aiSavedResults]);

  const showToast = useCallback((next) => {
    if (!next) return;
    const normalized = {
      id: createId('toast'),
      type: next.type || 'info',
      message: String(next.message || ''),
      durationMs: next.durationMs,
    };
    setToast(normalized);
  }, []);

  const remoteSyncRef = useRef({ inflight: false, pending: null, attempt: 0, timer: 0 });
  const remoteToastAtRef = useRef(0);

  const persistDoc = useCallback(
    (nextDoc, { syncRemote = true } = {}) => {
      if (!nextDoc || !portfolioId) return false;
      const key = scopedDocumentKey(STORAGE_PREFIX, portfolioId, storageNamespace);

      const payloadBytes = (() => {
        try {
          return new Blob([JSON.stringify(nextDoc)]).size;
        } catch {
          return 0;
        }
      })();

      void appendAuditEntry({
        kind: 'local',
        portfolioId,
        namespace: storageNamespace,
        payloadBytes,
        status: 'attempt',
        at: new Date().toISOString(),
      });

      void (async () => {
        const idbOk = await idbSet(IDB_DOC_STORE, key, nextDoc);
        const localOk = safeWriteLocal(key, nextDoc);

        if (idbOk || localOk) {
          setSaveStatus((s) => ({ ...s, state: 'saved', at: Date.now(), error: '' }));
          void appendAuditEntry({
            kind: 'local',
            portfolioId,
            namespace: storageNamespace,
            payloadBytes,
            status: 'success',
            at: new Date().toISOString(),
            storage: { localStorage: localOk, indexedDb: idbOk },
          });
        } else {
          setSaveStatus({ state: 'error', at: Date.now(), error: 'Failed to save locally.' });
          void appendAuditEntry({
            kind: 'local',
            portfolioId,
            namespace: storageNamespace,
            payloadBytes,
            status: 'failure',
            at: new Date().toISOString(),
            storage: { localStorage: localOk, indexedDb: idbOk },
            error: 'LOCAL_PERSIST_FAILED',
          });
          showToast({ type: 'error', message: 'Auto-save failed locally.' });
          return;
        }

        if (!syncRemote) return;
        if (storageNamespace === 'guest') return;

        const startRemote = async () => {
          const state = remoteSyncRef.current;
          if (state.inflight) return;
          const docToSend = state.pending;
          if (!docToSend) return;
          state.pending = null;
          state.inflight = true;
          state.attempt += 1;
          const attempt = state.attempt;
          setSaveStatus((s) => ({ ...s, state: 'saving', error: '' }));

          try {
            const res = await apiRequest(
              `/api/builder-docs/${encodeURIComponent(portfolioId)}`,
              {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ doc: docToSend, attempt }),
              },
              { auth: true }
            );
            state.inflight = false;
            state.attempt = 0;
            void appendAuditEntry({
              kind: 'remote',
              portfolioId,
              namespace: storageNamespace,
              payloadBytes,
              status: 'success',
              at: new Date().toISOString(),
              requestId: res?.requestId,
              serverRevision: res?.serverRevision,
            });
            setSaveStatus({ state: 'saved', at: Date.now(), error: '' });
            if (state.pending) void startRemote();
          } catch (err) {
            state.inflight = false;
            const message = String(err?.message || 'Sync failed');
            void appendAuditEntry({
              kind: 'remote',
              portfolioId,
              namespace: storageNamespace,
              payloadBytes,
              status: 'failure',
              at: new Date().toISOString(),
              error: message,
              code: err?.code,
              requestId: err?.requestId,
            });

            const cappedPow = Math.min(7, Math.max(0, attempt - 1));
            const baseDelay = Math.min(30000, 600 * 2 ** cappedPow);
            const delay = baseDelay + Math.round(Math.random() * 300);
            setSaveStatus((s) => ({ ...s, state: 'offline', at: Date.now(), error: message }));
            const nowMs = Date.now();
            if (nowMs - remoteToastAtRef.current > 5000) {
              remoteToastAtRef.current = nowMs;
              showToast({ type: 'error', message: 'Offline sync: saved locally, will retry automatically.' });
            }

            if (state.timer) window.clearTimeout(state.timer);
            state.timer = window.setTimeout(() => {
              if (!navigator?.onLine) return;
              void startRemote();
            }, delay);
          }
        };

        remoteSyncRef.current.pending = nextDoc;
        void startRemote();
      })();

      return true;
    },
    [portfolioId, showToast, storageNamespace]
  );

  // History Wrapper
  const updateDoc = useCallback((newDoc, addToHistory = true) => {
    const normalizedDoc = normalizeDocumentStructure(newDoc);
    const updatedDoc = { ...normalizedDoc, updatedAt: new Date().toISOString() };
    setDoc(updatedDoc);
    if (addToHistory) {
      historyRef.current.addState(updatedDoc);
    }
    setHistoryFlags({ canUndo: historyRef.current.canUndo(), canRedo: historyRef.current.canRedo() });
    setSaveStatus((s) => ({ ...s, state: 'saving', error: '' }));
    persistDoc(updatedDoc, { syncRemote: false });
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      persistDoc(updatedDoc, { syncRemote: true });
    }, 250);
  }, [persistDoc]);

  const initialRemoteSyncDoneRef = useRef(false);
  useEffect(() => {
    if (!doc || !portfolioId) return;
    if (initialRemoteSyncDoneRef.current) return;
    initialRemoteSyncDoneRef.current = true;
    persistDoc(doc, { syncRemote: true });
  }, [doc, persistDoc, portfolioId]);

  useEffect(() => {
    const onOnline = () => {
      const current = docRef.current;
      if (current) persistDoc(current, { syncRemote: true });
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [persistDoc]);

  useEffect(() => {
    const syncRef = remoteSyncRef;
    return () => {
      const state = syncRef.current;
      if (state?.timer) window.clearTimeout(state.timer);
    };
  }, []);

  const handleUndo = useCallback(() => {
    const prev = historyRef.current.undo();
    if (!prev) return;
    setDoc(prev);
    setHistoryFlags({ canUndo: historyRef.current.canUndo(), canRedo: historyRef.current.canRedo() });
    persistDoc(prev, { syncRemote: true });
  }, [persistDoc]);

  const handleRedo = useCallback(() => {
    const next = historyRef.current.redo();
    if (!next) return;
    setDoc(next);
    setHistoryFlags({ canUndo: historyRef.current.canUndo(), canRedo: historyRef.current.canRedo() });
    persistDoc(next, { syncRemote: true });
  }, [persistDoc]);

  useEffect(() => {
    return setupKeyboardShortcuts({
      onUndo: handleUndo,
      onRedo: handleRedo,
      onSave: () => {
        if (!doc) return;
        persistDoc(doc);
        showToast({ type: 'success', message: 'Saved.' });
      },
    });
  }, [doc, handleRedo, handleUndo, persistDoc, showToast]);

  // --- Actions ---

  const getActivePage = useCallback(
    () => doc?.pages.find((p) => p.id === doc.activePageId) || doc?.pages[0],
    [doc]
  );

  const getCanvasPxForPage = useCallback((page, overrideOrientation = null) => {
    const sizePreset = page?.size?.preset;
    const sizeWidth = Number(page?.size?.width);
    const sizeHeight = Number(page?.size?.height);
    const sizeOverride =
      sizePreset && sizePreset !== 'Auto' && Number.isFinite(sizeWidth) && Number.isFinite(sizeHeight) && sizeWidth > 0 && sizeHeight > 0
        ? { preset: sizePreset, widthPx: sizeWidth, heightPx: sizeHeight }
        : null;

    const preset = page?.canvas?.preset || doc?.canvas?.preset || 'A4';
    const custom = page?.canvas?.custom || doc?.canvas?.custom;
    const base = sizeOverride || getCanvasPresetPx(preset, custom);
    const rawOrientation = overrideOrientation || page?.orientation || null;
    const orientation = rawOrientation === 'portrait' ? 'vertical' : rawOrientation === 'landscape' ? 'horizontal' : rawOrientation;
    let widthPx = base.widthPx;
    let heightPx = base.heightPx;

    if (orientation === 'horizontal' && widthPx < heightPx) {
      [widthPx, heightPx] = [heightPx, widthPx];
    }
    if (orientation === 'vertical' && heightPx < widthPx) {
      [widthPx, heightPx] = [heightPx, widthPx];
    }

    const resolvedOrientation = widthPx >= heightPx ? 'horizontal' : 'vertical';
    const normalized = orientation || resolvedOrientation;
    return { preset: base.preset, widthPx, heightPx, orientation: normalized === 'vertical' ? 'portrait' : normalized === 'horizontal' ? 'landscape' : normalized };
  }, [doc]);

  const updateActivePage = (patch, addToHistory = true) => {
    if (!doc) return;
    const page = getActivePage();
    if (!page) return;
    const newPages = doc.pages.map((p) => (p.id === page.id ? { ...p, ...patch } : p));
    updateDoc({ ...doc, pages: newPages }, addToHistory);
  };

  const updateActivePageBackground = (backgroundPatch) => {
    const page = getActivePage();
    const nextBackground =
      backgroundPatch === null
        ? null
        : { ...(page?.background || {}), ...(backgroundPatch || {}) };
    updateActivePage({ background: nextBackground });
  };

  const getActiveElements = () => {
    const page = getActivePage();
    return Array.isArray(page?.elements) ? page.elements : [];
  };

  const addElement = (type, seedProps = {}) => {
    if (!doc) return;
    const page = getActivePage();
    const pageCanvasPx = getCanvasPxForPage(page);
    const base = buildDefaultElementBox(type);
    const defaultProps = buildDefaultElementProps(type, seedProps);
    const maxZ = Math.max(0, ...(page?.elements || []).map((e) => e.zIndex ?? 1));
    const size =
      type === 'background'
        ? { x: 0, y: 0, w: pageCanvasPx.widthPx, h: pageCanvasPx.heightPx }
        : base;
    const next = {
      id: createId(type),
      type,
      x: Math.round(size.x),
      y: Math.round(size.y),
      w: Math.round(size.w),
      h: Math.round(size.h),
      rotation: 0,
      zIndex: type === 'background' ? -1000 : maxZ + 1,
      locked: type === 'background',
      visible: true,
      props: defaultProps,
    };
    const nextElements = [...(page?.elements || []), next];
    updateActivePage({ elements: nextElements });
    setSelectedElementIds([next.id]);
    setSelectedBlockId(null);
  };

  const isTextPlacementActive = textToolActive && activeTab === 'text' && !previewMode && !showPageStack;

  const getCanvasPointFromEvent = useCallback(
    (clientX, clientY, pageOverride = null) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const page = pageOverride || getActivePage();
      const pageCanvasPx = getCanvasPxForPage(page);
      const x = (clientX - rect.left) / zoom;
      const y = (clientY - rect.top) / zoom;
      return {
        x: clamp(x, 0, pageCanvasPx.widthPx),
        y: clamp(y, 0, pageCanvasPx.heightPx),
      };
    },
    [getActivePage, getCanvasPxForPage, zoom]
  );

  const finalizeTextDraw = useCallback(
    (start, end) => {
      const latest = docRef.current;
      if (!latest) return;
      const page = latest.pages.find((p) => p.id === latest.activePageId) || latest.pages[0];
      if (!page) return;
      const pageCanvasPx = getCanvasPxForPage(page);

      const minSize = 28;
      let x = Math.min(start.x, end.x);
      let y = Math.min(start.y, end.y);
      let w = Math.abs(end.x - start.x);
      let h = Math.abs(end.y - start.y);

      if (w < minSize || h < minSize) {
        w = 260;
        h = 80;
      }

      const maxZ = Math.max(0, ...(page.elements || []).map((e) => e.zIndex ?? 1));
      const next = {
        id: createId('text'),
        type: 'text',
        x: Math.round(clamp(x, 0, pageCanvasPx.widthPx - w)),
        y: Math.round(clamp(y, 0, pageCanvasPx.heightPx - h)),
        w: Math.round(w),
        h: Math.round(h),
        rotation: 0,
        zIndex: maxZ + 1,
        locked: false,
        visible: true,
        props: {
          ...buildDefaultElementProps('text', { variant: 'body', text: '', color: textToolColor }),
          autoFocus: true,
        },
      };

      const nextPages = latest.pages.map((p) =>
        p.id === page.id ? { ...p, elements: [...(p.elements || []), next] } : p
      );

      updateDoc({ ...latest, pages: nextPages, activePageId: page.id });
      setSelectedElementIds([next.id]);
      setSelectedBlockId(null);
      setActiveTab('edit');
      setIsSidebarOpen(true);
      setTextToolActive(false);
    },
    [getCanvasPxForPage, textToolColor, updateDoc]
  );

  const handleTextPlacementPointerDown = useCallback(
    (e) => {
      if (!isTextPlacementActive) return;
      if (e.target !== e.currentTarget) return;
      const point = getCanvasPointFromEvent(e.clientX, e.clientY);
      if (!point) return;
      e.preventDefault();
      e.stopPropagation();
      textDrawRef.current = { start: point, current: point };
      setTextDrawRect({ x: point.x, y: point.y, w: 1, h: 1 });

      const handleMove = (ev) => {
        const cur = getCanvasPointFromEvent(ev.clientX, ev.clientY);
        if (!cur || !textDrawRef.current) return;
        textDrawRef.current.current = cur;
        const x = Math.min(textDrawRef.current.start.x, cur.x);
        const y = Math.min(textDrawRef.current.start.y, cur.y);
        const w = Math.abs(cur.x - textDrawRef.current.start.x);
        const h = Math.abs(cur.y - textDrawRef.current.start.y);
        setTextDrawRect({ x, y, w, h });
      };

      const handleUp = (ev) => {
        window.removeEventListener('pointermove', handleMove);
        const end = getCanvasPointFromEvent(ev.clientX, ev.clientY);
        const start = textDrawRef.current?.start;
        textDrawRef.current = null;
        setTextDrawRect(null);
        if (start && end) finalizeTextDraw(start, end);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp, { once: true });
    },
    [finalizeTextDraw, getCanvasPointFromEvent, isTextPlacementActive]
  );

  const updateElement = (elementId, patch, addToHistory = true) => {
    if (!doc) return;
    const page = getActivePage();
    const nextElements = (page?.elements || []).map((el) => {
      if (el.id !== elementId) return el;
      const merged = { ...el, ...patch };
      return clampToPageBounds(merged, page);
    });
    updateActivePage({ elements: nextElements }, addToHistory);
  };

  const updateElementProps = (elementId, patch, addToHistory = true) => {
    if (!doc) return;
    const page = getActivePage();
    const nextElements = (page?.elements || []).map((el) =>
      el.id === elementId ? { ...el, props: { ...(el.props || {}), ...(patch || {}) } } : el
    );
    updateActivePage({ elements: nextElements }, addToHistory);
  };

  const deleteElement = (elementId) => {
    if (!doc) return;
    const page = getActivePage();
    const nextElements = (page?.elements || []).filter((el) => el.id !== elementId);
    updateActivePage({ elements: nextElements });
    setSelectedElementIds((prev) => prev.filter((id) => id !== elementId));
  };

  const bringSelectedForward = () => {
    if (!doc) return;
    const [id] = selectedElementIds;
    if (!id) return;
    const els = getActiveElements();
    const target = els.find((e) => e.id === id);
    if (!target) return;
    const maxZ = Math.max(...els.map((e) => e.zIndex ?? 1));
    updateElement(id, { zIndex: maxZ + 1 });
  };

  const sendSelectedBackward = () => {
    if (!doc) return;
    const [id] = selectedElementIds;
    if (!id) return;
    const els = getActiveElements();
    const target = els.find((e) => e.id === id);
    if (!target) return;
    const minZ = Math.min(...els.map((e) => e.zIndex ?? 1));
    updateElement(id, { zIndex: minZ - 1 });
  };

  const autoAlignPage = (addToHistory = true) => {
    if (!doc) return;
    const page = getActivePage();
    if (!page) return;
    const TOP_PAD = 24;
    const GAP = 16;
    const bg = (page.elements || []).filter((el) => el.type === 'background');
    const content = (page.elements || []).filter((el) => el.type !== 'background');
    // Sort top-to-bottom, then left-to-right for reading order
    const sorted = [...content].sort((a, b) => a.y !== b.y ? a.y - b.y : a.x - b.x);
    let cursor = TOP_PAD;
    const aligned = sorted.map((el) => {
      const next = { ...el, y: cursor };
      cursor += (el.h || 40) + GAP;
      return next;
    });
    updateActivePage({ elements: [...bg, ...aligned] }, addToHistory);
    showToast({ type: 'success', message: 'Elements re-aligned from top.' });
  };

  const handleSelectElement = (elementId, additive) => {
    setSelectedElementIds((prev) => {
      if (additive) {
        return prev.includes(elementId) ? prev.filter((id) => id !== elementId) : [...prev, elementId];
      }
      return [elementId];
    });
    setSelectedBlockId(null);
    setCropElementId(null);
    if (activeTab !== 'edit') setActiveTab('edit');
    setIsSidebarOpen(true);
  };

  useEffect(() => {
    if (!cropElementId) return;
    if (!selectedElementIds.includes(cropElementId)) setCropElementId(null);
  }, [cropElementId, selectedElementIds]);

  const clearElementSelection = () => {
    setSelectedElementIds([]);
    setCropElementId(null);
  };

  const updateSelectedBlockBackground = (backgroundPatch) => {
    if (!selectedBlockId) return;
    const page = getActivePage();
    const target = page?.blocks?.find((b) => b.id === selectedBlockId);
    const current = target?.props?.background || null;
    const next =
      backgroundPatch === null ? null : { ...(current || {}), ...(backgroundPatch || {}) };
    updateBlockProps(selectedBlockId, { background: next });
  };

  const addBlock = (type, props = {}) => {
    if (!doc) return;
    const page = getActivePage();
    const defaultProps = buildDefaultProps(type, props);
    const newBlock = {
      id: createId(type),
      type,
      props: { ...defaultProps, ...props },
      order: page.blocks.length,
      visible: true,
    };

    const newPages = doc.pages.map((p) => {
      if (p.id === page.id) {
        return { ...p, blocks: [...p.blocks, newBlock] };
      }
      return p;
    });

    updateDoc({ ...doc, pages: newPages });
    setSelectedElementIds([]);
    setSelectedBlockId(newBlock.id);
    setActiveTab('edit');
    setIsSidebarOpen(true);
  };

  const updateBlockProps = (blockId, newProps) => {
    if (!doc) return;
    const page = getActivePage();
    const newPages = doc.pages.map(p => {
      if (p.id === page.id) {
        const newBlocks = p.blocks.map(b =>
          b.id === blockId ? { ...b, props: { ...b.props, ...newProps } } : b
        );
        return { ...p, blocks: newBlocks };
      }
      return p;
    });
    updateDoc({ ...doc, pages: newPages });
  };

  const deleteBlock = (blockId) => {
    if (!doc) return;
    const page = getActivePage();
    const newPages = doc.pages.map(p => {
      if (p.id === page.id) {
        return { ...p, blocks: p.blocks.filter(b => b.id !== blockId) };
      }
      return p;
    });
    updateDoc({ ...doc, pages: newPages });
    if (selectedBlockId === blockId) setSelectedBlockId(null);
  };

  const toggleBlockVisibility = (blockId) => {
    if (!doc) return;
    const page = getActivePage();
    const newPages = doc.pages.map(p => {
      if (p.id === page.id) {
        const newBlocks = p.blocks.map(b =>
          b.id === blockId ? { ...b, visible: b.visible === false ? true : false } : b
        );
        return { ...p, blocks: newBlocks };
      }
      return p;
    });
    updateDoc({ ...doc, pages: newPages });
  };

  const reorderBlock = (blockId, direction) => {
    if (!doc) return;
    const page = getActivePage();
    const blocks = [...page.blocks];
    const idx = blocks.findIndex(b => b.id === blockId);
    if (idx === -1) return;

    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= blocks.length) return;

    [blocks[idx], blocks[targetIdx]] = [blocks[targetIdx], blocks[idx]];
    blocks.forEach((b, i) => b.order = i);

    const newPages = doc.pages.map(p => {
      if (p.id === page.id) return { ...p, blocks };
      return p;
    });
    updateDoc({ ...doc, pages: newPages });
  };

  const applyProfessionLayout = async (professionKey) => {
    const template = PROFESSION_TEMPLATES[professionKey];
    if (!template || !doc) return;

    // confirm before overwriting if there are blocks
    if (getActivePage().blocks.length > 0) {
      const confirmed = await confirm({
        title: 'Replace page content',
        message: 'This will replace your current page content. Continue?',
        confirmText: 'Replace',
      });
      if (!confirmed) return;
    }

    const page = getActivePage();
    const newBlocks = template.defaultOrder.map((type, i) => {
      const defaultProps = buildDefaultProps(type);
      return {
        id: createId(type),
        type,
        props: defaultProps,
        order: i,
        visible: true
      };
    });

    const newPages = doc.pages.map(p => {
      if (p.id === page.id) return { ...p, blocks: newBlocks };
      return p;
    });

    updateDoc({ ...doc, professionTemplate: professionKey, pages: newPages });
  };

  const captureFullCanvas = async (element) => {
    if (!element) return null;
    const exportId = `export_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    element.setAttribute('data-export-id', exportId);
    const explicitWidth = Number.parseFloat(element.style?.width || '') || 0;
    const explicitHeight = Number.parseFloat(element.style?.height || '') || 0;
    const scrollWidth = Math.max(Math.round(explicitWidth), element.scrollWidth || 0, element.clientWidth || 0);
    const scrollHeight = Math.max(Math.round(explicitHeight), element.scrollHeight || 0, element.clientHeight || 0);

    try {
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        width: scrollWidth,
        height: scrollHeight,
        windowWidth: scrollWidth,
        windowHeight: scrollHeight,
        onclone: (clonedDoc) => {
          const cloned = clonedDoc.querySelector(`[data-export-id="${exportId}"]`);
          if (cloned) {
            cloned.style.transform = 'none';
            cloned.style.overflow = 'visible';
            cloned.style.width = `${scrollWidth}px`;
            cloned.style.height = `${scrollHeight}px`;
          }
          const shell = cloned?.closest('.ce-page-shell');
          if (shell) {
            shell.style.overflow = 'visible';
          }
        },
      });
      return canvas;
    } finally {
      element.removeAttribute('data-export-id');
    }
  };

  const downloadDataUrl = (dataUrl, filename) => {
    try {
      const idx = String(dataUrl || '').indexOf(',');
      if (idx < 0) throw new Error('Invalid data URL');
      const header = String(dataUrl).slice(0, idx).toLowerCase();
      const mimeMatch = header.match(/data:([^;]+)/);
      const mimeType = mimeMatch?.[1] || 'application/octet-stream';
      const bytes = dataUrlToBytes(dataUrl);
      const blob = new Blob([bytes], { type: mimeType });
      downloadBlob(blob, filename);
    } catch (e) {
      void e;
      const a = document.createElement('a');
      a.href = String(dataUrl || '');
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };

  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 10_000);
  };

  const appendCanvasToPdf = (pdf, canvas, { startNewPage } = {}) => {
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 24;
    const contentWidth = pageWidth - margin * 2;
    const contentHeight = pageHeight - margin * 2;

    const scale = contentWidth / canvas.width;
    const sliceHeightPx = Math.max(1, Math.floor(contentHeight / scale));

    let yOffsetPx = 0;
    let sliceIndex = 0;
    let addNewPage = Boolean(startNewPage);

    while (yOffsetPx < canvas.height) {
      const remainingPx = canvas.height - yOffsetPx;
      const currentSliceHeightPx = Math.min(sliceHeightPx, remainingPx);

      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = currentSliceHeightPx;
      const ctx = sliceCanvas.getContext('2d');
      if (!ctx) break;

      ctx.drawImage(canvas, 0, yOffsetPx, canvas.width, currentSliceHeightPx, 0, 0, canvas.width, currentSliceHeightPx);

      const imgData = sliceCanvas.toDataURL('image/png');
      const sliceHeightPt = currentSliceHeightPx * scale;

      if (addNewPage || sliceIndex > 0) pdf.addPage();
      pdf.addImage(imgData, 'PNG', margin, margin, contentWidth, sliceHeightPt);

      yOffsetPx += currentSliceHeightPx;
      sliceIndex += 1;
      addNewPage = true;
    }
  };

  const exportCanvasToPdf = (canvas, filename) => {
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    appendCanvasToPdf(pdf, canvas, { startNewPage: false });
    const blob = pdf.output('blob');
    downloadBlob(blob, filename);
  };

  const base64ToBytes = (b64) => {
    const bin = atob(String(b64 || ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };

  const dataUrlToBytes = (dataUrl) => {
    const idx = String(dataUrl || '').indexOf(',');
    if (idx < 0) return new Uint8Array();
    return base64ToBytes(String(dataUrl).slice(idx + 1));
  };

  const buildPptxFromSlideImages = async ({ slides, widthPx, heightPx, filename }) => {
    const EMU_PER_PX = 914400 / 96;
    const cx = Math.max(1, Math.round(widthPx * EMU_PER_PX));
    const cy = Math.max(1, Math.round(heightPx * EMU_PER_PX));
    const slideCount = slides.length;

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
  ${Array.from({ length: slideCount })
    .map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`)
    .join('\n  ')}
</Types>`;

    const relsRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

    const created = new Date().toISOString();
    const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${String(filename || 'Export')}</dc:title>
  <dc:creator>Portfolio Builder</dc:creator>
  <cp:lastModifiedBy>Portfolio Builder</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${created}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${created}</dcterms:modified>
</cp:coreProperties>`;

    const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Portfolio Builder</Application>
  <DocSecurity>0</DocSecurity>
  <ScaleCrop>false</ScaleCrop>
  <HeadingPairs>
    <vt:vector size="2" baseType="variant">
      <vt:variant>
        <vt:lpstr>Slides</vt:lpstr>
      </vt:variant>
      <vt:variant>
        <vt:i4>${slideCount}</vt:i4>
      </vt:variant>
    </vt:vector>
  </HeadingPairs>
  <TitlesOfParts>
    <vt:vector size="${slideCount}" baseType="lpstr">
      ${Array.from({ length: slideCount })
        .map((_, i) => `<vt:lpstr>Slide ${i + 1}</vt:lpstr>`)
        .join('\n      ')}
    </vt:vector>
  </TitlesOfParts>
</Properties>`;

    const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">
  <p:sldMasterIdLst>
    <p:sldMasterId id="2147483648" r:id="rId1"/>
  </p:sldMasterIdLst>
  <p:sldIdLst>
    ${Array.from({ length: slideCount })
      .map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${2 + i}"/>`)
      .join('\n    ')}
  </p:sldIdLst>
  <p:sldSz cx="${cx}" cy="${cy}" type="custom"/>
  <p:notesSz cx="6858000" cy="9144000"/>
  <p:defaultTextStyle/>
</p:presentation>`;

    const presRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  ${Array.from({ length: slideCount })
    .map((_, i) => `<Relationship Id="rId${2 + i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`)
    .join('\n  ')}
</Relationships>`;

    const theme1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme">
  <a:themeElements>
    <a:clrScheme name="Office">
      <a:dk1><a:srgbClr val="000000"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1F2937"/></a:dk2>
      <a:lt2><a:srgbClr val="F8FAFC"/></a:lt2>
      <a:accent1><a:srgbClr val="6366F1"/></a:accent1>
      <a:accent2><a:srgbClr val="22C55E"/></a:accent2>
      <a:accent3><a:srgbClr val="F59E0B"/></a:accent3>
      <a:accent4><a:srgbClr val="EF4444"/></a:accent4>
      <a:accent5><a:srgbClr val="06B6D4"/></a:accent5>
      <a:accent6><a:srgbClr val="A855F7"/></a:accent6>
      <a:hlink><a:srgbClr val="2563EB"/></a:hlink>
      <a:folHlink><a:srgbClr val="4F46E5"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office">
      <a:majorFont>
        <a:latin typeface="Calibri"/>
      </a:majorFont>
      <a:minorFont>
        <a:latin typeface="Calibri"/>
      </a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Office">
      <a:fillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
      </a:fillStyleLst>
      <a:lnStyleLst>
        <a:ln w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>
        <a:ln w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>
        <a:ln w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>
      </a:lnStyleLst>
      <a:effectStyleLst>
        <a:effectStyle><a:effectLst/></a:effectStyle>
        <a:effectStyle><a:effectLst/></a:effectStyle>
        <a:effectStyle><a:effectLst/></a:effectStyle>
      </a:effectStyleLst>
      <a:bgFillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
      </a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`;

    const slideMaster1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst>
    <p:sldLayoutId id="1" r:id="rId1"/>
  </p:sldLayoutIdLst>
  <p:txStyles>
    <p:titleStyle><a:lvl1pPr/></p:titleStyle>
    <p:bodyStyle><a:lvl1pPr/></p:bodyStyle>
    <p:otherStyle><a:lvl1pPr/></p:otherStyle>
  </p:txStyles>
</p:sldMaster>`;

    const slideMasterRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`;

    const slideLayout1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`;

    const slideLayoutRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;

    const buildSlideXml = (imageRelId) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      <p:pic>
        <p:nvPicPr>
          <p:cNvPr id="2" name="Image"/>
          <p:cNvPicPr/>
          <p:nvPr/>
        </p:nvPicPr>
        <p:blipFill>
          <a:blip r:embed="${imageRelId}"/>
          <a:stretch><a:fillRect/></a:stretch>
        </p:blipFill>
        <p:spPr>
          <a:xfrm>
            <a:off x="0" y="0"/>
            <a:ext cx="${cx}" cy="${cy}"/>
          </a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        </p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;

    const buildSlideRels = (imageIndex) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image${imageIndex}.png"/>
</Relationships>`;

    const zip = new JSZip();
    zip.file('[Content_Types].xml', contentTypes);
    zip.folder('_rels').file('.rels', relsRels);
    zip.folder('docProps').file('core.xml', coreXml);
    zip.folder('docProps').file('app.xml', appXml);

    const ppt = zip.folder('ppt');
    ppt.file('presentation.xml', presentationXml);
    ppt.folder('_rels').file('presentation.xml.rels', presRels);
    ppt.folder('theme').file('theme1.xml', theme1Xml);
    ppt.folder('slideMasters').file('slideMaster1.xml', slideMaster1Xml);
    ppt.folder('slideMasters').folder('_rels').file('slideMaster1.xml.rels', slideMasterRels);
    ppt.folder('slideLayouts').file('slideLayout1.xml', slideLayout1Xml);
    ppt.folder('slideLayouts').folder('_rels').file('slideLayout1.xml.rels', slideLayoutRels);

    const slidesFolder = ppt.folder('slides');
    const slidesRelsFolder = slidesFolder.folder('_rels');
    const mediaFolder = ppt.folder('media');

    for (let i = 0; i < slides.length; i++) {
      slidesFolder.file(`slide${i + 1}.xml`, buildSlideXml('rId2'));
      slidesRelsFolder.file(`slide${i + 1}.xml.rels`, buildSlideRels(i + 1));
      mediaFolder.file(`image${i + 1}.png`, slides[i], { binary: true });
    }

    const blob = await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    });
    downloadBlob(blob, filename);
  };

  const handleExport = async () => {
    if (!canvasRef.current) return;
    const element = canvasRef.current;

    // Add export class to handle print styles if needed
    element.classList.add('pdf-export-mode');

    try {
      const canvas = await captureFullCanvas(element);
      if (!canvas) throw new Error('Failed to capture canvas.');
      exportCanvasToPdf(canvas, `portfolio-${portfolioId}.pdf`);
      showToast({ type: 'success', message: 'Exported PDF.' });
    } catch (err) {
      console.error("Export failed", err);
      showToast({ type: 'error', message: 'Export failed.' });
      alert("Failed to export PDF.");
    } finally {
      element.classList.remove('pdf-export-mode');
    }
  };

  const buildDashboardSavePayload = useCallback(() => {
    const currentDoc = docRef.current || doc || {};
    const firstPage = Array.isArray(currentDoc.pages) ? currentDoc.pages[0] : null;
    const heroBlock = Array.isArray(firstPage?.blocks)
      ? firstPage.blocks.find((b) => b?.type === 'hero')
      : null;
    const title =
      String(heroBlock?.props?.name || '').trim() ||
      String(heroBlock?.props?.title || '').trim() ||
      `Portfolio ${portfolioId || ''}`.trim();

    return {
      title,
      portfolioData: {
        id: currentDoc.id || portfolioId || '',
        activePageId: currentDoc.activePageId || '',
        quickCreateTemplate: currentDoc.quickCreateTemplate || 'A',
        theme: currentDoc.theme || {},
        canvas: currentDoc.canvas || {},
        pages: Array.isArray(currentDoc.pages) ? currentDoc.pages : [],
        assets: currentDoc.assets || {},
      },
      timestamp: new Date().toISOString(),
    };
  }, [doc, portfolioId]);

  const handleSaveToDashboard = useCallback(async () => {
    if (isSavingToDashboard) return;
    try {
      setIsSavingToDashboard(true);
      const currentUserId = String(user?.id || '').trim();
      if (!currentUserId) throw new Error('You need to be logged in to save.');
      const payload = buildDashboardSavePayload();
      await savePortfolioToDashboard({
        userId: currentUserId,
        portfolioData: payload.portfolioData,
        timestamp: payload.timestamp,
        title: payload.title,
      });
      setSidebarSaveMenuOpen(false);
      showToast({ type: 'success', message: 'Portfolio saved successfully' });
    } catch (err) {
      const message = String(err?.message || 'Failed to save portfolio.');
      showToast({ type: 'error', message });
    } finally {
      setIsSavingToDashboard(false);
    }
  }, [buildDashboardSavePayload, isSavingToDashboard, user?.id]);

  const handleExportAllPagesAs = async (format) => {
    if (!doc) return;
    const prevShowPageStack = showPageStack;
    setShowPageStack(true);

    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

    const pageNodes = Array.from(document.querySelectorAll('.ce-page'));
    if (pageNodes.length === 0) {
      showToast({ type: 'error', message: 'No pages to export.' });
      setShowPageStack(prevShowPageStack);
      return;
    }

    pageNodes.forEach((node) => node.classList.add('pdf-export-mode'));

    try {
      const normalized = String(format || 'pdf').toLowerCase();
      if (normalized === 'pdf') {
        const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
        let captured = 0;

        for (let i = 0; i < pageNodes.length; i++) {
          const canvas = await captureFullCanvas(pageNodes[i]);
          if (!canvas) continue;
          appendCanvasToPdf(pdf, canvas, { startNewPage: i > 0 });
          captured += 1;
        }

        if (!captured) throw new Error('Failed to capture pages.');
        const blob = pdf.output('blob');
        downloadBlob(blob, `portfolio-${portfolioId || 'export'}-all.pdf`);
        showToast({ type: 'success', message: 'Exported all pages as PDF.' });
        return;
      }

      if (normalized === 'png' || normalized === 'img' || normalized === 'jpeg' || normalized === 'jpg') {
        const ext = normalized === 'jpeg' || normalized === 'jpg' ? 'jpg' : 'png';
        const mime = ext === 'jpg' ? 'image/jpeg' : 'image/png';
        const quality = ext === 'jpg' ? 0.92 : undefined;

        for (let i = 0; i < pageNodes.length; i++) {
          const canvas = await captureFullCanvas(pageNodes[i]);
          if (!canvas) continue;
          const dataUrl = ext === 'jpg' ? canvas.toDataURL(mime, quality) : canvas.toDataURL(mime);
          downloadDataUrl(dataUrl, `portfolio-${portfolioId || 'export'}-page-${i + 1}.${ext}`);
        }
        showToast({ type: 'success', message: `Exported all pages as ${ext.toUpperCase()}.` });
        return;
      }

      if (normalized === 'pptx') {
        const captures = [];
        for (let i = 0; i < pageNodes.length; i++) {
          const canvas = await captureFullCanvas(pageNodes[i]);
          if (!canvas) continue;
          const page = doc.pages[i];
          const pageCanvasPx = page ? getCanvasPxForPage(page) : null;
          captures.push({
            canvas,
            widthPx: Math.max(1, Math.round(Number(pageCanvasPx?.widthPx) || Math.round(canvas.width / 2))),
            heightPx: Math.max(1, Math.round(Number(pageCanvasPx?.heightPx) || Math.round(canvas.height / 2))),
          });
        }
        if (captures.length === 0) throw new Error('Failed to capture pages.');

        const sizeCounts = new Map();
        captures.forEach((c) => {
          const key = `${c.widthPx}x${c.heightPx}`;
          sizeCounts.set(key, (sizeCounts.get(key) || 0) + 1);
        });
        const dominantKey = Array.from(sizeCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || `${captures[0].widthPx}x${captures[0].heightPx}`;
        const [widthPxRaw, heightPxRaw] = String(dominantKey).split('x').map((n) => Number(n) || 0);
        const widthPx = Math.max(1, Math.round(widthPxRaw || captures[0].widthPx));
        const heightPx = Math.max(1, Math.round(heightPxRaw || captures[0].heightPx));

        const slides = captures.map((c) => {
          if (c.widthPx === widthPx && c.heightPx === heightPx) {
            return dataUrlToBytes(c.canvas.toDataURL('image/png'));
          }

          const target = document.createElement('canvas');
          const upscale = 2;
          target.width = Math.max(1, Math.round(widthPx * upscale));
          target.height = Math.max(1, Math.round(heightPx * upscale));
          const ctx = target.getContext('2d');
          if (!ctx) return dataUrlToBytes(c.canvas.toDataURL('image/png'));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, target.width, target.height);
          const fit = Math.min(target.width / c.canvas.width, target.height / c.canvas.height);
          const drawW = Math.max(1, Math.round(c.canvas.width * fit));
          const drawH = Math.max(1, Math.round(c.canvas.height * fit));
          const dx = Math.round((target.width - drawW) / 2);
          const dy = Math.round((target.height - drawH) / 2);
          ctx.drawImage(c.canvas, 0, 0, c.canvas.width, c.canvas.height, dx, dy, drawW, drawH);
          return dataUrlToBytes(target.toDataURL('image/png'));
        });

        await buildPptxFromSlideImages({
          slides,
          widthPx,
          heightPx,
          filename: `portfolio-${portfolioId || 'export'}-all.pptx`,
        });
        showToast({ type: 'success', message: 'Exported all pages as PPTX.' });
        return;
      }

      showToast({ type: 'error', message: 'Unsupported export format.' });
    } catch (err) {
      console.error('Export all failed', err);
      showToast({ type: 'error', message: 'Export all failed.' });
    } finally {
      pageNodes.forEach((node) => node.classList.remove('pdf-export-mode'));
      setShowPageStack(prevShowPageStack);
    }
  };

  const handleSaveTemplate = async () => {
    if (!doc) return;
    const name = window.prompt('Template name');
    if (!name) return;
    const list = await saveTemplate({ name, doc });
    setTemplates(list);
    showToast({ type: 'success', message: 'Template saved.' });
  };

  const handleApplyTemplate = (tpl) => {
    if (!tpl?.doc) return;
    const applied = { ...tpl.doc, id: doc?.id || portfolioId, updatedAt: new Date().toISOString() };
    updateDoc(applied);
    showToast({ type: 'success', message: 'Template applied.' });
  };

  const persistVersionSnapshot = useCallback(async (label = 'Autosave') => {
    if (!docRef.current) return;
    const list = await saveVersion({ portfolioId: docRef.current.id || portfolioId, doc: docRef.current, label });
    setVersions(list);
  }, [portfolioId]);

  const handleSaveVersion = () => {
    persistVersionSnapshot('Manual save');
    showToast({ type: 'success', message: 'Version saved.' });
  };

  useEffect(() => {
    if (!doc) return undefined;
    const timer = window.setTimeout(() => {
      persistVersionSnapshot('Autosave');
    }, 60000);
    return () => window.clearTimeout(timer);
  }, [doc, persistVersionSnapshot]);

  const handleShareLink = async () => {
    if (!doc) return;
    try {
      const token = await createShareToken(doc, storageNamespace);
      const url = `${window.location.origin}/p/${token}`;
      await navigator.clipboard?.writeText(url);
      showToast({ type: 'success', message: 'Share link copied.' });
    } catch (error) {
      console.warn('Share link failed', error);
      showToast({ type: 'error', message: 'Failed to create share link.' });
    }
  };

  const handleBulkImportApply = () => {
    const latest = docRef.current;
    if (!latest) return;
    const text = bulkImportText.trim();
    if (!text) return;
    const page = latest.pages.find((p) => p.id === latest.activePageId) || latest.pages[0];
    if (!page) return;
    const items = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
    let blocks = [...(page.blocks || [])];

    if (bulkImportType === 'skills') {
      let target = blocks.find((b) => b.type === 'skills');
      if (!target) {
        target = { id: createId('skills'), type: 'skills', order: blocks.length, visible: true, props: buildDefaultProps('skills') };
        blocks = [...blocks, target];
      }
      const nextSkills = Array.from(new Set([...(target.props?.skills || []), ...items]));
      target = { ...target, props: { ...(target.props || {}), skills: nextSkills } };
      blocks = blocks.map((b) => (b.id === target.id ? target : b));
      showToast({ type: 'success', message: 'Skills imported.' });
    } else if (bulkImportType === 'projects') {
      let target = blocks.find((b) => b.type === 'projects');
      if (!target) {
        target = { id: createId('projects'), type: 'projects', order: blocks.length, visible: true, props: buildDefaultProps('projects') };
        blocks = [...blocks, target];
      }
      const existing = Array.isArray(target.props?.projects) ? target.props.projects : [];
      const mapped = items.map((line) => {
        const [title, description] = line.split(' - ');
        return {
          id: createId('proj'),
          title: title || line,
          description: description || '',
          techStack: [],
          link: '',
        };
      });
      target = { ...target, props: { ...(target.props || {}), projects: [...existing, ...mapped] } };
      blocks = blocks.map((b) => (b.id === target.id ? target : b));
      showToast({ type: 'success', message: 'Projects imported.' });
    }

    const newPage = { ...page, blocks };
    const newDoc = {
      ...latest,
      pages: latest.pages.map((p) => (p.id === newPage.id ? newPage : p)),
    };
    updateDoc(newDoc);
    setBulkImportOpen(false);
    setBulkImportText('');
  };

  const handleClearCanvas = async () => {
    if (!doc) return;
    const page = getActivePage();
    if (!page) return;
    const confirmed = await confirm({
      title: 'Clear page',
      message: 'Clear all content on the current page? This cannot be undone.',
      confirmText: 'Clear',
    });
    if (!confirmed) return;

    const clearedPage = {
      ...page,
      blocks: [],
      elements: [],
      background: null,
      imported: undefined,
    };
    const nextPages = doc.pages.map((p) => (p.id === page.id ? clearedPage : p));
    const nextImportedDocs = (doc.importedDocs || [])
      .map((entry) => ({
        ...entry,
        pageIds: (entry.pageIds || []).filter((id) => id !== page.id),
      }))
      .filter((entry) => (entry.pageIds || []).length > 0);

    updateDoc({ ...doc, pages: nextPages, importedDocs: nextImportedDocs });
    setSelectedBlockId(null);
    setSelectedElementIds([]);
    setCropElementId(null);
    showToast({ type: 'success', message: 'Canvas cleared.' });
  };

  const addPage = () => {
    if (!doc) return;
    const newPageId = `page_${doc.pages.length + 1}`;
    const presetPx = getPageSizePresetPx(importPageSizePreset, importCustomPageSize);
    const newPage = {
      id: newPageId,
      blocks: [],
      elements: [],
      ...(presetPx
        ? {
          size: { preset: importPageSizePreset, width: presetPx.widthPx, height: presetPx.heightPx },
          canvas: { preset: 'CUSTOM', custom: { widthPx: presetPx.widthPx, heightPx: presetPx.heightPx } },
          orientation: presetPx.widthPx >= presetPx.heightPx ? 'landscape' : 'portrait',
        }
        : null),
    };
    const newPages = [...doc.pages, newPage];
    updateDoc({ ...doc, pages: newPages, activePageId: newPageId });
    showToast({ type: 'success', message: 'Page added.' });
  };

  const deletePage = async (pageId) => {
    if (!doc) return;
    const confirmed = await confirm({
      title: 'Delete page',
      message: 'Are you sure you want to delete this page?',
      confirmText: 'Delete',
    });
    if (!confirmed) return;

    const remainingPages = doc.pages.filter((p) => p.id !== pageId);
    const nextImportedDocs = (doc.importedDocs || [])
      .map((entry) => ({
        ...entry,
        pageIds: (entry.pageIds || []).filter((id) => id !== pageId),
      }))
      .filter((entry) => (entry.pageIds || []).length > 0);

    const pages = remainingPages.length > 0
      ? remainingPages
      : [{ id: 'page_1', blocks: [], elements: [] }];

    const nextActiveId = pages.find((p) => p.id === doc.activePageId)?.id || pages[0].id;

    updateDoc({ ...doc, pages, importedDocs: nextImportedDocs, activePageId: nextActiveId });
    setSelectedBlockId(null);
    setSelectedElementIds([]);
    setCropElementId(null);
    showToast({ type: 'success', message: 'Page deleted.' });
  };

  const duplicatePage = (pageId) => {
    if (!doc) return;
    const idx = doc.pages.findIndex((p) => p.id === pageId);
    if (idx === -1) return;
    const src = doc.pages[idx];
    const clone = JSON.parse(JSON.stringify(src));
    const newPageId = `page_${doc.pages.length + 1}`;
    clone.id = newPageId;
    clone.imported = undefined;
    clone.blocks = (clone.blocks || []).map((b) => ({ ...b, id: createId(b.type || 'block') }));
    clone.elements = (clone.elements || []).map((e) => ({
      ...e,
      id: createId(e.type || 'element'),
      meta: e?.meta?.importedDocId ? { ...e.meta, importedDocId: null } : e.meta,
    }));
    const nextPages = [...doc.pages.slice(0, idx + 1), clone, ...doc.pages.slice(idx + 1)];
    updateDoc({ ...doc, pages: nextPages, activePageId: newPageId });
    showToast({ type: 'success', message: 'Page duplicated.' });
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const handlePagesDragEnd = (event) => {
    if (!doc) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = doc.pages.findIndex((p) => p.id === active.id);
    const newIndex = doc.pages.findIndex((p) => p.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const nextPages = arrayMove(doc.pages, oldIndex, newIndex);
    updateDoc({ ...doc, pages: nextPages });
  };

  const handleBlocksDragEnd = (event) => {
    if (!doc) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const page = getActivePage();
    if (!page) return;
    const oldIndex = page.blocks.findIndex((b) => b.id === active.id);
    const newIndex = page.blocks.findIndex((b) => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const nextBlocks = arrayMove(page.blocks, oldIndex, newIndex).map((b, i) => ({ ...b, order: i }));
    const newPages = doc.pages.map((p) => (p.id === page.id ? { ...p, blocks: nextBlocks } : p));
    updateDoc({ ...doc, pages: newPages });
  };

  const reorderBlocksForPage = (pageId, activeId, overId) => {
    if (!doc) return;
    if (!overId || activeId === overId) return;
    const page = doc.pages.find((p) => p.id === pageId);
    if (!page) return;
    const oldIndex = page.blocks.findIndex((b) => b.id === activeId);
    const newIndex = page.blocks.findIndex((b) => b.id === overId);
    if (oldIndex === -1 || newIndex === -1) return;
    const nextBlocks = arrayMove(page.blocks, oldIndex, newIndex).map((b, i) => ({ ...b, order: i }));
    const newPages = doc.pages.map((p) => (p.id === page.id ? { ...p, blocks: nextBlocks } : p));
    updateDoc({ ...doc, pages: newPages });
  };

  const handleBlocksDragEndForPage = (pageId, event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    reorderBlocksForPage(pageId, active.id, over.id);
  };

  const handleBlocksDragOverForPage = (pageId, event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    reorderBlocksForPage(pageId, active.id, over.id);
  };

  const readImageMeta = (uri) =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ widthPx: img.naturalWidth || 0, heightPx: img.naturalHeight || 0 });
      img.onerror = () => resolve({ widthPx: 0, heightPx: 0 });
      img.src = uri;
    });

  const addImageAssets = (files) => {
    if (!doc) return;
    const list = Array.from(files || []);
    if (list.length === 0) return;
    showToast({ type: 'success', message: `Uploading ${list.length} image${list.length === 1 ? '' : 's'}…`, durationMs: 1600 });
    list.forEach((file) => {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const uri = String(ev.target?.result || '');
        const meta = await readImageMeta(uri);
        const nextAsset = {
          id: createId('asset'),
          kind: 'image',
          name: file.name,
          uri,
          mime: file.type || '',
          widthPx: meta.widthPx,
          heightPx: meta.heightPx,
          createdAt: new Date().toISOString(),
        };
        const latest = docRef.current;
        if (!latest) return;
        updateDoc({ ...latest, assets: { ...latest.assets, images: [...(latest.assets?.images || []), nextAsset] } });
      };
      reader.readAsDataURL(file);
    });
  };

  const clampToPageBounds = (el, pageOverride = null) => {
    const targetPage = pageOverride || getActivePage();
    const px = getCanvasPxForPage(targetPage);
    return constrainToCanvas(el, px);
  };

  const constrainToCanvas = (el, canvasPx) => {
    if (!canvasPx) return el;
    const maxW = Math.max(1, Math.round(canvasPx.widthPx));
    const maxH = Math.max(1, Math.round(canvasPx.heightPx));
    const rawW = Math.max(1, Math.round(el.w || 1));
    const rawH = Math.max(1, Math.round(el.h || 1));
    const scale = Math.min(1, maxW / rawW, maxH / rawH);
    const w = Math.min(maxW, Math.max(1, Math.round(rawW * scale)));
    const h = Math.min(maxH, Math.max(1, Math.round(rawH * scale)));
    const x = clamp(Math.round((el.x || 0) * scale), 0, Math.max(0, maxW - w));
    const y = clamp(Math.round((el.y || 0) * scale), 0, Math.max(0, maxH - h));
    return { ...el, x, y, w, h };
  };

  const getPageOrientation = (page) => {
    if (!page) return 'portrait';
    const px = getCanvasPxForPage(page);
    return px.orientation || (px.widthPx >= px.heightPx ? 'landscape' : 'portrait');
  };

  const remapElementsForCanvas = (elements, fromCanvas, toCanvas) => {
    if (!fromCanvas || !toCanvas) return elements || [];
    const sx = toCanvas.widthPx / fromCanvas.widthPx;
    const sy = toCanvas.heightPx / fromCanvas.heightPx;
    const scale = Math.min(sx, sy);
    const offsetX = (toCanvas.widthPx - fromCanvas.widthPx * scale) / 2;
    const offsetY = (toCanvas.heightPx - fromCanvas.heightPx * scale) / 2;

    return (elements || []).map((el) => {
      const next = {
        ...el,
        x: Math.round(el.x * scale + offsetX),
        y: Math.round(el.y * scale + offsetY),
        w: Math.max(1, Math.round(el.w * scale)),
        h: Math.max(1, Math.round(el.h * scale)),
      };
      if (el.type === 'text') {
        const fontSize = el.props?.fontSize;
        if (Number.isFinite(Number(fontSize))) {
          next.props = { ...(el.props || {}), fontSize: Math.max(8, Math.round(Number(fontSize) * scale)) };
        }
      }
      if (el.type === 'line') {
        const thickness = el.props?.thickness;
        if (Number.isFinite(Number(thickness))) {
          next.props = { ...(next.props || el.props || {}), thickness: Math.max(1, Math.round(Number(thickness) * scale)) };
        }
      }
      return next;
    });
  };

  const handleSetPageOrientation = (pageId, orientation) => {
    if (!doc || !pageId) return;
    const page = doc.pages.find((p) => p.id === pageId);
    if (!page) return;
    const currentOrientation = getPageOrientation(page);
    if (currentOrientation === orientation) return;

    const fromCanvas = getCanvasPxForPage(page);
    const toCanvas = getCanvasPxForPage(page, orientation);
    let nextElements = remapElementsForCanvas(page.elements || [], fromCanvas, toCanvas);
    let nextImported = page.imported;

    if (page.imported?.sourceSize && Number.isFinite(page.imported?.scaleApplied)) {
      const sourceSize = page.imported.sourceSize;
      const prevScale = Number(page.imported.scaleApplied) || 1;
      const prevOffsetX = Number(page.imported.offsetX) || 0;
      const prevOffsetY = Number(page.imported.offsetY) || 0;
      const nextScale = Math.min(toCanvas.widthPx / sourceSize.widthPx, toCanvas.heightPx / sourceSize.heightPx);
      const nextOffsetX = (toCanvas.widthPx - sourceSize.widthPx * nextScale) / 2;
      const nextOffsetY = (toCanvas.heightPx - sourceSize.heightPx * nextScale) / 2;

      nextElements = (page.elements || []).map((el) => {
        const origX = (el.x - prevOffsetX) / prevScale;
        const origY = (el.y - prevOffsetY) / prevScale;
        const origW = el.w / prevScale;
        const origH = el.h / prevScale;
        const next = {
          ...el,
          x: Math.round(origX * nextScale + nextOffsetX),
          y: Math.round(origY * nextScale + nextOffsetY),
          w: Math.max(1, Math.round(origW * nextScale)),
          h: Math.max(1, Math.round(origH * nextScale)),
        };
        if (el.type === 'text') {
          const fontSize = el.props?.fontSize;
          if (Number.isFinite(Number(fontSize))) {
            const origFont = Number(fontSize) / prevScale;
            next.props = { ...(el.props || {}), fontSize: Math.max(8, Math.round(origFont * nextScale)) };
          }
        }
        if (el.type === 'line') {
          const thickness = el.props?.thickness;
          if (Number.isFinite(Number(thickness))) {
            const origThickness = Number(thickness) / prevScale;
            next.props = { ...(next.props || el.props || {}), thickness: Math.max(1, Math.round(origThickness * nextScale)) };
          }
        }
        return next;
      });

      nextImported = {
        ...(page.imported || {}),
        scaleApplied: nextScale,
        offsetX: nextOffsetX,
        offsetY: nextOffsetY,
        orientation,
      };
    }
    const nextCanvas = { preset: 'CUSTOM', custom: { widthPx: toCanvas.widthPx, heightPx: toCanvas.heightPx } };

    const nextPages = doc.pages.map((p) =>
      p.id === page.id
        ? { ...p, orientation, canvas: nextCanvas, elements: nextElements, imported: nextImported }
        : p
    );

    updateDoc({ ...doc, pages: nextPages }, true);
  };

  const removeImportedDocument = (importedDocId) => {
    if (!doc || !importedDocId) return;
    const nextPages = doc.pages
      .map((page) => {
        const remainingElements = (page.elements || []).filter((el) => el?.meta?.importedDocId !== importedDocId);
        const remainingBlocks = page.blocks || [];
        const keepPage = page.imported?.docId === importedDocId ? remainingElements.length > 0 || remainingBlocks.length > 0 : true;
        if (!keepPage) return null;
        const nextImported = page.imported?.docId === importedDocId ? undefined : page.imported;
        return { ...page, elements: remainingElements, imported: nextImported };
      })
      .filter(Boolean);

    const safePages = nextPages.length > 0 ? nextPages : [{ id: 'page_1', blocks: [], elements: [] }];
    const nextImportedDocs = (doc.importedDocs || []).filter((entry) => entry.id !== importedDocId);
    const nextActive = safePages.find((p) => p.id === doc.activePageId)?.id || safePages[0]?.id;

    updateDoc({ ...doc, pages: safePages, importedDocs: nextImportedDocs, activePageId: nextActive });
    setSelectedElementIds([]);
    setSelectedBlockId(null);
    showToast({ type: 'success', message: 'Imported document removed.' });
  };

  const handleRemoveImportedDocument = async (importedDocId, name) => {
    const confirmed = await confirm({
      title: 'Remove imported content',
      message: `Remove all content imported from "${name || 'document'}"? This can be undone.`,
      confirmText: 'Remove',
    });
    if (!confirmed) return;
    removeImportedDocument(importedDocId);
  };

  const handleDropAssetOnCanvas = (raw, point) => {
    if (!doc) return;
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    if (!data?.assetId) return;
    const asset = doc.assets?.images?.find((a) => a.id === data.assetId);
    if (!asset) return;
    const page = getActivePage();
    const pageCanvasPx = getCanvasPxForPage(page);
    const maxZ = Math.max(0, ...(page?.elements || []).map((e) => e.zIndex ?? 1));
    const aw = Number(asset.widthPx) || 0;
    const ah = Number(asset.heightPx) || 0;
    const maxW = Math.max(180, Math.round(pageCanvasPx.widthPx * 0.7));
    const maxH = Math.max(180, Math.round(pageCanvasPx.heightPx * 0.7));
    const scale = aw > 0 && ah > 0 ? Math.min(1, maxW / aw, maxH / ah) : 1;
    const w = aw > 0 ? Math.max(18, Math.round(aw * scale)) : 360;
    const h = ah > 0 ? Math.max(18, Math.round(ah * scale)) : 240;
    const next = {
      id: createId('image'),
      type: 'image',
      x: Math.round(point.x - w / 2),
      y: Math.round(point.y - h / 2),
      w,
      h,
      rotation: 0,
      zIndex: maxZ + 1,
      locked: false,
      visible: true,
      props: buildDefaultElementProps('image', { src: asset.uri, fit: 'contain', imageMeta: { widthPx: aw, heightPx: ah } }),
    };
    updateActivePage({ elements: [...(page?.elements || []), next] });
    setSelectedElementIds([next.id]);
    setSelectedBlockId(null);

    // Enable element interactions immediately after placing an image.
    if (activeTab !== 'elements') setActiveTab('elements');
    setIsSidebarOpen(true);
  };

  const importFileAsPage = (file) => {
    if (!doc || !file) return;
    const ext = String(file.name || '').split('.').pop()?.toLowerCase();
    const isPptx = ext === 'pptx';
    const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext);

    if (!isPptx && !isImage) {
      showToast({ type: 'error', message: 'Unsupported file format. Please import PPTX or an image.' });
      return;
    }

    if (isPptx) {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const latest = docRef.current;
        if (!latest) return;
        const kind = 'pptx';
        const importMode = latest.importMode === 'hybrid' ? 'hybrid' : 'legacy';
        const docId = createId(kind);
        try {
          setImportStatus({ phase: 'reading', current: 0, total: 0, name: file.name });
          const buf = ev.target?.result;
          if (!buf || !(buf instanceof ArrayBuffer)) {
            showToast({ type: 'error', message: 'Unable to read PPTX file.' });
            setImportStatus(null);
            return;
          }

          const onProgress = (p) => setImportStatus({ ...(p || {}), name: file.name });
          const result =
            importMode === 'hybrid'
              ? await importPptxHybrid(buf, { onProgress })
              : await importPptxToEditablePages(buf, { onProgress });

          const pagesToAdd = (result.pages || []).map((p, idx) => {
            const fallbackCanvas = getCanvasPxForPage(getActivePage());
            const pageSourceSize = p.pageSizePx || p.slideSizePx || result?.slideSizePx || result?.pageSizePx || fallbackCanvas;
            const hasSourceSize = Boolean(p.pageSizePx || p.slideSizePx || result?.slideSizePx || result?.pageSizePx);
            const presetPx = getPageSizePresetPx(importPageSizePreset, importCustomPageSize);
            const forcedTargetCanvas = presetPx ? { widthPx: Math.round(presetPx.widthPx), heightPx: Math.round(presetPx.heightPx) } : null;
            const autoTargetCanvas = hasSourceSize
              ? { widthPx: Math.round(pageSourceSize.widthPx), heightPx: Math.round(pageSourceSize.heightPx) }
              : getCanvasPxForPage(getActivePage(), pageSourceSize.widthPx >= pageSourceSize.heightPx ? 'landscape' : 'portrait');
            const targetCanvas = forcedTargetCanvas || autoTargetCanvas;
            const shouldScaleToFit = Boolean(forcedTargetCanvas) || !hasSourceSize;
            const scale = shouldScaleToFit ? Math.min(targetCanvas.widthPx / pageSourceSize.widthPx, targetCanvas.heightPx / pageSourceSize.heightPx) : 1;
            const offsetX = shouldScaleToFit ? (targetCanvas.widthPx - pageSourceSize.widthPx * scale) / 2 : 0;
            const offsetY = shouldScaleToFit ? (targetCanvas.heightPx - pageSourceSize.heightPx * scale) / 2 : 0;
            const pageOrientation = targetCanvas.widthPx >= targetCanvas.heightPx ? 'landscape' : 'portrait';
            const pageId = `page_${docRef.current.pages.length + idx + 1}_${p.slideIndex ?? idx}`;
            const elements = (p.elements || []).map((el) => {
              const scaled = {
                ...el,
                id: createId(el.type || 'el'),
                x: Math.round((el.x || 0) * scale + offsetX),
                y: Math.round((el.y || 0) * scale + offsetY),
                w: Math.max(4, Math.round((el.w || el.width || 0) * scale)),
                h: Math.max(4, Math.round((el.h || el.height || 0) * scale)),
              };
              const baseProps = buildDefaultElementProps(el.type || 'card', el.props || {});
              const mergedProps = { ...baseProps, ...(scaled.props || {}) };
              mergedProps.importDocId = docId;
              mergedProps.importKind = importMode === 'hybrid' ? `${kind}-hybrid` : kind;
              if (Number.isFinite(Number(mergedProps.fontSize))) {
                mergedProps.fontSize = Math.max(8, Math.round(Number(mergedProps.fontSize) * scale));
              }
              ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'].forEach((key) => {
                if (Number.isFinite(Number(mergedProps[key]))) {
                  mergedProps[key] = Math.max(0, Math.round(Number(mergedProps[key]) * scale));
                }
              });
              scaled.props = mergedProps;
              return shouldScaleToFit ? constrainToCanvas(scaled, targetCanvas) : scaled;
            });

            return {
              id: pageId,
              blocks: [],
              elements,
              size: { preset: forcedTargetCanvas ? importPageSizePreset : 'Auto', width: targetCanvas.widthPx, height: targetCanvas.heightPx },
              canvas: { preset: 'CUSTOM', custom: { widthPx: targetCanvas.widthPx, heightPx: targetCanvas.heightPx } },
              orientation: pageOrientation,
              imported: {
                kind,
                name: file.name,
                docId,
                slideIndex: p.slideIndex ?? idx,
                scaleApplied: scale,
                sourceSize: pageSourceSize,
                originalWidth: pageSourceSize.widthPx,
                originalHeight: pageSourceSize.heightPx,
                orientation: pageOrientation,
                offsetX,
                offsetY,
              },
            };
          });

          if (pagesToAdd.length === 0) {
            showToast({ type: 'error', message: 'No slides found in PPTX.' });
            setImportStatus(null);
            return;
          }

          const importedEntry = {
            id: docId,
            kind,
            name: file.name,
            createdAt: new Date().toISOString(),
            pageIds: pagesToAdd.map((p) => p.id),
          };

          const nextDoc = {
            ...docRef.current,
            pages: [...docRef.current.pages, ...pagesToAdd],
            importedDocs: [...(docRef.current.importedDocs || []), importedEntry],
            activePageId: pagesToAdd[0].id,
          };
          updateDoc(nextDoc);
          setSelectedElementIds([]);
          setSelectedBlockId(null);
          showToast({
            type: 'success',
            message: `Imported ${pagesToAdd.length} slide${pagesToAdd.length === 1 ? '' : 's'} as editable content.`,
          });
        } catch {
          showToast({ type: 'error', message: 'Failed to import PPTX. The file may be corrupted or unsupported.' });
        } finally {
          setImportStatus(null);
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = async (ev) => {
      const uri = String(ev.target?.result || '');
      const latest = docRef.current;
      if (!latest) return;
      const newPageId = `page_${latest.pages.length + 1}`;

      const meta = await readImageMeta(uri);
      if (meta.widthPx > 4000 || meta.heightPx > 4000) {
        showToast({ type: 'info', message: 'Large image imported. Performance may be slower.', durationMs: 2200 });
      }
      const imgEl = {
        id: createId('image'),
        type: 'image',
        x: 0,
        y: 0,
        w: Math.max(1, meta.widthPx || 1280),
        h: Math.max(1, meta.heightPx || 720),
        rotation: 0,
        zIndex: 1,
        locked: false,
        visible: true,
        props: buildDefaultElementProps('image', { src: uri, fit: 'contain', imageMeta: meta }),
      };
      const newPage = {
        id: newPageId,
        blocks: [],
        elements: [imgEl],
        canvas: { preset: 'CUSTOM', custom: { widthPx: imgEl.w, heightPx: imgEl.h } },
        imported: { kind: 'image', name: file.name },
      };
      updateDoc({ ...latest, pages: [...latest.pages, newPage], activePageId: newPageId });
      setSelectedElementIds([imgEl.id]);
      setSelectedBlockId(null);
      showToast({ type: 'success', message: 'Image imported as a new page.' });
    };
    reader.readAsDataURL(file);
  };

  const aiSuggestions = useMemo(
    () => [
      {
        label: 'Modern MERN dark portfolio',
        prompt: 'Modern MERN dark portfolio',
        theme: 'dark',
        style: 'minimal',
        color: '#6366f1',
      },
      {
        label: 'Creative student pastel site',
        prompt: 'Creative student pastel site',
        theme: 'light',
        style: 'creative',
        color: '#a78bfa',
      },
      {
        label: 'Clean corporate developer profile',
        prompt: 'Clean corporate developer profile',
        theme: 'dark',
        style: 'corporate',
        color: '#38bdf8',
      },
      {
        label: 'Minimal freelancer website',
        prompt: 'Minimal freelancer website',
        theme: 'light',
        style: 'minimal',
        color: '#6366f1',
      },
      {
        label: 'Bold startup landing portfolio',
        prompt: 'Bold startup landing portfolio with layered gradients and clean CTA space',
        theme: 'dark',
        style: 'creative',
        color: '#f43f5e',
      },
      {
        label: 'Elegant data engineer profile',
        prompt: 'Elegant data engineer profile background with structured grid feel and subtle neon accents',
        theme: 'dark',
        style: 'corporate',
        color: '#22d3ee',
      },
      {
        label: 'Glassmorphism product designer page',
        prompt: 'Glassmorphism product designer page background with soft pastel blur and modern depth',
        theme: 'light',
        style: 'futuristic',
        color: '#a78bfa',
      },
    ],
    []
  );

  const aiThemeCards = useMemo(
    () => [
      {
        id: 'dark',
        name: 'Dark',
        description: 'Softer midnight UI with subtle glow.',
        gradient: 'linear-gradient(135deg, rgba(2, 6, 23, 0.9), rgba(79, 70, 229, 0.8), rgba(168, 85, 247, 0.75))',
      },
      {
        id: 'light',
        name: 'Light',
        description: 'Clean surface with airy contrast.',
        gradient: 'linear-gradient(135deg, rgba(255,255,255,0.95), rgba(226,232,240,0.95), rgba(99,102,241,0.55))',
      },
    ],
    []
  );

  const aiStyleCards = useMemo(
    () => [
      {
        id: 'minimal',
        name: 'Minimal',
        description: 'Subtle gradients, calm shapes, premium whitespace.',
        gradient: 'linear-gradient(135deg, rgba(99,102,241,0.75), rgba(148,163,184,0.25), rgba(255,255,255,0.06))',
      },
      {
        id: 'creative',
        name: 'Creative',
        description: 'Vibrant blobs, playful energy, bold color.',
        gradient: 'linear-gradient(135deg, rgba(244,114,182,0.85), rgba(34,211,238,0.7), rgba(167,139,250,0.85))',
      },
      {
        id: 'corporate',
        name: 'Corporate',
        description: 'Crisp blue polish, confident and structured.',
        gradient: 'linear-gradient(135deg, rgba(29,78,216,0.9), rgba(56,189,248,0.7), rgba(15,23,42,0.25))',
      },
      {
        id: 'futuristic',
        name: 'Futuristic',
        description: 'Neon accents, soft noise, modern sci-fi vibe.',
        gradient: 'linear-gradient(135deg, rgba(14,165,233,0.9), rgba(34,197,94,0.7), rgba(167,139,250,0.85))',
      },
    ],
    []
  );

  const aiPresetCards = useMemo(() => {
    const base = Array.isArray(aiSuggestions) ? aiSuggestions : [];
    return base.map((p, index) => {
      const key = `${p.label || p.prompt || 'preset'}-${index}`;
      const res = generateBackgroundVariations({
        prompt: p.prompt,
        theme: p.theme,
        style: p.style,
        colorPreference: p.color,
        noiseLevel: 0.16,
        width: 720,
        height: 420,
        count: 1,
      });
      const variation = res.ok ? res.variations?.[0] : null;
      return {
        id: key,
        name: p.label,
        prompt: p.prompt,
        theme: p.theme,
        style: p.style,
        color: p.color,
        variation,
      };
    });
  }, [aiSuggestions]);

  const validateHexColor = (hex) => {
    if (!hex) return false;
    return /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(String(hex).trim());
  };

  const expandHex = (hex) => {
    if (!validateHexColor(hex)) return null;
    const v = String(hex).trim();
    if (v.length === 4) {
      const [_, r, g, b] = v;
      return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    return v.toLowerCase();
  };

  const cssColorToHex = (value) => {
    try {
      if (typeof document === 'undefined') return null;
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = value;
      const out = ctx.fillStyle;
      return expandHex(out);
    } catch {
      return null;
    }
  };

  const isCssColor = (value) => {
    const v = String(value || '').trim();
    if (!v) return false;
    if (validateHexColor(v)) return true;
    if (typeof CSS !== 'undefined' && CSS.supports?.('color', v)) return true;
    return Boolean(cssColorToHex(v));
  };

  const normalizeCssColor = (value, fallback = '#6366f1') => (isCssColor(value) ? value : fallback);

  const safeColorInputValue = (value, fallback = '#6366f1') => {
    const v = String(value || '').trim();
    if (!v) return expandHex(fallback) || '#6366f1';
    if (validateHexColor(v)) return expandHex(v);
    const resolved = cssColorToHex(v);
    return resolved || expandHex(fallback) || '#6366f1';
  };

  const getAiTargetSize = useCallback(() => {
    const preset = aiSizePreset || 'canvas';
    if (preset === 'a4') return { width: 210 * 3.78 * 2, height: 297 * 3.78 * 2 };
    if (preset === 'widescreen') return { width: 1920, height: 1080 };
    if (preset === 'square') return { width: 1600, height: 1600 };
    if (preset === 'custom') {
      const w = Number(aiCustomSize.width) || 1600;
      const h = Number(aiCustomSize.height) || 900;
      return { width: Math.max(400, w), height: Math.max(400, h) };
    }
    return { width: Math.round(canvasPx.widthPx * 2), height: Math.round(canvasPx.heightPx * 2) };
  }, [aiCustomSize.height, aiCustomSize.width, aiSizePreset, canvasPx.heightPx, canvasPx.widthPx]);

  const fetchAiBackgrounds = async (payload) => {
    const endpoint = import.meta.env.VITE_AI_BG_ENDPOINT;
    if (!endpoint) {
      return generateBackgroundVariations(payload);
    }
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const text = await res.text();
        return { ok: false, reason: text || 'AI service returned an error' };
      }
      const json = await res.json();
      if (!json?.variations) return { ok: false, reason: 'Invalid AI response' };
      return { ok: true, variations: json.variations };
    } catch (error) {
      return { ok: false, reason: error?.message || 'AI request failed' };
    }
  };

  const generateAiBackgrounds = useCallback(async () => {
    const prompt = String(aiPrompt || '').trim();
    const safeNoise = clamp(Number(aiNoiseLevel) || 0, 0, 1);
    const parsedCount = Number(aiVariationCount);
    const safeVariationCount = clamp(Number.isFinite(parsedCount) ? Math.round(parsedCount) : 3, 1, 6);
    const parsedDensity = Number(aiPatternDensity);
    const safePatternDensity = clamp(Number.isFinite(parsedDensity) ? parsedDensity : 0.55, 0, 1);
    const parsedVignette = Number(aiVignetteStrength);
    const safeVignetteStrength = clamp(Number.isFinite(parsedVignette) ? parsedVignette : 0.28, 0, 1);
    const safeTextSafeZone = Boolean(aiTextSafeZone);
    if (!prompt) {
      setAiError('Prompt cannot be empty. Choose a preset or type a prompt.');
      showToast({ type: 'error', message: 'Enter a prompt before generating.' });
      return;
    }
    if (aiColorPreference && !validateHexColor(aiColorPreference)) {
      setAiError('Color must be a valid hex (e.g., #6366f1).');
      showToast({ type: 'error', message: 'Enter a valid hex color.' });
      return;
    }

    setIsGeneratingAi(true);
    setAiError('');
    const { width, height } = getAiTargetSize();
    const promptHints = [];
    if (safeTextSafeZone) promptHints.push('clean center area for readable text overlays');
    if (safePatternDensity <= 0.3) promptHints.push('low visual density and sparse details');
    if (safePatternDensity >= 0.75) promptHints.push('rich layered composition with more shapes');
    if (safeVignetteStrength >= 0.55) promptHints.push('noticeable edge vignette for depth');
    const effectivePrompt = promptHints.length ? `${prompt}. ${promptHints.join('. ')}.` : prompt;
    try {
      const res = await fetchAiBackgrounds({
        prompt: effectivePrompt,
        basePrompt: prompt,
        theme: aiThemeMode,
        style: aiStyleMode,
        colorPreference: aiColorPreference,
        noiseLevel: safeNoise,
        patternDensity: safePatternDensity,
        vignetteStrength: safeVignetteStrength,
        textSafeZone: safeTextSafeZone,
        width,
        height,
        count: safeVariationCount,
      });
      if (!res.ok) {
        setAiResults([]);
        setAiError(res.reason || 'Unable to generate backgrounds');
        showToast({ type: 'error', message: res.reason || 'Generation failed. Try again.' });
        return;
      }
      const normalizedVariations = Array.isArray(res.variations)
        ? res.variations.map((variation, idx) => {
          const variationNoise = Number(variation?.noiseLevel);
          const variationDensity = Number(variation?.patternDensity);
          const variationVignette = Number(variation?.vignetteStrength);
          return {
            ...variation,
            id: variation?.id || `ai_bg_${Date.now()}_${idx}`,
            prompt: variation?.prompt || prompt,
            theme: variation?.theme || aiThemeMode,
            style: variation?.style || aiStyleMode,
            colorPreference: variation?.colorPreference ?? aiColorPreference,
            noiseLevel: Number.isFinite(variationNoise) ? clamp(variationNoise, 0, 1) : safeNoise,
            patternDensity: Number.isFinite(variationDensity) ? clamp(variationDensity, 0, 1) : safePatternDensity,
            vignetteStrength: Number.isFinite(variationVignette) ? clamp(variationVignette, 0, 1) : safeVignetteStrength,
            textSafeZone: typeof variation?.textSafeZone === 'boolean' ? variation.textSafeZone : safeTextSafeZone,
            width: variation?.width || width,
            height: variation?.height || height,
          };
        })
        : [];
      setAiResults(normalizedVariations);
      setAiLastGeneratedAt(Date.now());
    } finally {
      setIsGeneratingAi(false);
    }
  }, [
    aiColorPreference,
    aiNoiseLevel,
    aiPatternDensity,
    aiPrompt,
    aiStyleMode,
    aiTextSafeZone,
    aiThemeMode,
    aiVariationCount,
    aiVignetteStrength,
    getAiTargetSize,
    showToast,
  ]);

  const applyAiBackgroundToPage = (variation) => {
    if (!variation) return;
    updateActivePageBackground({
      type: 'background',
      source: 'ai-generated',
      prompt: variation.prompt,
      asset: variation.asset,
      style: {
        opacity: 1,
        blur: 0,
        overlayColor: aiThemeMode === 'dark' ? '#000000' : '#ffffff',
        overlayOpacity: 0,
      },
      meta: {
        theme: variation.theme,
        style: variation.style,
        colorPreference: variation.colorPreference,
        noiseLevel: variation.noiseLevel,
        patternDensity: variation.patternDensity,
        vignetteStrength: variation.vignetteStrength,
        textSafeZone: variation.textSafeZone,
        width: variation.width,
        height: variation.height,
        variationId: variation.id,
      },
      createdAt: variation.createdAt,
    });
  };

  const handleSaveAiResult = (variation) => {
    if (!variation) return;
    setAiSavedResults((prev) => {
      const exists = prev.find((v) => v.id === variation.id);
      if (exists) return prev;
      return [...prev, variation];
    });
    showToast({ type: 'success', message: 'Background saved locally.' });
  };

  const handleRemoveAiResult = (id) => {
    setAiResults((prev) => prev.filter((v) => v.id !== id));
  };

  const applyAiBackgroundToBlock = (blockId, variation) => {
    if (!doc || !blockId || !variation) return;
    updateBlockProps(blockId, {
      background: {
        type: 'background',
        source: 'ai-generated',
        prompt: variation.prompt,
        asset: variation.asset,
        style: {
          opacity: 1,
          blur: 0,
          overlayColor: aiThemeMode === 'dark' ? '#000000' : '#ffffff',
          overlayOpacity: 0,
        },
        meta: {
          theme: variation.theme,
          style: variation.style,
          colorPreference: variation.colorPreference,
          noiseLevel: variation.noiseLevel,
          patternDensity: variation.patternDensity,
          vignetteStrength: variation.vignetteStrength,
          textSafeZone: variation.textSafeZone,
          width: variation.width,
          height: variation.height,
          variationId: variation.id,
        },
        createdAt: variation.createdAt,
      },
    });
  };

  const ensureHeroBlockId = () => {
    const page = getActivePage();
    const existing = page?.blocks?.find((b) => b.type === 'hero');
    if (existing) return existing.id;
    const defaultProps = buildDefaultProps('hero', { title: magicForm.name, tagline: magicForm.tagline, focus: magicForm.role, summary: magicForm.summary });
    const newHero = { id: createId('hero'), type: 'hero', props: defaultProps, order: 0, visible: true };
    const blocks = [newHero, ...(page?.blocks || []).map((b, i) => ({ ...b, order: i + 1 }))];
    updateActivePage({ blocks });
    return newHero.id;
  };

  const generateMagicDrafts = () => {
    const base = {
      name: String(magicForm.name || '').trim() || 'Your Name',
      role: String(magicForm.role || '').trim() || 'Creative Professional',
      tagline: String(magicForm.tagline || '').trim(),
      summary: String(magicForm.summary || '').trim(),
      skills: String(magicForm.skills || '').trim(),
      projects: String(magicForm.projects || '').trim(),
      theme: magicForm.theme === 'light' ? 'light' : 'dark',
      style: ['minimal', 'creative', 'corporate', 'futuristic'].includes(magicForm.style) ? magicForm.style : 'minimal',
    };

    const options = [
      { id: 'draft_1', label: 'Clean Minimal', theme: base.theme, style: 'minimal', font: base.theme === 'dark' ? 'Inter' : 'Inter', primaryColor: '#6366f1' },
      { id: 'draft_2', label: 'Bold Creative', theme: base.theme, style: 'creative', font: 'Merriweather', primaryColor: '#a855f7' },
      { id: 'draft_3', label: 'Corporate Polish', theme: base.theme, style: 'corporate', font: 'Inter', primaryColor: '#1d4ed8' },
    ];

    const drafts = options.map((opt) => {
      const prompt = `${opt.label} portfolio background for ${base.role}, ${opt.theme} theme, ${opt.style} style`;
      return {
        id: opt.id,
        label: opt.label,
        theme: opt.theme,
        style: opt.style,
        font: opt.font,
        primaryColor: opt.primaryColor,
        prompt,
        content: base,
      };
    });

    setMagicDrafts(drafts);
  };

  const applyMagicDraft = (draft) => {
    if (!doc || !draft) return;
    const page = getActivePage();

    const skills = draft.content.skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 18);

    const projects = draft.content.projects
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 6)
      .map((line) => {
        const parts = line.split(' - ');
        const title = (parts[0] || '').trim() || 'Project';
        const description = parts.slice(1).join(' - ').trim() || 'A polished, portfolio-safe project description.';
        return { id: createId('project'), title, description, techStack: [], link: '' };
      });

    const blockOrder = ['hero', 'about', 'skills', 'projects', 'experience', 'education', 'contact'];
    const seed = {
      title: draft.content.name,
      tagline: draft.content.tagline || `Portfolio of ${draft.content.name}`,
      focus: draft.content.role,
      summary: draft.content.summary || 'A concise, portfolio-safe summary that highlights impact and craftsmanship.',
    };

    const blocks = blockOrder.map((type, i) => {
      const props = buildDefaultProps(type, seed);
      if (type === 'skills') props.skills = skills.length ? skills : props.skills;
      if (type === 'projects') props.projects = projects.length ? projects : props.projects;
      if (type === 'about') props.bio = draft.content.summary || props.bio;
      return { id: createId(type), type, props, order: i, visible: true };
    });

    const quickType = draft.style === 'creative' ? 'A' : draft.style === 'futuristic' ? 'C' : 'B';
    const backgroundColor = draft.theme === 'dark' ? '#0b1020' : '#ffffff';
    const nextTheme = { ...(doc.theme || {}), font: draft.font, primaryColor: draft.primaryColor, backgroundColor };

    const bgRes = generateBackgroundVariations({
      prompt: draft.prompt,
      theme: draft.theme,
      style: draft.style,
      colorPreference: draft.primaryColor,
      noiseLevel: 0.18,
      width: Math.round(canvasPx.widthPx * 2),
      height: Math.round(canvasPx.heightPx * 2),
      count: 3,
    });

    const nextBackground = bgRes.ok && bgRes.variations[0]
      ? {
        type: 'background',
        source: 'ai-generated',
        prompt: bgRes.variations[0].prompt,
        asset: bgRes.variations[0].asset,
        style: {
          opacity: 1,
          blur: 0,
          overlayColor: draft.theme === 'dark' ? '#000000' : '#ffffff',
          overlayOpacity: draft.theme === 'dark' ? 0.25 : 0.12,
        },
        meta: {
          theme: bgRes.variations[0].theme,
          style: bgRes.variations[0].style,
          colorPreference: bgRes.variations[0].colorPreference,
          noiseLevel: bgRes.variations[0].noiseLevel,
          width: bgRes.variations[0].width,
          height: bgRes.variations[0].height,
          variationId: bgRes.variations[0].id,
        },
        createdAt: bgRes.variations[0].createdAt,
      }
      : null;

    const newPages = doc.pages.map((p) => {
      if (p.id !== page.id) return p;
      return { ...p, blocks, background: nextBackground };
    });

    updateDoc({
      ...doc,
      pages: newPages,
      theme: nextTheme,
      quickCreateTemplate: quickType,
      professionTemplate: 'developer',
    });
  };

  // --- Rendering Helpers ---

  const activePage = doc ? getActivePage() : { id: 'page_1', blocks: [], elements: [] };
  const selectedBlock = activePage?.blocks.find(b => b.id === selectedBlockId);
  const selectedElement = activePage?.elements?.find((e) => e.id === selectedElementIds[0]);
  const quickTemplate = getQuickCreateTemplateByType((doc?.quickCreateTemplate) || 'A');

  const workflowStep = (() => {
    if (previewMode) return 4;
    const blocksCount = activePage?.blocks?.length || 0;
    const elementsCount = activePage?.elements?.length || 0;
    if (blocksCount === 0 && elementsCount === 0) return 1;
    if (blocksCount > 0 && elementsCount === 0) return 2;
    return 3;
  })();

  const formatSavedAt = (ms) => {
    if (!ms) return '';
    try {
      return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const supabaseStatusLabel = useMemo(() => {
    if (!supabaseStatus.configured) return 'Local only (no Supabase env)';
    if (supabaseStatus.ok === null) return 'Checking Supabase…';
    if (supabaseStatus.ok) return 'Supabase online';
    return 'Supabase offline (local fallback)';
  }, [supabaseStatus]);

  const supabaseStatusColor = supabaseStatus.ok
    ? '#22c55e'
    : supabaseStatus.configured
      ? '#f59e0b'
      : '#94a3b8';

  const lastGeneratedLabel = useMemo(() => {
    if (!aiLastGeneratedAt) return 'Not generated yet';
    const diffMs = Date.now() - aiLastGeneratedAt;
    if (diffMs < 60_000) return 'Generated just now';
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 60) return `Generated ${mins}m ago`;
    const hours = Math.floor(mins / 60);
    return `Generated ${hours}h ago`;
  }, [aiLastGeneratedAt]);

  const handleToggleCanvasPreview = useCallback(() => {
    setPreviewMode((v) => !v);
    setSelectedBlockId(null);
    clearElementSelection();
  }, []);

  // --- Render Sidebar Content ---

  const renderSidebarContent = () => {
    if (activeTab === 'edit' && selectedElement) {
      const el = selectedElement;
      const p = el.props || {};
      return (
        <div>
          <div style={{ marginBottom: 20, paddingBottom: 10, borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
            <h4 style={{ margin: 0 }}>Edit {String(el.type).toUpperCase()}</h4>
            <p style={{ fontSize: 12, color: '#94a3b8' }}>ID: {el.id.slice(-6)}</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <EditorField label="X">
              <TextInput type="number" value={el.x} onChange={(e) => updateElement(el.id, { x: Number(e.target.value) || 0 })} />
            </EditorField>
            <EditorField label="Y">
              <TextInput type="number" value={el.y} onChange={(e) => updateElement(el.id, { y: Number(e.target.value) || 0 })} />
            </EditorField>
            <EditorField label="W">
              <TextInput type="number" value={el.w} onChange={(e) => updateElement(el.id, { w: Math.max(18, Number(e.target.value) || 18) })} />
            </EditorField>
            <EditorField label="H">
              <TextInput type="number" value={el.h} onChange={(e) => updateElement(el.id, { h: Math.max(18, Number(e.target.value) || 18) })} />
            </EditorField>
          </div>

          <EditorField label="Rotation">
            <input
              type="range"
              min="-180"
              max="180"
              step="1"
              value={el.rotation || 0}
              onChange={(e) => updateElement(el.id, { rotation: Number(e.target.value) || 0 })}
              style={{ width: '100%' }}
            />
          </EditorField>

          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <SmallButton onClick={sendSelectedBackward} variant="outline" style={{ flex: 1 }}>
              Send Back
            </SmallButton>
            <SmallButton onClick={bringSelectedForward} variant="outline" style={{ flex: 1 }}>
              Bring Front
            </SmallButton>
          </div>

          {el.type === 'text' ? (
            <>
              {(() => {
                const variant = String(p.variant || 'body');
                const variantDefaultFontSize = variant === 'heading' ? 42 : variant === 'subheading' ? 24 : 16;
                const maxFontSize = 1200;
                const effectiveFontSize = clamp(Number(p.fontSize ?? variantDefaultFontSize) || variantDefaultFontSize, 8, maxFontSize);
                const setFontSize = (next, addToHistory = true) => {
                  const n = clamp(Math.round(Number(next) || 0), 8, maxFontSize);
                  updateElementProps(el.id, { fontSize: n }, addToHistory);
                };
                return (
                  <>
              <EditorField label="Variant">
                <select
                  value={p.variant || 'heading'}
                  onChange={(e) => updateElementProps(el.id, { variant: e.target.value })}
                  style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                >
                  <option value="heading">Heading</option>
                  <option value="subheading">Subheading</option>
                  <option value="body">Body</option>
                </select>
              </EditorField>
              <EditorField label="Color">
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="color"
                    value={safeColorInputValue(p.color, '#0f172a')}
                    onChange={(e) => updateElementProps(el.id, { color: e.target.value })}
                    style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                  />
                  <TextInput value={p.color || ''} onChange={(e) => updateElementProps(el.id, { color: e.target.value })} style={{ flex: 1 }} />
                </div>
              </EditorField>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <EditorField label="Font Size">
                  <div style={{ display: 'grid', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <SmallButton
                        type="button"
                        variant="outline"
                        onClick={() => setFontSize(effectiveFontSize - 1)}
                        style={{ width: 34, padding: '4px 0', display: 'grid', placeItems: 'center' }}
                      >
                        -
                      </SmallButton>
                      <TextInput
                        type="number"
                        min={8}
                        max={maxFontSize}
                        step={1}
                        value={effectiveFontSize}
                        onChange={(e) => setFontSize(e.target.value, false)}
                        onBlur={(e) => setFontSize(e.target.value, true)}
                        style={{ flex: 1, textAlign: 'center' }}
                      />
                      <div style={{ fontSize: 12, color: '#94a3b8', fontWeight: 700, width: 22 }}>px</div>
                      <SmallButton
                        type="button"
                        variant="outline"
                        onClick={() => setFontSize(effectiveFontSize + 1)}
                        style={{ width: 34, padding: '4px 0', display: 'grid', placeItems: 'center' }}
                      >
                        +
                      </SmallButton>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={maxFontSize}
                      step={1}
                      value={effectiveFontSize}
                      onChange={(e) => setFontSize(e.target.value, false)}
                      onPointerUp={(e) => setFontSize(e.currentTarget.value, true)}
                      style={{ width: '100%' }}
                    />
                  </div>
                </EditorField>
                <EditorField label="Weight">
                  <TextInput type="number" value={p.fontWeight ?? ''} onChange={(e) => updateElementProps(el.id, { fontWeight: Number(e.target.value) || undefined })} />
                </EditorField>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <EditorField label="Letter Spacing">
                  <TextInput type="number" value={p.letterSpacing ?? 0} onChange={(e) => updateElementProps(el.id, { letterSpacing: Number(e.target.value) || 0 })} />
                </EditorField>
                <EditorField label="Line Height">
                  <TextInput type="number" value={p.lineHeight ?? 1.2} onChange={(e) => updateElementProps(el.id, { lineHeight: Number(e.target.value) || 1.2 })} />
                </EditorField>
              </div>
                  </>
                );
              })()}
            </>
          ) : null}

          {['image', 'frame'].includes(el.type) ? (
            <>
              <EditorField label="Replace Image">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = async (ev) => {
                      const uri = String(ev.target?.result || '');
                      const meta = await readImageMeta(uri);
                      updateElementProps(el.id, { src: uri, imageMeta: meta, cropX: null, cropY: null, cropW: null, cropH: null });
                    };
                    reader.readAsDataURL(file);
                  }}
                  style={{ width: '100%' }}
                />
              </EditorField>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <EditorField label="Radius">
                  <TextInput type="number" value={p.radius ?? 14} onChange={(e) => updateElementProps(el.id, { radius: Number(e.target.value) || 0 })} />
                </EditorField>
                <EditorField label="Fit">
                  <select
                    value={p.fit || 'cover'}
                    onChange={(e) => updateElementProps(el.id, { fit: e.target.value })}
                    style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                  >
                    <option value="cover">Cover</option>
                    <option value="contain">Contain</option>
                    <option value="fill">Fill</option>
                  </select>
                </EditorField>
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <SmallButton
                  onClick={() => setCropElementId((cur) => (cur === el.id ? null : el.id))}
                  variant={cropElementId === el.id ? 'primary' : 'outline'}
                  style={{ flex: 1 }}
                >
                  {cropElementId === el.id ? 'Cropping' : 'Crop'}
                </SmallButton>
                <SmallButton
                  onClick={() => {
                    updateElementProps(el.id, { cropX: null, cropY: null, cropW: null, cropH: null });
                    setCropElementId(null);
                  }}
                  variant="outline"
                  style={{ flex: 1 }}
                >
                  Reset
                </SmallButton>
              </div>

              {cropElementId === el.id ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
                    <EditorField label="Crop X">
                      <TextInput
                        type="number"
                        value={Number.isFinite(Number(p.cropX)) ? p.cropX : ''}
                        onChange={(e) => updateElementProps(el.id, { cropX: Number(e.target.value) || 0 })}
                      />
                    </EditorField>
                    <EditorField label="Crop Y">
                      <TextInput
                        type="number"
                        value={Number.isFinite(Number(p.cropY)) ? p.cropY : ''}
                        onChange={(e) => updateElementProps(el.id, { cropY: Number(e.target.value) || 0 })}
                      />
                    </EditorField>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <EditorField label="Crop W">
                      <TextInput
                        type="number"
                        value={Number.isFinite(Number(p.cropW)) ? p.cropW : ''}
                        onChange={(e) => updateElementProps(el.id, { cropW: Math.max(2, Number(e.target.value) || 2) })}
                      />
                    </EditorField>
                    <EditorField label="Crop H">
                      <TextInput
                        type="number"
                        value={Number.isFinite(Number(p.cropH)) ? p.cropH : ''}
                        onChange={(e) => updateElementProps(el.id, { cropH: Math.max(2, Number(e.target.value) || 2) })}
                      />
                    </EditorField>
                  </div>
                </>
              ) : null}
            </>
          ) : null}

          {el.type === 'shape' ? (
            <>
              <EditorField label="Shape">
                <select
                  value={p.shape || 'rect'}
                  onChange={(e) => updateElementProps(el.id, { shape: e.target.value })}
                  style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                >
                  <option value="rect">Rectangle</option>
                  <option value="circle">Circle</option>
                  <option value="polygon">Polygon</option>
                </select>
              </EditorField>
              <EditorField label="Fill">
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="color"
                    value={String(p.fill || '#6366f1').startsWith('#') ? p.fill : '#6366f1'}
                    onChange={(e) => updateElementProps(el.id, { fill: e.target.value })}
                    style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                  />
                  <TextInput value={p.fill || ''} onChange={(e) => updateElementProps(el.id, { fill: e.target.value })} style={{ flex: 1 }} />
                </div>
              </EditorField>
              <EditorField label="Opacity">
                <input type="range" min="0" max="1" step="0.05" value={p.opacity ?? 1} onChange={(e) => updateElementProps(el.id, { opacity: Number(e.target.value) })} style={{ width: '100%' }} />
              </EditorField>
            </>
          ) : null}

          {el.type === 'line' ? (
            <>
              <EditorField label="Orientation">
                <select
                  value={p.orientation || 'horizontal'}
                  onChange={(e) => updateElementProps(el.id, { orientation: e.target.value })}
                  style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                >
                  <option value="horizontal">Horizontal</option>
                  <option value="vertical">Vertical</option>
                </select>
              </EditorField>
              <EditorField label="Thickness">
                <TextInput type="number" value={p.thickness ?? 2} onChange={(e) => updateElementProps(el.id, { thickness: Number(e.target.value) || 2 })} />
              </EditorField>
              <EditorField label="Color">
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="color"
                    value={String(p.color || '#0f172a').startsWith('#') ? p.color : '#0f172a'}
                    onChange={(e) => updateElementProps(el.id, { color: e.target.value })}
                    style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                  />
                  <TextInput value={p.color || ''} onChange={(e) => updateElementProps(el.id, { color: e.target.value })} style={{ flex: 1 }} />
                </div>
              </EditorField>
            </>
          ) : null}

          {el.type === 'button' ? (
            <>
              <EditorField label="Label">
                <TextInput value={p.label || ''} onChange={(e) => updateElementProps(el.id, { label: e.target.value })} />
              </EditorField>
              <EditorField label="Background">
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="color"
                    value={String(p.background || '#6366f1').startsWith('#') ? p.background : '#6366f1'}
                    onChange={(e) => updateElementProps(el.id, { background: e.target.value })}
                    style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                  />
                  <TextInput value={p.background || ''} onChange={(e) => updateElementProps(el.id, { background: e.target.value })} style={{ flex: 1 }} />
                </div>
              </EditorField>
            </>
          ) : null}

          {el.type === 'icon' ? (
            <>
              <EditorField label="Icon">
                <select
                  value={p.name || 'Star'}
                  onChange={(e) => updateElementProps(el.id, { name: e.target.value })}
                  style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                >
                  <option value="Star">Star</option>
                  <option value="Heart">Heart</option>
                  <option value="Code">Code</option>
                  <option value="Briefcase">Briefcase</option>
                  <option value="Sparkles">Sparkles</option>
                </select>
              </EditorField>
              <EditorField label="Color">
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="color"
                    value={p.color || '#6366f1'}
                    onChange={(e) => updateElementProps(el.id, { color: e.target.value })}
                    style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                  />
                  <TextInput value={p.color || '#6366f1'} onChange={(e) => updateElementProps(el.id, { color: e.target.value })} style={{ flex: 1 }} />
                </div>
              </EditorField>
            </>
          ) : null}

          {el.type === 'grid' ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <EditorField label="Columns">
                  <TextInput type="number" value={p.columns ?? 3} onChange={(e) => updateElementProps(el.id, { columns: Number(e.target.value) || 3 })} />
                </EditorField>
                <EditorField label="Gap">
                  <TextInput type="number" value={p.gap ?? 12} onChange={(e) => updateElementProps(el.id, { gap: Number(e.target.value) || 12 })} />
                </EditorField>
              </div>
              <EditorField label="Count">
                <TextInput type="number" value={p.count ?? 6} onChange={(e) => updateElementProps(el.id, { count: Number(e.target.value) || 6 })} />
              </EditorField>
            </>
          ) : null}

          <div style={{ marginTop: 18, paddingTop: 18, borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', gap: 10 }}>
            <SmallButton onClick={() => deleteElement(el.id)} variant="outline" style={{ color: '#ef4444', borderColor: '#ef4444', flex: 1 }}>
              Delete Element
            </SmallButton>
            <SmallButton onClick={clearElementSelection} variant="outline" style={{ flex: 1 }}>
              Deselect
            </SmallButton>
          </div>
        </div>
      );
    }

    if (activeTab === 'edit' && selectedBlock) {
      return (
        <div>
          <div style={{ marginBottom: 20, paddingBottom: 10, borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
            <h4 style={{ margin: 0 }}>Edit {BLOCK_LABELS[selectedBlock.type]}</h4>
            <p style={{ fontSize: 12, color: '#94a3b8' }}>ID: {selectedBlock.id.slice(-6)}</p>
          </div>

          {selectedBlock.type === 'hero' && (
            <>
              <EditorField label="Title">
                <TextInput value={selectedBlock.props.title || ''} onChange={e => updateBlockProps(selectedBlockId, { title: e.target.value })} />
              </EditorField>
              <EditorField label="Tagline">
                <TextInput value={selectedBlock.props.tagline || ''} onChange={e => updateBlockProps(selectedBlockId, { tagline: e.target.value })} />
              </EditorField>
              <EditorField label="Focus">
                <TextInput value={selectedBlock.props.focus || ''} onChange={e => updateBlockProps(selectedBlockId, { focus: e.target.value })} />
              </EditorField>
              <EditorField label="Summary">
                <TextArea value={selectedBlock.props.summary || ''} onChange={e => updateBlockProps(selectedBlockId, { summary: e.target.value })} />
              </EditorField>
            </>
          )}

          {selectedBlock.type === 'about' && (
            <>
              <EditorField label="Bio">
                <TextArea value={selectedBlock.props.bio || ''} onChange={e => updateBlockProps(selectedBlockId, { bio: e.target.value })} />
              </EditorField>
              <EditorField label="Font Size">
                <input
                  type="range"
                  min="12"
                  max="32"
                  step="1"
                  value={selectedBlock.props.fontSize || 16}
                  onChange={(e) => updateBlockProps(selectedBlockId, { fontSize: Number(e.target.value) })}
                  style={{ width: '100%' }}
                />
                <div style={{ fontSize: 12, color: '#94a3b8' }}>{selectedBlock.props.fontSize || 16} px</div>
              </EditorField>
              <EditorField label="Color">
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="color"
                    value={safeColorInputValue(selectedBlock.props.color, '#334155')}
                    onChange={(e) => updateBlockProps(selectedBlockId, { color: e.target.value })}
                    style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                  />
                  <TextInput
                    value={selectedBlock.props.color ?? ''}
                    placeholder="#334155 or navy"
                    onChange={(e) => updateBlockProps(selectedBlockId, { color: e.target.value })}
                  />
                </div>
              </EditorField>
            </>
          )}

          {selectedBlock.type === 'text' && (
            <>
              <EditorField label="Content">
                <TextArea value={selectedBlock.props.text || ''} onChange={e => updateBlockProps(selectedBlockId, { text: e.target.value })} />
              </EditorField>
              <EditorField label="Style">
                <select
                  value={selectedBlock.props.style || 'p'}
                  onChange={e => updateBlockProps(selectedBlockId, { style: e.target.value })}
                  style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                >
                  <option value="h1">Heading 1</option>
                  <option value="h2">Heading 2</option>
                  <option value="p">Paragraph</option>
                </select>
              </EditorField>
              <EditorField label="Font Size">
                <input
                  type="range"
                  min="12"
                  max="56"
                  step="1"
                  value={selectedBlock.props.fontSize || (selectedBlock.props.style === 'h1' ? 32 : selectedBlock.props.style === 'h2' ? 24 : 16)}
                  onChange={(e) => updateBlockProps(selectedBlockId, { fontSize: Number(e.target.value) })}
                  style={{ width: '100%' }}
                />
                <div style={{ fontSize: 12, color: '#94a3b8' }}>{selectedBlock.props.fontSize || (selectedBlock.props.style === 'h1' ? 32 : selectedBlock.props.style === 'h2' ? 24 : 16)} px</div>
              </EditorField>
              <EditorField label="Color">
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="color"
                    value={safeColorInputValue(selectedBlock.props.color, '#0f172a')}
                    onChange={(e) => updateBlockProps(selectedBlockId, { color: e.target.value })}
                    style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                  />
                  <TextInput
                    value={selectedBlock.props.color ?? ''}
                    placeholder="#0f172a or teal"
                    onChange={(e) => updateBlockProps(selectedBlockId, { color: e.target.value })}
                  />
                </div>
              </EditorField>
              <EditorField label="Alignment">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {[
                    { key: 'left', icon: <AlignLeft size={16} /> },
                    { key: 'center', icon: <AlignCenter size={16} /> },
                    { key: 'right', icon: <AlignRight size={16} /> },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => updateBlockProps(selectedBlockId, { align: opt.key })}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: selectedBlock.props.align === opt.key ? '1px solid rgba(99,102,241,0.8)' : '1px solid rgba(255,255,255,0.12)',
                        background: selectedBlock.props.align === opt.key ? 'rgba(99,102,241,0.14)' : 'rgba(255,255,255,0.05)',
                        color: '#e2e8f0',
                        cursor: 'pointer',
                      }}
                      aria-pressed={selectedBlock.props.align === opt.key}
                    >
                      {opt.icon}
                    </button>
                  ))}
                </div>
              </EditorField>
            </>
          )}

          {selectedBlock.type === 'skills' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <EditorField label="Skills" hint="Drag sliders to set proficiency">
                <div style={{ display: 'grid', gap: 10 }}>
                  {(selectedBlock.props.skills || []).map((skill) => (
                    <div key={skill.id} style={{ padding: 10, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', display: 'grid', gap: 8 }}>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <TextInput
                          value={skill.name}
                          onChange={(e) => {
                            const next = (selectedBlock.props.skills || []).map((s) => (s.id === skill.id ? { ...s, name: e.target.value } : s));
                            updateBlockProps(selectedBlockId, { skills: next });
                          }}
                        />
                        <SmallButton
                          onClick={() => updateBlockProps(selectedBlockId, { skills: (selectedBlock.props.skills || []).filter((s) => s.id !== skill.id) })}
                          variant="outline"
                          style={{ color: '#f87171', borderColor: '#f87171' }}
                        >
                          Remove
                        </SmallButton>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="1"
                          value={skill.level || 0}
                          onChange={(e) => {
                            const next = (selectedBlock.props.skills || []).map((s) => (s.id === skill.id ? { ...s, level: Number(e.target.value) } : s));
                            updateBlockProps(selectedBlockId, { skills: next });
                          }}
                          style={{ flex: 1 }}
                        />
                        <span style={{ width: 40, textAlign: 'right', fontSize: 12, color: '#cbd5e1' }}>{skill.level || 0}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </EditorField>
              <SmallButton
                onClick={() => {
                  const next = [...(selectedBlock.props.skills || []), { id: createId('skill'), name: 'New Skill', level: 70 }];
                  updateBlockProps(selectedBlockId, { skills: next });
                }}
                variant="primary"
              >
                Add Skill
              </SmallButton>
            </div>
          )}

          {selectedBlock.type === 'projects' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <EditorField label="Projects">
                <div style={{ display: 'grid', gap: 10 }}>
                  {(selectedBlock.props.projects || []).map((project) => (
                    <div key={project.id} style={{ padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', display: 'grid', gap: 8 }}>
                      <TextInput
                        value={project.title}
                        onChange={(e) => updateBlockProps(selectedBlockId, { projects: (selectedBlock.props.projects || []).map((p) => (p.id === project.id ? { ...p, title: e.target.value } : p)) })}
                        placeholder="Title"
                      />
                      <TextArea
                        value={project.description}
                        onChange={(e) => updateBlockProps(selectedBlockId, { projects: (selectedBlock.props.projects || []).map((p) => (p.id === project.id ? { ...p, description: e.target.value } : p)) })}
                        placeholder="Description"
                      />
                      <TextInput
                        value={project.link || ''}
                        onChange={(e) => updateBlockProps(selectedBlockId, { projects: (selectedBlock.props.projects || []).map((p) => (p.id === project.id ? { ...p, link: e.target.value } : p)) })}
                        placeholder="Link"
                      />
                      <SmallButton
                        onClick={() => updateBlockProps(selectedBlockId, { projects: (selectedBlock.props.projects || []).filter((p) => p.id !== project.id) })}
                        variant="outline"
                        style={{ color: '#f87171', borderColor: '#f87171' }}
                      >
                        Remove
                      </SmallButton>
                    </div>
                  ))}
                </div>
              </EditorField>
              <SmallButton
                onClick={() => {
                  const next = [...(selectedBlock.props.projects || []), normalizeProjectItem({ title: 'New Project', description: 'Describe your project', link: '' }, selectedBlock.props.projects?.length || 0)];
                  updateBlockProps(selectedBlockId, { projects: next });
                }}
                variant="primary"
              >
                Add Project
              </SmallButton>
            </div>
          )}

          {selectedBlock.type === 'experience' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <EditorField label="Experience">
                <div style={{ display: 'grid', gap: 10 }}>
                  {(selectedBlock.props.items || []).map((item) => (
                    <div key={item.id} style={{ padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', display: 'grid', gap: 8 }}>
                      <TextInput value={item.role} onChange={(e) => updateBlockProps(selectedBlockId, { items: (selectedBlock.props.items || []).map((i) => (i.id === item.id ? { ...i, role: e.target.value } : i)) })} placeholder="Role" />
                      <TextInput value={item.company} onChange={(e) => updateBlockProps(selectedBlockId, { items: (selectedBlock.props.items || []).map((i) => (i.id === item.id ? { ...i, company: e.target.value } : i)) })} placeholder="Company" />
                      <TextInput value={item.period} onChange={(e) => updateBlockProps(selectedBlockId, { items: (selectedBlock.props.items || []).map((i) => (i.id === item.id ? { ...i, period: e.target.value } : i)) })} placeholder="Period" />
                      <TextArea value={item.details} onChange={(e) => updateBlockProps(selectedBlockId, { items: (selectedBlock.props.items || []).map((i) => (i.id === item.id ? { ...i, details: e.target.value } : i)) })} placeholder="Highlights" />
                      <SmallButton
                        onClick={() => updateBlockProps(selectedBlockId, { items: (selectedBlock.props.items || []).filter((i) => i.id !== item.id) })}
                        variant="outline"
                        style={{ color: '#f87171', borderColor: '#f87171' }}
                      >
                        Remove
                      </SmallButton>
                    </div>
                  ))}
                </div>
              </EditorField>
              <SmallButton
                onClick={() => {
                  const next = [...(selectedBlock.props.items || []), normalizeTimelineItem({ role: 'New Role', company: 'Company', period: '2024 - Present', details: 'Add achievements' }, 'exp', selectedBlock.props.items?.length || 0)];
                  updateBlockProps(selectedBlockId, { items: next });
                }}
                variant="primary"
              >
                Add Experience
              </SmallButton>
            </div>
          )}

          {selectedBlock.type === 'education' && (
            <div style={{ display: 'grid', gap: 12 }}>
              <EditorField label="Education">
                <div style={{ display: 'grid', gap: 10 }}>
                  {(selectedBlock.props.items || []).map((item) => (
                    <div key={item.id} style={{ padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', display: 'grid', gap: 8 }}>
                      <TextInput value={item.program} onChange={(e) => updateBlockProps(selectedBlockId, { items: (selectedBlock.props.items || []).map((i) => (i.id === item.id ? { ...i, program: e.target.value } : i)) })} placeholder="Program" />
                      <TextInput value={item.institute} onChange={(e) => updateBlockProps(selectedBlockId, { items: (selectedBlock.props.items || []).map((i) => (i.id === item.id ? { ...i, institute: e.target.value } : i)) })} placeholder="Institute" />
                      <TextInput value={item.period} onChange={(e) => updateBlockProps(selectedBlockId, { items: (selectedBlock.props.items || []).map((i) => (i.id === item.id ? { ...i, period: e.target.value } : i)) })} placeholder="Period" />
                      <TextArea value={item.details} onChange={(e) => updateBlockProps(selectedBlockId, { items: (selectedBlock.props.items || []).map((i) => (i.id === item.id ? { ...i, details: e.target.value } : i)) })} placeholder="Highlights" />
                      <SmallButton
                        onClick={() => updateBlockProps(selectedBlockId, { items: (selectedBlock.props.items || []).filter((i) => i.id !== item.id) })}
                        variant="outline"
                        style={{ color: '#f87171', borderColor: '#f87171' }}
                      >
                        Remove
                      </SmallButton>
                    </div>
                  ))}
                </div>
              </EditorField>
              <SmallButton
                onClick={() => {
                  const next = [...(selectedBlock.props.items || []), normalizeTimelineItem({ program: 'New Program', institute: 'Institute', period: '2020 - 2024', details: 'Achievements' }, 'edu', selectedBlock.props.items?.length || 0)];
                  updateBlockProps(selectedBlockId, { items: next });
                }}
                variant="primary"
              >
                Add Education
              </SmallButton>
            </div>
          )}

          {selectedBlock.type === 'contact' && (
            <div style={{ display: 'grid', gap: 10 }}>
              {[['Email', 'email'], ['Phone', 'phone'], ['LinkedIn', 'linkedin'], ['GitHub', 'github'], ['Website', 'website']].map(([label, key]) => (
                <EditorField key={key} label={label}>
                  <TextInput value={selectedBlock.props[key] || ''} onChange={(e) => updateBlockProps(selectedBlockId, { [key]: e.target.value })} />
                </EditorField>
              ))}
            </div>
          )}

          <div style={{ marginTop: 18, paddingTop: 18, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
            <h4 style={{ margin: '0 0 12px', fontSize: 14, color: '#fff' }}>Background</h4>
            {selectedBlock.props?.background ? (
              <>
                <EditorField label="Opacity">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={selectedBlock.props.background?.style?.opacity ?? 1}
                    onChange={(e) => updateSelectedBlockBackground({ style: { ...(selectedBlock.props.background?.style || {}), opacity: Number(e.target.value) } })}
                    style={{ width: '100%' }}
                  />
                </EditorField>
                <EditorField label="Blur">
                  <input
                    type="range"
                    min="0"
                    step="1"
                    value={selectedBlock.props.background?.style?.blur ?? 0}
                    onChange={(e) => updateSelectedBlockBackground({ style: { ...(selectedBlock.props.background?.style || {}), blur: Number(e.target.value) } })}
                    style={{ width: '100%' }}
                  />
                </EditorField>
                <EditorField label="Overlay Color">
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="color"
                      value={selectedBlock.props.background?.style?.overlayColor || '#000000'}
                      onChange={(e) => updateSelectedBlockBackground({ style: { ...(selectedBlock.props.background?.style || {}), overlayColor: e.target.value } })}
                      style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                    />
                    <TextInput
                      value={selectedBlock.props.background?.style?.overlayColor || '#000000'}
                      onChange={(e) => updateSelectedBlockBackground({ style: { ...(selectedBlock.props.background?.style || {}), overlayColor: e.target.value } })}
                      style={{ flex: 1 }}
                    />
                  </div>
                </EditorField>
                <EditorField label="Overlay Opacity">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={selectedBlock.props.background?.style?.overlayOpacity ?? 0}
                    onChange={(e) => updateSelectedBlockBackground({ style: { ...(selectedBlock.props.background?.style || {}), overlayOpacity: Number(e.target.value) } })}
                    style={{ width: '100%' }}
                  />
                </EditorField>
                <SmallButton
                  onClick={() => updateSelectedBlockBackground(null)}
                  variant="outline"
                  style={{ color: '#ef4444', borderColor: '#ef4444' }}
                >
                  Remove Background
                </SmallButton>
              </>
            ) : (
              <div style={{ padding: 12, background: 'rgba(255,255,255,0.05)', borderRadius: 8, color: '#94a3b8', fontSize: 12 }}>
                Apply an AI background from AI Tools, then adjust it here.
              </div>
            )}
          </div>

          <div style={{ marginTop: 20 }}>
            <SmallButton onClick={() => deleteBlock(selectedBlockId)} variant="outline" style={{ color: '#ef4444', borderColor: '#ef4444' }}>
              Delete Block
            </SmallButton>
          </div>
        </div>
      );
    }

    switch (activeTab) {
      case 'pages':
        return (
          <div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <SmallButton onClick={addPage} variant="primary" style={{ flex: 1 }}>
                Add Page
              </SmallButton>
              <SmallButton onClick={() => duplicatePage(doc.activePageId)} variant="outline" style={{ flex: 1 }} disabled={doc.pages.length < 1}>
                Duplicate
              </SmallButton>
            </div>

            <div style={{ padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', marginBottom: 14 }}>
              <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 800, marginBottom: 8 }}>Import PPTX</div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>Import mode</div>
                <select
                  value={doc.importMode === 'hybrid' ? 'hybrid' : 'legacy'}
                  onChange={(e) => updateDoc({ ...doc, importMode: e.target.value === 'hybrid' ? 'hybrid' : 'legacy' })}
                  style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#e2e8f0', fontSize: 12 }}
                >
                  <option value="legacy">Legacy</option>
                  <option value="hybrid">Hybrid (Phase 1)</option>
                </select>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>Page size preset</div>
                <select
                  value={importPageSizePreset}
                  onChange={(e) => setImportPageSizePreset(e.target.value)}
                  style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(0,0,0,0.2)', color: '#e2e8f0', fontSize: 12 }}
                >
                  {[
                    'Auto',
                    'A4-Portrait',
                    'A4-Landscape',
                    'A3-Portrait',
                    'A3-Landscape',
                    'A2-Portrait',
                    'A2-Landscape',
                    'A1-Portrait',
                    'A1-Landscape',
                    'Custom',
                  ].map((key) => (
                    <option key={key} value={key}>
                      {PAGE_SIZE_PRESETS[key]?.label || key}
                    </option>
                  ))}
                </select>
              </div>
              {importPageSizePreset === 'Custom' ? (
                <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                  <input
                    type="number"
                    min={320}
                    max={6000}
                    value={Math.round(Number(importCustomPageSize.widthPx) || 0)}
                    onChange={(e) => setImportCustomPageSize((s) => ({ ...s, widthPx: Number(e.target.value) }))}
                    style={{
                      width: '50%',
                      padding: '6px 8px',
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.1)',
                      background: 'rgba(0,0,0,0.2)',
                      color: '#e2e8f0',
                      fontSize: 12,
                    }}
                  />
                  <input
                    type="number"
                    min={320}
                    max={6000}
                    value={Math.round(Number(importCustomPageSize.heightPx) || 0)}
                    onChange={(e) => setImportCustomPageSize((s) => ({ ...s, heightPx: Number(e.target.value) }))}
                    style={{
                      width: '50%',
                      padding: '6px 8px',
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.1)',
                      background: 'rgba(0,0,0,0.2)',
                      color: '#e2e8f0',
                      fontSize: 12,
                    }}
                  />
                </div>
              ) : null}
              <input
                type="file"
                accept=".pptx"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  importFileAsPage(file);
                }}
                style={{ width: '100%' }}
              />
              <div style={{ marginTop: 8, fontSize: 11, color: '#94a3b8' }}>
                PPTX slides import as fully editable elements.
              </div>
              {importStatus ? (
                <div style={{ marginTop: 10, padding: 8, borderRadius: 8, background: 'rgba(99, 102, 241, 0.12)', color: '#cbd5e1', fontSize: 11 }}>
                  Importing {importStatus.name} · {importStatus.phase || 'processing'} {importStatus.current ? `${importStatus.current}/${importStatus.total || '?'}` : ''}
                </div>
              ) : null}
            </div>

            {(doc.importedDocs || []).length > 0 ? (
              <div style={{ padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', marginBottom: 14 }}>
                <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 800, marginBottom: 8 }}>Imported documents</div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {(doc.importedDocs || []).map((entry) => (
                    <div key={entry.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.02)' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ color: '#e2e8f0', fontWeight: 700, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{entry.name || 'Imported document'}</div>
                        <div style={{ color: '#94a3b8', fontSize: 11 }}>{(entry.kind || '').toUpperCase()} · {(entry.pageIds || []).length} page(s)</div>
                      </div>
                      <SmallButton
                        onClick={() => handleRemoveImportedDocument(entry.id, entry.name)}
                        variant="outline"
                        style={{ color: '#ef4444', borderColor: '#ef4444' }}
                      >
                        Remove
                      </SmallButton>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {getActivePage()?.imported ? (
              <div style={{ padding: 12, borderRadius: 10, background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.25)', marginBottom: 14 }}>
                <div style={{ fontSize: 12, color: '#a5b4fc', fontWeight: 800, marginBottom: 6 }}>Imported Page Tools</div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 10 }}>
                  Elements may have misaligned positions due to PPTX coordinate offsets. Auto-Align stacks them top-to-bottom.
                </div>
                <SmallButton
                  variant="primary"
                  style={{ width: '100%' }}
                  onClick={() => autoAlignPage()}
                >
                  Auto-Align Elements (Top → Bottom)
                </SmallButton>
              </div>
            ) : null}

            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handlePagesDragEnd}>
              <SortableContext items={doc.pages.map((p) => p.id)} strategy={verticalListSortingStrategy}>
                <div style={{ display: 'grid', gap: 10 }}>
                  {doc.pages.map((p, i) => (
                    <PageThumb
                      key={p.id}
                      page={p}
                      index={i}
                      active={doc.activePageId === p.id}
                      onSelect={() => updateDoc({ ...doc, activePageId: p.id })}
                      onDuplicate={() => duplicatePage(p.id)}
                      onDelete={() => deletePage(p.id)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>
        );
      case 'design':
        return (
          <div>
            <div style={{ padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 900 }}>Suggestions</div>
                <div style={{ fontSize: 11, color: '#94a3b8' }}>Based on industry</div>
              </div>
              <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
                <div>
                  <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 800, marginBottom: 6 }}>Industry</div>
                  <select
                    value={doc.professionTemplate || 'developer'}
                    onChange={(e) => updateDoc({ ...doc, professionTemplate: e.target.value })}
                    style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 8 }}
                  >
                    {Object.entries(PROFESSION_TEMPLATES).map(([key, tmpl]) => (
                      <option key={key} value={key}>
                        {tmpl.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <SmallButton
                    variant="primary"
                    style={{ flex: 1 }}
                    onClick={() => {
                      const k = doc.professionTemplate || 'developer';
                      const suggestedTemplate = k === 'designer' ? 'B' : k === 'student' ? 'C' : 'A';
                      updateDoc({ ...doc, quickCreateTemplate: suggestedTemplate });
                      showToast({ type: 'success', message: 'Template applied.' });
                    }}
                  >
                    Apply Template
                  </SmallButton>
                  <SmallButton
                    variant="outline"
                    style={{ flex: 1 }}
                    onClick={() => {
                      const k = doc.professionTemplate || 'developer';
                      applyProfessionLayout(k);
                    }}
                  >
                    Apply Layout
                  </SmallButton>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.5 }}>
                  Use Layout to auto-create common sections. Use Template for visual style hints.
                </div>
              </div>
            </div>
            <h4 style={{ color: '#fff', marginBottom: 12 }}>Templates</h4>
            <div style={{ display: 'grid', gap: 12 }}>
              {['aurora', 'signal', 'noir'].map((tId) => {
                const t = getQuickCreateTemplateByType(tId === 'aurora' ? 'A' : tId === 'signal' ? 'B' : 'C');
                const isSelected = doc.quickCreateTemplate === (tId === 'aurora' ? 'A' : tId === 'signal' ? 'B' : 'C');
                return (
                  <div
                    key={tId}
                    onClick={() => updateDoc({ ...doc, quickCreateTemplate: tId === 'aurora' ? 'A' : tId === 'signal' ? 'B' : 'C' })}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      border: isSelected ? '2px solid #6366f1' : '1px solid rgba(255,255,255,0.1)',
                      cursor: 'pointer',
                      background: 'rgba(0,0,0,0.2)',
                    }}
                  >
                    <div style={{ fontWeight: 600, color: '#fff' }}>{t?.name || tId}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{t?.description}</div>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                <h4 style={{ color: '#fff', margin: 0 }}>Saved templates</h4>
                <SmallButton onClick={handleSaveTemplate} variant="outline">Save current</SmallButton>
              </div>
              {templates.length === 0 ? (
                <div style={{ fontSize: 12, color: '#94a3b8' }}>No saved templates yet.</div>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: 10,
                        borderRadius: 8,
                        background: 'rgba(255,255,255,0.04)',
                        border: '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <div>
                        <div style={{ color: '#e2e8f0', fontWeight: 700 }}>{tpl.name}</div>
                        <div style={{ color: '#94a3b8', fontSize: 11 }}>{tpl.createdAt ? new Date(tpl.createdAt).toLocaleString() : ''}</div>
                      </div>
                      <SmallButton onClick={() => handleApplyTemplate(tpl)} variant="primary">
                        Apply
                      </SmallButton>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <h4 style={{ color: '#fff', margin: '24px 0 12px' }}>Layouts</h4>
            <div style={{ display: 'grid', gap: 8 }}>
              {Object.entries(PROFESSION_TEMPLATES).map(([key, tmpl]) => (
                <button
                  key={key}
                  onClick={() => applyProfessionLayout(key)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid rgba(255,255,255,0.1)',
                    background: 'rgba(255,255,255,0.05)',
                    color: '#e2e8f0',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: 13
                  }}
                >
                  {tmpl.label}
                </button>
              ))}
            </div>

            <h4 style={{ color: '#fff', margin: '24px 0 12px' }}>Canvas</h4>
            <EditorField label="Size">
              <select
                value={doc.canvas?.preset || 'A4'}
                onChange={(e) => updateDoc({ ...doc, canvas: { ...(doc.canvas || {}), preset: e.target.value } })}
                style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
              >
                <option value="WEB">Web</option>
                <option value="A4">A4</option>
                <option value="WIDE_16_9">16:9</option>
              </select>
            </EditorField>

            <EditorField label="Orientation (this page)">
              <div style={{ display: 'flex', gap: 8 }}>
                <SmallButton
                  variant={getPageOrientation(activePage) === 'portrait' ? 'primary' : 'outline'}
                  style={{ flex: 1 }}
                  onClick={() => handleSetPageOrientation(activePage?.id, 'portrait')}
                >
                  Portrait
                </SmallButton>
                <SmallButton
                  variant={getPageOrientation(activePage) === 'landscape' ? 'primary' : 'outline'}
                  style={{ flex: 1 }}
                  onClick={() => handleSetPageOrientation(activePage?.id, 'landscape')}
                >
                  Landscape
                </SmallButton>
              </div>
              <div style={{ marginTop: 6, fontSize: 11, color: '#94a3b8' }}>
                Switching orientation remaps element positions and sizes for this page.
              </div>
            </EditorField>

            <h4 style={{ color: '#fff', margin: '24px 0 12px' }}>Theme</h4>
            <EditorField label="Primary Color">
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="color"
                  value={safeHex(doc.theme?.primaryColor, '#6366f1')}
                  onChange={(e) => updateDoc({ ...doc, theme: { ...doc.theme, primaryColor: e.target.value } })}
                  style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                />
                <TextInput
                  value={doc.theme?.primaryColor || '#6366f1'}
                  onChange={(e) => updateDoc({ ...doc, theme: { ...doc.theme, primaryColor: e.target.value } })}
                  style={{ flex: 1 }}
                />
              </div>
            </EditorField>
            <EditorField label="Font Family">
              <select
                value={doc.theme?.font || 'Inter'}
                onChange={(e) => updateDoc({ ...doc, theme: { ...doc.theme, font: e.target.value } })}
                style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
              >
                <option value="Inter">Inter (Sans-serif)</option>
                <option value="Merriweather">Merriweather (Serif)</option>
                <option value="Roboto Mono">Roboto Mono (Monospace)</option>
              </select>
            </EditorField>
          </div>
        );
      case 'ai':
        return (
          <div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <button
                onClick={() => setAiTool('background')}
                style={{
                  flex: 1,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: aiTool === 'background' ? '1px solid rgba(99,102,241,0.9)' : '1px solid rgba(255,255,255,0.1)',
                  background: aiTool === 'background' ? 'rgba(99,102,241,0.16)' : 'rgba(255,255,255,0.05)',
                  color: '#e2e8f0',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                AI Background Generator
              </button>
              <button
                onClick={() => setAiTool('magic')}
                style={{
                  flex: 1,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: aiTool === 'magic' ? '1px solid rgba(99,102,241,0.9)' : '1px solid rgba(255,255,255,0.1)',
                  background: aiTool === 'magic' ? 'rgba(99,102,241,0.16)' : 'rgba(255,255,255,0.05)',
                  color: '#e2e8f0',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                Magic Design
              </button>
            </div>

            {aiTool === 'background' && (
              <div>
                <EditorField label="Prompt" hint="Describe a portfolio-safe background.">
                  <div className="ai-gen__promptStack">
                    <PromptSuggestionChips
                      suggestions={aiSuggestions}
                      value={aiPrompt}
                      disabled={isGeneratingAi}
                      onSelect={(prompt) => setAiPrompt(prompt)}
                    />
                    <TextArea value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} />
                  </div>
                </EditorField>

                <div className="ai-gen__presetGrid" aria-label="Background presets">
                  {aiPresetCards.map((p) => (
                    <div
                      key={p.id}
                      className={[
                        'ai-gen__presetCard',
                        p.prompt === aiPrompt ? 'is-selected' : '',
                      ].filter(Boolean).join(' ')}
                    >
                      <div className="ai-gen__presetThumb" aria-hidden="true">
                        {p.variation?.asset?.uri ? (
                          <img src={p.variation.asset.uri} alt="" loading="lazy" />
                        ) : (
                          <div className="ai-gen__presetThumbFallback" />
                        )}
                      </div>
                      <div className="ai-gen__presetBody">
                        <div className="ai-gen__presetName">{p.name}</div>
                        <div className="ai-gen__presetMeta">
                          {p.theme} • {p.style}
                        </div>
                        <div className="ai-gen__presetActions">
                          <button
                            type="button"
                            className="ai-gen__btn ai-gen__btn--ghost"
                            onClick={() => setAiPrompt(p.prompt)}
                            disabled={isGeneratingAi}
                          >
                            Use
                          </button>
                          <button
                            type="button"
                            className="ai-gen__btn ai-gen__btn--primary"
                            onClick={() => {
                              setAiPrompt(p.prompt);
                              setAiThemeMode(p.theme);
                              setAiStyleMode(p.style);
                              setAiColorPreference(p.color);
                              if (p.variation) applyAiBackgroundToPage(p.variation);
                            }}
                            disabled={isGeneratingAi}
                          >
                            Apply
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <EditorField label="Theme">
                  <div className="ai-gen__optionGrid" role="list">
                    {aiThemeCards.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="listitem"
                        className={['ai-gen__optionCard', aiThemeMode === t.id ? 'is-selected' : ''].filter(Boolean).join(' ')}
                        onClick={() => setAiThemeMode(t.id)}
                      >
                        <div className="ai-gen__optionPreview" aria-hidden="true" style={{ background: t.gradient }} />
                        <div className="ai-gen__optionText">
                          <div className="ai-gen__optionName">{t.name}</div>
                          <div className="ai-gen__optionDesc">{t.description}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <details className="ai-gen__advanced">
                    <summary>Advanced</summary>
                    <div className="ai-gen__advancedBody">
                      <select
                        value={aiThemeMode}
                        onChange={(e) => setAiThemeMode(e.target.value)}
                        style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                      >
                        <option value="dark">Dark</option>
                        <option value="light">Light</option>
                      </select>
                    </div>
                  </details>
                </EditorField>

                <EditorField label="Style">
                  <div className="ai-gen__optionGrid" role="list">
                    {aiStyleCards.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        role="listitem"
                        className={['ai-gen__optionCard', aiStyleMode === s.id ? 'is-selected' : ''].filter(Boolean).join(' ')}
                        onClick={() => setAiStyleMode(s.id)}
                      >
                        <div className="ai-gen__optionPreview" aria-hidden="true" style={{ background: s.gradient }} />
                        <div className="ai-gen__optionText">
                          <div className="ai-gen__optionName">{s.name}</div>
                          <div className="ai-gen__optionDesc">{s.description}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <details className="ai-gen__advanced">
                    <summary>Advanced</summary>
                    <div className="ai-gen__advancedBody">
                      <select
                        value={aiStyleMode}
                        onChange={(e) => setAiStyleMode(e.target.value)}
                        style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                      >
                        <option value="minimal">Minimal</option>
                        <option value="creative">Creative</option>
                        <option value="corporate">Corporate</option>
                        <option value="futuristic">Futuristic</option>
                      </select>
                    </div>
                  </details>
                </EditorField>

                <EditorField label="Color Preference">
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="color"
                      value={safeHex(aiColorPreference, '#6366f1')}
                      onChange={(e) => setAiColorPreference(e.target.value)}
                      style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                    />
                    <TextInput value={aiColorPreference} onChange={(e) => setAiColorPreference(e.target.value)} placeholder="#6366f1 (optional)" style={{ flex: 1 }} />
                  </div>
                </EditorField>

                <div style={{ display: 'grid', gap: 10, gridTemplateColumns: '1fr 1fr' }}>
                  <EditorField label="Noise / Texture">
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={aiNoiseLevel}
                      onChange={(e) => setAiNoiseLevel(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </EditorField>
                  <EditorField label="Variations">
                    <select
                      value={aiVariationCount}
                      onChange={(e) => setAiVariationCount(Number(e.target.value) || 3)}
                      style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                    >
                      <option value={1}>1</option>
                      <option value={2}>2</option>
                      <option value={3}>3</option>
                      <option value={4}>4</option>
                      <option value={5}>5</option>
                      <option value={6}>6</option>
                    </select>
                  </EditorField>
                </div>

                <div style={{ display: 'grid', gap: 10, gridTemplateColumns: '1fr 1fr' }}>
                  <EditorField label={`Pattern Density (${Math.round(clamp(aiPatternDensity, 0, 1) * 100)}%)`}>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={aiPatternDensity}
                      onChange={(e) => setAiPatternDensity(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </EditorField>
                  <EditorField label={`Vignette (${Math.round(clamp(aiVignetteStrength, 0, 1) * 100)}%)`}>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={aiVignetteStrength}
                      onChange={(e) => setAiVignetteStrength(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </EditorField>
                </div>

                <EditorField label="Readability" hint="Keeps the center area calmer for heading and CTA text.">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#cbd5e1', userSelect: 'none' }}>
                    <input
                      type="checkbox"
                      checked={aiTextSafeZone}
                      onChange={(e) => setAiTextSafeZone(e.target.checked)}
                    />
                    Enable text-safe center zone
                  </label>
                </EditorField>

                <EditorField label="Target Size">
                  <select
                    value={aiSizePreset}
                    onChange={(e) => setAiSizePreset(e.target.value)}
                    style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                  >
                    <option value="canvas">Use canvas</option>
                    <option value="a4">A4 Hi-Res</option>
                    <option value="widescreen">16:9 (1920x1080)</option>
                    <option value="square">Square (1600x1600)</option>
                    <option value="custom">Custom</option>
                  </select>
                </EditorField>

                {aiSizePreset === 'custom' ? (
                  <div style={{ display: 'grid', gap: 10, gridTemplateColumns: '1fr 1fr', marginBottom: 6 }}>
                    <EditorField label="Width (px)">
                      <TextInput
                        type="number"
                        value={aiCustomSize.width}
                        onChange={(e) => setAiCustomSize((s) => ({ ...s, width: Number(e.target.value) || s.width }))}
                      />
                    </EditorField>
                    <EditorField label="Height (px)">
                      <TextInput
                        type="number"
                        value={aiCustomSize.height}
                        onChange={(e) => setAiCustomSize((s) => ({ ...s, height: Number(e.target.value) || s.height }))}
                      />
                    </EditorField>
                  </div>
                ) : null}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>{lastGeneratedLabel}</div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <SmallButton onClick={generateAiBackgrounds} variant="primary" disabled={isGeneratingAi} style={{ minWidth: 120 }}>
                      {isGeneratingAi ? 'Generating…' : `Generate (${aiVariationCount})`}
                    </SmallButton>
                    <SmallButton onClick={() => { setAiResults([]); setAiError(''); }} variant="outline" disabled={isGeneratingAi}>
                      Clear
                    </SmallButton>
                  </div>
                </div>

                {aiError ? (
                  <div style={{ padding: 10, borderRadius: 8, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#fecaca', fontSize: 12, marginBottom: 16 }}>
                    {aiError}
                  </div>
                ) : null}

                {aiResults.length > 0 && (
                  <div style={{ display: 'grid', gap: 12 }}>
                    {aiResults.map((v) => (
                      <div key={v.id} style={{ border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, overflow: 'hidden', background: 'rgba(0,0,0,0.2)', position: 'relative' }}>
                        <div style={{ height: 140, background: 'rgba(255,255,255,0.04)', position: 'relative' }}>
                          <img src={v.asset?.uri} alt="AI background" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 6, padding: 10, background: 'linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,0.55) 100%)' }}>
                            <div style={{ display: 'flex', gap: 8 }}>
                              <SmallButton onClick={() => applyAiBackgroundToPage(v)} variant="primary" style={{ flex: 1 }}>
                                Apply Page
                              </SmallButton>
                              <SmallButton
                                onClick={() => selectedBlockId && applyAiBackgroundToBlock(selectedBlockId, v)}
                                variant="outline"
                                disabled={!selectedBlockId}
                                style={{ flex: 1 }}
                                title={selectedBlockId ? 'Apply to selected section' : 'Select a section first'}
                              >
                                Apply Section
                              </SmallButton>
                            </div>
                            <div style={{ display: 'flex', gap: 8 }}>
                              <SmallButton onClick={() => applyAiBackgroundToBlock(ensureHeroBlockId(), v)} variant="outline" style={{ flex: 1 }}>
                                Apply Hero
                              </SmallButton>
                              <SmallButton onClick={() => handleSaveAiResult(v)} variant="outline" style={{ flex: 1 }}>
                                Save
                              </SmallButton>
                              <SmallButton onClick={() => handleRemoveAiResult(v.id)} variant="outline" style={{ flex: 1, color: '#f87171', borderColor: '#f87171' }}>
                                Clear
                              </SmallButton>
                            </div>
                          </div>
                        </div>
                        <div style={{ padding: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div style={{ fontSize: 11, color: '#94a3b8' }}>{v.prompt?.slice(0, 60)}</div>
                          <span style={{ fontSize: 11, color: '#cbd5e1' }}>{(v.width || '')}×{(v.height || '')}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div ref={pageBackgroundRef} style={{ marginTop: 18, paddingTop: 18, borderTop: '1px solid rgba(255,255,255,0.08)', position: 'relative', background: '#0f0f13' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <h4 style={{ margin: 0, fontSize: 14, color: '#fff' }}>Page Background</h4>
                    <SmallButton variant="outline" onClick={() => pageBackgroundRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                      Jump here
                    </SmallButton>
                  </div>
                  {activePage?.background ? (
                    <>
                      <EditorField label="Opacity">
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={activePage.background?.style?.opacity ?? 1}
                          onChange={(e) => updateActivePageBackground({ style: { ...(activePage.background?.style || {}), opacity: Number(e.target.value) } })}
                          style={{ width: '100%' }}
                        />
                      </EditorField>
                      <EditorField label="Blur">
                        <input
                          type="range"
                          min="0"
                          max="24"
                          step="1"
                          value={activePage.background?.style?.blur ?? 0}
                          onChange={(e) => updateActivePageBackground({ style: { ...(activePage.background?.style || {}), blur: Number(e.target.value) } })}
                          style={{ width: '100%' }}
                        />
                      </EditorField>
                      <EditorField label="Overlay Color">
                        <div style={{ display: 'flex', gap: 8 }}>
                          <input
                            type="color"
                            value={activePage.background?.style?.overlayColor || '#000000'}
                            onChange={(e) => updateActivePageBackground({ style: { ...(activePage.background?.style || {}), overlayColor: e.target.value } })}
                            style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                          />
                          <TextInput
                            value={activePage.background?.style?.overlayColor || '#000000'}
                            onChange={(e) => updateActivePageBackground({ style: { ...(activePage.background?.style || {}), overlayColor: e.target.value } })}
                            style={{ flex: 1 }}
                          />
                        </div>
                      </EditorField>
                      <EditorField label="Overlay Opacity">
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={activePage.background?.style?.overlayOpacity ?? 0}
                          onChange={(e) => updateActivePageBackground({ style: { ...(activePage.background?.style || {}), overlayOpacity: Number(e.target.value) } })}
                          style={{ width: '100%' }}
                        />
                      </EditorField>
                      <SmallButton
                        onClick={() => updateActivePageBackground(null)}
                        variant="outline"
                        style={{ color: '#ef4444', borderColor: '#ef4444' }}
                      >
                        Remove Page Background
                      </SmallButton>
                    </>
                  ) : (
                    <div style={{ padding: 12, background: 'rgba(255,255,255,0.05)', borderRadius: 8, color: '#94a3b8', fontSize: 12 }}>
                      Generate backgrounds above, then apply one to the page.
                    </div>
                  )}
                </div>
              </div>
            )}

            {aiTool === 'magic' && (
              <div>
                <EditorField label="Name">
                  <TextInput value={magicForm.name} onChange={(e) => setMagicForm((m) => ({ ...m, name: e.target.value }))} />
                </EditorField>
                <EditorField label="Role">
                  <TextInput value={magicForm.role} onChange={(e) => setMagicForm((m) => ({ ...m, role: e.target.value }))} />
                </EditorField>
                <EditorField label="Tagline">
                  <TextInput value={magicForm.tagline} onChange={(e) => setMagicForm((m) => ({ ...m, tagline: e.target.value }))} />
                </EditorField>
                <EditorField label="Summary">
                  <TextArea value={magicForm.summary} onChange={(e) => setMagicForm((m) => ({ ...m, summary: e.target.value }))} />
                </EditorField>
                <EditorField label="Skills" hint="Press Enter to add tags (max 15).">
                  <SkillTagInput
                    value={magicForm.skills}
                    maxTags={15}
                    onChange={(next) => setMagicForm((m) => ({ ...m, skills: next }))}
                  />
                  <details className="ai-gen__advanced">
                    <summary>Advanced</summary>
                    <div className="ai-gen__advancedBody">
                      <TextArea value={magicForm.skills} onChange={(e) => setMagicForm((m) => ({ ...m, skills: e.target.value }))} />
                    </div>
                  </details>
                </EditorField>
                <EditorField label="Projects" hint="One per line. Format: Title - Description">
                  <TextArea value={magicForm.projects} onChange={(e) => setMagicForm((m) => ({ ...m, projects: e.target.value }))} />
                </EditorField>

                <div style={{ display: 'flex', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <EditorField label="Theme">
                      <div className="ai-gen__optionGrid ai-gen__optionGrid--stack" role="list">
                        {aiThemeCards.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            role="listitem"
                            className={['ai-gen__optionCard', magicForm.theme === t.id ? 'is-selected' : ''].filter(Boolean).join(' ')}
                            onClick={() => setMagicForm((m) => ({ ...m, theme: t.id }))}
                          >
                            <div className="ai-gen__optionPreview" aria-hidden="true" style={{ background: t.gradient }} />
                            <div className="ai-gen__optionText">
                              <div className="ai-gen__optionName">{t.name}</div>
                              <div className="ai-gen__optionDesc">{t.description}</div>
                            </div>
                          </button>
                        ))}
                      </div>
                      <details className="ai-gen__advanced">
                        <summary>Advanced</summary>
                        <div className="ai-gen__advancedBody">
                          <select
                            value={magicForm.theme}
                            onChange={(e) => setMagicForm((m) => ({ ...m, theme: e.target.value }))}
                            style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                          >
                            <option value="dark">Dark</option>
                            <option value="light">Light</option>
                          </select>
                        </div>
                      </details>
                    </EditorField>
                  </div>
                  <div style={{ flex: 1 }}>
                    <EditorField label="Style">
                      <div className="ai-gen__optionGrid ai-gen__optionGrid--stack" role="list">
                        {aiStyleCards.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            role="listitem"
                            className={['ai-gen__optionCard', magicForm.style === s.id ? 'is-selected' : ''].filter(Boolean).join(' ')}
                            onClick={() => setMagicForm((m) => ({ ...m, style: s.id }))}
                          >
                            <div className="ai-gen__optionPreview" aria-hidden="true" style={{ background: s.gradient }} />
                            <div className="ai-gen__optionText">
                              <div className="ai-gen__optionName">{s.name}</div>
                              <div className="ai-gen__optionDesc">{s.description}</div>
                            </div>
                          </button>
                        ))}
                      </div>
                      <details className="ai-gen__advanced">
                        <summary>Advanced</summary>
                        <div className="ai-gen__advancedBody">
                          <select
                            value={magicForm.style}
                            onChange={(e) => setMagicForm((m) => ({ ...m, style: e.target.value }))}
                            style={{ width: '100%', padding: 8, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', borderRadius: 6 }}
                          >
                            <option value="minimal">Minimal</option>
                            <option value="creative">Creative</option>
                            <option value="corporate">Corporate</option>
                            <option value="futuristic">Futuristic</option>
                          </select>
                        </div>
                      </details>
                    </EditorField>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
                  <SmallButton onClick={generateMagicDrafts} variant="primary" style={{ flex: 1 }}>
                    Generate Drafts (3)
                  </SmallButton>
                  <SmallButton onClick={() => setMagicDrafts([])} variant="outline">
                    Clear
                  </SmallButton>
                </div>

                {magicDrafts.length > 0 && (
                  <div style={{ display: 'grid', gap: 10 }}>
                    {magicDrafts.map((d) => (
                      <div key={d.id} style={{ padding: 12, borderRadius: 10, border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(0,0,0,0.2)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                          <div style={{ display: 'grid', gap: 4 }}>
                            <div style={{ fontWeight: 700, color: '#e2e8f0', fontSize: 13 }}>{d.label}</div>
                            <div style={{ fontSize: 11, color: '#94a3b8' }}>
                              {d.theme} • {d.style} • {d.font}
                            </div>
                          </div>
                          <div style={{ width: 18, height: 18, borderRadius: 6, background: d.primaryColor, border: '1px solid rgba(255,255,255,0.2)' }} />
                        </div>
                        <div style={{ marginTop: 10 }}>
                          <SmallButton onClick={() => applyMagicDraft(d)} variant="primary" style={{ width: '100%' }}>
                            Apply Draft
                          </SmallButton>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      case 'sections':
        return (
          <div>
            <h4 style={{ color: '#fff', marginBottom: 12 }}>Structure</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragOver={(event) => handleBlocksDragOverForPage(activePage.id, event)}
                onDragEnd={handleBlocksDragEnd}
              >
                <SortableContext items={(activePage?.blocks || []).map((b) => b.id)} strategy={verticalListSortingStrategy}>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {activePage?.blocks.map((block, index) => (
                      <BlockRow
                        key={block.id}
                        block={block}
                        index={index}
                        active={selectedBlockId === block.id}
                        canMoveDown={index < (activePage.blocks.length - 1)}
                        onSelect={() => setSelectedBlockId(block.id)}
                        onToggleVisibility={() => toggleBlockVisibility(block.id)}
                        onMoveUp={() => reorderBlock(block.id, -1)}
                        onMoveDown={() => reorderBlock(block.id, 1)}
                      />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
              {activePage?.blocks.length === 0 && (
                <div style={{ fontSize: 12, color: '#64748b', textAlign: 'center', padding: 10 }}>No sections yet</div>
              )}
            </div>

            <h4 style={{ color: '#fff', marginBottom: 12 }}>Add Section</h4>
            {['hero', 'about', 'skills', 'projects', 'experience', 'education', 'contact'].map(type => (
              <BlockPreview key={type} type={type} label={BLOCK_LABELS[type]} onClick={() => addBlock(type)} />
            ))}
          </div>
        );
      case 'text':
        return (
          <div>
            <h4 style={{ color: '#fff', marginBottom: 12 }}>Add Text</h4>
            <EditorField label="Text Color">
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="color"
                  value={safeColorInputValue(textToolColor, '#0f172a')}
                  onChange={(e) => setTextToolColor(e.target.value)}
                  style={{ background: 'none', border: 'none', width: 32, height: 32, cursor: 'pointer' }}
                />
                <TextInput value={textToolColor} onChange={(e) => setTextToolColor(e.target.value)} style={{ flex: 1 }} />
              </div>
            </EditorField>

            <SmallButton
              variant={textToolActive ? 'primary' : 'outline'}
              onClick={() => setTextToolActive((v) => !v)}
              style={{ width: '100%', marginBottom: 12 }}
            >
              {textToolActive ? 'Click + drag on canvas…' : 'Text Box'}
            </SmallButton>
            <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 12 }}>
              Draw a text box on the canvas, then type immediately.
            </div>

            <div style={{ marginTop: 6, fontSize: 12, color: '#94a3b8' }}>Quick blocks</div>
            <BlockPreview type="text" label="Heading" onClick={() => addBlock('text', { text: 'Heading', style: 'h1' })} />
            <BlockPreview type="text" label="Subheading" onClick={() => addBlock('text', { text: 'Subheading', style: 'h2' })} />
            <BlockPreview type="text" label="Paragraph" onClick={() => addBlock('text', { text: 'Body text goes here', style: 'p' })} />
          </div>
        );
      case 'uploads':
        return (
          <div>
            <h4 style={{ color: '#fff', marginBottom: 12 }}>Uploads</h4>
            <div style={{ padding: 18, border: '2px dashed rgba(255,255,255,0.12)', borderRadius: 12, textAlign: 'center', marginBottom: 14, position: 'relative' }}>
              <Upload size={24} style={{ color: '#64748b', marginBottom: 8 }} />
              <p style={{ fontSize: 12, color: '#94a3b8', margin: 0 }}>Upload images to reuse across pages</p>
              <input
                type="file"
                accept="image/*"
                multiple
                style={{ opacity: 0, position: 'absolute', inset: 0, cursor: 'pointer' }}
                onChange={(e) => addImageAssets(e.target.files)}
              />
            </div>
            <div className="ce-asset-grid">
              {(doc.assets?.images || []).map((asset) => (
                <div
                  key={asset.id}
                  className="ce-asset-tile"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-portfolio-asset', JSON.stringify({ assetId: asset.id }));
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  title="Drag onto canvas"
                >
                  <img className="ce-asset-img" src={asset.uri} alt={asset.name || ''} draggable={false} />
                  <div className="ce-asset-meta">{asset.name || 'Image'}</div>
                </div>
              ))}
            </div>
            {doc.assets?.images?.length ? (
              <div style={{ marginTop: 10, fontSize: 11, color: '#94a3b8' }}>Drag an asset onto the canvas.</div>
            ) : (
              <div style={{ marginTop: 10, fontSize: 11, color: '#94a3b8' }}>No uploaded assets yet.</div>
            )}
          </div>
        );
      case 'elements':
        return (
          <div>
            <h4 style={{ color: '#fff', marginBottom: 12 }}>Elements</h4>
            <BlockPreview label="Text (Heading)" onClick={() => addElement('text', { variant: 'heading' })} />
            <BlockPreview label="Text (Subheading)" onClick={() => addElement('text', { variant: 'subheading' })} />
            <BlockPreview label="Text (Body)" onClick={() => addElement('text', { variant: 'body' })} />
            <BlockPreview label="Image" onClick={() => addElement('image')} />
            <BlockPreview label="Frame" onClick={() => addElement('frame')} />
            <BlockPreview label="Shape (Rectangle)" onClick={() => addElement('shape', { shape: 'rect' })} />
            <BlockPreview label="Shape (Circle)" onClick={() => addElement('shape', { shape: 'circle' })} />
            <BlockPreview label="Shape (Polygon)" onClick={() => addElement('shape', { shape: 'polygon', sides: 6 })} />
            <BlockPreview label="Line / Divider" onClick={() => addElement('line', { orientation: 'horizontal' })} />
            <BlockPreview label="Button" onClick={() => addElement('button')} />
            <BlockPreview label="Card" onClick={() => addElement('card')} />
            <BlockPreview label="Icon" onClick={() => addElement('icon')} />
            <BlockPreview label="Grid" onClick={() => addElement('grid')} />
            <BlockPreview label="Background Layer" onClick={() => addElement('background')} />
            <BlockPreview label="Section Container" onClick={() => addElement('section')} />
            <BlockPreview label="Group" onClick={() => addElement('group')} />

            <h4 style={{ color: '#fff', margin: '24px 0 12px' }}>Layers</h4>
            {(activePage?.elements || []).length === 0 ? (
              <div style={{ fontSize: 12, color: '#94a3b8' }}>No elements on this page yet.</div>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {(activePage?.elements || [])
                  .slice()
                  .sort((a, b) => (b.zIndex ?? 1) - (a.zIndex ?? 1))
                  .map((el) => (
                    <div
                      key={el.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: 8,
                        borderRadius: 8,
                        border: '1px solid rgba(255,255,255,0.08)',
                        background: selectedElementIds.includes(el.id) ? 'rgba(99,102,241,0.12)' : 'rgba(255,255,255,0.03)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ color: '#e2e8f0', fontWeight: 700, fontSize: 12, textTransform: 'capitalize' }}>
                          {el.type}
                        </div>
                        <div style={{ color: '#94a3b8', fontSize: 11 }}>ID · {el.id.slice(-6)}</div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <SmallButton
                          onClick={() => {
                            setSelectedElementIds([el.id]);
                            setSelectedBlockId(null);
                            setActiveTab('edit');
                            setIsSidebarOpen(true);
                          }}
                          variant="outline"
                        >
                          Select
                        </SmallButton>
                        <SmallButton
                          onClick={() => deleteElement(el.id)}
                          variant="outline"
                          style={{ color: '#ef4444', borderColor: '#ef4444' }}
                        >
                          Delete
                        </SmallButton>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        );
      default:
        return <div style={{ color: '#94a3b8' }}>Coming soon...</div>;
    }
  };

  return (
    <div className="workspace-container pb-shell" style={{ display: 'flex', height: '100vh', background: '#0f0f13', color: '#fff', overflow: 'hidden' }}>
      {toast ? (
        <div
          className="pb-toast"
          role={toast.type === 'error' ? 'alert' : 'status'}
          aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
        >
          <div className={`pb-toast-inner pb-toast-${toast.type}`}>
            <div className="pb-toast-icon">
              {toast.type === 'error' ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
            </div>
            <div className="pb-toast-msg">{toast.message}</div>
            <button type="button" className="pb-toast-close" onClick={() => setToast(null)} aria-label="Dismiss notification">
              <X size={14} />
            </button>
          </div>
        </div>
      ) : null}

      {ConfirmDialog}

      {/* 1. Left Sidebar Tools */}
      <div style={{ width: 72, background: '#181825', borderRight: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 16, gap: 8, zIndex: 30 }}>
        <div style={{ marginBottom: 16, cursor: 'pointer' }} onClick={() => navigate('/dashboard')}>
          <div style={{ width: 40, height: 40, background: 'linear-gradient(135deg, #6366f1, #a855f7)', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>PB</div>
        </div>
        <ToolButton icon={Layout} label="Design" isActive={activeTab === 'design'} onClick={() => { setActiveTab('design'); setIsSidebarOpen(true); }} />
        <ToolButton icon={Files} label="Pages" isActive={activeTab === 'pages'} onClick={() => { setActiveTab('pages'); setIsSidebarOpen(true); }} />
        <ToolButton icon={FileText} label="Sections" isActive={activeTab === 'sections'} onClick={() => { setActiveTab('sections'); setIsSidebarOpen(true); }} />
        <ToolButton icon={Type} label="Text" isActive={activeTab === 'text'} onClick={() => { setActiveTab('text'); setIsSidebarOpen(true); }} />
        <ToolButton icon={Layers} label="Elements" isActive={activeTab === 'elements'} onClick={() => { setActiveTab('elements'); setIsSidebarOpen(true); }} />
        <ToolButton icon={Upload} label="Uploads" isActive={activeTab === 'uploads'} onClick={() => { setActiveTab('uploads'); setIsSidebarOpen(true); }} />
        <ToolButton icon={Sparkles} label="AI Tools" isActive={activeTab === 'ai'} onClick={() => { setActiveTab('ai'); setIsSidebarOpen(true); }} />
        {(selectedBlockId || selectedElementIds.length > 0) && (
          <ToolButton icon={Settings} label="Edit" isActive={activeTab === 'edit'} onClick={() => { setActiveTab('edit'); setIsSidebarOpen(true); }} />
        )}
        <div style={{ marginTop: 'auto', width: '100%', padding: '0 6px 12px', position: 'relative' }} ref={sidebarSaveMenuRef}>
          <ToolButton icon={Save} label="Save" isActive={sidebarSaveMenuOpen} onClick={() => setSidebarSaveMenuOpen((v) => !v)} />
          {sidebarSaveMenuOpen ? (
            <div
              style={{
                position: 'absolute',
                left: 'calc(100% + 10px)',
                bottom: 8,
                width: 190,
                background: 'rgba(15, 23, 42, 0.98)',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                borderRadius: 12,
                boxShadow: '0 16px 38px rgba(2,6,23,0.45)',
                padding: 8,
                display: 'grid',
                gap: 6,
              }}
            >
              <button
                type="button"
                onClick={async () => {
                  setSidebarSaveMenuOpen(false);
                  await handleExport();
                }}
                style={{
                  textAlign: 'left',
                  border: '1px solid rgba(148, 163, 184, 0.22)',
                  background: 'rgba(30, 41, 59, 0.65)',
                  color: '#e2e8f0',
                  borderRadius: 10,
                  padding: '10px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Download as PDF
              </button>
              <button
                type="button"
                onClick={handleSaveToDashboard}
                disabled={isSavingToDashboard}
                style={{
                  textAlign: 'left',
                  border: '1px solid rgba(99, 102, 241, 0.4)',
                  background: 'linear-gradient(135deg, rgba(99,102,241,0.9), rgba(168,85,247,0.85))',
                  color: '#fff',
                  borderRadius: 10,
                  padding: '10px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: isSavingToDashboard ? 'not-allowed' : 'pointer',
                  opacity: isSavingToDashboard ? 0.7 : 1,
                }}
              >
                {isSavingToDashboard ? 'Saving…' : 'Save to Dashboard'}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* 2. Secondary Sidebar Panel */}
      {isSidebarOpen && (
        <SidebarPanel
          title={
            activeTab === 'edit'
              ? 'Edit Properties'
              : activeTab === 'ai'
                ? 'Magic Media / AI Tools'
                : activeTab.charAt(0).toUpperCase() + activeTab.slice(1)
          }
          onClose={() => setIsSidebarOpen(false)}
        >
          <div className="pb-guide" style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ fontSize: 12, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#94a3b8', fontWeight: 700 }}>
                Workflow
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setHelpOpen(true)}
                aria-label="Open help"
                title="Help and shortcuts"
              >
                <HelpCircle size={16} />
              </button>
            </div>
            <ol className="pb-guide-steps">
              <li className={workflowStep === 1 ? 'active' : ''}>Choose a template</li>
              <li className={workflowStep === 2 ? 'active' : ''}>Add sections</li>
              <li className={workflowStep === 3 ? 'active' : ''}>Add elements and edit</li>
              <li className={workflowStep === 4 ? 'active' : ''}>Preview and export</li>
            </ol>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <SmallButton onClick={() => { setActiveTab('design'); setIsSidebarOpen(true); }} variant="outline">Templates</SmallButton>
              <SmallButton onClick={() => { setActiveTab('sections'); setIsSidebarOpen(true); }} variant="outline">Sections</SmallButton>
              <SmallButton onClick={() => { setActiveTab('elements'); setIsSidebarOpen(true); }} variant="outline">Elements</SmallButton>
              <SmallButton onClick={handleToggleCanvasPreview} variant="primary">{previewMode ? 'Exit Preview' : 'Preview'}</SmallButton>
            </div>
          </div>
          {renderSidebarContent()}
        </SidebarPanel>
      )}

      {/* 3. Main Workspace Area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', marginLeft: !isNarrow && isSidebarOpen ? 320 : 0, transition: 'margin-left 0.2s ease-out' }}>
        {/* Top Action Bar */}
        <div style={{ height: 60, background: '#181825', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', padding: '0 24px', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {selectedElement ? (
              <>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#e2e8f0', marginRight: 12 }}>{String(selectedElement.type).toUpperCase()}</span>
                <button className="icon-btn" onClick={sendSelectedBackward} title="Send Back"><ChevronLeft size={18} style={{ transform: 'rotate(90deg)' }} /></button>
                <button className="icon-btn" onClick={bringSelectedForward} title="Bring Front"><ChevronLeft size={18} style={{ transform: 'rotate(-90deg)' }} /></button>
                <div style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.1)', margin: '0 8px' }} />
                <button className="icon-btn danger" onClick={() => deleteElement(selectedElement.id)} title="Delete"><Trash2 size={18} /></button>
              </>
            ) : selectedBlock ? (
              <>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#e2e8f0', marginRight: 12 }}>{BLOCK_LABELS[selectedBlock.type]}</span>
                <button className="icon-btn" onClick={() => reorderBlock(selectedBlockId, -1)} title="Move Up"><ChevronLeft size={18} style={{ transform: 'rotate(90deg)' }} /></button>
                <button className="icon-btn" onClick={() => reorderBlock(selectedBlockId, 1)} title="Move Down"><ChevronLeft size={18} style={{ transform: 'rotate(-90deg)' }} /></button>
                <div style={{ width: 1, height: 24, background: 'rgba(255,255,255,0.1)', margin: '0 8px' }} />
                <button className="icon-btn danger" onClick={() => deleteBlock(selectedBlockId)} title="Delete"><Trash2 size={18} /></button>
                <button className="icon-btn" onClick={() => addBlock(selectedBlock.type, selectedBlock.props)} title="Duplicate"><Copy size={18} /></button>
              </>
            ) : (
              <span style={{ color: '#64748b', fontSize: 14 }}>Select an element to edit</span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  fontSize: 12,
                  color: saveStatus.state === 'error' ? '#fecdd3' : saveStatus.state === 'offline' ? '#fde68a' : '#cbd5e1',
                  fontWeight: 800,
                  padding: '6px 12px',
                  borderRadius: 9999,
                  background:
                    saveStatus.state === 'saving'
                      ? 'rgba(99, 102, 241, 0.14)'
                      : saveStatus.state === 'offline'
                        ? 'rgba(245, 158, 11, 0.14)'
                        : saveStatus.state === 'error'
                        ? 'rgba(239, 68, 68, 0.14)'
                        : 'rgba(255,255,255,0.05)',
                  border:
                    saveStatus.state === 'error'
                      ? '1px solid rgba(239,68,68,0.35)'
                      : saveStatus.state === 'offline'
                        ? '1px solid rgba(245, 158, 11, 0.35)'
                      : '1px solid rgba(255,255,255,0.06)',
                  boxShadow: '0 8px 24px rgba(15,23,42,0.3)',
                }}
              >
                {saveStatus.state === 'saving'
                  ? 'Saving…'
                  : saveStatus.state === 'offline'
                    ? 'Saved locally'
                    : saveStatus.state === 'error'
                    ? 'Save failed'
                    : saveStatus.at
                      ? `Saved ${formatSavedAt(saveStatus.at)}`
                      : 'Saved'}
              </div>
              <button
                type="button"
                onClick={handleToggleCanvasPreview}
                aria-label={previewMode ? 'Exit preview' : 'Open preview'}
                title={previewMode ? 'Exit preview' : 'Preview your portfolio'}
                style={{
                  border: '1px solid rgba(99, 102, 241, 0.4)',
                  background: previewMode
                    ? 'linear-gradient(135deg, rgba(34,197,94,0.9), rgba(16,185,129,0.85))'
                    : 'linear-gradient(135deg, rgba(99,102,241,0.95), rgba(168,85,247,0.9))',
                  color: '#fff',
                  borderRadius: 9999,
                  boxShadow: '0 8px 24px rgba(15,23,42,0.3)',
                  height: 34,
                  padding: '0 14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                <Eye size={15} />
                {previewMode ? 'Exit Preview' : 'View Portfolio'}
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="button" className="icon-btn" onClick={handleSaveTemplate} title="Save template" aria-label="Save template">
                <Save size={16} />
              </button>
              <button type="button" className="icon-btn" onClick={() => setVersionModalOpen(true)} title="Version history" aria-label="Version history">
                <History size={16} />
              </button>
              <button type="button" className="icon-btn" onClick={handleSaveVersion} title="Save version" aria-label="Save version">
                <ListPlus size={16} />
              </button>
              <button type="button" className="icon-btn" onClick={handleShareLink} title="Share link" aria-label="Share link">
                <Share2 size={16} />
              </button>
              <button type="button" className="icon-btn" onClick={() => setBulkImportOpen(true)} title="Bulk import" aria-label="Bulk import">
                <Upload size={16} />
              </button>
              <button type="button" className="icon-btn danger" onClick={handleClearCanvas} title="Clear page" aria-label="Clear page">
                <Trash2 size={16} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: 8, padding: 4 }}>
              <button type="button" className="icon-btn" onClick={handleUndo} title="Undo" aria-label="Undo" disabled={!historyFlags.canUndo}><Undo size={16} /></button>
              <button type="button" className="icon-btn" onClick={handleRedo} title="Redo" aria-label="Redo" disabled={!historyFlags.canRedo}><Redo size={16} /></button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: 8, padding: 4 }}>
              <button type="button" className="icon-btn" onClick={() => setZoom(z => Math.max(0.25, z - 0.1))} aria-label="Zoom out" title="Zoom out"><ZoomOut size={16} /></button>
              <span style={{ fontSize: 12, width: 40, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
              <button type="button" className="icon-btn" onClick={() => setZoom(z => Math.min(2, z + 0.1))} aria-label="Zoom in" title="Zoom in"><ZoomIn size={16} /></button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: 8, padding: 4 }}>
              <button type="button" className="icon-btn" onClick={() => setShowPageStack((v) => !v)} title={showPageStack ? 'Show active page only' : 'Show all pages'} aria-label="Toggle page stack">
                <Files size={16} />
              </button>
              <button type="button" className="icon-btn" onClick={() => setHelpOpen(true)} title="Help" aria-label="Help">
                <HelpCircle size={16} />
              </button>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 10px',
                background: 'rgba(255,255,255,0.05)',
                borderRadius: 8,
                color: '#cbd5e1',
                fontSize: 12,
                marginTop: 8,
              }}
              title={supabaseStatus.reason || ''}
            >
              <span
                aria-hidden
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: supabaseStatusColor,
                  boxShadow: '0 0 0 2px rgba(0,0,0,0.25)',
                }}
              />
              <span>{supabaseStatusLabel}</span>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleExport}
              style={{
                height: 36,
                padding: '0 16px',
                fontSize: 14,
                background: '#6366f1',
                color: 'white',
                border: 'none',
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
                marginTop: 20,
              }}
            >
              <Download size={16} style={{ marginRight: 8 }} /> Export
            </button>
            <div ref={exportAllMenuRef} style={{ position: 'relative', marginTop: 20 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setExportAllMenuOpen((v) => !v)}
                style={{
                  height: 36,
                  padding: '0 16px',
                  fontSize: 14,
                  background: 'rgba(99, 102, 241, 0.2)',
                  color: '#cbd5e1',
                  border: '1px solid rgba(99, 102, 241, 0.5)',
                  borderRadius: 6,
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <Download size={16} style={{ marginRight: 8 }} /> Export All
              </button>
              {exportAllMenuOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 42,
                    left: 0,
                    minWidth: 180,
                    borderRadius: 8,
                    background: '#0f172a',
                    border: '1px solid rgba(148, 163, 184, 0.25)',
                    boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
                    padding: 6,
                    zIndex: 50,
                  }}
                >
                  {[
                    { label: 'PDF', value: 'pdf' },
                    { label: 'PPTX', value: 'pptx' },
                    { label: 'IMG', value: 'png' },
                    { label: 'JPEG', value: 'jpeg' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={async () => {
                        setExportAllMenuOpen(false);
                        await handleExportAllPagesAs(opt.value);
                      }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '8px 10px',
                        borderRadius: 6,
                        border: 'none',
                        background: 'transparent',
                        color: '#e2e8f0',
                        fontSize: 13,
                        cursor: 'pointer',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'rgba(148, 163, 184, 0.12)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Canvas Area */}
        <div
          style={{ flex: 1, background: '#0f0f13', overflow: 'auto', display: 'flex', justifyContent: 'center', padding: 40 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSelectedBlockId(null);
              clearElementSelection();
            }
          }}
        >
          <div className="ce-page-stack" ref={showPageStack ? canvasRef : null}>
            {(showPageStack ? doc.pages : [activePage]).map((page, idx) => {
              const pageIndex = showPageStack ? idx : doc.pages.findIndex((p) => p.id === activePage.id);
              const isActive = page.id === doc.activePageId;
              const pageCanvasPx = getCanvasPxForPage(page);
              return (
                <div key={page.id} className="ce-page-shell">
                  {showPageStack ? <div className="ce-page-label">Page {pageIndex + 1}</div> : null}
                  <div
                    ref={!showPageStack ? canvasRef : null}
                    className="workspace-canvas ce-page"
                    style={{
                      width: `${pageCanvasPx.widthPx}px`,
                      height: `${pageCanvasPx.heightPx}px`,
                      background: doc.theme?.backgroundColor || '#fff',
                      transform: `scale(${zoom})`,
                      transformOrigin: 'top center',
                      boxShadow: '0 0 50px rgba(0,0,0,0.5)',
                      color: '#000',
                      fontFamily: doc.theme?.font || 'Inter, sans-serif',
                      position: 'relative',
                      transition: 'transform 0.2s ease-out',
                      marginBottom: showPageStack ? 12 : 0,
                    }}
                    onDragOverCapture={(e) => {
                      if (e.dataTransfer?.types?.includes('application/x-portfolio-asset')) {
                        e.preventDefault();
                      }
                    }}
                    onDropCapture={(e) => {
                      if (!isActive || previewMode) return;
                      const raw = e.dataTransfer?.getData('application/x-portfolio-asset');
                      if (!raw) return;
                      e.preventDefault();
                      const rect = e.currentTarget.getBoundingClientRect();
                      const x = (e.clientX - rect.left) / (zoom || 1);
                      const y = (e.clientY - rect.top) / (zoom || 1);
                      handleDropAssetOnCanvas(raw, { x, y });
                    }}
                  >
                    {page?.background?.asset?.uri && (
                      <div style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden' }}>
                        <img
                          src={page.background.asset.uri}
                          alt=""
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            opacity: page.background?.style?.opacity ?? 1,
                            filter: `blur(${page.background?.style?.blur ?? 0}px)`,
                            transform: (page.background?.style?.blur ?? 0) > 0 ? 'scale(1.05)' : 'none',
                          }}
                        />
                        {(page.background?.style?.overlayOpacity ?? 0) > 0 && (
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              background: hexToRgba(page.background?.style?.overlayColor || '#000000', page.background?.style?.overlayOpacity ?? 0),
                            }}
                          />
                        )}
                      </div>
                    )}

                    {doc.quickCreateTemplate && !page?.background && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          height: 300,
                          background: quickTemplate?.accent || 'linear-gradient(to right, #4facfe 0%, #00f2fe 100%)',
                          zIndex: 0,
                          opacity: 0.1,
                          pointerEvents: 'none',
                        }}
                      />
                    )}

                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        zIndex: 6,
                        pointerEvents:
                          isActive &&
                          !previewMode &&
                          (activeTab === 'elements' ||
                            selectedElementIds.length > 0 ||
                            cropElementId ||
                            isTextPlacementActive ||
                            (((page?.blocks || []).length === 0) && (page?.elements || []).length > 0))
                            ? 'auto'
                            : 'none',
                      }}
                    >
                      <CanvasEditor
                        canvasWidth={pageCanvasPx.widthPx}
                        canvasHeight={pageCanvasPx.heightPx}
                        zoom={zoom}
                        elements={page.elements}
                        selectedElementIds={previewMode ? [] : selectedElementIds}
                        onSelectElement={isActive && !previewMode ? handleSelectElement : () => { }}
                        onUpdateElement={isActive && !previewMode ? updateElement : () => { }}
                        onUpdateElementProps={isActive && !previewMode ? updateElementProps : () => { }}
                        cursor={isTextPlacementActive ? 'crosshair' : undefined}
                        onCanvasPointerDown={(e) => {
                          if (!isActive || previewMode) return;
                          if (isTextPlacementActive) {
                            handleTextPlacementPointerDown(e);
                            return;
                          }
                          if (e.target === e.currentTarget) {
                            setSelectedBlockId(null);
                            clearElementSelection();
                          }
                        }}
                        onDropAsset={null}
                        readOnly={!isActive || previewMode}
                      />
                    </div>

                    {isTextPlacementActive && textDrawRect ? (
                      <div
                        style={{
                          position: 'absolute',
                          left: textDrawRect.x,
                          top: textDrawRect.y,
                          width: Math.max(1, textDrawRect.w),
                          height: Math.max(1, textDrawRect.h),
                          border: '1px dashed rgba(99, 102, 241, 0.9)',
                          background: 'rgba(99, 102, 241, 0.12)',
                          zIndex: 7,
                          pointerEvents: 'none',
                        }}
                      />
                    ) : null}

                    <div style={{ padding: 40, position: 'relative', zIndex: 1 }}>
                      {isActive && page?.blocks.length === 0 && (page?.elements?.length || 0) === 0 ? (
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#cbd5e1', flexDirection: 'column', gap: 16 }}>
                          <Grid size={48} strokeWidth={1} />
                          <p>Canvas Empty. Add sections or elements from the sidebar.</p>
                        </div>
                      ) : null}

                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragOver={(event) => handleBlocksDragOverForPage(page.id, event)}
                        onDragEnd={(event) => handleBlocksDragEndForPage(page.id, event)}
                      >
                        <SortableContext items={page?.blocks.map((b) => b.id) || []} strategy={verticalListSortingStrategy}>
                          {page?.blocks.map((block) => (
                            <SortableBlockCard
                              key={block.id}
                              block={block}
                              isActive={isActive && !previewMode}
                              isSelected={!previewMode && selectedBlockId === block.id && isActive}
                              onSelect={(e) => {
                                if (!isActive || previewMode) return;
                                e.stopPropagation();
                                setSelectedBlockId(block.id);
                                clearElementSelection();
                                setActiveTab('edit');
                                setIsSidebarOpen(true);
                              }}
                            >
                              {block.props?.background?.asset?.uri && (
                                <div style={{ position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden', borderRadius: 12 }}>
                                  <img
                                    src={block.props.background.asset.uri}
                                    alt=""
                                    style={{
                                      width: '100%',
                                      height: '100%',
                                      objectFit: 'cover',
                                      opacity: block.props.background?.style?.opacity ?? 1,
                                      filter: `blur(${block.props.background?.style?.blur ?? 0}px)`,
                                      transform: (block.props.background?.style?.blur ?? 0) > 0 ? 'scale(1.05)' : 'none',
                                    }}
                                  />
                                  {(block.props.background?.style?.overlayOpacity ?? 0) > 0 && (
                                    <div
                                      style={{
                                        position: 'absolute',
                                        inset: 0,
                                        background: hexToRgba(block.props.background?.style?.overlayColor || '#000000', block.props.background?.style?.overlayOpacity ?? 0),
                                      }}
                                    />
                                  )}
                                </div>
                              )}
                              {block.visible === false ? (
                                <div style={{ position: 'absolute', top: 0, right: 0, background: '#cbd5e1', color: '#fff', fontSize: 10, padding: '2px 6px', borderRadius: 4, zIndex: 10 }}>
                                  Hidden
                                </div>
                              ) : null}
                              <div style={{ position: 'relative', zIndex: 1, padding: 18 }}>
                                {block.type === 'hero' && (
                                  <div style={{ textAlign: 'center', padding: '40px 0' }}>
                                    <h1 style={{ fontSize: 42, margin: '0 0 16px', color: '#1e293b' }}>{block.props.title}</h1>
                                    <p style={{ fontSize: 18, color: '#64748b', marginBottom: 16 }}>{block.props.tagline}</p>
                                    <div style={{ display: 'inline-block', padding: '6px 12px', background: '#f1f5f9', borderRadius: 20, fontSize: 14, color: '#475569' }}>
                                      {block.props.focus}
                                    </div>
                                    <p style={{ marginTop: 24, color: '#334155', maxWidth: 600, marginInline: 'auto' }}>{block.props.summary}</p>
                                  </div>
                                )}

                                {block.type === 'about' && (
                                  <div>
                                    <h2 style={{ fontSize: 24, marginBottom: 16, borderBottom: '2px solid #f1f5f9', paddingBottom: 8 }}>About</h2>
                                    <p
                                      style={{
                                        color: normalizeCssColor(block.props.color, '#334155'),
                                        lineHeight: 1.6,
                                        fontSize: block.props.fontSize || 16,
                                      }}
                                    >
                                      {block.props.bio}
                                    </p>
                                  </div>
                                )}

                                {block.type === 'text' && (
                                  <div style={{ whiteSpace: 'pre-wrap', textAlign: block.props.align || 'left' }}>
                                    {block.props.style === 'h1' && (
                                      <h1
                                        style={{
                                          margin: 0,
                                          color: normalizeCssColor(block.props.color, '#0f172a'),
                                          fontSize: block.props.fontSize || 32,
                                        }}
                                      >
                                        {block.props.text}
                                      </h1>
                                    )}
                                    {block.props.style === 'h2' && (
                                      <h2
                                        style={{
                                          margin: 0,
                                          color: normalizeCssColor(block.props.color, '#0f172a'),
                                          fontSize: block.props.fontSize || 24,
                                        }}
                                      >
                                        {block.props.text}
                                      </h2>
                                    )}
                                    {block.props.style === 'p' && (
                                      <p
                                        style={{
                                          margin: 0,
                                          color: normalizeCssColor(block.props.color, '#1f2937'),
                                          fontSize: block.props.fontSize || 16,
                                          lineHeight: 1.6,
                                        }}
                                      >
                                        {block.props.text}
                                      </p>
                                    )}
                                  </div>
                                )}

                            {block.type === 'skills' && (
                              <div>
                                <h2 style={{ fontSize: 22, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8, color: '#0f172a' }}>
                                  <Sparkles size={18} color="#6366f1" /> Skills
                                </h2>
                                <div className="builder-skill-grid">
                                  {(block.props.skills || []).map((skill) => (
                                    <div key={skill.id} className="builder-skill-card">
                                      <div className="builder-skill-header">
                                        <span className="builder-skill-name">{skill.name}</span>
                                        <span className="builder-skill-value">{skill.level || 0}%</span>
                                      </div>
                                      <div className="builder-skill-track">
                                        <div
                                          className="builder-skill-fill"
                                          style={{ width: `${clamp(skill.level || 0, 0, 100)}%` }}
                                        />
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {block.type === 'projects' && (
                              <div>
                                <h2 style={{ fontSize: 22, marginBottom: 16, color: '#0f172a' }}>Projects</h2>
                                <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                                  {(block.props.projects || []).map((project) => (
                                    <div key={project.id} style={{ padding: 14, borderRadius: 14, background: 'rgba(255,255,255,0.9)', boxShadow: '0 12px 32px rgba(15,23,42,0.12)', display: 'grid', gap: 8 }}>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                                        <span style={{ fontWeight: 800, color: '#0f172a' }}>{project.title}</span>
                                        {project.link ? (
                                          <a href={project.link} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: '#6366f1' }}>
                                            Visit
                                          </a>
                                        ) : null}
                                      </div>
                                      <p style={{ margin: 0, color: '#475569', fontSize: 14, lineHeight: 1.5 }}>{project.description}</p>
                                      {project.techStack?.length ? (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                          {project.techStack.map((t) => (
                                            <span key={t} style={{ padding: '4px 8px', borderRadius: 9999, background: 'rgba(99,102,241,0.1)', color: '#4f46e5', fontSize: 11 }}>
                                              {t}
                                            </span>
                                          ))}
                                        </div>
                                      ) : null}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {block.type === 'experience' && (
                              <div>
                                <h2 style={{ fontSize: 22, marginBottom: 16, color: '#0f172a' }}>Experience</h2>
                                <div style={{ display: 'grid', gap: 12 }}>
                                  {(block.props.items || []).map((item) => (
                                    <div key={item.id} style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.9)', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                        <div>
                                          <div style={{ fontWeight: 800, color: '#0f172a' }}>{item.role}</div>
                                          <div style={{ fontSize: 12, color: '#475569' }}>{item.company}</div>
                                        </div>
                                        <div style={{ fontSize: 12, color: '#6366f1', fontWeight: 700 }}>{item.period}</div>
                                      </div>
                                      <p style={{ margin: '8px 0 0', color: '#475569', fontSize: 13, lineHeight: 1.5 }}>{item.details}</p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {block.type === 'education' && (
                              <div>
                                <h2 style={{ fontSize: 22, marginBottom: 16, color: '#0f172a' }}>Education</h2>
                                <div style={{ display: 'grid', gap: 12 }}>
                                  {(block.props.items || []).map((item) => (
                                    <div key={item.id} style={{ padding: 14, borderRadius: 12, background: 'rgba(255,255,255,0.9)', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                        <div>
                                          <div style={{ fontWeight: 800, color: '#0f172a' }}>{item.program}</div>
                                          <div style={{ fontSize: 12, color: '#475569' }}>{item.institute || item.company}</div>
                                        </div>
                                        <div style={{ fontSize: 12, color: '#6366f1', fontWeight: 700 }}>{item.period}</div>
                                      </div>
                                      <p style={{ margin: '8px 0 0', color: '#475569', fontSize: 13, lineHeight: 1.5 }}>{item.details}</p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {block.type === 'contact' && (
                              <div>
                                <h2 style={{ fontSize: 22, marginBottom: 16, color: '#0f172a' }}>Contact</h2>
                                <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                                  {[
                                    { label: 'Email', value: block.props.email },
                                    { label: 'Phone', value: block.props.phone },
                                    { label: 'LinkedIn', value: block.props.linkedin },
                                    { label: 'GitHub', value: block.props.github },
                                    { label: 'Website', value: block.props.website },
                                  ]
                                    .filter((i) => i.value)
                                    .map((item) => (
                                      <div key={item.label} style={{ padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.9)', color: '#0f172a', boxShadow: '0 8px 24px rgba(15,23,42,0.12)' }}>
                                        <div style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{item.label}</div>
                                        <div style={{ fontWeight: 700 }}>{item.value}</div>
                                      </div>
                                    ))}
                                </div>
                              </div>
                            )}

                                {!['hero', 'about', 'text', 'skills', 'projects', 'experience', 'education', 'contact'].includes(block.type) && (
                                  <div>
                                    <h2 style={{ fontSize: 22, marginBottom: 12, color: '#0f172a' }}>{BLOCK_LABELS[block.type] || 'Content'}</h2>
                                    <div style={{ background: 'rgba(255,255,255,0.92)', padding: 18, borderRadius: 12, color: '#475569', boxShadow: '0 8px 24px rgba(15,23,42,0.08)' }}>
                                      Configure this section from the sidebar.
                                    </div>
                                  </div>
                                )}
                              </div>
                            </SortableBlockCard>
                          ))}
                        </SortableContext>
                      </DndContext>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Page Bar */}
        <div style={{ height: 40, background: '#181825', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          {doc.pages.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => updateDoc({ ...doc, activePageId: p.id })}
              style={{
                background: doc.activePageId === p.id ? 'rgba(99, 102, 241, 0.2)' : 'transparent',
                color: doc.activePageId === p.id ? '#818cf8' : '#94a3b8',
                border: 'none',
                padding: '4px 12px',
                borderRadius: 4,
                fontSize: 12,
                cursor: 'pointer'
              }}
            >
              Page {i + 1}
            </button>
          ))}
          <button type="button" className="icon-btn" onClick={addPage} title="Add Page" aria-label="Add page"><Plus size={14} /></button>
          <button type="button" className="icon-btn danger" onClick={() => deletePage(doc.activePageId)} title="Delete Page" aria-label="Delete page"><Trash2 size={14} /></button>
        </div>

        {helpOpen ? (
          <div
            className="pb-modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Help"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setHelpOpen(false);
            }}
          >
            <div className="pb-modal">
              <div className="pb-modal-header">
                <div style={{ fontWeight: 900, fontSize: 16 }}>Help & shortcuts</div>
                <button type="button" className="icon-btn" onClick={() => setHelpOpen(false)} aria-label="Close help">
                  <X size={16} />
                </button>
              </div>
              <div className="pb-modal-body">
                <div style={{ display: 'grid', gap: 10 }}>
                  <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 800 }}>Quick steps</div>
                  <ul style={{ margin: 0, paddingLeft: 18, color: '#94a3b8', fontSize: 12, lineHeight: 1.6 }}>
                    <li>Pick a template in Design, then apply a Layout for your profession.</li>
                    <li>Add Sections (for structured content) and Elements (for freeform design).</li>
                    <li>Toggle Preview to review your page before exporting.</li>
                    <li>Upload images once, then drag them onto the canvas.</li>
                  </ul>

                  <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 800, marginTop: 8 }}>Keyboard</div>
                  <div className="pb-kbd-grid">
                    <div className="pb-kbd-row"><span className="pb-kbd">Ctrl</span>+<span className="pb-kbd">Z</span><span>Undo</span></div>
                    <div className="pb-kbd-row"><span className="pb-kbd">Ctrl</span>+<span className="pb-kbd">Shift</span>+<span className="pb-kbd">Z</span><span>Redo</span></div>
                    <div className="pb-kbd-row"><span className="pb-kbd">Ctrl</span>+<span className="pb-kbd">Y</span><span>Redo</span></div>
                    <div className="pb-kbd-row"><span className="pb-kbd">Ctrl</span>+<span className="pb-kbd">S</span><span>Save</span></div>
                  </div>

                  <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 800, marginTop: 8 }}>Import</div>
                  <div style={{ color: '#94a3b8', fontSize: 12, lineHeight: 1.6 }}>
                    PPTX slides import as editable elements that you can customize.
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {versionModalOpen ? (
          <div className="pb-modal-overlay" role="dialog" aria-modal="true" aria-label="Version history" onMouseDown={(e) => { if (e.target === e.currentTarget) setVersionModalOpen(false); }}>
            <div className="pb-modal">
              <div className="pb-modal-header">
                <div style={{ fontWeight: 900, fontSize: 16 }}>Version history</div>
                <button type="button" className="icon-btn" onClick={() => setVersionModalOpen(false)} aria-label="Close versions">
                  <X size={16} />
                </button>
              </div>
              <div className="pb-modal-body" style={{ maxHeight: 480 }}>
                <div style={{ display: 'grid', gap: 10 }}>
                  {versions.length === 0 ? (
                    <div style={{ color: '#94a3b8', fontSize: 13 }}>No versions yet.</div>
                  ) : (
                    versions.map((v) => (
                      <div key={v.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: 10, border: '1px solid rgba(255,255,255,0.08)', borderRadius: 10, background: 'rgba(255,255,255,0.03)' }}>
                        <div>
                          <div style={{ fontWeight: 800, color: '#e2e8f0' }}>{v.label || 'Version'}</div>
                          <div style={{ fontSize: 12, color: '#94a3b8' }}>{v.createdAt ? new Date(v.createdAt).toLocaleString() : ''}</div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <SmallButton onClick={() => { handleApplyTemplate({ doc: v.doc }); setVersionModalOpen(false); }} variant="primary">Restore</SmallButton>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {bulkImportOpen ? (
          <div className="pb-modal-overlay" role="dialog" aria-modal="true" aria-label="Bulk import" onMouseDown={(e) => { if (e.target === e.currentTarget) setBulkImportOpen(false); }}>
            <div className="pb-modal" style={{ maxWidth: 640 }}>
              <div className="pb-modal-header">
                <div style={{ fontWeight: 900, fontSize: 16 }}>Bulk import</div>
                <button type="button" className="icon-btn" onClick={() => setBulkImportOpen(false)} aria-label="Close bulk import">
                  <X size={16} />
                </button>
              </div>
              <div className="pb-modal-body" style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', gap: 10 }}>
                  <label style={{ color: '#e2e8f0', fontWeight: 700, fontSize: 12 }}>Type</label>
                  <select
                    value={bulkImportType}
                    onChange={(e) => setBulkImportType(e.target.value)}
                    style={{ flex: 1, padding: 8, borderRadius: 8, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.04)', color: '#e2e8f0' }}
                  >
                    <option value="skills">Skills (one per line)</option>
                    <option value="projects">Projects (Title - Description per line)</option>
                  </select>
                </div>
                <textarea
                  value={bulkImportText}
                  onChange={(e) => setBulkImportText(e.target.value)}
                  placeholder={bulkImportType === 'skills' ? 'React\nNode.js\nGraphQL' : 'Landing page - Redesigned and shipped in 2 weeks'}
                  style={{ width: '100%', minHeight: 200, borderRadius: 10, border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.04)', color: '#e2e8f0', padding: 12 }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <SmallButton onClick={() => setBulkImportOpen(false)} variant="outline">Cancel</SmallButton>
                  <SmallButton onClick={handleBulkImportApply} variant="primary">Import</SmallButton>
                </div>
              </div>
            </div>
          </div>
        ) : null}

      </div>
      <style>{`
        .icon-btn { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; background: transparent; border: none; color: #cbd5e1; cursor: pointer; border-radius: 6px; transition: all 0.2s; }
        .icon-btn:hover { background: rgba(255,255,255,0.1); color: #fff; }
        .icon-btn.danger:hover { background: rgba(239, 68, 68, 0.2); color: #ef4444; }
        .icon-btn:disabled { opacity: 0.4; cursor: not-allowed; }
        .icon-btn:disabled:hover { background: transparent; color: #cbd5e1; }
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.1); border-radius: 4px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.2); }
        @keyframes slideIn { from { transform: translateX(-20px); opacity: 0; } }
        .pb-guide-steps { margin: 10px 0 12px; padding: 0 0 0 18px; color: rgba(226, 232, 240, 0.82); font-size: 12px; line-height: 1.6; }
        .pb-guide-steps li { margin: 2px 0; }
        .pb-guide-steps li.active { color: #ffffff; font-weight: 800; }
        .pb-toast { position: fixed; top: 14px; left: 86px; right: 14px; z-index: 9999; display: flex; justify-content: flex-start; pointer-events: none; }
        .pb-toast-inner { pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.14); background: rgba(15, 23, 42, 0.8); backdrop-filter: blur(10px); max-width: 560px; box-shadow: 0 16px 50px rgba(0,0,0,0.35); }
        .pb-toast-success { border-color: rgba(34, 197, 94, 0.35); }
        .pb-toast-error { border-color: rgba(239, 68, 68, 0.35); }
        .pb-toast-icon { width: 22px; height: 22px; display: grid; place-items: center; color: rgba(226, 232, 240, 0.9); }
        .pb-toast-success .pb-toast-icon { color: rgba(34, 197, 94, 0.95); }
        .pb-toast-error .pb-toast-icon { color: rgba(239, 68, 68, 0.95); }
        .pb-toast-msg { color: rgba(226, 232, 240, 0.92); font-size: 13px; font-weight: 700; }
        .pb-toast-close { margin-left: 2px; background: transparent; border: none; color: rgba(226, 232, 240, 0.8); cursor: pointer; border-radius: 8px; width: 28px; height: 28px; display: grid; place-items: center; }
        .pb-toast-close:hover { background: rgba(255,255,255,0.08); color: #fff; }
        .pb-modal-overlay { position: fixed; inset: 0; background: rgba(2, 6, 23, 0.72); display: grid; place-items: center; z-index: 9998; padding: 18px; }
        .pb-modal { width: min(720px, 100%); max-height: min(80vh, 900px); overflow: hidden; background: #0f172a; border: 1px solid rgba(255,255,255,0.14); border-radius: 14px; box-shadow: 0 30px 90px rgba(0,0,0,0.5); }
        .pb-modal-header { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px; background: rgba(255,255,255,0.04); border-bottom: 1px solid rgba(255,255,255,0.08); }
        .pb-modal-body { padding: 16px; overflow: auto; }
        .pb-kbd-grid { display: grid; gap: 8px; }
        .pb-kbd-row { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 12px; color: rgba(226, 232, 240, 0.86); font-size: 12px; }
        .pb-kbd { display: inline-flex; align-items: center; justify-content: center; padding: 2px 8px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.06); font-weight: 800; }
        @media (max-width: 980px) { 
          .pb-toast { left: 14px; }
          .pb-sidebar-panel { width: calc(100vw - 72px) !important; }
        }
      `}</style>
    </div>
  );
}
