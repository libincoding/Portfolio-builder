// Shared QuickCreate templates.
// IMPORTANT: These must remain aligned with the templates used in QuickCreatePage.

export const quickCreateTemplates = [
  {
    id: 'aurora',
    name: 'Aurora Studio',
    description: 'Bold gradients, glass highlights, and a cinematic hero.',
    detailedDescription:
      'Aurora Studio features dynamic gradient backgrounds, glass morphism effects, and cinematic hero sections. Perfect for designers and creatives who want to showcase their work in an immersive, visually stunning environment.',
    accent: 'linear-gradient(135deg, #a855f7, #3b82f6)',
    previewImage:
      'https://images.unsplash.com/photo-1529333166437-7750a6dd5a70?auto=format&fit=crop&w=1200&q=80',
    stats: [
      { label: 'Sections', value: '8' },
      { label: 'Accent', value: 'Violet' },
      { label: 'Animations', value: '25+' },
    ],
    badges: ['Gradient hero', 'Split columns', 'Showcase stats', 'Glass effects', 'Dark mode'],
    features: [
      'Interactive portfolio grid',
      'Animated skill bars',
      'Project showcase with filters',
      'Contact form with validation',
    ],
    bestFor: ['UI/UX Designers', 'Creative Directors', 'Visual Artists'],
  },
  {
    id: 'signal',
    name: 'Signal Pulse',
    description: 'Minimal grid, bold typography, and echoing micro-interactions.',
    detailedDescription:
      'Signal Pulse emphasizes clean design with bold typography and subtle micro-interactions. Built for professionals who want a sophisticated, minimalist portfolio that focuses on content hierarchy and readability.',
    accent: 'linear-gradient(135deg, #14b8a6, #0ea5e9)',
    previewImage:
      'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80',
    stats: [
      { label: 'Sections', value: '6' },
      { label: 'Accent', value: 'Teal' },
      { label: 'Components', value: '40+' },
    ],
    badges: ['Animated sidebar', 'Metric-focused', 'Data cards', 'Minimal grid', 'Responsive'],
    features: ['Data visualization charts', 'Interactive timeline', 'Project metrics dashboard', 'Testimonial carousel'],
    bestFor: ['Data Scientists', 'Product Managers', 'Developers'],
  },
  {
    id: 'noir',
    name: 'Noir Narrative',
    description: 'Dark canvas with glowing edges, cinematic storytelling lanes.',
    detailedDescription:
      'Noir Narrative offers a dark theme with glowing accents and cinematic storytelling elements. Ideal for writers, filmmakers, and storytellers who want to create an immersive narrative experience.',
    accent: 'linear-gradient(135deg, #0f172a, #1d4ed8)',
    previewImage:
      'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1200&q=80',
    stats: [
      { label: 'Sections', value: '9' },
      { label: 'Accent', value: 'Indigo' },
      { label: 'Effects', value: '15+' },
    ],
    badges: ['Glass panels', 'Narrative timeline', 'Impact badges', 'Dark theme', 'Story flow'],
    features: ['Interactive storytelling', 'Case study templates', 'Video integration', 'Content timeline'],
    bestFor: ['Content Writers', 'Filmmakers', 'Marketing Professionals'],
  },
];

export const quickCreateTemplateToType = (templateId) => {
  // Map existing QuickCreate template IDs to A/B/C as requested by the builder document model.
  // A: Aurora, B: Signal, C: Noir
  if (templateId === 'aurora') return 'A';
  if (templateId === 'signal') return 'B';
  if (templateId === 'noir') return 'C';
  return 'A';
};

export const quickCreateTypeToTemplateId = (type) => {
  if (type === 'A') return 'aurora';
  if (type === 'B') return 'signal';
  if (type === 'C') return 'noir';
  return 'aurora';
};

export const getQuickCreateTemplateById = (id) => quickCreateTemplates.find((t) => t.id === id) ?? null;
export const getQuickCreateTemplateByType = (type) =>
  getQuickCreateTemplateById(quickCreateTypeToTemplateId(type));
