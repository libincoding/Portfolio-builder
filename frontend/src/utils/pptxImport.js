import JSZip from 'jszip';

const EMU_PER_INCH = 914400;
const PX_PER_INCH = 96;
const EMU_PER_PX = EMU_PER_INCH / PX_PER_INCH;

const DEFAULT_CLR_MAP = {
  bg1: 'lt1',
  tx1: 'dk1',
  bg2: 'lt2',
  tx2: 'dk2',
  accent1: 'accent1',
  accent2: 'accent2',
  accent3: 'accent3',
  accent4: 'accent4',
  accent5: 'accent5',
  accent6: 'accent6',
  hlink: 'hlink',
  folHlink: 'folHlink',
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const createId = (prefix) => {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(16).slice(2)}`;
  return `${prefix}_${rand}`;
};

const emuToPx = (emu) => {
  const n = Number(emu);
  if (!Number.isFinite(n)) return 0;
  return n / EMU_PER_PX;
};

const parseXml = (xml) => {
  const parser = new DOMParser();
  return parser.parseFromString(String(xml || ''), 'application/xml');
};

const first = (node, selector) => node?.querySelector?.(selector) ?? null;

const attr = (node, name) => node?.getAttribute?.(name) ?? '';

const attrByLocalName = (node, localName) => {
  if (!node || !node.attributes) return '';
  const target = String(localName || '');
  for (const a of Array.from(node.attributes)) {
    if (a?.localName === target) return a?.value ?? '';
  }
  return '';
};

const srgbToHex = (val) => {
  const v = String(val || '').trim();
  if (!v) return '';
  if (/^#?[0-9a-fA-F]{6}$/.test(v)) return v.startsWith('#') ? v : `#${v}`;
  return '';
};

const hexToRgb = (hex) => {
  const raw = String(hex || '').trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return null;
  return {
    r: Number.parseInt(raw.slice(0, 2), 16),
    g: Number.parseInt(raw.slice(2, 4), 16),
    b: Number.parseInt(raw.slice(4, 6), 16),
  };
};

const rgbToHsl = ({ r, g, b }) => {
  const rn = clamp((Number(r) || 0) / 255, 0, 1);
  const gn = clamp((Number(g) || 0) / 255, 0, 1);
  const bn = clamp((Number(b) || 0) / 255, 0, 1);
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return { h: h * 360, s, l };
};

