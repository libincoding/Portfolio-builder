import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf';
import workerSrc from 'pdfjs-dist/legacy/build/pdf.worker?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const matrixBBox = (matrix) => {
  const bbox = pdfjsLib.Util.getAxialAlignedBoundingBox([0, 0, 1, 1], matrix);
  const minX = Math.min(bbox[0], bbox[2]);
  const minY = Math.min(bbox[1], bbox[3]);
  const maxX = Math.max(bbox[0], bbox[2]);
  const maxY = Math.max(bbox[1], bbox[3]);
  return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
};

const normalizeImageData = (img) => {
  if (!img?.data || !img?.width || !img?.height) return null;
  const width = Number(img.width) || 0;
  const height = Number(img.height) || 0;
  if (!width || !height) return null;
  const raw = img.data instanceof Uint8ClampedArray ? img.data : new Uint8ClampedArray(img.data);
  const expectedRgba = width * height * 4;
  if (raw.length === expectedRgba) return new ImageData(raw, width, height);
  const expectedRgb = width * height * 3;
  const expectedGray = width * height;
  try {
    if (raw.length === expectedRgb) {
      const out = new Uint8ClampedArray(expectedRgba);
      for (let i = 0, o = 0; i < raw.length; i += 3, o += 4) {
        out[o] = raw[i];
        out[o + 1] = raw[i + 1];
        out[o + 2] = raw[i + 2];
        out[o + 3] = 255;
      }
      return new ImageData(out, width, height);
    }
    if (raw.length === expectedGray) {
      const out = new Uint8ClampedArray(expectedRgba);
      for (let i = 0, o = 0; i < raw.length; i += 1, o += 4) {
        const v = raw[i];
        out[o] = v;
        out[o + 1] = v;
        out[o + 2] = v;
        out[o + 3] = 255;
      }
      return new ImageData(out, width, height);
    }
  } catch {
    return null;
  }
  return null;
};

const imageToDataUrl = (img) => {
  if (!img) return '';
  const canvas = document.createElement('canvas');
  let width = 0;
  let height = 0;
  let draw = null;

  if (img instanceof HTMLImageElement) {
    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
    draw = (ctx) => ctx.drawImage(img, 0, 0);
  } else if (img instanceof HTMLCanvasElement) {
    width = img.width;
    height = img.height;
    draw = (ctx) => ctx.drawImage(img, 0, 0);
  } else if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
    width = img.width;
    height = img.height;
    draw = (ctx) => ctx.drawImage(img, 0, 0);
  } else if (img instanceof ImageData) {
    width = img.width;
    height = img.height;
    draw = (ctx) => ctx.putImageData(img, 0, 0);
  } else if (img?.data && img?.width && img?.height) {
    width = img.width;
    height = img.height;
    draw = (ctx) => {
      const imageData = normalizeImageData(img);
      if (!imageData) return;
      ctx.putImageData(imageData, 0, 0);
    };
  }

  if (!width || !height || !draw) return '';
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  try {
    draw(ctx);
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
};

const normalizeFontFamily = (value) => {
  const v = String(value || '').trim();
  if (!v) return 'Inter, sans-serif';
  return v.includes(',') ? v : `${v}, Inter, sans-serif`;
};

const sanitizeColor = (value) => {
  const v = String(value || '').trim();
  if (!v) return '';
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) return v;
  if (/^rgba?\(/i.test(v)) return v;
  return '';
};

const normalizeFontWeight = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n);
  if (rounded < 100 || rounded > 900) return null;
  return Math.round(rounded / 50) * 50;
};

const inferFontWeight = ({ fallback, fontName, fontFamily, style }) => {
  const fromStyle = normalizeFontWeight(style?.fontWeight);
  if (fromStyle) return fromStyle;
  const hint = `${fontName || ''} ${fontFamily || ''}`.toLowerCase();
  if (hint.includes('black')) return 900;
  if (hint.includes('extrabold') || hint.includes('extra bold')) return 800;
  if (hint.includes('bold')) return 700;
  if (hint.includes('semibold') || hint.includes('semi bold')) return 600;
  if (hint.includes('medium')) return 500;
  if (hint.includes('light')) return 300;
  return fallback;
};

