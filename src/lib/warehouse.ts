import type { GlobalStockItem } from '../stores/useDispatchGazStore';
import { companyOf, type CompanyId } from './dispatchCompanies';

/**
 * Warehouses (entrepôts), storage sections drawn on the floor plan and barcoded LPG cases.
 *
 * Plan frame: metres, x to the right, y downwards. Its origin is the warehouse pin and its x axis
 * points `rotation` degrees counter-clockwise from east, so the plan can follow the building.
 *
 * Stock rule: the global stock of a company stays the reference. Bottles of a product are either in
 * a case or "hors casiers" (at the depot, not put away yet): hors casiers = stock global − en casiers.
 * Cases never hold more than the global stock: when the stock drops (driver loading, damage,
 * inventory…), the bottles not in cases leave first, then the least-filled cases are emptied.
 */

export const CASE_CAPACITY = 35;
export const MAX_STACK = 5;
export const DEFAULT_CASE_LENGTH = 1.6;
export const DEFAULT_CASE_WIDTH = 1.2;
/** Height of one case in the 3D view (metres). */
export const CASE_HEIGHT = 1;

export type BottleState = 'full' | 'empty' | 'damaged';
export const BOTTLE_STATES: BottleState[] = ['full', 'empty', 'damaged'];
export interface PlanPoint { x: number; y: number }
export interface LatLng { lat: number; lng: number }

export interface Warehouse {
  id: string;
  /** Former single owner. A warehouse can now be shared: each zone says which company it belongs to. */
  company?: CompanyId;
  name: string;
  /** Pin on the map; origin of the plan. */
  location?: LatLng;
  /** Angle of the plan x axis, degrees counter-clockwise from east. */
  rotation: number;
  /** Footprint in plan metres. */
  outline: PlanPoint[];
  caseLength: number;
  caseWidth: number;
  createdAt: string;
}

export interface StorageSection {
  id: string;
  warehouseId: string;
  /** Company whose stock is kept in this zone (falls back to the warehouse's former owner). */
  company?: CompanyId;
  name: string;
  brandId: string;
  category: string;
  state: BottleState;
  x: number; y: number; w: number; h: number;
  /** Number of cases stacked on each other, 1 to 5. */
  stackHeight: number;
}

export interface StockCase {
  id: string;
  barcode: string;
  sectionId: string;
  /** Stack index in the section grid (row by row) and level in the stack (0 = floor). */
  stack: number;
  level: number;
  quantity: number;
  updatedAt: string;
}

export interface WarehouseData { warehouses: Warehouse[]; storageSections: StorageSection[]; stockCases: StockCase[] }

// ---------------------------------------------------------------- geometry

const M_PER_DEG_LAT = 110_574;
const mPerDegLng = (lat: number) => 111_320 * Math.cos((lat * Math.PI) / 180);

export function latLngToPlan(origin: LatLng, rotation: number, p: LatLng): PlanPoint {
  const e = (p.lng - origin.lng) * mPerDegLng(origin.lat);
  const n = (p.lat - origin.lat) * M_PER_DEG_LAT;
  const t = (rotation * Math.PI) / 180;
  return { x: e * Math.cos(t) + n * Math.sin(t), y: e * Math.sin(t) - n * Math.cos(t) };
}

export function planToLatLng(origin: LatLng, rotation: number, p: PlanPoint): LatLng {
  const t = (rotation * Math.PI) / 180;
  const e = p.x * Math.cos(t) + p.y * Math.sin(t);
  const n = p.x * Math.sin(t) - p.y * Math.cos(t);
  return { lat: origin.lat + n / M_PER_DEG_LAT, lng: origin.lng + e / mPerDegLng(origin.lat) };
}

/** Rotation that lays the longest wall of a traced footprint horizontally on the plan. */
export function rotationFromLongestEdge(origin: LatLng, pts: LatLng[]): number {
  let best = 0; let angle = 0;
  pts.forEach((p, i) => {
    const a = latLngToPlan(origin, 0, p); const b = latLngToPlan(origin, 0, pts[(i + 1) % pts.length]);
    const de = b.x - a.x; const dn = -(b.y - a.y);
    const len = Math.hypot(de, dn);
    if (len > best) { best = len; angle = (Math.atan2(dn, de) * 180) / Math.PI; }
  });
  while (angle > 90) angle -= 180;
  while (angle <= -90) angle += 180;
  return Math.round(angle * 10) / 10;
}

export const polygonArea = (pts: PlanPoint[]) =>
  Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;