const hslToRgb = ({ h, s, l }) => {
  const hn = (((Number(h) || 0) % 360) + 360) % 360 / 360;
  const sn = clamp(Number(s) || 0, 0, 1);
  const ln = clamp(Number(l) || 0, 0, 1);

  if (sn === 0) {
    const gray = ln * 255;
    return { r: gray, g: gray, b: gray };
  }

  const hue2rgb = (p, q, t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;

  return {
    r: hue2rgb(p, q, hn + 1 / 3) * 255,
    g: hue2rgb(p, q, hn) * 255,
    b: hue2rgb(p, q, hn - 1 / 3) * 255,
  };
};

const rgbToHex = (rgb) => {
  const to = (n) => clamp(Math.round(Number(n) || 0), 0, 255).toString(16).padStart(2, '0');
  return `#${to(rgb?.r)}${to(rgb?.g)}${to(rgb?.b)}`;
};

const relativeLuminance = (hex) => {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const toLinear = (v) => {
    const c = clamp((Number(v) || 0) / 255, 0, 1);
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const r = toLinear(rgb.r);
  const g = toLinear(rgb.g);
  const b = toLinear(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrastRatio = (fgHex, bgHex) => {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  if (!Number.isFinite(l1) || !Number.isFinite(l2)) return null;
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
};

const extractBackgroundHex = (bg) => {
  if (!bg) return '';
  if (bg.type === 'solid') return srgbToHex(bg.color || '');
  if (bg.type === 'gradient') {
    const g = String(bg.gradient || '');
    const matches = g.match(/#([0-9a-fA-F]{6})/g) || [];
    if (matches[0]) return srgbToHex(matches[0]);
  }
  return '';
};

const ensureReadableTextColor = (textHex, background) => {
  const fg = srgbToHex(textHex || '');
  const bg = extractBackgroundHex(background);
  if (!bg) return fg || '#0f172a';

  const light = '#f8fafc';
  const dark = '#0f172a';

  if (!fg) {
    const lc = contrastRatio(light, bg) || 0;
    const dc = contrastRatio(dark, bg) || 0;
    return lc >= dc ? light : dark;
  }

  const current = contrastRatio(fg, bg) || 0;
  if (current >= 2.2) return fg;

  const lc = contrastRatio(light, bg) || 0;
  const dc = contrastRatio(dark, bg) || 0;
  return lc >= dc ? light : dark;
};

const applyLuminanceTransforms = (hex, colorNode) => {
  const base = hexToRgb(hex);
  if (!base || !colorNode) return hex;

  let { r, g, b } = base;

  const lumMod = Number(attr(first(colorNode, 'a\\:lumMod, lumMod'), 'val'));
  const lumOff = Number(attr(first(colorNode, 'a\\:lumOff, lumOff'), 'val'));
  if (Number.isFinite(lumMod) || Number.isFinite(lumOff)) {
    const m = Number.isFinite(lumMod) ? lumMod / 100000 : 1;
    const o = Number.isFinite(lumOff) ? lumOff / 100000 : 0;
    r = clamp(r * m + 255 * o, 0, 255);
    g = clamp(g * m + 255 * o, 0, 255);
    b = clamp(b * m + 255 * o, 0, 255);
  }

  const tint = Number(attr(first(colorNode, 'a\\:tint, tint'), 'val'));
  if (Number.isFinite(tint)) {
    const t = clamp(tint / 100000, 0, 1);
    r = r + (255 - r) * t;
    g = g + (255 - g) * t;
    b = b + (255 - b) * t;
  }

  const shade = Number(attr(first(colorNode, 'a\\:shade, shade'), 'val'));
  if (Number.isFinite(shade)) {
    const s = clamp(shade / 100000, 0, 1);
    r *= 1 - s;
    g *= 1 - s;
    b *= 1 - s;
  }

  const satMod = Number(attr(first(colorNode, 'a\\:satMod, satMod'), 'val'));
  const satOff = Number(attr(first(colorNode, 'a\\:satOff, satOff'), 'val'));
  if (Number.isFinite(satMod) || Number.isFinite(satOff)) {
    const hsl = rgbToHsl({ r, g, b });
    const m = Number.isFinite(satMod) ? satMod / 100000 : 1;
    const o = Number.isFinite(satOff) ? satOff / 100000 : 0;
    const s = clamp(hsl.s * m + o, 0, 1);
    const rgb = hslToRgb({ h: hsl.h, s, l: hsl.l });
    r = rgb.r;
    g = rgb.g;
    b = rgb.b;
  }

  return rgbToHex({ r, g, b });
};

const applyAlphaTransforms = (hex, colorNode) => {
  const rgb = hexToRgb(hex);
  if (!rgb || !colorNode) return hex;

  let alpha = 1;

  const alphaDirect = Number(attr(first(colorNode, 'a\\:alpha, alpha'), 'val'));
  if (Number.isFinite(alphaDirect)) alpha = clamp(alphaDirect / 100000, 0, 1);

  const alphaMod = Number(attr(first(colorNode, 'a\\:alphaMod, alphaMod'), 'val'));
  if (Number.isFinite(alphaMod)) alpha *= alphaMod / 100000;

  const alphaOff = Number(attr(first(colorNode, 'a\\:alphaOff, alphaOff'), 'val'));
  if (Number.isFinite(alphaOff)) alpha += alphaOff / 100000;

  alpha = clamp(alpha, 0, 1);
  if (alpha >= 0.999) return hex;

  const a = Math.round(alpha * 1000) / 1000;
  return `rgba(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)}, ${a})`;
};

const resolveFillColor = (fillNode, theme = {}) => {
  if (!fillNode) return '';
  const local = fillNode?.localName;
  if (local === 'srgbClr') {
    const hex = srgbToHex(attr(fillNode, 'val'));
    return hex ? applyLuminanceTransforms(hex, fillNode) : '';
  }
  if (local === 'sysClr') {
    const hex = srgbToHex(attr(fillNode, 'lastClr')) || srgbToHex(attr(fillNode, 'val'));
    return hex ? applyLuminanceTransforms(hex, fillNode) : '';
  }
  if (local === 'schemeClr') {
    const key = String(attr(fillNode, 'val') || '').trim();
    const hex = theme[key] || '';
    return hex ? applyLuminanceTransforms(hex, fillNode) : '';
  }

  const srgb = first(fillNode, 'a\\:srgbClr, srgbClr');
  if (srgb) {
    const hex = srgbToHex(attr(srgb, 'val'));
    return hex ? applyLuminanceTransforms(hex, srgb) : '';
  }
  const sys = first(fillNode, 'a\\:sysClr, sysClr');
  if (sys) {
    const hex = srgbToHex(attr(sys, 'lastClr')) || srgbToHex(attr(sys, 'val'));
    return hex ? applyLuminanceTransforms(hex, sys) : '';
  }
  const scheme = first(fillNode, 'a\\:schemeClr, schemeClr');
  if (scheme) {
    const key = String(attr(scheme, 'val') || '').trim();
    const hex = theme[key] || '';
    return hex ? applyLuminanceTransforms(hex, scheme) : '';
  }
  return '';
};

const resolveFillPaint = (fillNode, theme = {}) => {
  if (!fillNode) return '';
  const local = fillNode?.localName;
  if (local === 'srgbClr') {
    const hex = srgbToHex(attr(fillNode, 'val'));
    if (!hex) return '';
    return applyAlphaTransforms(applyLuminanceTransforms(hex, fillNode), fillNode);
  }
  if (local === 'sysClr') {
    const hex = srgbToHex(attr(fillNode, 'lastClr')) || srgbToHex(attr(fillNode, 'val'));
    if (!hex) return '';
    return applyAlphaTransforms(applyLuminanceTransforms(hex, fillNode), fillNode);
  }
  if (local === 'schemeClr') {
    const key = String(attr(fillNode, 'val') || '').trim();
    const hex = theme[key] || '';
    if (!hex) return '';
    return applyAlphaTransforms(applyLuminanceTransforms(hex, fillNode), fillNode);
  }

  const srgb = first(fillNode, 'a\\:srgbClr, srgbClr');
  if (srgb) {
    const hex = srgbToHex(attr(srgb, 'val'));
    if (!hex) return '';
    return applyAlphaTransforms(applyLuminanceTransforms(hex, srgb), srgb);
  }
  const sys = first(fillNode, 'a\\:sysClr, sysClr');
  if (sys) {
    const hex = srgbToHex(attr(sys, 'lastClr')) || srgbToHex(attr(sys, 'val'));
    if (!hex) return '';
    return applyAlphaTransforms(applyLuminanceTransforms(hex, sys), sys);
  }
  const scheme = first(fillNode, 'a\\:schemeClr, schemeClr');
  if (scheme) {
    const key = String(attr(scheme, 'val') || '').trim();
    const hex = theme[key] || '';
    if (!hex) return '';
    return applyAlphaTransforms(applyLuminanceTransforms(hex, scheme), scheme);
  }
  return '';
};

const resolveGradientFill = (gradFillNode, theme = {}) => {
  if (!gradFillNode) return '';
  const stops = Array.from(gradFillNode.querySelectorAll('a\\:gs, gs'));
  if (!stops.length) return '';

  const parsedStops = stops
    .map((gs, idx) => {
      const colorNode = first(gs, 'a\\:srgbClr, srgbClr, a\\:schemeClr, schemeClr, a\\:sysClr, sysClr');
      const color = resolveFillPaint(colorNode, theme) || resolveFillPaint(gs, theme);
      if (!color) return null;
      const rawPos = Number(attr(gs, 'pos'));
      const posPct = Number.isFinite(rawPos)
        ? clamp(rawPos / 1000, 0, 100)
        : (idx / Math.max(1, stops.length - 1)) * 100;
      return `${color} ${Math.round(posPct * 100) / 100}%`;
    })
    .filter(Boolean);

  if (!parsedStops.length) return '';

  const lin = first(gradFillNode, 'a\\:lin, lin');
  const angRaw = Number(attr(lin, 'ang'));
  const angleDeg = Number.isFinite(angRaw) ? ((angRaw / 60000) % 360 + 360) % 360 : 135;
  return `linear-gradient(${Math.round(angleDeg * 100) / 100}deg, ${parsedStops.join(', ')})`;
};

const paintToBackground = (paint) => {
  const p = String(paint || '').trim();
  if (!p) return null;
  if (/^linear-gradient\(/i.test(p)) return { type: 'gradient', gradient: p };
  return { type: 'solid', color: p };
};

const mimeFromPath = (path) => {
  const lower = String(path || '').toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  return 'application/octet-stream';
};

const readZipText = async (zip, path) => {
  const file = zip.file(path);
  if (!file) return '';
  return await file.async('text');
};

const readZipBase64 = async (zip, path) => {
  const file = zip.file(path);
  if (!file) return '';
  return await file.async('base64');
};

const normalizeZipPath = (path) => {
  const t = String(path || '').replace(/\\/g, '/');
  return t.replace(/^\/+/, '');
};

const pathDir = (path) => {
  const norm = normalizeZipPath(path);
  const idx = norm.lastIndexOf('/');
  return idx > 0 ? norm.slice(0, idx) : '';
};

const resolveRelatedPartPath = (fromPartPath, target) => {
  const fromDir = pathDir(fromPartPath);
  const raw = String(target || '').trim().replace(/\\/g, '/');
  if (!raw) return '';
  if (/^[a-z]+:/i.test(raw)) return '';

  const stack = raw.startsWith('/')
    ? []
    : fromDir
      .split('/')
      .filter(Boolean);

  for (const seg of raw.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (stack.length) stack.pop();
      continue;
    }
    stack.push(seg);
  }
  return normalizeZipPath(stack.join('/'));
};

const getRelsPathForPart = (partPath) => {
  const dir = pathDir(partPath);
  const partName = normalizeZipPath(partPath).split('/').pop() || '';
  if (!dir || !partName) return '';
  return `${dir}/_rels/${partName}.rels`;
};

const readPartRelationshipsDetailed = async (zip, partPath) => {
  const relsPath = getRelsPathForPart(partPath);
  if (!relsPath) return {};
  const relsXml = await readZipText(zip, relsPath);
  if (!relsXml) return {};
  const doc = parseXml(relsXml);
  const rels = Array.from(doc.querySelectorAll('Relationship'));
  const map = {};
  for (const r of rels) {
    const id = attr(r, 'Id');
    const target = attr(r, 'Target');
    const type = attr(r, 'Type');
    if (id && target) map[id] = { target, type };
  }
  return map;
};

const flattenRelationshipTargets = (relsDetailed) => {
  const map = {};
  Object.entries(relsDetailed || {}).forEach(([id, rel]) => {
    if (rel?.target) map[id] = rel.target;
  });
  return map;
};

const readThemePalette = async (zip) => {
  const xml = await readZipText(zip, 'ppt/theme/theme1.xml');
  if (!xml) return { colors: {}, fonts: {}, fillStyleDefs: { fill: [], bg: [] } };
  const doc = parseXml(xml);
  const clrScheme = first(doc, 'a\\:clrScheme, clrScheme');
  const colorKeys = ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
  const colors = {};

  colorKeys.forEach((k) => {
    const node = first(clrScheme, `a\\:${k}, ${k}`);
    const hex =
      srgbToHex(attr(first(node, 'a\\:srgbClr, srgbClr'), 'val')) ||
      srgbToHex(attr(first(node, 'a\\:sysClr, sysClr'), 'lastClr'));
    if (hex) colors[k] = hex;
  });

  const majorLatin = attr(first(doc, 'a\\:fontScheme a\\:majorFont a\\:latin, fontScheme majorFont latin'), 'typeface');
  const minorLatin = attr(first(doc, 'a\\:fontScheme a\\:minorFont a\\:latin, fontScheme minorFont latin'), 'typeface');
  const fonts = {
    major: majorLatin || '',
    minor: minorLatin || '',
  };

  const fillStyleDefs = {
    fill: Array.from(doc.querySelectorAll('a\\:fmtScheme a\\:fillStyleLst > *, fmtScheme fillStyleLst > *'))
      .map((node) => node?.outerHTML || '')
      .filter(Boolean),
    bg: Array.from(doc.querySelectorAll('a\\:fmtScheme a\\:bgFillStyleLst > *, fmtScheme bgFillStyleLst > *'))
      .map((node) => node?.outerHTML || '')
      .filter(Boolean),
  };

  return { colors, fonts, fillStyleDefs };
};

const resolveTypeface = (rawTypeface, themeFonts = {}) => {
  const tf = String(rawTypeface || '').trim();
  if (!tf) return '';
  if (tf.startsWith('+mj')) return themeFonts.major || '';
  if (tf.startsWith('+mn')) return themeFonts.minor || '';
  return tf;
};

const readClrMap = (doc) => {
  if (!doc) return null;
  const override = first(doc, 'p\\:clrMapOvr a\\:overrideClrMapping, clrMapOvr overrideClrMapping');
  const node = override || first(doc, 'p\\:clrMap, clrMap');
  if (!node) return null;
  const out = { ...DEFAULT_CLR_MAP };
  Object.keys(DEFAULT_CLR_MAP).forEach((k) => {
    const v = String(attr(node, k) || '').trim();
    if (v) out[k] = v;
  });
  return out;
};

const buildThemeColorLookup = (themeColors = {}, clrMap = null) => {
  const lookup = { ...(themeColors || {}) };
  const map = { ...DEFAULT_CLR_MAP, ...(clrMap || {}) };
  Object.entries(map).forEach(([alias, key]) => {
    if (lookup[alias]) return;
    if (lookup[key]) lookup[alias] = lookup[key];
  });
  return lookup;
};

const buildThemeFillStyles = (fillStyleDefs = { fill: [], bg: [] }, themeColors = {}) => {
  const out = {};
  const parseSnippetNode = (snippet) => {
    const xml = String(snippet || '').trim();
    if (!xml) return null;
    const wrapped = `<root xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${xml}</root>`;
    const doc = parseXml(wrapped);
    return first(doc, 'root > *');
  };

  const resolveStylePaint = (snippet) => {
    const node = parseSnippetNode(snippet);
    if (!node) return '';
    if (node.localName === 'solidFill') return resolveFillPaint(node, themeColors);
    if (node.localName === 'gradFill') return resolveGradientFill(node, themeColors);
    return '';
  };

  const fill = Array.isArray(fillStyleDefs?.fill) ? fillStyleDefs.fill : [];
  fill.forEach((snippet, idx) => {
    const paint = resolveStylePaint(snippet);
    if (paint) out[idx + 1] = paint;
  });

  const bg = Array.isArray(fillStyleDefs?.bg) ? fillStyleDefs.bg : [];
  bg.forEach((snippet, idx) => {
    const paint = resolveStylePaint(snippet);
    if (paint) out[1001 + idx] = paint;
  });

  return out;
};

const getSlideSizePx = async (zip) => {
  const presentationXml = await readZipText(zip, 'ppt/presentation.xml');
  if (!presentationXml) return null;
  const doc = parseXml(presentationXml);
  const sldSz = first(doc, 'p\\:sldSz, sldSz');
  if (!sldSz) return null;
  const cx = Number(attr(sldSz, 'cx')) || 0;
  const cy = Number(attr(sldSz, 'cy')) || 0;
  if (!cx || !cy) return null;
  return { widthPx: Math.round(emuToPx(cx)), heightPx: Math.round(emuToPx(cy)) };
};

const getSlideBackground = (slideDoc, themeColors = {}, themeFillStyles = {}) => {
  const bgPr = first(slideDoc, 'p\\:bg p\\:bgPr, bg bgPr');
  const solidFill = first(bgPr, 'a\\:solidFill, solidFill');
  const solid = resolveFillColor(solidFill, themeColors);
  if (solid) return { type: 'solid', color: solid };

  const gradFill = first(bgPr, 'a\\:gradFill, gradFill');
  const gradient = resolveGradientFill(gradFill, themeColors);
  if (gradient) return { type: 'gradient', gradient };

  const bgRef = first(slideDoc, 'p\\:bg p\\:bgRef, bg bgRef');
  const bgRefIdx = Number(attr(bgRef, 'idx'));
  if (Number.isFinite(bgRefIdx)) {
    const byStyle = paintToBackground(themeFillStyles[bgRefIdx]);
    if (byStyle) return byStyle;
  }

  const bgRefColor =
    resolveFillPaint(first(bgRef, 'a\\:srgbClr, srgbClr, a\\:schemeClr, schemeClr, a\\:sysClr, sysClr'), themeColors) ||
    resolveFillPaint(bgRef, themeColors);
  const byRefColor = paintToBackground(bgRefColor);
  if (byRefColor) return byRefColor;

  return null;
};

const readXfrmEmu = (node) => {
  const xfrm = first(node, 'a\\:xfrm, xfrm');
  const off = first(xfrm, 'a\\:off, off');
  const ext = first(xfrm, 'a\\:ext, ext');
  const rotRaw = Number(attr(xfrm, 'rot')) || 0;
  const rotDeg = rotRaw ? rotRaw / 60000 : 0;
  const xEmu = Number(attr(off, 'x')) || 0;
  const yEmu = Number(attr(off, 'y')) || 0;
  const cxEmu = Number(attr(ext, 'cx')) || 0;
  const cyEmu = Number(attr(ext, 'cy')) || 0;
  return { xEmu, yEmu, cxEmu, cyEmu, rotDeg };
};

const readTransformPxFromRectEmu = (rectEmu) => {
  const x = Math.round(emuToPx(rectEmu.xEmu || 0));
  const y = Math.round(emuToPx(rectEmu.yEmu || 0));
  const w = Math.max(1, Math.round(emuToPx(rectEmu.cxEmu || 0)));
  const h = Math.max(1, Math.round(emuToPx(rectEmu.cyEmu || 0)));
  const rotation = Number.isFinite(rectEmu.rotDeg) ? rectEmu.rotDeg : 0;
  return { x, y, w, h, rotation };
};

const _readTransform = (node) => {
  const rectEmu = readXfrmEmu(node);
  return readTransformPxFromRectEmu(rectEmu);
};

const mapParagraphAlign = (algn) => {
  if (algn === 'ctr') return 'center';
  if (algn === 'r') return 'right';
  if (algn === 'l') return 'left';
  if (algn === 'just') return 'justify';
  return 'left';
};

const mapVerticalAlign = (anchor) => {
  if (anchor === 'ctr') return 'middle';
  if (anchor === 'b') return 'bottom';
  return 'top';
};

const readParagraphText = (paragraph) => {
  const out = [];
  const visit = (node) => {
    const local = node?.localName;
    if (!local) return;
    if (local === 'br') {
      out.push('\n');
      return;
    }
    if (local === 'tab') {
      out.push('\t');
      return;
    }
    if (local === 't') {
      out.push(node.textContent ?? '');
      return;
    }
    Array.from(node.childNodes || []).forEach(visit);
  };
  Array.from(paragraph?.childNodes || []).forEach(visit);
  return out.join('');
};

const firstRunProps = (shapeDoc) => {
  return (
    first(shapeDoc, 'a\\:r a\\:rPr, r rPr') ||
    first(shapeDoc, 'a\\:fld a\\:rPr, fld rPr') ||
    first(shapeDoc, 'a\\:endParaRPr, endParaRPr') ||
    first(shapeDoc, 'a\\:defRPr, defRPr') ||
    first(shapeDoc, 'a\\:rPr, rPr')
  );
};

const readRunColor = (shapeDoc, themeColors = {}, fallbackStyleShape = null) => {
  const runProps = firstRunProps(shapeDoc) || firstRunProps(fallbackStyleShape);
  const runSolid = first(runProps, 'a\\:solidFill, solidFill');
  const direct = resolveFillColor(runSolid, themeColors);
  if (direct) return direct;

  const bodySolid =
    first(shapeDoc, 'a\\:txBody a\\:solidFill, txBody solidFill') ||
    first(fallbackStyleShape, 'a\\:txBody a\\:solidFill, txBody solidFill');
  const body = resolveFillColor(bodySolid, themeColors);
  if (body) return body;

  const fontRef =
    first(shapeDoc, 'p\\:style a\\:fontRef, style fontRef') ||
    first(fallbackStyleShape, 'p\\:style a\\:fontRef, style fontRef');
  const fontRefColor =
    resolveFillColor(first(fontRef, 'a\\:schemeClr, schemeClr, a\\:srgbClr, srgbClr, a\\:sysClr, sysClr'), themeColors) ||
    resolveFillColor(fontRef, themeColors);
  if (fontRefColor) return fontRefColor;

  return themeColors.tx1 || themeColors.dk1 || '#0f172a';
};

const readLineHeight = (shapeDoc, fallbackFontSizePx = 16, fallbackStyleShape = null) => {
  const pPr = first(shapeDoc, 'a\\:pPr, pPr') || first(fallbackStyleShape, 'a\\:pPr, pPr');
  const lnSpc = first(pPr, 'a\\:lnSpc, lnSpc');
  const pct = Number(attr(first(lnSpc, 'a\\:spcPct, spcPct'), 'val'));
  if (Number.isFinite(pct) && pct > 0) return Math.max(0.6, pct / 100000);

  const pts = Number(attr(first(lnSpc, 'a\\:spcPts, spcPts'), 'val'));
  if (Number.isFinite(pts) && pts > 0) {
    const linePx = (pts / 100) * (PX_PER_INCH / 72);
    return Math.max(0.6, linePx / Math.max(1, fallbackFontSizePx));
  }
  return 1.2;
};

const readTextInsets = (shapeDoc) => {
  const bodyPr = first(shapeDoc, 'a\\:bodyPr, bodyPr');
  const toPx = (v, fallbackPx) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return fallbackPx;
    return Math.round(emuToPx(n));
  };

  return {
    paddingLeft: toPx(attr(bodyPr, 'lIns'), 10),
    paddingRight: toPx(attr(bodyPr, 'rIns'), 10),
    paddingTop: toPx(attr(bodyPr, 'tIns'), 5),
    paddingBottom: toPx(attr(bodyPr, 'bIns'), 5),
    verticalAlign: mapVerticalAlign(attr(bodyPr, 'anchor')),
  };
};

const readTextRuns = (shapeDoc, { themeColors = {}, themeFonts = {}, fallbackStyleShape = null } = {}) => {
  const effectiveStyleDoc = fallbackStyleShape || shapeDoc;
  const paragraphs = Array.from(shapeDoc.querySelectorAll('a\\:txBody > a\\:p, txBody > p, a\\:p, p'));
  const textParts = paragraphs.map((p) => readParagraphText(p));
  const text = textParts.join('\n');

  const styleRPr = firstRunProps(shapeDoc) || firstRunProps(effectiveStyleDoc);
  const sz = Number(attr(styleRPr, 'sz')) || 0;
  const fontSizePx = sz ? Math.round((sz / 100) * (PX_PER_INCH / 72)) : 16;
  const isBold = attr(styleRPr, 'b') === '1';
  const isItalic = attr(styleRPr, 'i') === '1';

  const latinTypeface = attr(first(styleRPr, 'a\\:latin, latin'), 'typeface');
  const fallbackTypeface = attr(first(styleRPr, 'a\\:ea, ea'), 'typeface') || attr(first(styleRPr, 'a\\:cs, cs'), 'typeface');
  const resolvedTypeface = resolveTypeface(latinTypeface || fallbackTypeface, themeFonts);
  const fontFamily = resolvedTypeface ? `${resolvedTypeface}, sans-serif` : 'Inter, sans-serif';

  const pPr = first(shapeDoc, 'a\\:pPr, pPr') || first(effectiveStyleDoc, 'a\\:pPr, pPr');
  const textAlign = mapParagraphAlign(attr(pPr, 'algn'));
  const color = readRunColor(shapeDoc, themeColors, effectiveStyleDoc);
  const lineHeight = readLineHeight(shapeDoc, fontSizePx, effectiveStyleDoc);
  const insets = readTextInsets(effectiveStyleDoc);

  return {
    text,
    fontFamily,
    fontSizePx,
    fontWeight: isBold ? 800 : 600,
    fontStyle: isItalic ? 'italic' : 'normal',
    color,
    textAlign,
    lineHeight,
    ...insets,
  };
};

const readShapeFill = (shapeDoc, themeColors = {}, themeFillStyles = {}, fallbackStyleShape = null) => {
  const fill = first(shapeDoc, 'p\\:spPr a\\:solidFill, spPr solidFill');
  const solid = resolveFillPaint(fill, themeColors);
  if (solid) return solid;

  const grad = first(shapeDoc, 'p\\:spPr a\\:gradFill, spPr gradFill');
  const gradient = resolveGradientFill(grad, themeColors);
  if (gradient) return gradient;

  const patt = first(shapeDoc, 'p\\:spPr a\\:pattFill, spPr pattFill');
  const pattColor =
    resolveFillPaint(first(patt, 'a\\:fgClr, fgClr'), themeColors) ||
    resolveFillPaint(first(patt, 'a\\:bgClr, bgClr'), themeColors);
  if (pattColor) return pattColor;

  const fillRef =
    first(shapeDoc, 'p\\:style a\\:fillRef, style fillRef') ||
    first(fallbackStyleShape, 'p\\:style a\\:fillRef, style fillRef');
  const fillRefIdx = Number(attr(fillRef, 'idx'));
  if (Number.isFinite(fillRefIdx)) {
    const stylePaint = themeFillStyles[fillRefIdx] || themeFillStyles[1000 + fillRefIdx];
    if (stylePaint) return stylePaint;
  }

  const fillRefColor =
    resolveFillPaint(first(fillRef, 'a\\:srgbClr, srgbClr, a\\:schemeClr, schemeClr, a\\:sysClr, sysClr'), themeColors) ||
    resolveFillPaint(fillRef, themeColors);
  if (fillRefColor) return fillRefColor;

  return '';
};

const readShapeGeometry = (shapeDoc) => {
  const geom = first(shapeDoc, 'p\\:spPr a\\:prstGeom, spPr prstGeom');
  const prst = attr(geom, 'prst');
  if (prst === 'ellipse') return 'circle';
  if (prst === 'roundRect') return 'rect';
  if (prst === 'line') return 'line';
  return 'rect';
};

const readGroupCtx = (grpNode) => {
  const xfrm = first(grpNode, 'a\\:xfrm, xfrm');
  const off = first(xfrm, 'a\\:off, off');
  const ext = first(xfrm, 'a\\:ext, ext');
  const chOff = first(xfrm, 'a\\:chOff, chOff');
  const chExt = first(xfrm, 'a\\:chExt, chExt');

  const rotRaw = Number(attr(xfrm, 'rot')) || 0;
  const rotDeg = rotRaw ? rotRaw / 60000 : 0;

  const offX = Number(attr(off, 'x')) || 0;
  const offY = Number(attr(off, 'y')) || 0;
  const extCx = Number(attr(ext, 'cx')) || 0;
  const extCy = Number(attr(ext, 'cy')) || 0;
  const chOffX = Number(attr(chOff, 'x')) || 0;
  const chOffY = Number(attr(chOff, 'y')) || 0;
  const chExtCx = Number(attr(chExt, 'cx')) || extCx || 1;
  const chExtCy = Number(attr(chExt, 'cy')) || extCy || 1;

  return {
    offX,
    offY,
    extCx,
    extCy,
    chOffX,
    chOffY,
    chExtCx: chExtCx || 1,
    chExtCy: chExtCy || 1,
    rotDeg,
  };
};

const applyGroupCtx = (rectEmu, ctx) => {
  if (!ctx) return rectEmu;
  const extCx = Number(ctx.extCx) || 0;
  const extCy = Number(ctx.extCy) || 0;
  const scaleX = extCx > 0 ? extCx / (Number(ctx.chExtCx) || 1) : 1;
  const scaleY = extCy > 0 ? extCy / (Number(ctx.chExtCy) || 1) : 1;

  const xEmu = (Number(ctx.offX) || 0) + (Number(rectEmu.xEmu) - (Number(ctx.chOffX) || 0)) * scaleX;
  const yEmu = (Number(ctx.offY) || 0) + (Number(rectEmu.yEmu) - (Number(ctx.chOffY) || 0)) * scaleY;
  const cxEmu = Number(rectEmu.cxEmu) * scaleX;
  const cyEmu = Number(rectEmu.cyEmu) * scaleY;
  const rotDeg = (Number(rectEmu.rotDeg) || 0) + (Number(ctx.rotDeg) || 0);

  return { xEmu, yEmu, cxEmu, cyEmu, rotDeg };
};

const applyGroupStack = (rectEmu, stack) => {
  if (!Array.isArray(stack) || stack.length === 0) return rectEmu;
  let next = rectEmu;
  for (let i = stack.length - 1; i >= 0; i--) {
    next = applyGroupCtx(next, stack[i]);
  }
  return next;
};

const getSlideOrderNodes = (slideDoc) => {
  const spTree = first(slideDoc, 'p\\:spTree, spTree');
  if (!spTree) return [];

  const out = [];
  const visit = (node, groupStack) => {
    const local = node?.localName;
    if (!local) return;
    if (local === 'sp' || local === 'pic') {
      out.push({ node, groupStack });
      return;
    }
    if (local === 'grpSp') {
      const ctx = readGroupCtx(node);
      const nextStack = (groupStack || []).concat(ctx);
      Array.from(node.children || []).forEach((child) => visit(child, nextStack));
      return;
    }
    Array.from(node.children || []).forEach((child) => visit(child, groupStack));
  };

  Array.from(spTree.children || []).forEach((child) => visit(child, []));
  return out;
};

const isPlaceholderShape = (node) => Boolean(first(node, 'p\\:nvSpPr p\\:nvPr p\\:ph, nvSpPr nvPr ph'));

const getPlaceholderKey = (node) => {
  const ph = first(node, 'p\\:nvSpPr p\\:nvPr p\\:ph, nvSpPr nvPr ph');
  if (!ph) return '';
  const idx = String(attr(ph, 'idx') || '').trim();
  const type = String(attr(ph, 'type') || 'body').trim();
  return idx ? `idx:${idx}` : `type:${type}`;
};

const buildPlaceholderStyleMap = (layoutDoc, masterDoc) => {
  const map = new Map();
  const collect = (doc) => {
    if (!doc) return;
    const nodes = getSlideOrderNodes(doc)
      .map((n) => n.node)
      .filter((node) => node?.localName === 'sp' && isPlaceholderShape(node));
    nodes.forEach((node) => {
      const key = getPlaceholderKey(node);
      if (!key || map.has(key)) return;
      map.set(key, node);
    });
  };
  collect(masterDoc);
  collect(layoutDoc);
  return map;
};

const collectRenderableNodes = (doc, source, rels, partPath, themeColors, themeFonts) => {
  if (!doc) return [];
  const entries = getSlideOrderNodes(doc);
  if (source === 'slide') {
    return entries.map((entry) => ({ ...entry, source, rels, partPath }));
  }

  return entries
    .filter((entry) => {
      const node = entry?.node;
      if (!node?.localName) return false;
      if (node.localName === 'pic') return true;
      if (node.localName !== 'sp') return false;
      if (!isPlaceholderShape(node)) return true;
      const run = readTextRuns(node, { themeColors, themeFonts });
      return Boolean(String(run.text || '').trim());
    })
    .map((entry) => ({ ...entry, source, rels, partPath }));
};

const readRelationships = async (zip, slideIndex) => {
  const partPath = `ppt/slides/slide${slideIndex}.xml`;
  const detailed = await readPartRelationshipsDetailed(zip, partPath);
  return flattenRelationshipTargets(detailed);
};

const normalizeTargetPath = (target, fromPartPath = 'ppt/slides/slide1.xml') => {
  return resolveRelatedPartPath(fromPartPath, target);
};

const isSupportedMediaPath = (path) => {
  const lower = String(path || '').toLowerCase();
  return Boolean(lower.match(/\.(png|jpe?g|svg|webp)$/i));
};

const readPptMedia = async (zip) => {
  const map = {};
  const names = Object.keys(zip.files).filter((name) => /^ppt\/media\//i.test(name) && isSupportedMediaPath(name));
  for (const name of names) {
    const base64 = await readZipBase64(zip, name);
    if (!base64) continue;
    const mime = mimeFromPath(name);
    map[normalizeZipPath(name)] = `data:${mime};base64,${base64}`;
  }
  return map;
};

const resolveImageDataUrlFromRid = async ({ rid, rels = {}, partPath = '', mediaMap = {}, zip }) => {
  if (!rid) return '';
  const targetRaw = rels[rid] || '';
  const target = normalizeZipPath(normalizeTargetPath(targetRaw, partPath));
  if (!target || !isSupportedMediaPath(target)) return '';

  let dataUrl = mediaMap[target] || '';
  if (!dataUrl) {
    const base64 = await readZipBase64(zip, target);
    if (base64) dataUrl = `data:${mimeFromPath(target)};base64,${base64}`;
  }
  return dataUrl;
};

const getBlipEmbedRid = (blipNode) => {
  if (!blipNode) return '';
  const direct = attr(blipNode, 'r:embed') || attr(blipNode, 'embed');
  if (direct) return direct;
  const byLocal = attrByLocalName(blipNode, 'embed');
  return byLocal || '';
};

const rectsOverlap = (a, b, pad = 2) => {
  const ax1 = a.x - pad;
  const ay1 = a.y - pad;
  const ax2 = a.x + a.w + pad;
  const ay2 = a.y + a.h + pad;
  const bx1 = b.x - pad;
  const by1 = b.y - pad;
  const bx2 = b.x + b.w + pad;
  const by2 = b.y + b.h + pad;
  return ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;
};

const clampRectToBounds = (rect, bounds) => {
  const maxW = Math.max(1, bounds.w);
  const maxH = Math.max(1, bounds.h);
  let w = Math.max(1, rect.w);
  let h = Math.max(1, rect.h);

  if (w > maxW) {
    const s = maxW / w;
    w = maxW;
    h = Math.max(1, Math.round(h * s));
  }
  if (h > maxH) {
    const s = maxH / h;
    h = maxH;
    w = Math.max(1, Math.round(w * s));
  }

  const x = clamp(rect.x, 0, Math.max(0, maxW - w));
  const y = clamp(rect.y, 0, Math.max(0, maxH - h));

  return { x, y, w, h };
};

const resolveNonOverlappingRect = (rect, existing, bounds) => {
  const clamped = clampRectToBounds(rect, bounds);
  const collides = (r) => existing.some((b) => rectsOverlap(r, b, 2));
  if (!collides(clamped)) return clamped;

  const step = 12;
  const maxSteps = 160;
  for (let i = 1; i <= maxSteps; i++) {
    const candidate = clampRectToBounds({ ...clamped, y: clamped.y + i * step }, bounds);
    if (!collides(candidate)) return candidate;
  }
  for (let i = 1; i <= maxSteps; i++) {
    const candidate = clampRectToBounds({ ...clamped, x: clamped.x + i * step }, bounds);
    if (!collides(candidate)) return candidate;
  }
  for (let i = 1; i <= maxSteps; i++) {
    const candidate = clampRectToBounds({ ...clamped, x: clamped.x + i * step, y: clamped.y + i * step }, bounds);
    if (!collides(candidate)) return candidate;
  }
  return clamped;
};

export async function importPptxToEditablePages(arrayBuffer, { onProgress } = {}) {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const slideSizePx = await getSlideSizePx(zip);
  const mediaMap = await readPptMedia(zip);
  const theme = await readThemePalette(zip);
  const baseThemeColors = theme.colors || {};
  const themeFonts = theme.fonts || {};
  const baseThemeFillStyleDefs = theme.fillStyleDefs || { fill: [], bg: [] };
  const slideNames = Object.keys(zip.files)
    .map((name) => {
      const m = /^ppt\/slides\/slide(\d+)\.xml$/i.exec(name);
      if (!m) return null;
      return { name, index: Number(m[1]) || 0 };
    })
    .filter(Boolean)
    .sort((a, b) => a.index - b.index);

  const total = slideNames.length;
  const pages = [];

  for (let i = 0; i < slideNames.length; i++) {
    const { name, index } = slideNames[i];
    onProgress?.({ phase: 'slides', current: i + 1, total });

    const slideXml = await readZipText(zip, name);
    const slideDoc = parseXml(slideXml);
    const slideRelsDetailed = await readPartRelationshipsDetailed(zip, name);
    const slideRels = flattenRelationshipTargets(slideRelsDetailed);

    const slideLayoutRel = Object.values(slideRelsDetailed).find((rel) => String(rel?.type || '').endsWith('/slideLayout'));
    const layoutPartPath = slideLayoutRel?.target ? normalizeZipPath(resolveRelatedPartPath(name, slideLayoutRel.target)) : '';
    const layoutXml = layoutPartPath ? await readZipText(zip, layoutPartPath) : '';
    const layoutDoc = layoutXml ? parseXml(layoutXml) : null;
    const layoutRelsDetailed = layoutPartPath ? await readPartRelationshipsDetailed(zip, layoutPartPath) : {};
    const layoutRels = flattenRelationshipTargets(layoutRelsDetailed);

    const slideMasterRel = Object.values(layoutRelsDetailed).find((rel) => String(rel?.type || '').endsWith('/slideMaster'));
    const masterPartPath = slideMasterRel?.target ? normalizeZipPath(resolveRelatedPartPath(layoutPartPath, slideMasterRel.target)) : '';
    const masterXml = masterPartPath ? await readZipText(zip, masterPartPath) : '';
    const masterDoc = masterXml ? parseXml(masterXml) : null;
    const masterRels = flattenRelationshipTargets(masterPartPath ? await readPartRelationshipsDetailed(zip, masterPartPath) : {});

    const clrMap = readClrMap(slideDoc) || readClrMap(layoutDoc) || readClrMap(masterDoc) || DEFAULT_CLR_MAP;
    const themeColors = buildThemeColorLookup(baseThemeColors, clrMap);
    const themeFillStyles = buildThemeFillStyles(baseThemeFillStyleDefs, themeColors);

    const bg =
      getSlideBackground(slideDoc, themeColors, themeFillStyles) ||
      getSlideBackground(layoutDoc, themeColors, themeFillStyles) ||
      getSlideBackground(masterDoc, themeColors, themeFillStyles);

    const nodes = collectRenderableNodes(slideDoc, 'slide', slideRels, name, themeColors, themeFonts);

    const placeholderStyles = buildPlaceholderStyleMap(layoutDoc, masterDoc);
    const elements = [];
    let z = 1;
    const bounds = { w: slideSizePx?.widthPx || 1280, h: slideSizePx?.heightPx || 720 };

    if (bg) {
      elements.push({
        id: createId('pptx_bg'),
        type: 'background',
        x: 0,
        y: 0,
        w: bounds.w,
        h: bounds.h,
        rotation: 0,
        zIndex: -1000,
        locked: false,
        visible: true,
        props: { background: bg },
      });
    }

    for (const entry of nodes) {
      const node = entry?.node;
      const groupStack = entry?.groupStack || [];
      const nodeRels = entry?.rels || {};
      const nodePartPath = entry?.partPath || name;
      if (!node?.localName) continue;

      if (node.localName === 'sp') {
        const rectEmu = applyGroupStack(readXfrmEmu(node), groupStack);
        const t = readTransformPxFromRectEmu(rectEmu);
        const placeholderKey = getPlaceholderKey(node);
        const fallbackStyleShape = entry?.source === 'slide' && placeholderKey ? placeholderStyles.get(placeholderKey) : null;
        const run = readTextRuns(node, { themeColors, themeFonts, fallbackStyleShape });
        const shapeFill = readShapeFill(node, themeColors, themeFillStyles, fallbackStyleShape);
        const lineFill = resolveFillPaint(first(node, 'p\\:spPr a\\:ln a\\:solidFill, spPr ln solidFill'), themeColors);
        const geo = readShapeGeometry(node);
        const shapeBlip = first(node, 'p\\:spPr a\\:blipFill a\\:blip, spPr blipFill blip');
        const shapeImageRid = getBlipEmbedRid(shapeBlip);
        const shapeImageSrc = await resolveImageDataUrlFromRid({
          rid: shapeImageRid,
          rels: nodeRels,
          partPath: nodePartPath,
          mediaMap,
          zip,
        });

        if (shapeImageSrc) {
          elements.push({
            id: createId('pptx_img'),
            type: 'image',
            x: t.x,
            y: t.y,
            w: Math.max(1, t.w),
            h: Math.max(1, t.h),
            rotation: t.rotation,
            zIndex: z++,
            locked: false,
            visible: true,
            props: {
              src: shapeImageSrc,
              fit: 'cover',
              position: 'center',
              importRole: 'pptx-shape-image',
            },
          });
        }

        if (String(run.text || '').trim()) {
          const effectiveTextColor = ensureReadableTextColor(run.color, bg);
          elements.push({
            id: createId('pptx_text'),
            type: 'text',
            x: t.x,
            y: t.y,
            w: t.w,
            h: t.h,
            rotation: t.rotation,
            zIndex: z++,
            locked: false,
            visible: true,
            props: {
              variant: 'body',
              text: run.text,
              fontFamily: run.fontFamily,
              fontSize: run.fontSizePx,
              fontWeight: run.fontWeight,
              color: effectiveTextColor,
              fontStyle: run.fontStyle,
              lineHeight: run.lineHeight ?? 1.2,
              textAlign: run.textAlign || 'left',
              paddingTop: run.paddingTop,
              paddingRight: run.paddingRight,
              paddingBottom: run.paddingBottom,
              paddingLeft: run.paddingLeft,
              verticalAlign: run.verticalAlign || 'top',
              importRole: 'pptx-text',
            },
          });
        } else if (!shapeImageSrc && (shapeFill || lineFill)) {
          const paint = shapeFill || lineFill;
          if (geo === 'line') {
            const lineWidthEmu = Number(attr(first(node, 'p\\:spPr a\\:ln, spPr ln'), 'w')) || 0;
            elements.push({
              id: createId('pptx_line'),
              type: 'line',
              x: t.x,
              y: t.y,
              w: t.w,
              h: t.h,
              rotation: t.rotation,
              zIndex: z++,
              locked: false,
              visible: true,
              props: {
                color: paint,
                thickness: lineWidthEmu ? Math.max(1, Math.round(emuToPx(lineWidthEmu))) : Math.max(1, Math.round(Math.min(t.w, t.h) / 6)),
                importRole: 'pptx-line',
              },
            });
          } else {
            elements.push({
              id: createId('pptx_shape'),
              type: 'shape',
              x: t.x,
              y: t.y,
              w: t.w,
              h: t.h,
              rotation: t.rotation,
              zIndex: z++,
              locked: false,
              visible: true,
              props: {
                shape: geo === 'circle' ? 'circle' : 'rect',
                fill: paint,
                radius: geo === 'circle' ? 9999 : 12,
                importRole: 'pptx-shape',
              },
            });
          }
        }
        continue;
      }

      if (node.localName === 'pic') {
        const rectEmu = applyGroupStack(readXfrmEmu(node), groupStack);
        const t = readTransformPxFromRectEmu(rectEmu);
        const blip = first(node, 'a\\:blip, blip');
        const rid = getBlipEmbedRid(blip);
        const fallbackDataUrl = await resolveImageDataUrlFromRid({
          rid,
          rels: nodeRels,
          partPath: nodePartPath,
          mediaMap,
          zip,
        });

        if (fallbackDataUrl) {
          const placed = {
            x: t.x,
            y: t.y,
            w: Math.max(1, t.w),
            h: Math.max(1, t.h),
          };
          elements.push({
            id: createId('pptx_img'),
            type: 'image',
            x: placed.x,
            y: placed.y,
            w: placed.w,
            h: placed.h,
            rotation: t.rotation,
            zIndex: z++,
            locked: false,
            visible: true,
            props: {
              src: fallbackDataUrl,
              fit: 'contain',
              position: 'center',
              importRole: 'pptx-image',
            },
          });
        }
      }
    }

    pages.push({
      slideIndex: index,
      elements,
    });

    await new Promise((r) => setTimeout(r, 0));
  }

  return { slideSizePx, pages };
}

export async function importPptxHybrid(arrayBuffer, { onProgress } = {}) {
  const result = await importPptxToEditablePages(arrayBuffer, { onProgress });
  const slideSizePx = result?.slideSizePx || { widthPx: 1280, heightPx: 720 };
  const pages = (result?.pages || []).map((p) => {
    const original = Array.isArray(p?.elements) ? p.elements : [];
    const bgIndex = original.findIndex((el) => el?.type === 'background');
    const bgEl = bgIndex >= 0 ? original[bgIndex] : null;

    const background =
      bgEl && bgEl.props?.background
        ? {
            ...bgEl,
            x: 0,
            y: 0,
            w: slideSizePx.widthPx,
            h: slideSizePx.heightPx,
            rotation: 0,
            zIndex: 0,
            locked: true,
            visible: true,
            props: { ...(bgEl.props || {}), importRole: 'hybrid-background' },
          }
        : null;

    const overlayOriginal = original.filter((_, idx) => idx !== bgIndex);
    const zVals = overlayOriginal.map((el) => (typeof el?.zIndex === 'number' ? el.zIndex : 1));
    const minZ = zVals.length ? Math.min(...zVals) : 1;
    const overlay = overlayOriginal.map((el) => {
      const normalizedZ = 10 + ((typeof el?.zIndex === 'number' ? el.zIndex : 1) - minZ);
      const next = {
        ...el,
        zIndex: normalizedZ,
        locked: Boolean(el?.locked),
        visible: el?.visible !== false,
        props: { ...(el?.props || {}) },
      };
      if (next.type === 'text') next.props.editable = true;
      if (!next.props.importRole) {
        if (next.type === 'image') next.props.importRole = 'pptx-image';
        else if (next.type === 'text') next.props.importRole = 'pptx-text';
        else next.props.importRole = `pptx-${next.type || 'el'}`;
      }
      return next;
    });

    return {
      ...p,
      elements: background ? [background, ...overlay] : overlay,
    };
  });

  return { slideSizePx, pages };
}

export const __testables = {
  emuToPx,
  srgbToHex,
  mimeFromPath,
  normalizeTargetPath,
  readPptMedia,
  readRelationships,
  getBlipEmbedRid,
  applyGroupCtx,
  applyGroupStack,
  resolveNonOverlappingRect,
  clampRectToBounds,
  rectsOverlap,
};
