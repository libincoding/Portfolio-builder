import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

const downloadObjectUrl = (url, filename) => {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
};

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  downloadObjectUrl(url, filename);
};

const downloadText = (content, filename, mimeType) => {
  const blob = new Blob([content], { type: mimeType });
  downloadBlob(blob, filename);
};

const buildPdf = (portfolio) => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  const left = 48;
  let y = 72;
  const lineHeight = 18;
  const pageHeight = doc.internal.pageSize.getHeight();

  const addLine = (text, options = {}) => {
    const fontSize = options.fontSize ?? 12;
    const isBold = Boolean(options.bold);
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);

    const lines = doc.splitTextToSize(String(text ?? ''), 500);
    for (const line of lines) {
      if (y > pageHeight - 72) {
        doc.addPage();
        y = 72;
      }
      doc.text(line, left, y);
      y += lineHeight;
    }
  };

  addLine(portfolio?.title || 'Untitled Portfolio', { fontSize: 18, bold: true });
  if (portfolio?.tagline) addLine(portfolio.tagline, { fontSize: 12 });
  y += 6;

  addLine(`Primary focus: ${portfolio?.focus || '—'}`);
  addLine(`CTA: ${portfolio?.cta || '—'}`);
  addLine(`Template: ${portfolio?.template?.name || '—'}`);
  if (portfolio?.createdAt) addLine(`Created: ${new Date(portfolio.createdAt).toLocaleString()}`);

  return doc;
};

const withWatermark = (element, text) => {
  if (!element || !text) return () => {};
  const watermark = document.createElement('div');
  watermark.className = 'export-watermark';
  watermark.textContent = text;
  const prevPosition = element.style.position;
  if (!prevPosition || prevPosition === 'static') {
    element.style.position = 'relative';
  }
  element.appendChild(watermark);
  return () => {
    watermark.remove();
    element.style.position = prevPosition;
  };
};

const exportElementToPdf = async (element, filename, watermarkText) => {
  element.classList.add('pdf-export-mode');
  const cleanupWatermark = withWatermark(element, watermarkText);
  let canvas;
  try {
    canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: null,
      logging: false,
    });
  } finally {
    cleanupWatermark();
    element.classList.remove('pdf-export-mode');
  }

  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 24;
  const contentWidth = pageWidth - margin * 2;
  const contentHeight = pageHeight - margin * 2;

  const scale = contentWidth / canvas.width;
  const sliceHeightPx = Math.floor(contentHeight / scale);

  let yOffsetPx = 0;
  let pageIndex = 0;

  while (yOffsetPx < canvas.height) {
    const remainingPx = canvas.height - yOffsetPx;
    const currentSliceHeightPx = Math.min(sliceHeightPx, remainingPx);

    const sliceCanvas = document.createElement('canvas');
    sliceCanvas.width = canvas.width;
    sliceCanvas.height = currentSliceHeightPx;

    const ctx = sliceCanvas.getContext('2d');
    if (!ctx) break;

    ctx.drawImage(
      canvas,
      0,
      yOffsetPx,
      canvas.width,
      currentSliceHeightPx,
      0,
      0,
      canvas.width,
      currentSliceHeightPx
    );

    const imgData = sliceCanvas.toDataURL('image/png');
    const sliceHeightPt = currentSliceHeightPx * scale;

    if (pageIndex > 0) pdf.addPage();
    pdf.addImage(imgData, 'PNG', margin, margin, contentWidth, sliceHeightPt);

    yOffsetPx += currentSliceHeightPx;
    pageIndex += 1;
  }

  const blob = pdf.output('blob');
  downloadBlob(blob, filename);
};

const exportElementToPng = async (element, filename, watermarkText) => {
  element.classList.add('pdf-export-mode');
  const cleanupWatermark = withWatermark(element, watermarkText);
  let canvas;
  try {
    canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
    });
  } finally {
    cleanupWatermark();
    element.classList.remove('pdf-export-mode');
  }

  await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Unable to build PNG'));
          return;
        }
        downloadBlob(blob, filename);
        resolve();
      },
      'image/png',
      1
    );
  });
};

export default function PortfolioExport({ portfolio, captureSelector = '.portfolio-viewer' }) {
  const [includeWatermark, setIncludeWatermark] = useState(false);
  if (!portfolio) return null;

  const handleExport = async (format) => {
    const watermarkText = includeWatermark ? 'PORTFOLIO BUILDER' : '';
    if (format === 'PDF') {
      const filename = `${portfolio.id}.pdf`;
      const target = typeof document !== 'undefined' ? document.querySelector(captureSelector) : null;

      try {
        if (target) {
          await exportElementToPdf(target, filename, watermarkText);
          return;
        }

        const doc = buildPdf(portfolio);
        const blob = doc.output('blob');
        downloadBlob(blob, filename);
      } catch (error) {
        console.error('PDF export failed', error);
        const doc = buildPdf(portfolio);
        const blob = doc.output('blob');
        downloadBlob(blob, filename);
      }
    } else {
      if (format === 'PNG') {
        const filename = `${portfolio.id}.png`;
        const target = typeof document !== 'undefined' ? document.querySelector(captureSelector) : null;
        if (target) {
          await exportElementToPng(target, filename, watermarkText);
          return;
        }
      }
      const jsonContent = JSON.stringify(portfolio, null, 2);
      downloadText(jsonContent, `${portfolio.id}.json`, 'application/json');
    }
  };

  return (
    <div className="export-controls">
      <label className="export-toggle">
        <input
          type="checkbox"
          checked={includeWatermark}
          onChange={(e) => setIncludeWatermark(e.target.checked)}
        />
        Include watermark
      </label>
      <button type="button" className="export-btn" onClick={() => handleExport('PDF')}>
        Download as PDF
      </button>
      <button type="button" className="export-btn" onClick={() => handleExport('PNG')}>
        Download as PNG
      </button>
      <button type="button" className="export-btn" onClick={() => handleExport('json')}>
        Export as JSON
      </button>
    </div>
  );
}
