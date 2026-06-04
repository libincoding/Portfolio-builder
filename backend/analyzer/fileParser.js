import fs from 'fs/promises';

const decodeXmlEntities = (s) =>
  s
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'");

export const parsePdfFile = async (filePath) => {
  const pdfParse = (await import('pdf-parse')).default;
  const buf = await fs.readFile(filePath);
  const parsed = await pdfParse(buf);
  return {
    text: parsed?.text || '',
    meta: {
      pages: parsed?.numpages || null,
      info: parsed?.info || null,
    },
    warnings: [],
  };
};

export const parsePptxFile = async (filePath) => {
  const JSZip = (await import('jszip')).default;
  const buf = await fs.readFile(filePath);
  const zip = await JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return na - nb;
    });

  let combined = '';
  for (const name of slideFiles) {
    const xml = await zip.file(name)?.async('string');
    if (!xml) continue;
    const matches = [...xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/gi)];
    const slideText = matches.map((m) => decodeXmlEntities(m[1] || '')).join(' ');
    combined += `${slideText}\n`;
  }

  return {
    text: combined,
    meta: { slides: slideFiles.length || null },
    warnings: [],
  };
};

export const parseImageFilePhase2Stub = async () => {
  return {
    text: '',
    meta: {},
    warnings: ['OCR is not available yet for images. Upload PDF/PPTX for text-based analysis.'],
  };
};

