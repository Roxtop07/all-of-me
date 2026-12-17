import type { LovePhrase } from '../data/loveLanguages';

export const HEART_VIEWBOX = {
  width: 1000,
  height: 920,
  centerX: 500,
  centerY: 416,
  scale: 27.6,
} as const;

export interface PlacedPhrase {
  phrase: LovePhrase;
  // Target position inside the heart
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  angle: number; // degrees
  color: string;
  fontFamily: 'serif' | 'sans';
  italic: boolean;
  fontWeight: number;
  opacity: number;
  delayMs: number;
  // Initial scattered constellation position (scroll = 0)
  startX: number;
  startY: number;
  startAngle: number;
  startScale: number;
  arcOffset: number;
  stagger: number;
}

interface Point {
  x: number;
  y: number;
}

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const DREAMY_PALETTE = {
  hero: ['#F9CFD9', '#FFF1F4', '#EBA5B9', '#F6BAC9'],
  featured: ['#EEAFC1', '#F7DCE4', '#DF8FA8', '#F2C3D1', '#E59BB0'],
  tapestry: ['#D988A1', '#E8A8BC', '#C9728E', '#F0C0CE', '#DA96AA', '#CE7B96'],
};

const ROSE_LIGHT_PALETTE = {
  hero: ['#8F1D3F', '#A6284B', '#7C1936', '#B33256'],
  featured: ['#B93D5E', '#9C2D4D', '#C65371', '#8E3850', '#B6635E'],
  tapestry: ['#CC6B82', '#B75D73', '#D27D8E', '#A8586B', '#C98377', '#9F4E63'],
};

export function getPhraseColorPalette(theme: 'rose' | 'velvet') {
  return theme === 'velvet' ? DREAMY_PALETTE : ROSE_LIGHT_PALETTE;
}

function buildHeartPolygon(steps = 360): Point[] {
  const pts: Point[] = [];
  const { centerX, centerY, scale } = HEART_VIEWBOX;
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const rawX = 16 * Math.pow(Math.sin(t), 3);
    const rawY = -(
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)
    );
    pts.push({
      x: centerX + rawX * scale,
      y: centerY + rawY * scale,
    });
  }
  return pts;
}

export const HEART_POLYGON: Point[] = buildHeartPolygon(360);

export function getHeartSvgPath(): string {
  return (
    HEART_POLYGON.map(
      (pt, idx) => `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`
    ).join(' ') + ' Z'
  );
}