const inferFontStyle = ({ fontName, fontFamily, style }) => {
  const fromStyle = String(style?.fontStyle || '').toLowerCase();
  if (fromStyle.includes('italic')) return 'italic';
  const hint = `${fontName || ''} ${fontFamily || ''}`.toLowerCase();
  if (hint.includes('italic') || hint.includes('oblique')) return 'italic';
  return 'normal';
};

const isDecorativeText = ({ text, fontSize, w, viewportWidth, opacity }) => {
  const t = String(text || '').trim();
  if (!t) return false;
  const vw = Number(viewportWidth) || 0;
  if (!(vw > 0)) return false;
  const isVeryLarge = (Number(fontSize) || 0) >= 64;
  const isShort = t.length <= 24;
  const isWide = (Number(w) || 0) >= vw * 0.75;
  const isRepeatedToken = /^(\b\w+\b)(?:\s+\1)+$/i.test(t);
  const alpha = Number(opacity);
  const isFaint = Number.isFinite(alpha) ? alpha > 0 && alpha <= 0.4 : false;
  return (isVeryLarge && isShort && isWide) || (isVeryLarge && isRepeatedToken) || (isVeryLarge && isWide && isFaint);
};

const buildTextElements = (items, viewport, styles = {}) => {
  const mapped = (items || [])
    .map((item) => {
      const text = String(item?.str || '');
      if (!text.trim()) return null;
      const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
      const rawW = Math.max(0, Number(item?.width) || 0);
      const rawH = Math.max(0, Number(item?.height) || 0);
      const bbox = pdfjsLib.Util.getAxialAlignedBoundingBox([0, 0, rawW, rawH], tx);
      const minX = Math.min(bbox[0], bbox[2]);
      const minY = Math.min(bbox[1], bbox[3]);
      const maxX = Math.max(bbox[0], bbox[2]);
      const maxY = Math.max(bbox[1], bbox[3]);
      const boxW = Math.max(1, maxX - minX);
      const boxH = Math.max(1, maxY - minY);
      const inferred = Math.max(boxH, Math.hypot(tx[0], tx[1]) || 0, Math.hypot(tx[2], tx[3]) || 0, 12);
      const fontSize = clamp(Math.round(inferred), 8, 160);
      const width = clamp(Math.round(rawW || boxW || fontSize * text.length * 0.6), 1, Math.round(viewport.width));
      const height = clamp(Math.round(rawH || boxH || fontSize * 1.2), 10, Math.round(viewport.height));
      const x = minX;
      const y = minY;
      return {
        text,
        x,
        y,
        width,
        height,
        fontSize,
        hasEOL: Boolean(item?.hasEOL),
        fontName: String(item?.fontName || ''),
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a.y === b.y ? a.x - b.x : a.y - b.y));

  if (mapped.length === 0) return [];

  const lines = [];
  for (const item of mapped) {
    const tolerance = Math.max(2, item.height * 0.6);
    let line = lines.find((l) => Math.abs(l.y - item.y) <= tolerance);
    if (!line) {
      line = {
        items: [],
        y: item.y,
        height: item.height,
        hasEOL: false,
      };
      lines.push(line);
    }
    line.items.push(item);
    line.y = (line.y * (line.items.length - 1) + item.y) / line.items.length;
    line.height = Math.max(line.height, item.height);
    line.hasEOL = line.hasEOL || item.hasEOL;
  }

  const normalizedLines = lines
    .map((line) => {
      const itemsSorted = line.items.sort((a, b) => a.x - b.x);
      const parts = [];
      let prev = null;
      for (const item of itemsSorted) {
        if (prev) {
          const gap = item.x - (prev.x + prev.width);
          const avgChar = prev.width / Math.max(1, prev.text.length);
          if (gap > avgChar * 0.5) parts.push(' ');
        }
        parts.push(item.text);
        prev = item;
      }
      const text = parts.join('').trimEnd();
      const minX = Math.min(...itemsSorted.map((i) => i.x));
      const maxX = Math.max(...itemsSorted.map((i) => i.x + i.width));
      const minY = Math.min(...itemsSorted.map((i) => i.y));
      const maxY = Math.max(...itemsSorted.map((i) => i.y + i.height));
      const fontSize = Math.round(itemsSorted.reduce((acc, i) => acc + i.fontSize, 0) / itemsSorted.length);
      const fontName = String(itemsSorted.find((i) => i.fontName)?.fontName || '');
      return {
        text,
        minX,
        maxX,
        minY,
        maxY,
        y: line.y,
        height: line.height,
        fontSize,
        hasEOL: line.hasEOL,
        fontName,
      };
    })
    .filter((line) => line.text.trim().length > 0)
    .sort((a, b) => a.y - b.y);

  const paragraphs = [];
  let current = null;
  for (let i = 0; i < normalizedLines.length; i++) {
    const line = normalizedLines[i];
    const prev = normalizedLines[i - 1];
    const gap = prev ? line.minY - prev.maxY : 0;
    const gapThreshold = prev ? Math.max(10, prev.height * 1.6) : 0;
    const shouldBreak = !current || prev?.hasEOL || gap > gapThreshold;
    if (shouldBreak) {
      if (current) paragraphs.push(current);
      current = { lines: [line] };
    } else {
      current.lines.push(line);
    }
  }
  if (current) paragraphs.push(current);

  const elements = paragraphs.map((para) => {
    const lines = para.lines;
    const text = lines.map((l) => l.text).join('\n');
    const minX = Math.min(...lines.map((l) => l.minX));
    const maxX = Math.max(...lines.map((l) => l.maxX));
    const minY = Math.min(...lines.map((l) => l.minY));
    const maxY = Math.max(...lines.map((l) => l.maxY));
    const fontSize = Math.max(10, Math.round(lines.reduce((acc, l) => acc + l.fontSize, 0) / lines.length));
    const lineHeight = 1.2;
    const computedHeight = Math.round(lines.length * fontSize * lineHeight);
    const width = Math.max(40, Math.round(maxX - minX));
    const height = Math.max(14, Math.round(Math.max(maxY - minY, computedHeight)));
    const x = clamp(Math.round(minX), 0, Math.round(viewport.width) - 2);
    const y = clamp(Math.round(minY), 0, Math.round(viewport.height) - 2);
    const variant = fontSize >= 26 ? 'heading' : fontSize >= 18 ? 'subheading' : 'body';
    const fontName = String(lines.find((l) => l.fontName)?.fontName || '');
    const style = styles?.[fontName] || {};
    const fontFamily = normalizeFontFamily(style?.fontFamily);
    const fallbackWeight = variant === 'heading' ? 800 : variant === 'subheading' ? 700 : 500;
    const fontWeight = inferFontWeight({ fallback: fallbackWeight, fontName, fontFamily, style });
    const fontStyle = inferFontStyle({ fontName, fontFamily, style });
    const color =
      sanitizeColor(style?.color) ||
      sanitizeColor(style?.fillColor) ||
      sanitizeColor(style?.fgColor) ||
      '#0f172a';
    const opacity = style?.opacity ?? style?.alpha ?? style?.fillOpacity;
    const decorative = isDecorativeText({ text, fontSize, w: width, viewportWidth: viewport.width, opacity });
    return {
      type: 'text',
      x,
      y,
      w: width,
      h: height,
      rotation: 0,
      zIndex: decorative ? 0 : 2,
      locked: decorative,
      visible: true,
      props: {
        variant,
        text,
        fontFamily,
        fontSize,
        fontWeight,
        fontStyle,
        color,
        lineHeight,
        textAlign: 'left',
        importTextRole: decorative ? 'decorative' : 'content',
        editable: !decorative,
      },
    };
  });

  return elements;
};

const renderPageToDataUrl = async (page, viewport) => {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return null;
    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    if (!dataUrl) return null;
    return { dataUrl, widthPx: canvas.width, heightPx: canvas.height };
  } catch {
    return null;
  }
};

