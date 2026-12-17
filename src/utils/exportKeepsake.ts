import { HEART_POLYGON, HEART_VIEWBOX, type PlacedPhrase } from './heartLayout';

interface KeepsakeOptions {
  placedPhrases: PlacedPhrase[];
  dedicationTo?: string;
  dedicationFrom?: string;
  dedicationNote?: string;
  showDedication: boolean;
}

export function downloadKeepsakePng({
  placedPhrases,
  dedicationTo,
  dedicationFrom,
  dedicationNote,
  showDedication,
}: KeepsakeOptions) {
  const width = 2000;
  const height = 2240;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Cream & rose radial backdrop
  const bgGrad = ctx.createRadialGradient(width / 2, height * 0.45, 120, width / 2, height * 0.5, width * 0.75);
  bgGrad.addColorStop(0, '#FFFDFB');
  bgGrad.addColorStop(0.55, '#FDF2EE');
  bgGrad.addColorStop(1, '#F6DFE2');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle double editorial stationery border
  ctx.strokeStyle = 'rgba(196, 86, 118, 0.24)';
  ctx.lineWidth = 3;
  ctx.strokeRect(56, 56, width - 112, height - 112);
  ctx.strokeStyle = 'rgba(196, 86, 118, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(72, 72, width - 144, height - 144);

  // 2. Dedication header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8F3150';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `ALL OF ME  ·  I LOVE YOU IN ${placedPhrases.length} LANGUAGES`,
    width / 2,
    165
  );

  if (showDedication && (dedicationTo || dedicationNote)) {
    const title = dedicationTo ? `For ${dedicationTo}` : 'For My Everything';
    ctx.fillStyle = '#3B1823';
    ctx.font = 'italic 600 76px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(title, width / 2, 260);

    if (dedicationNote) {
      ctx.fillStyle = '#754C58';
      ctx.font = 'italic 400 34px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(`“${dedicationNote}”`, width / 2, 320);
    }
  } else {
    ctx.fillStyle = '#3B1823';
    ctx.font = 'italic 600 72px "Cormorant Garamond", Georgia, serif';
    ctx.fillText('Take My Heart, Take All of Me', width / 2, 260);
  }

  // 3. Draw silk heart cushion & placed phrases
  const scale = 1.72;
  const offsetX = (width - HEART_VIEWBOX.width * scale) / 2;
  const offsetY = 365;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  const heartGrad = ctx.createRadialGradient(500, 400, 40, 500, 440, 480);
  heartGrad.addColorStop(0, 'rgba(255, 244, 246, 0.92)');
  heartGrad.addColorStop(0.7, 'rgba(249, 219, 227, 0.55)');
  heartGrad.addColorStop(1, 'rgba(242, 194, 208, 0.16)');

  ctx.beginPath();
  HEART_POLYGON.forEach((pt, idx) => {
    if (idx === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.closePath();
  ctx.fillStyle = heartGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(200, 75, 107, 0.25)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  placedPhrases.forEach((item) => {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate((item.angle * Math.PI) / 180);
    ctx.globalAlpha = item.opacity;
    ctx.fillStyle = item.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontStack =
      item.fontFamily === 'serif'
        ? '"Cormorant Garamond", Georgia, serif'
        : '"Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.font = `${item.italic ? 'italic ' : ''}${item.fontWeight} ${item.fontSize}px ${fontStack}`;
    ctx.fillText(item.phrase.nativeScript, 0, 0);
    ctx.restore();
  });

  ctx.restore();

  // 4. Footer
  ctx.fillStyle = '#754C58';
  ctx.font = 'italic 500 34px "Cormorant Garamond", Georgia, serif';
  const signOff =
    showDedication && dedicationFrom
      ? `With all my heart, ${dedicationFrom}`
      : `${placedPhrases.length} languages · One timeless refrain`;
  ctx.fillText(signOff, width / 2, height - 135);

  const link = document.createElement('a');
  link.download = 'all-of-me-love-heart.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
}