export const bounds = (pts: PlanPoint[]) => pts.reduce(
  (b, p) => ({ minX: Math.min(b.minX, p.x), minY: Math.min(b.minY, p.y), maxX: Math.max(b.maxX, p.x), maxY: Math.max(b.maxY, p.y) }),
  { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
);

export function pointInPolygon(p: PlanPoint, poly: PlanPoint[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]; const b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export type Rect = { x: number; y: number; w: number; h: number };
const EPS = 0.01;

/** Rectangle fully inside the footprint (corners and edge midpoints inside, no wall corner poking in). */
export function rectInPolygon(r: Rect, poly: PlanPoint[]) {
  if (poly.length < 3) return true;
  const shrink = { x: r.x + EPS, y: r.y + EPS, w: r.w - 2 * EPS, h: r.h - 2 * EPS };
  const probes: PlanPoint[] = [];
  for (const fx of [0, 0.5, 1]) for (const fy of [0, 0.5, 1]) probes.push({ x: shrink.x + fx * shrink.w, y: shrink.y + fy * shrink.h });
  if (!probes.every((p) => pointInPolygon(p, poly))) return false;
  return !poly.some((v) => v.x > r.x + EPS && v.x < r.x + r.w - EPS && v.y > r.y + EPS && v.y < r.y + r.h - EPS);
}

/** Rectangle from a first corner to the opposite one, sized to whole cases (at least one). */
export function snapRect(a: PlanPoint, b: PlanPoint, w: Pick<Warehouse, 'caseLength' | 'caseWidth'>, round: 'nearest' | 'down' = 'nearest'): Rect {
  const r = round === 'down' ? Math.floor : Math.round;
  const cols = Math.max(1, r(Math.abs(b.x - a.x) / w.caseLength + 1e-6));
  const rows = Math.max(1, r(Math.abs(b.y - a.y) / w.caseWidth + 1e-6));
  const width = cols * w.caseLength; const height = rows * w.caseWidth;
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return { x: r2(b.x >= a.x ? a.x : a.x - width), y: r2(b.y >= a.y ? a.y : a.y - height), w: r2(width), h: r2(height) };
}

export const rectsOverlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;

// ---------------------------------------------------------------- capacity

/** Stacks laid out in the section: case length along x, width along y. */
export function sectionGrid(s: Pick<StorageSection, 'w' | 'h' | 'stackHeight'>, w: Pick<Warehouse, 'caseLength' | 'caseWidth'>) {
  const cols = Math.max(0, Math.floor(s.w / w.caseLength + 1e-6));
  const rows = Math.max(0, Math.floor(s.h / w.caseWidth + 1e-6));
  const stacks = cols * rows;
  const slots = stacks * Math.max(1, Math.min(MAX_STACK, s.stackHeight));
  return { cols, rows, stacks, slots, capacity: slots * CASE_CAPACITY };
}

export const stackCell = (stack: number, cols: number) => ({ col: stack % Math.max(1, cols), row: Math.floor(stack / Math.max(1, cols)) });

export const positionLabel = (section: Pick<StorageSection, 'name'>, c: Pick<StockCase, 'stack' | 'level'>) =>
  `Zone ${section.name} · pile ${c.stack + 1} · niveau ${c.level + 1}`;

/** Free (stack, level) places of a section in filling order: one stack up to its full height, then the next. */
export function freeSlots(section: StorageSection, wh: Warehouse, cases: StockCase[]) {
  const { stacks } = sectionGrid(section, wh);
  const used = new Set(cases.filter((c) => c.sectionId === section.id).map((c) => `${c.stack}:${c.level}`));
  const free: { stack: number; level: number }[] = [];
  for (let stack = 0; stack < stacks; stack++) for (let level = 0; level < section.stackHeight; level++) if (!used.has(`${stack}:${level}`)) free.push({ stack, level });
  return free;
}

/** Puts every case of a section back into a valid place after the section was resized. */
export function repackCases(section: StorageSection, wh: Warehouse, cases: StockCase[]): StockCase[] {
  const { stacks } = sectionGrid(section, wh);
  const mine = cases.filter((c) => c.sectionId === section.id);
  const fits = (c: StockCase) => c.stack < stacks && c.level < section.stackHeight;
  if (mine.every(fits)) return cases;
  const taken = new Set(mine.filter(fits).map((c) => `${c.stack}:${c.level}`));
  const placed = new Map<string, { stack: number; level: number }>();
  mine.filter((c) => !fits(c)).forEach((c) => {
    for (let level = 0; level < section.stackHeight; level++) for (let stack = 0; stack < stacks; stack++) {
      const k = `${stack}:${level}`;
      if (!taken.has(k) && !placed.has(c.id)) { taken.add(k); placed.set(c.id, { stack, level }); }
    }
  });
  return cases.map((c) => (placed.has(c.id) ? { ...c, ...placed.get(c.id)! } : c));
}

// ---------------------------------------------------------------- stock link

export const stockKey = (company: CompanyId, brandId: string, category: string, state: BottleState) => `${company}|${brandId}|${category}|${state}`;

export const sectionCompany = (s: Pick<StorageSection, 'company'>, w?: Pick<Warehouse, 'company'>) => companyOf(s.company ?? w?.company);

/** Index of each case's product, state and company through its section and warehouse. */
export function caseIndex({ warehouses, storageSections }: Pick<WarehouseData, 'warehouses' | 'storageSections'>) {
  const wh = new Map(warehouses.map((w) => [w.id, w]));
  const sec = new Map<string, { section: StorageSection; warehouse: Warehouse; company: CompanyId; key: string }>();
  storageSections.forEach((s) => {
    const w = wh.get(s.warehouseId);
    if (!w) return;
    const company = sectionCompany(s, w);
    sec.set(s.id, { section: s, warehouse: w, company, key: stockKey(company, s.brandId, s.category, s.state) });
  });
  return sec;
}

export function placedTotals(data: WarehouseData) {
  const idx = caseIndex(data);
  const totals = new Map<string, number>();
  data.stockCases.forEach((c) => { const i = idx.get(c.sectionId); if (i) totals.set(i.key, (totals.get(i.key) || 0) + c.quantity); });
  return totals;
}

export function globalQuantity(globalStock: GlobalStockItem[], company: CompanyId, brandId: string, category: string, state: BottleState) {
  const g = globalStock.find((x) => x.brandId === brandId && x.category === category && companyOf(x.company) === company);
  return state === 'full' ? g?.full || 0 : state === 'empty' ? g?.empty || 0 : g?.damaged || 0;
}

/**
 * Keeps cases within the global stock. Returns the same array when nothing has to change.
 * Excess bottles are taken from the least-filled cases first (top of the stack on a tie).
 */
export function enforceCaseStock(data: WarehouseData, globalStock: GlobalStockItem[]): StockCase[] {
  const idx = caseIndex(data);
  const byKey = new Map<string, StockCase[]>();
  let changed = false;
  let cases = data.stockCases.map((c) => {
    const q = Math.max(0, Math.min(CASE_CAPACITY, Math.round(c.quantity || 0)));
    if (q !== c.quantity) { changed = true; return { ...c, quantity: q }; }
    return c;
  });
  cases.forEach((c) => { const i = idx.get(c.sectionId); if (i && c.quantity > 0) byKey.set(i.key, [...(byKey.get(i.key) || []), c]); });
  const updates = new Map<string, number>();
  byKey.forEach((list, key) => {
    const [company, brandId, category, state] = key.split('|') as [CompanyId, string, string, BottleState];
    const available = globalQuantity(globalStock, company, brandId, category, state);
    let excess = list.reduce((s, c) => s + c.quantity, 0) - available;
    if (excess <= 0) return;
    [...list].sort((a, b) => a.quantity - b.quantity || b.level - a.level || a.barcode.localeCompare(b.barcode)).forEach((c) => {
      if (excess <= 0) return;
      const take = Math.min(c.quantity, excess);
      excess -= take;
      updates.set(c.id, c.quantity - take);
    });
  });
  if (updates.size) {
    changed = true;
    const now = new Date().toISOString();
    cases = cases.map((c) => (updates.has(c.id) ? { ...c, quantity: updates.get(c.id)!, updatedAt: now } : c));
  }
  return changed ? cases : data.stockCases;
}

// ---------------------------------------------------------------- barcodes and names

const ALPHABET = 'ACDEFGHJKLMNPQRTUVWXY34679';
const companyCode = (c: CompanyId) => ({ afro_negoce: 'AFR', chakirine_gaz: 'CHA', bensaid_mek: 'BMK' } as Record<string, string>)[c] || 'CAS';

export function newBarcode(company: CompanyId, taken: Set<string>) {
  for (;;) {
    let s = '';
    for (let i = 0; i < 6; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    const code = `${companyCode(company)}-${s}`;
    if (!taken.has(code)) { taken.add(code); return code; }
  }
}

/** Next free zone letter: A … Z, then AA, AB… */
export function nextSectionName(existing: string[]) {
  const used = new Set(existing.map((n) => n.toUpperCase()));
  for (let i = 0; ; i++) {
    let n = ''; let k = i;
    do { n = String.fromCharCode(65 + (k % 26)) + n; k = Math.floor(k / 26) - 1; } while (k >= 0);
    if (!used.has(n)) return n;
  }
}

// ---------------------------------------------------------------- colours

const mix = (a: string, b: string, t: number) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
};
/** Sequential ramp per state: full bottles in blue, empties in orange, damaged in red. */
export const RAMPS: Record<BottleState, [string, string]> = { full: ['#e3eefb', '#1f5fae'], empty: ['#fdebe0', '#c2531f'], damaged: ['#fbe5e5', '#b3261e'] };
export const fillColor = (state: BottleState, fraction: number) => mix(RAMPS[state][0], RAMPS[state][1], Math.max(0, Math.min(1, fraction)));
export const STATE_LABEL: Record<BottleState, string> = { full: 'pleines', empty: 'vides', damaged: 'avariées' };
export const STATE_TITLE: Record<BottleState, string> = { full: 'Pleines', empty: 'Vides', damaged: 'Avariées' };

// ---------------------------------------------------------------- satellite tiles (Web Mercator)

export const lngToTileX = (lng: number, z: number) => ((lng + 180) / 360) * 2 ** z;
export const latToTileY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
export const tileXToLng = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
export const tileYToLat = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;
/** Esri World Imagery; `blankTile=false` answers 404 where no imagery exists instead of a "Map data not yet available" image. */
export const IMAGERY_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false';
export const imageryTile = (x: number, y: number, z: number) => IMAGERY_URL.replace('{z}', String(z)).replace('{y}', String(y)).replace('{x}', String(x));