const warmUpPageForImages = async (page) => {
  try {
    const warmViewport = page.getViewport({ scale: 0.25 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(warmViewport.width));
    canvas.height = Math.max(1, Math.round(warmViewport.height));
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return;
    await page.render({ canvasContext: ctx, viewport: warmViewport }).promise;
  } catch {
    return;
  }
};

const extractImages = async (page, viewport) => {
  const opList = await page.getOperatorList();
  const { fnArray, argsArray } = opList;
  const images = [];
  let transform = viewport.transform;
  const stack = [];

  const getObj = async (name) => {
    if (!name) return null;
    try {
      const immediate = page.objs.get(name);
      if (immediate) return immediate;
    } catch {
      // ignore
    }
    try {
      const resolved = await new Promise((resolve) => {
        let settled = false;
        const timeoutId = setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve(null);
        }, 800);
        try {
          const maybe = page.objs.get(name, (data) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeoutId);
            resolve(data || null);
          });
          if (maybe && !settled) {
            settled = true;
            clearTimeout(timeoutId);
            resolve(maybe);
          }
        } catch {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          resolve(null);
        }
      });
      if (resolved) return resolved;
    } catch {
      // ignore
    }
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 0));
      try {
        const v = page.objs.get(name);
        if (v) return v;
      } catch {
        // ignore
      }
    }
    return null;
  };

  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args = argsArray[i];

    if (fn === pdfjsLib.OPS.save) {
      stack.push(transform);
      continue;
    }
    if (fn === pdfjsLib.OPS.restore) {
      transform = stack.pop() || viewport.transform;
      continue;
    }
    if (fn === pdfjsLib.OPS.setTransform) {
      transform = args;
      continue;
    }
    if (fn === pdfjsLib.OPS.transform) {
      transform = pdfjsLib.Util.transform(transform, args);
      continue;
    }

    if (
      fn === pdfjsLib.OPS.paintImageXObject ||
      fn === pdfjsLib.OPS.paintJpegXObject ||
      fn === pdfjsLib.OPS.paintImageXObjectRepeat ||
      fn === pdfjsLib.OPS.paintInlineImageXObject
    ) {
      let img = null;
      if (fn === pdfjsLib.OPS.paintInlineImageXObject) {
        img = args?.[0];
      } else {
        const name = args?.[0];
        img = await getObj(name);
      }
      const dataUrl = imageToDataUrl(img);
      if (!dataUrl) continue;
      const bbox = matrixBBox(transform);
      const x = Math.round(bbox.x);
      const y = Math.round(viewport.height - (bbox.y + bbox.h));
      const w = Math.round(bbox.w);
      const h = Math.round(bbox.h);
      images.push({
        type: 'image',
        x: clamp(x, 0, Math.round(viewport.width) - 2),
        y: clamp(y, 0, Math.round(viewport.height) - 2),
        w,
        h,
        rotation: 0,
        zIndex: 1,
        locked: false,
        visible: true,
        props: {
          src: dataUrl,
          fit: 'contain',
          position: 'center',
          imageMeta: img?.width && img?.height ? { widthPx: img.width, heightPx: img.height } : undefined,
        },
      });
    }
  }

  return images;
};

