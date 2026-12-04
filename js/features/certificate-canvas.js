/* High-Resolution Official Certificate Canvas Renderer + PNG/PDF/Print Exporter */

export const CERTIFICATE_CANVAS_WIDTH = 1600;
export const CERTIFICATE_CANVAS_HEIGHT = 1130;
export const CERTIFICATE_SEAL_IMAGE = './assets/images/certificate_seal_emblem_1796183029991.jpg';

const BKUY_CANVAS_LETTERS = [
  { char: 'B', c1: '#60a5fa', c2: '#67e8f9' },
  { char: 'K', c1: '#67e8f9', c2: '#5eead4' },
  { char: 'U', c1: '#38bdf8', c2: '#a5b4fc' },
  { char: 'Y', c1: '#22d3ee', c2: '#93c5fd' },
  { char: '!', c1: '#fcd34d', c2: '#fb923c' },
];

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 4) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function loadImageSafe(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawBkuyWordmarkOnCanvas(ctx, x, y, fontSize) {
  ctx.save();
  ctx.font = `800 ${fontSize}px Outfit, "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let cursorX = x;
  for (const item of BKUY_CANVAS_LETTERS) {
    const charWidth = ctx.measureText(item.char).width;
    const grad = ctx.createLinearGradient(cursorX, y - fontSize, cursorX + charWidth, y);
    grad.addColorStop(0, item.c1);
    grad.addColorStop(1, item.c2);
    ctx.fillStyle = grad;
    ctx.fillText(item.char, cursorX, y);
    cursorX += charWidth + 2;
  }
  ctx.restore();
  return cursorX;
}

function drawCornerFiligree(ctx, x, y, sx, sy) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(0, 0);
  ctx.lineTo(44, 0);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(10, 34);
  ctx.lineTo(10, 10);
  ctx.lineTo(34, 10);
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(10, 10, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export async function renderCertificateCanvas(canvas, cert, options = {}) {
  if (document?.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Fallback
    }
  }

  const w = CERTIFICATE_CANVAS_WIDTH;
  const h = CERTIFICATE_CANVAS_HEIGHT;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const [sealImg, qrImg] = await Promise.all([
    loadImageSafe(options.sealUrl || CERTIFICATE_SEAL_IMAGE),
    options.qrDataUrl ? loadImageSafe(options.qrDataUrl) : Promise.resolve(null),
  ]);

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, w, h, 36);
  ctx.clip();

  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#050e24');
  bgGrad.addColorStop(0.5, '#0b214d');
  bgGrad.addColorStop(1, '#06132e');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.075)';
  ctx.lineWidth = 1.6;
  for (let i = -120; i < h + 120; i += 34) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.bezierCurveTo(w * 0.33, i + 64, w * 0.67, i - 64, w, i + 18);
    ctx.stroke();
  }

  drawRoundedRectPath(ctx, 28, 28, w - 56, h - 56, 26);
  const frameGrad = ctx.createLinearGradient(28, 28, w - 28, h - 28);
  frameGrad.addColorStop(0, 'rgba(251, 191, 36, 0.72)');
  frameGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.55)');
  frameGrad.addColorStop(1, 'rgba(251, 191, 36, 0.72)');
  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  drawRoundedRectPath(ctx, 44, 44, w - 88, h - 88, 18);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  drawCornerFiligree(ctx, 56, 56, 1, 1);
  drawCornerFiligree(ctx, w - 56, 56, -1, 1);
  drawCornerFiligree(ctx, 56, h - 56, 1, -1);
  drawCornerFiligree(ctx, w - 56, h - 56, -1, -1);

  const logoEndX = drawBkuyWordmarkOnCanvas(ctx, 96, 146, 52);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 22px Outfit, "Plus Jakarta Sans", sans-serif';
  ctx.fillText('BelajarKuy', logoEndX + 14, 130);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('No One Is Left Behind · belajarkuy.id', logoEndX + 14, 154);

  const sealCx = w - 156;
  const sealCy = 138;
  const sealRadius = 46;
  ctx.save();
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, sealRadius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 34, 75, 0.92)';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 3;
  ctx.stroke();
  if (sealImg) {
    ctx.beginPath();
    ctx.arc(sealCx, sealCy, sealRadius - 3, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sealImg, sealCx - (sealRadius - 3), sealCy - (sealRadius - 3), (sealRadius - 3) * 2, (sealRadius - 3) * 2);
  }
  ctx.restore();

  ctx.textAlign = 'right';
  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 15px "IBM Plex Mono", monospace';
  ctx.fillText('SERTIFIKAT PENCAPAIAN RESMI', sealCx - sealRadius - 24, 130);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Terverifikasi Secara Digital', sealCx - sealRadius - 24, 154);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 20px "IBM Plex Mono", monospace';
  ctx.fillText('S E R T I F I K A T   K O N S I S T E N S I   &   P R E S T A S I', w / 2, 278);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Dengan bangga diberikan kepada:', w / 2, 336);

  const recipient = String(cert.recipientName || 'Pelajar BelajarKuy').trim();
  let nameFontSize = 72;
  ctx.font = `800 ${nameFontSize}px Outfit, "Plus Jakarta Sans", sans-serif`;
  while (ctx.measureText(recipient).width > w - 260 && nameFontSize > 40) {
    nameFontSize -= 4;
    ctx.font = `800 ${nameFontSize}px Outfit, "Plus Jakarta Sans", sans-serif`;
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText(recipient, w / 2, 424);

  ctx.fillStyle = '#7dd3fc';
  ctx.font = '600 20px "IBM Plex Mono", monospace';
  ctx.fillText(`Student ID: ${cert.studentId || '-'}`, w / 2, 496);

  const citation = `Atas dedikasi dan konsistensi dalam menyelesaikan "${cert.achievementTitle}" pada periode ${cert.periodLabel}, dengan capaian ${cert.totalActivities} aktivitas pembelajaran terverifikasi di ekosistem BelajarKuy.`;
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '400 25px "Plus Jakarta Sans", sans-serif';
  let citationY = 564;
  for (const line of wrapTextLines(ctx, citation, w - 340, 4)) {
    ctx.fillText(line, w / 2, citationY);
    citationY += 38;
  }

  const bandY = 740;
  const colPositions = [w * 0.25, w * 0.5, w * 0.75];
  const issuedLabel = cert.issuedAt ? new Date(cert.issuedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
  const metrics = [
    { label: 'AKTIVITAS TERVERIFIKASI', value: `${cert.totalActivities} Aktivitas` },
    { label: 'PERIODE PENCAPAIAN', value: cert.periodLabel || 'Konsistensi Belajar' },
    { label: 'TANGGAL TERBIT', value: issuedLabel },
  ];
  metrics.forEach((m, idx) => {
    const cx = colPositions[idx];
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 14px "IBM Plex Mono", monospace';
    ctx.fillText(m.label, cx, bandY + 6);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 22px Outfit, "Plus Jakarta Sans", sans-serif';
    ctx.fillText(String(m.value).slice(0, 32), cx, bandY + 40);
  });

  const footerBaseY = h - 116;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(118, footerBaseY - 46);
  ctx.bezierCurveTo(134, footerBaseY - 96, 192, footerBaseY - 54, 258, footerBaseY - 50);
  ctx.bezierCurveTo(286, footerBaseY - 76, 330, footerBaseY - 60, 354, footerBaseY - 54);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px Outfit, sans-serif';
  ctx.fillText('Bukhrrhndi', 110, footerBaseY + 2);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 14px sans-serif';
  ctx.fillText('CEO BKUY! (BelajarKuy)', 110, footerBaseY + 24);
  ctx.fillStyle = '#fbbf24';
  ctx.font = '600 14px monospace';
  ctx.fillText(`ID Verifikasi: ${cert.certId}`, 110, footerBaseY + 48);

  const qrBoxSize = 132;
  const qrX = w - 110 - qrBoxSize;
  const qrY = footerBaseY - 94;
  drawRoundedRectPath(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (qrImg) {
    ctx.drawImage(qrImg, qrX + 8, qrY + 8, qrBoxSize - 16, qrBoxSize - 16);
  }
  ctx.restore();
}

export function downloadCertificatePng(canvas, cert) {
  const link = document.createElement('a');
  link.download = `${cert.certId || 'Sertifikat-BKUY'}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function downloadCertificatePdf(canvas, cert) {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const imgBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) imgBytes[i] = binary.charCodeAt(i);

  const pageW = 842;
  const pageH = 595;
  const stream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let byteLength = 0;
  const pushStr = (s) => { const b = encoder.encode(s); chunks.push(b); byteLength += b.length; };
  const pushBytes = (b) => { chunks.push(b); byteLength += b.length; };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
  offsets.push(byteLength); pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets.push(byteLength); pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offsets.push(byteLength); pushStr(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
  offsets.push(byteLength); pushStr(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`);
  pushBytes(imgBytes); pushStr('\nendstream\nendobj\n');
  offsets.push(byteLength); pushStr(`5 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}endstream\nendobj\n`);

  const xrefStart = byteLength;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const blob = new Blob(chunks, { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${cert.certId || 'Sertifikat-BKUY'}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function printCertificateCanvas(canvas, cert) {
  const dataUrl = canvas.toDataURL('image/png');
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    downloadCertificatePdf(canvas, cert);
    return;
  }
  doc.open();
  doc.write(`<!doctype html><html><body style="margin:0;background:#050e24;display:flex;align-items:center;justify-content:center;"><img src="${dataUrl}" style="max-width:100vw;max-height:100vh;" /></body></html>`);
  doc.close();
  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch {
      downloadCertificatePdf(canvas, cert);
    }
    setTimeout(() => iframe.remove(), 1500);
  }, 120);
}
