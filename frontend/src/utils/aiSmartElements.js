const VERSION = 1;

const fnv1a32 = (input) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

const mulberry32 = (seed) => {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const normalizePrompt = (prompt) => String(prompt ?? '').trim().replace(/\s+/g, ' ');

const isPromptProfessional = (prompt) => {
  const text = normalizePrompt(prompt).toLowerCase();
  if (!text) return { ok: false, reason: 'Empty prompt' };

  const blocked = [
    'logo',
    'trademark',
    'copyright',
    'brandmark',
    'watermark',
    'nsfw',
    'porn',
    'nudity',
    'hate',
    'swastika',
  ];

  if (blocked.some((term) => text.includes(term))) {
    return { ok: false, reason: 'Prompt contains restricted terms' };
  }

  return { ok: true };
};

const pickPalette = ({ theme, style, colorPreference }) => {
  const mode = theme === 'dark' ? 'dark' : 'light';
  const styleKey = style || 'minimal';
  const color = String(colorPreference || '').trim();

  const palettes = {
    minimal: {
      light: ['#ffffff', '#f1f5f9', '#e2e8f0', '#94a3b8', '#6366f1'],
      dark: ['#0b1020', '#0f172a', '#111827', '#1f2937', '#6366f1'],
    },
    creative: {
      light: ['#ffffff', '#fde68a', '#fb7185', '#60a5fa', '#a78bfa'],
      dark: ['#0b1020', '#312e81', '#7c3aed', '#06b6d4', '#f43f5e'],
    },
    corporate: {
      light: ['#ffffff', '#eff6ff', '#dbeafe', '#93c5fd', '#1d4ed8'],
      dark: ['#0b1020', '#0f172a', '#0b2545', '#1d4ed8', '#38bdf8'],
    },
    futuristic: {
      light: ['#ffffff', '#e0f2fe', '#a7f3d0', '#93c5fd', '#22c55e'],
      dark: ['#020617', '#0f172a', '#0ea5e9', '#22c55e', '#a78bfa'],
    },
  };

  const base = palettes[styleKey]?.[mode] ?? palettes.minimal[mode];
  if (color && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) {
    return [base[0], base[1], base[2], base[3], color];
  }
  return base;
};

const svgDataUri = (svg) => {
  const encoded = encodeURIComponent(svg)
    .replace(/%0A/g, '')
    .replace(/%20/g, ' ')
    .replace(/%3D/g, '=')
    .replace(/%3A/g, ':')
    .replace(/%2F/g, '/');
  return `data:image/svg+xml;charset=utf-8,${encoded}`;
};

const buildNoise = (rng, level) => {
  const amount = clamp(level, 0, 1);
  if (amount <= 0) return '';
  const opacity = 0.08 + amount * 0.12;
  const baseFrequency = 0.8 + rng() * 1.6;
  const numOctaves = 2 + Math.floor(rng() * 3);
  return `
    <filter id="noiseFilter">
      <feTurbulence type="fractalNoise" baseFrequency="${baseFrequency}" numOctaves="${numOctaves}" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
      <feComponentTransfer>
        <feFuncA type="table" tableValues="0 ${opacity}" />
      </feComponentTransfer>
    </filter>
    <rect width="100%" height="100%" filter="url(#noiseFilter)" opacity="1" />
  `;
};

const generateSvgBackground = ({
  prompt,
  theme,
  style,
  colorPreference,
  noiseLevel,
  patternDensity,
  vignetteStrength,
  textSafeZone,
  width,
  height,
  seed,
}) => {
  const safePrompt = normalizePrompt(prompt);
  const palette = pickPalette({ theme, style, colorPreference });
  const rng = mulberry32(seed);
  const parsedDensity = Number(patternDensity);
  const safePatternDensity = Number.isFinite(parsedDensity) ? clamp(parsedDensity, 0, 1) : 0.55;
  const parsedVignette = Number(vignetteStrength);
  const safeVignetteStrength = Number.isFinite(parsedVignette) ? clamp(parsedVignette, 0, 1) : 0.28;
  const safeTextZone = textSafeZone !== false;

  const bg0 = palette[0];
  const c1 = palette[4] || palette[3];
  const c2 = palette[2];
  const c3 = palette[1];

  const angle = Math.floor(rng() * 360);
  const cx = 15 + rng() * 70;
  const cy = 10 + rng() * 75;

  const densityFactor = 0.45 + safePatternDensity * 1.25;
  const blobCount = Math.max(3, Math.round((6 + rng() * 5) * densityFactor));
  const blobs = Array.from({ length: blobCount }).map((_, i) => {
    const x = rng() * width;
    const y = rng() * height;
    const r = (Math.min(width, height) * (0.12 + rng() * 0.22)) * (i % 2 ? 1 : 0.85);
    const o = clamp(0.1 + safePatternDensity * 0.18 + rng() * 0.12, 0.1, 0.5);
    const col = i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3;
    const blur = 20 + (1 - safePatternDensity) * 52 + rng() * 64;
    return `
      <g opacity="${o}">
        <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}" fill="${col}">
          <animate attributeName="r" dur="${(8 + rng() * 10).toFixed(2)}s" repeatCount="indefinite" values="${(r * 0.95).toFixed(2)};${(r * 1.05).toFixed(2)};${(r * 0.95).toFixed(2)}" />
        </circle>
      </g>
      <filter id="b${i}">
        <feGaussianBlur stdDeviation="${blur.toFixed(1)}" />
      </filter>
    `;
  });

  const rectCount = Math.max(2, Math.round((4 + rng() * 4) * densityFactor));
  const blobRects = Array.from({ length: rectCount }).map((_, i) => {
    const o = clamp(0.05 + safePatternDensity * 0.16 + rng() * 0.08, 0.05, 0.35);
    const x = rng() * width;
    const y = rng() * height;
    const w = width * (0.14 + rng() * (0.2 + safePatternDensity * 0.34));
    const h = height * (0.1 + rng() * (0.16 + safePatternDensity * 0.28));
    const col = i % 2 ? c1 : c2;
    return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="${(12 + rng() * 48).toFixed(1)}" fill="${col}" opacity="${o}" filter="url(#soft)" />`;
  });

  const hasWaves = style === 'creative' || style === 'futuristic';
  const waves = hasWaves
    ? `
      <path d="M 0 ${height * 0.62}
        C ${width * 0.18} ${height * (0.52 + rng() * 0.12)},
          ${width * 0.35} ${height * (0.78 - rng() * 0.14)},
          ${width * 0.55} ${height * (0.64 + rng() * 0.12)}
        C ${width * 0.72} ${height * (0.52 + rng() * 0.14)},
          ${width * 0.86} ${height * (0.74 - rng() * 0.14)},
          ${width} ${height * 0.6}
        L ${width} ${height}
        L 0 ${height} Z"
        fill="url(#waveGrad)" opacity="${theme === 'dark' ? 0.22 : 0.16}" />
    `
    : '';

  const noise = buildNoise(rng, safeTextZone ? Math.max(0, noiseLevel - 0.08) : noiseLevel);
  const safeZoneWidth = width * 0.64;
  const safeZoneHeight = height * 0.54;
  const vignetteColor = theme === 'dark' ? '#020617' : '#111827';
  const vignetteOpacity = clamp((theme === 'dark' ? 0.06 : 0.04) + safeVignetteStrength * (theme === 'dark' ? 0.28 : 0.22), 0, 0.4);
  const textZoneOpacity = safeTextZone ? (theme === 'dark' ? 0.1 : 0.08) : 0;

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
  <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
    <defs>
      <linearGradient id="bgGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${width}" y2="${height}">
        <stop offset="0%" stop-color="${bg0}" />
        <stop offset="45%" stop-color="${c3}" stop-opacity="${theme === 'dark' ? 0.9 : 0.85}" />
        <stop offset="100%" stop-color="${c1}" stop-opacity="${theme === 'dark' ? 0.4 : 0.25}" />
      </linearGradient>
      <radialGradient id="spot" cx="${cx}%" cy="${cy}%" r="80%">
        <stop offset="0%" stop-color="${c1}" stop-opacity="${theme === 'dark' ? 0.6 : 0.45}" />
        <stop offset="100%" stop-color="${bg0}" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="waveGrad" gradientTransform="rotate(${angle} ${width / 2} ${height / 2})">
        <stop offset="0%" stop-color="${c2}" stop-opacity="0.85" />
        <stop offset="100%" stop-color="${c1}" stop-opacity="0.85" />
      </linearGradient>
      <filter id="soft">
        <feGaussianBlur stdDeviation="${(24 + rng() * 44).toFixed(1)}" />
      </filter>
      <radialGradient id="textSafeGrad" cx="50%" cy="50%" r="60%">
        <stop offset="0%" stop-color="${theme === 'dark' ? '#0b1020' : '#ffffff'}" stop-opacity="${textZoneOpacity}" />
        <stop offset="100%" stop-color="${theme === 'dark' ? '#020617' : '#f8fafc'}" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="vignetteGrad" cx="50%" cy="50%" r="70%">
        <stop offset="52%" stop-color="${vignetteColor}" stop-opacity="0" />
        <stop offset="100%" stop-color="${vignetteColor}" stop-opacity="${vignetteOpacity}" />
      </radialGradient>
    </defs>

    <rect width="100%" height="100%" fill="url(#bgGrad)" />
    <rect width="100%" height="100%" fill="url(#spot)" opacity="${theme === 'dark' ? 0.55 : 0.45}" />

    <g filter="url(#soft)">
      ${blobRects.join('\n')}
    </g>

    <g opacity="${theme === 'dark' ? 0.8 : 0.85}">
      ${blobs.join('\n')}
    </g>

    ${waves}

    ${safeTextZone ? `<ellipse cx="${(width / 2).toFixed(2)}" cy="${(height / 2).toFixed(2)}" rx="${(safeZoneWidth / 2).toFixed(2)}" ry="${(safeZoneHeight / 2).toFixed(2)}" fill="url(#textSafeGrad)" />` : ''}
    ${safeVignetteStrength > 0 ? '<rect width="100%" height="100%" fill="url(#vignetteGrad)" />' : ''}

    ${noise}
  </svg>`;

  return { svg, prompt: safePrompt };
};

const makeCacheKey = (params) => {
  const keyPayload = JSON.stringify({ v: VERSION, ...params });
  return `portfolioBuilder:aiSmartElements:bg:${fnv1a32(keyPayload).toString(16)}`;
};

export const generateBackgroundVariations = ({
  prompt,
  theme = 'dark',
  style = 'minimal',
  colorPreference = '',
  noiseLevel = 0.15,
  patternDensity = 0.55,
  vignetteStrength = 0.28,
  textSafeZone = true,
  width = 1200,
  height = 800,
  count = 3,
}) => {
  const safety = isPromptProfessional(prompt);
  if (!safety.ok) {
    return { ok: false, reason: safety.reason, variations: [] };
  }

  const normalized = normalizePrompt(prompt);
  const parsedCount = Number(count);
  const safeCount = clamp(Number.isFinite(parsedCount) ? Math.round(parsedCount) : 3, 1, 6);
  const parsedDensity = Number(patternDensity);
  const safePatternDensity = Number.isFinite(parsedDensity) ? clamp(parsedDensity, 0, 1) : 0.55;
  const parsedVignette = Number(vignetteStrength);
  const safeVignetteStrength = Number.isFinite(parsedVignette) ? clamp(parsedVignette, 0, 1) : 0.28;
  const safeTextZone = textSafeZone !== false;
  const cacheKey = makeCacheKey({
    prompt: normalized,
    theme,
    style,
    colorPreference,
    noiseLevel,
    patternDensity: safePatternDensity,
    vignetteStrength: safeVignetteStrength,
    textSafeZone: safeTextZone,
    width,
    height,
    count: safeCount,
  });

  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.v === VERSION && Array.isArray(parsed?.variations) && parsed.variations.length >= 1) {
        return { ok: true, variations: parsed.variations, cacheKey };
      }
    }
  } catch {
    // ignore cache errors
  }

  const baseSeed = fnv1a32(`${normalized}|${theme}|${style}|${colorPreference}|${noiseLevel}|${safePatternDensity}|${safeVignetteStrength}|${safeTextZone}|${width}x${height}`);
  const variations = Array.from({ length: safeCount }).map((_, i) => {
    const seed = (baseSeed + i * 1013904223) >>> 0;
    const { svg } = generateSvgBackground({
      prompt: normalized,
      theme,
      style,
      colorPreference,
      noiseLevel,
      patternDensity: safePatternDensity,
      vignetteStrength: safeVignetteStrength,
      textSafeZone: safeTextZone,
      width,
      height,
      seed,
    });
    const dataUri = svgDataUri(svg);
    return {
      id: `${seed.toString(16)}`,
      type: 'background',
      source: 'ai-generated',
      prompt: normalized,
      theme,
      style,
      colorPreference,
      noiseLevel,
      patternDensity: safePatternDensity,
      vignetteStrength: safeVignetteStrength,
      textSafeZone: safeTextZone,
      width,
      height,
      asset: { kind: 'svg', uri: dataUri },
      createdAt: new Date().toISOString(),
    };
  });

  try {
    localStorage.setItem(cacheKey, JSON.stringify({ v: VERSION, variations }));
  } catch {
    // ignore cache errors
  }

  return { ok: true, variations, cacheKey };
};

