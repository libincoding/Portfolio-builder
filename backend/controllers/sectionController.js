import SectionConfig from '../models/SectionConfig.js';

const sections = [
  'About Me Editor',
  'Projects/Work Showcase',
  'Skills & Expertise',
  'Experience Timeline',
  'Blog/Articles',
  'Theme & Layout',
  'Media Library',
  'SEO Management',
  'Analytics',
  'Domain Management',
  'Hosting Settings',
  'Contact Form',
  'Email Settings',
  'Integrations',
  'Account & Security',
];

const sectionDescriptions = {
  'About Me Editor': 'Craft a bold bio with rich text, Markdown, and CTA highlights.',
  Analytics: 'Review traffic, referrers, and time-on-page stats per portfolio.',
};

const fallbackDescription = 'Manage the content that makes your portfolio feel alive.';

const buildDefaultSections = () =>
  sections.map((name, index) => ({
    name,
    description: sectionDescriptions[name] || fallbackDescription,
    enabled: true,
    showPreview: true,
    order: index,
  }));

const sortSections = (items) => [...items].sort((a, b) => a.order - b.order);

export const getSections = async (req, res, next) => {
  try {
    const config = await SectionConfig.findOne({ user: req.userId });
    if (!config) return res.json(buildDefaultSections());
    return res.json(sortSections(config.sections));
  } catch (err) {
    next(err);
  }
};

export const saveSection = async (req, res, next) => {
  try {
    const { section, description, enabled, showPreview, order } = req.body;
    if (!section) return res.status(400).json({ message: 'Section name is required' });
    let config = await SectionConfig.findOne({ user: req.userId });
    if (!config) {
      config = await SectionConfig.create({ user: req.userId, sections: buildDefaultSections() });
    }
    let target = config.sections.find((entry) => entry.name === section);
    if (target) {
      target.description = description ?? target.description;
      target.enabled = typeof enabled === 'boolean' ? enabled : target.enabled;
      target.showPreview = typeof showPreview === 'boolean' ? showPreview : target.showPreview;
      target.order = typeof order === 'number' ? order : target.order;
    } else {
      target = {
        name: section,
        description: description ?? fallbackDescription,
        enabled: typeof enabled === 'boolean' ? enabled : true,
        showPreview: typeof showPreview === 'boolean' ? showPreview : true,
        order: typeof order === 'number' ? order : config.sections.length,
      };
      config.sections.push(target);
    }
    await config.save();
    res.json(sortSections(config.sections));
  } catch (err) {
    next(err);
  }
};