export async function importPdfToEditablePages(arrayBuffer, { onProgress } = {}) {
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const total = pdf.numPages || 0;
  const pages = [];
  let pageSizePx = null;

  for (let i = 1; i <= total; i++) {
    onProgress?.({ phase: 'pages', current: i, total });
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    if (!pageSizePx) {
      pageSizePx = { widthPx: Math.round(viewport.width), heightPx: Math.round(viewport.height) };
    }
    const rendered = await renderPageToDataUrl(page, viewport);
    await warmUpPageForImages(page);
    const textContent = await page.getTextContent({ normalizeWhitespace: true });
    const textElements = buildTextElements(textContent.items || [], viewport, textContent.styles || {});
    const imageElements = await extractImages(page, viewport);
    const backgroundElement =
      rendered?.dataUrl && rendered?.widthPx > 0 && rendered?.heightPx > 0
        ? [
            {
              type: 'image',
              x: 0,
              y: 0,
              w: Math.round(viewport.width),
              h: Math.round(viewport.height),
              rotation: 0,
              zIndex: 0,
              locked: true,
              visible: false,
              props: {
                src: rendered.dataUrl,
                fit: 'contain',
                position: 'center',
                radius: 0,
                shadow: 'none',
                imageMeta: { widthPx: rendered.widthPx, heightPx: rendered.heightPx },
                importRole: 'pdf-background',
              },
            },
          ]
        : [];

    const elements = [...backgroundElement, ...(imageElements || []), ...(textElements || [])];

    pages.push({
      pageIndex: i,
      pageSizePx: { widthPx: Math.round(viewport.width), heightPx: Math.round(viewport.height) },
      elements,
    });

    await new Promise((r) => setTimeout(r, 0));
  }

  return { pageSizePx, pages };
}