function pointInPolygon(x: number, y: number, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function minDistanceToBoundary(x: number, y: number, poly: Point[]): number {
  let minSq = Infinity;
  for (let i = 0; i < poly.length; i += 3) {
    const dx = x - poly[i].x;
    const dy = y - poly[i].y;
    const sq = dx * dx + dy * dy;
    if (sq < minSq) minSq = sq;
  }
  return Math.sqrt(minSq);
}

function createSeededRandom(seed = 19310511) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function isLatinPhrase(text: string): boolean {
  return /^[\u0000-\u024F\s'’-]+$/.test(text);
}

function rotatedBoxInsideHeart(
  cx: number,
  cy: number,
  w: number,
  h: number,
  angleDeg: number,
  edgePadX = 7,
  edgePadY = 4
): boolean {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = w * 0.5 + edgePadX;
  const hh = h * 0.5 + edgePadY;

  const fractions = [-1, -0.5, 0, 0.5, 1];
  for (const fx of fractions) {
    for (const fy of [-1, 0, 1]) {
      const lx = fx * hw;
      const ly = fy * hh;
      const px = cx + lx * cos - ly * sin;
      const py = cy + lx * sin + ly * cos;
      if (!pointInPolygon(px, py, HEART_POLYGON)) return false;
    }
  }
  return true;
}

function getAABB(cx: number, cy: number, w: number, h: number, angleDeg: number): Box {
  const rad = Math.abs((angleDeg * Math.PI) / 180);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const effW = w * cos + h * sin;
  const effH = w * sin + h * cos;
  return {
    x1: cx - effW * 0.5,
    y1: cy - effH * 0.5,
    x2: cx + effW * 0.5,
    y2: cy + effH * 0.5,
  };
}

function boxesOverlap(a: Box, b: Box, padX: number, padY: number): boolean {
  return !(
    a.x2 + padX < b.x1 ||
    a.x1 - padX > b.x2 ||
    a.y2 + padY < b.y1 ||
    a.y1 - padY > b.y2
  );
}

function measurePhrase(
  ctx: CanvasRenderingContext2D | null,
  text: string,
  fontSize: number,
  fontFamily: 'serif' | 'sans',
  italic: boolean,
  fontWeight: number
): { width: number; height: number } {
  const latin = isLatinPhrase(text);
  if (!ctx) {
    return {
      width: Math.max(24, text.length * fontSize * (latin ? 0.58 : 0.72)),
      height: fontSize * 1.32,
    };
  }
  const familyStack =
    fontFamily === 'serif'
      ? '"Cormorant Garamond", "Playfair Display", Georgia, serif'
      : '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.font = `${italic ? 'italic ' : ''}${fontWeight} ${fontSize}px ${familyStack}`;
  const metrics = ctx.measureText(text);
  const scaleFactor = latin ? 1.07 : 1.16;
  const extraPad = latin ? 4 : 7;
  const measuredW = metrics.width * scaleFactor + extraPad;
  const measuredH = fontSize * (latin ? 1.32 : 1.4);
  return { width: measuredW, height: measuredH };
}

function generateSpiralOffsets(maxRadius: number, stepCount: number): Point[] {
  const pts: Point[] = [{ x: 0, y: 0 }];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 1; i <= stepCount; i++) {
    const r = maxRadius * Math.sqrt(i / stepCount);
    const theta = i * goldenAngle;
    pts.push({
      x: Math.cos(theta) * r * 1.08,
      y: Math.sin(theta) * r * 0.96,
    });
  }
  return pts;
}

function generateInteriorCandidates(): { x: number; y: number; edgeDist: number }[] {
  const candidates: { x: number; y: number; edgeDist: number }[] = [];
  for (let row = 0, y = 86; y <= 880; row += 1, y += 6.5) {
    const rowShift = (row % 2) * 4;
    for (let x = 60 + rowShift; x <= 940; x += 8) {
      if (pointInPolygon(x, y, HEART_POLYGON)) {
        candidates.push({
          x,
          y,
          edgeDist: minDistanceToBoundary(x, y, HEART_POLYGON),
        });
      }
    }
  }
  return candidates;
}

// Wide constellation grid across viewBox (-160..1160, 0..920) so all 140 words are visible at scroll=0
function assignConstellationPositions(
  items: Omit<
    PlacedPhrase,
    'startX' | 'startY' | 'startAngle' | 'startScale' | 'arcOffset' | 'stagger'
  >[],
  rand: () => number
): PlacedPhrase[] {
  const cols = 10;
  const rows = Math.ceil(items.length / cols); // 14 rows for 140 phrases
  const minX = -110;
  const maxX = 1110;
  const minY = 25;
  const maxY = 900;
  const cellW = (maxX - minX) / cols;
  const cellH = (maxY - minY) / rows;

  // Permute slot indices deterministically so regions & tiers interleave across the full canvas
  const slotIndices = Array.from({ length: cols * rows }, (_, i) => i);
  for (let i = slotIndices.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [slotIndices[i], slotIndices[j]] = [slotIndices[j], slotIndices[i]];
  }

  return items.map((item, idx) => {
    const slot = slotIndices[idx % slotIndices.length];
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const staggerRowOffset = row % 2 === 0 ? -12 : 12;

    const startX =
      minX + (col + 0.5) * cellW + staggerRowOffset + (rand() - 0.5) * (cellW * 0.28);
    const startY = minY + (row + 0.5) * cellH + (rand() - 0.5) * (cellH * 0.26);

    const startAngle = (rand() - 0.5) * 14;
    // Scale smaller tapestry phrases slightly larger at scroll=0 so every phrase is clearly readable!
    const targetDisplaySize = Math.max(14, Math.min(26, item.fontSize * 1.18));
    const startScale = targetDisplaySize / item.fontSize;
    const arcOffset = (rand() > 0.5 ? 1 : -1) * (35 + rand() * 85);
    const stagger = (idx % 20) * 0.011;

    return {
      ...item,
      startX,
      startY,
      startAngle,
      startScale,
      arcOffset,
      stagger,
    };
  });
}

const HERO_ANCHORS: Record<string, Point> = {
  en: { x: 500, y: 444 },
  fr: { x: 325, y: 315 },
  es: { x: 678, y: 318 },
  it: { x: 502, y: 632 },
  ja: { x: 374, y: 540 },
  ko: { x: 626, y: 540 },
  ar: { x: 452, y: 370 },
  hi: { x: 500, y: 502 },
};

export function computeHeartLayout(
  phrases: LovePhrase[],
  theme: 'rose' | 'velvet' = 'velvet'
): PlacedPhrase[] {
  const rand = createSeededRandom(19310511);
  const palette = getPhraseColorPalette(theme);

  let measureCtx: CanvasRenderingContext2D | null = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    measureCtx = canvas.getContext('2d');
  }

  const allCandidates = generateInteriorCandidates();
  const edgeSorted = [...allCandidates].sort((a, b) => a.edgeDist - b.edgeDist);
  const centerSorted = [...allCandidates].sort((a, b) => {
    const da = Math.hypot(a.x - 500, a.y - 455);
    const db = Math.hypot(b.x - 500, b.y - 455);
    return da - db;
  });
  const tipSorted = [...allCandidates].sort((a, b) => b.y - a.y);

  const placed: Omit<
    PlacedPhrase,
    'startX' | 'startY' | 'startAngle' | 'startScale' | 'arcOffset' | 'stagger'
  >[] = [];
  const placedBoxes: Box[] = [];
  const spiral = generateSpiralOffsets(240, 260);

  const canPlace = (
    cx: number,
    cy: number,
    w: number,
    h: number,
    angle: number,
    padX: number,
    padY: number,
    edgePadX = 6,
    edgePadY = 4
  ): Box | null => {
    if (!rotatedBoxInsideHeart(cx, cy, w, h, angle, edgePadX, edgePadY)) return null;
    const candidateBox = getAABB(cx, cy, w, h, angle);
    for (let i = 0; i < placedBoxes.length; i++) {
      if (boxesOverlap(candidateBox, placedBoxes[i], padX, padY)) {
        return null;
      }
    }
    return candidateBox;
  };

  const heroes = phrases.filter((p) => p.tier === 'hero');
  const featured = phrases.filter((p) => p.tier === 'featured');
  const tapestry = phrases.filter((p) => p.tier === 'tapestry');
  const unplaced: LovePhrase[] = [];

  // 1. Hero phrases
  heroes.forEach((phrase, idx) => {
    const latin = isLatinPhrase(phrase.nativeScript);
    const fontFamily: 'serif' | 'sans' = latin ? 'serif' : 'sans';
    const italic = latin && phrase.id !== 'en';
    const fontWeight = phrase.id === 'en' ? 700 : 600;
    const baseSize =
      phrase.id === 'en' ? 31 : phrase.nativeScript.length > 14 ? 18 : 25;
    const angle = latin && phrase.id !== 'en' ? (rand() - 0.5) * 6 : 0;
    const anchor = HERO_ANCHORS[phrase.id] ?? { x: 500, y: 450 };

    let ok = false;
    for (const scale of [1, 0.9, 0.8, 0.72]) {
      const fontSize = baseSize * scale;
      const { width, height } = measurePhrase(
        measureCtx,
        phrase.nativeScript,
        fontSize,
        fontFamily,
        italic,
        fontWeight
      );

      for (const offset of spiral) {
        const cx = anchor.x + offset.x;
        const cy = anchor.y + offset.y;
        const box = canPlace(cx, cy, width, height, angle, 5.5, 4);
        if (box) {
          placedBoxes.push(box);
          placed.push({
            phrase,
            x: cx,
            y: cy,
            width,
            height,
            fontSize,
            angle,
            color: palette.hero[idx % palette.hero.length],
            fontFamily,
            italic,
            fontWeight,
            opacity: 1,
            delayMs: idx * 45,
          });
          ok = true;
          break;
        }
      }
      if (ok) break;
    }
    if (!ok) unplaced.push(phrase);
  });

  // 2. Featured phrases
  featured.forEach((phrase, idx) => {
    const latin = isLatinPhrase(phrase.nativeScript);
    const fontFamily: 'serif' | 'sans' = latin && idx % 2 === 0 ? 'serif' : 'sans';
    const italic = fontFamily === 'serif' && idx % 3 === 1;
    const fontWeight = fontFamily === 'serif' ? 600 : 500;
    const len = phrase.nativeScript.length;
    const baseSize = len > 16 ? 12.2 : len > 10 ? 15 : 17.5;
    const angle = latin ? (rand() - 0.5) * 8 : 0;

    const pool = idx % 3 === 0 ? edgeSorted : centerSorted;
    const startShift = Math.floor((idx * 17) % Math.max(1, pool.length / 4));

    let ok = false;
    for (const scale of [1, 0.88, 0.78, 0.68, 0.58]) {
      const fontSize = baseSize * scale;
      const { width, height } = measurePhrase(
        measureCtx,
        phrase.nativeScript,
        fontSize,
        fontFamily,
        italic,
        fontWeight
      );

      for (let k = 0; k < pool.length; k++) {
        const pt = pool[(k + startShift) % pool.length];
        if (idx % 3 === 0 && pt.edgeDist < 11) continue;
        const box = canPlace(pt.x, pt.y, width, height, angle, 4, 3);
        if (box) {
          placedBoxes.push(box);
          placed.push({
            phrase,
            x: pt.x,
            y: pt.y,
            width,
            height,
            fontSize,
            angle,
            color: palette.featured[idx % palette.featured.length],
            fontFamily,
            italic,
            fontWeight,
            opacity: 0.95,
            delayMs: 220 + idx * 12,
          });
          ok = true;
          break;
        }
      }
      if (ok) break;
    }
    if (!ok) unplaced.push(phrase);
  });

  // 3. Tapestry phrases
  const sortedTapestry = [...tapestry].sort(
    (a, b) => a.nativeScript.length - b.nativeScript.length
  );

  sortedTapestry.forEach((phrase, idx) => {
    const latin = isLatinPhrase(phrase.nativeScript);
    const fontFamily: 'serif' | 'sans' = latin && idx % 3 === 0 ? 'serif' : 'sans';
    const italic = fontFamily === 'serif' && idx % 2 === 0;
    const fontWeight = fontFamily === 'serif' ? 600 : 500;
    const len = phrase.nativeScript.length;
    const baseSize = len > 18 ? 9.2 : len > 12 ? 10.4 : 11.6;
    const angle = latin ? (rand() - 0.5) * 7 : 0;

    const pool =
      idx < 12 && len <= 10
        ? tipSorted
        : idx % 2 === 0
        ? edgeSorted
        : centerSorted;
    const strideOffset =
      pool === tipSorted ? 0 : (idx * 29) % Math.max(1, Math.floor(pool.length / 5));

    let ok = false;
    for (const scale of [1, 0.86, 0.75, 0.64, 0.54]) {
      const fontSize = baseSize * scale;
      const { width, height } = measurePhrase(
        measureCtx,
        phrase.nativeScript,
        fontSize,
        fontFamily,
        italic,
        fontWeight
      );

      for (let k = 0; k < pool.length; k++) {
        const pt = pool[(k + strideOffset) % pool.length];
        const box = canPlace(pt.x, pt.y, width, height, angle, 2.5, 2.0);
        if (box) {
          placedBoxes.push(box);
          placed.push({
            phrase,
            x: pt.x,
            y: pt.y,
            width,
            height,
            fontSize,
            angle,
            color: palette.tapestry[idx % palette.tapestry.length],
            fontFamily,
            italic,
            fontWeight,
            opacity: 0.88 + rand() * 0.12,
            delayMs: 420 + idx * 7,
          });
          ok = true;
          break;
        }
      }
      if (ok) break;
    }
    if (!ok) unplaced.push(phrase);
  });

  // 4. Micro-fit rescue pass so every single one of the 140 languages finds a slot inside the heart
  unplaced.forEach((phrase, idx) => {
    const latin = isLatinPhrase(phrase.nativeScript);
    const fontFamily: 'serif' | 'sans' = latin ? 'serif' : 'sans';
    for (const fontSize of [8.5, 7.6, 6.8, 6.0, 5.2, 4.6]) {
      const { width, height } = measurePhrase(
        measureCtx,
        phrase.nativeScript,
        fontSize,
        fontFamily,
        false,
        500
      );
      let ok = false;
      for (let k = 0; k < centerSorted.length; k++) {
        const pt = centerSorted[k];
        const box = canPlace(pt.x, pt.y, width, height, 0, 1.2, 1.2, 3, 2);
        if (box) {
          placedBoxes.push(box);
          placed.push({
            phrase,
            x: pt.x,
            y: pt.y,
            width,
            height,
            fontSize,
            angle: 0,
            color: palette.tapestry[idx % palette.tapestry.length],
            fontFamily,
            italic: false,
            fontWeight: 500,
            opacity: 0.86,
            delayMs: 650 + idx * 10,
          });
          ok = true;
          break;
        }
      }
      if (ok) break;
    }
  });

  return assignConstellationPositions(placed, rand);
}
