export const PROFESSIONS = [
  { id: 'developer-mern', label: 'Developer (MERN)' },
  { id: 'designer', label: 'Designer' },
  { id: 'student-fresher', label: 'Student/Fresher' },
  { id: 'freelancer', label: 'Freelancer' },
];

export const KEYWORD_RULES = {
  'developer-mern': [
    { keyword: 'React', weight: 10, patterns: ['react', 'react.js'], suggestion: 'Add React usage in projects and tech stack.' },
    { keyword: 'Node', weight: 10, patterns: ['node', 'node.js'], suggestion: 'Mention Node.js backend work (APIs, auth, services).' },
    { keyword: 'MongoDB', weight: 10, patterns: ['mongodb', 'mongo'], suggestion: 'Include database work (MongoDB schemas, indexes, aggregation).' },
    { keyword: 'Express', weight: 10, patterns: ['express'], suggestion: 'Call out Express routing/middleware patterns.' },
    { keyword: 'API', weight: 10, patterns: ['api', 'rest', 'graphql'], suggestion: 'Highlight API design (REST/GraphQL), endpoints, and integrations.' },
    { keyword: 'Projects', weight: 20, patterns: ['project', 'projects', 'case study', 'case-study'], suggestion: 'Add 2–4 concrete projects with outcomes and links.' },
    { keyword: 'GitHub', weight: 15, patterns: ['github', 'git'], suggestion: 'Add GitHub links and mention Git workflows (PRs, branching).' },
    { keyword: 'Deployment', weight: 15, patterns: ['deploy', 'deployment', 'vercel', 'netlify', 'render', 'aws', 'docker'], suggestion: 'Include deployment experience and live/demo links.' },
  ],
  designer: [
    { keyword: 'Figma', weight: 20, patterns: ['figma'], suggestion: 'Include Figma links or screenshots and describe your workflow.' },
    { keyword: 'UI/UX', weight: 20, patterns: ['ui', 'ux', 'ui/ux', 'user experience', 'user interface'], suggestion: 'Add UI/UX process (research, wireframes, prototypes).' },
    { keyword: 'Typography', weight: 10, patterns: ['typography', 'type scale'], suggestion: 'Show typography decisions and design rationale.' },
    { keyword: 'Color', weight: 10, patterns: ['color', 'colour', 'palette'], suggestion: 'Include color palette choices and accessibility considerations.' },
    { keyword: 'Design System', weight: 15, patterns: ['design system', 'component library', 'tokens'], suggestion: 'Describe a design system or reusable components you built.' },
    { keyword: 'Case Studies', weight: 25, patterns: ['case study', 'case studies', 'problem', 'solution', 'iteration'], suggestion: 'Add case studies with problem → process → outcome.' },
  ],
  'student-fresher': [
    { keyword: 'Education', weight: 20, patterns: ['education', 'university', 'college', 'degree'], suggestion: 'Add education details and relevant coursework.' },
    { keyword: 'Internship', weight: 20, patterns: ['intern', 'internship', 'trainee'], suggestion: 'Include internships, responsibilities, and measurable contributions.' },
    { keyword: 'Projects', weight: 25, patterns: ['project', 'projects', 'capstone'], suggestion: 'Add 2–3 projects with tech stack and outcomes.' },
    { keyword: 'Skills', weight: 15, patterns: ['skills', 'technologies', 'tools'], suggestion: 'Add a focused skills section (5–10 strongest skills).' },
    { keyword: 'Achievements', weight: 10, patterns: ['achievement', 'award', 'hackathon', 'competition'], suggestion: 'List achievements, awards, and competitions.' },
    { keyword: 'GitHub', weight: 10, patterns: ['github', 'git'], suggestion: 'Add a GitHub link and at least 2 repos to showcase work.' },
  ],
  freelancer: [
    { keyword: 'Client', weight: 15, patterns: ['client', 'customers'], suggestion: 'Mention client work and the industries you served.' },
    { keyword: 'Testimonials', weight: 15, patterns: ['testimonial', 'review', 'rating'], suggestion: 'Add testimonials or short client feedback excerpts.' },
    { keyword: 'Services', weight: 20, patterns: ['services', 'service', 'offer', 'offering'], suggestion: 'List clear services offered and typical deliverables.' },
    { keyword: 'Pricing', weight: 10, patterns: ['pricing', 'rate', 'hourly', 'fixed'], suggestion: 'Include pricing guidance (ranges) or how you scope projects.' },
    { keyword: 'Portfolio', weight: 25, patterns: ['portfolio', 'work samples', 'case study'], suggestion: 'Add work samples with outcomes and links.' },
    { keyword: 'Contact', weight: 15, patterns: ['contact', 'email', 'phone', 'linkedin'], suggestion: 'Add clear contact details and response expectations.' },
  ],
};

export const getProfessionRuleSet = (professionId) => KEYWORD_RULES[professionId] || null;