export async function importPdfHybrid(arrayBuffer, { onProgress } = {}) {
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const total = pdf.numPages || 0;
  const pages = [];
  let pageSizePx = null;

  for (let i = 1; i <= total; i++) {
    onProgress?.({ phase: 'pages', current: i, total });
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    if (!pageSizePx) {
      pageSizePx = { widthPx: Math.round(viewport.width), heightPx: Math.round(viewport.height) };
    }

    const rendered = await renderPageToDataUrl(page, viewport);
    await warmUpPageForImages(page);
    const textContent = await page.getTextContent({ normalizeWhitespace: true });
    const rawTextElements = buildTextElements(textContent.items || [], viewport, textContent.styles || {});
    const rawImageElements = await extractImages(page, viewport);

    const backgroundElement =
      rendered?.dataUrl && rendered?.widthPx > 0 && rendered?.heightPx > 0
        ? [
            {
              type: 'image',
              x: 0,
              y: 0,
              w: Math.round(viewport.width),
              h: Math.round(viewport.height),
              rotation: 0,
              zIndex: 0,
              locked: true,
              visible: true,
              props: {
                src: rendered.dataUrl,
                fit: 'cover',
                position: 'center',
                radius: 0,
                shadow: 'none',
                importRole: 'hybrid-background',
              },
            },
          ]
        : [];

    const imageElements = (rawImageElements || []).map((el) => ({
      ...el,
      zIndex: Math.max(5, (el.zIndex ?? 1)),
      locked: false,
      visible: el.visible !== false,
      props: { ...(el.props || {}), importRole: (el.props || {}).importRole || 'pdf-image', editable: false },
    }));

    const textElements = (rawTextElements || []).map((el) => ({
      ...el,
      zIndex: Math.max(10, (el.zIndex ?? 2)),
      locked: Boolean(el.locked),
      visible: el.visible !== false,
      props: { ...(el.props || {}), editable: el.locked ? false : true, importRole: (el.props || {}).importRole || 'pdf-text' },
    }));

    const elements = [...backgroundElement, ...imageElements, ...textElements];

    pages.push({
      pageIndex: i,
      pageSizePx: { widthPx: Math.round(viewport.width), heightPx: Math.round(viewport.height) },
      elements,
    });

    await new Promise((r) => setTimeout(r, 0));
  }

  return { pageSizePx, pages };
}
