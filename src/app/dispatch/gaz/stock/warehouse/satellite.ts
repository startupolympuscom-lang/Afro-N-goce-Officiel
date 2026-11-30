import {
  bounds, imageryTile, latLngToPlan, latToTileY, lngToTileX, planToLatLng, tileXToLng, tileYToLat, type Warehouse,
} from '../../../../../lib/warehouse';

/** Satellite photo of the warehouse, placed in east/south metres around the pin (rotation 0 plan frame). */
export interface Backdrop { href: string; x: number; y: number; w: number; h: number; zoom: number }

const cache = new Map<string, Promise<Backdrop | null>>();

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Turns the map under the drawing into a single image for the 2D plan: picks the most detailed zoom
 * that has imagery at the warehouse (Esri answers 404 where it has none), then stitches the tiles.
 */
export function loadBackdrop(wh: Warehouse): Promise<Backdrop | null> {
  if (!wh.location || wh.outline.length < 3) return Promise.resolve(null);
  const b = bounds(wh.outline);
  const pad = Math.max(6, Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.12);
  const key = `${wh.id}|${wh.location.lat}|${wh.location.lng}|${wh.rotation}|${b.minX},${b.minY},${b.maxX},${b.maxY}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const job = (async () => {
    const corners = [[b.minX - pad, b.minY - pad], [b.maxX + pad, b.minY - pad], [b.maxX + pad, b.maxY + pad], [b.minX - pad, b.maxY + pad]]
      .map(([x, y]) => planToLatLng(wh.location!, wh.rotation, { x, y }));
    const lat = { min: Math.min(...corners.map((c) => c.lat)), max: Math.max(...corners.map((c) => c.lat)) };
    const lng = { min: Math.min(...corners.map((c) => c.lng)), max: Math.max(...corners.map((c) => c.lng)) };
    for (let z = 19; z >= 14; z--) {
      const x0 = Math.floor(lngToTileX(lng.min, z)); const x1 = Math.floor(lngToTileX(lng.max, z));
      const y0 = Math.floor(latToTileY(lat.max, z)); const y1 = Math.floor(latToTileY(lat.min, z));
      const nx = x1 - x0 + 1; const ny = y1 - y0 + 1;
      if (nx * ny > 48) continue;
      const cx = Math.floor(lngToTileX(wh.location!.lng, z)); const cy = Math.floor(latToTileY(wh.location!.lat, z));
      if (!(await loadImage(imageryTile(cx, cy, z)))) continue; // no imagery this close: try a lower zoom
      const tiles = await Promise.all(Array.from({ length: nx * ny }, (_, i) => loadImage(imageryTile(x0 + (i % nx), y0 + Math.floor(i / nx), z))));
      const canvas = document.createElement('canvas');
      canvas.width = nx * 256; canvas.height = ny * 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#d6dbe1';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      tiles.forEach((img, i) => { if (img) ctx.drawImage(img, (i % nx) * 256, Math.floor(i / nx) * 256); });
      let href = '';
      try { href = canvas.toDataURL('image/jpeg', 0.85); } catch { return null; }
      const nw = latLngToPlan(wh.location!, 0, { lat: tileYToLat(y0, z), lng: tileXToLng(x0, z) });
      const se = latLngToPlan(wh.location!, 0, { lat: tileYToLat(y1 + 1, z), lng: tileXToLng(x1 + 1, z) });
      return { href, x: nw.x, y: nw.y, w: se.x - nw.x, h: se.y - nw.y, zoom: z };
    }
    return null;
  })();
  cache.set(key, job);
  job.then((r) => { if (!r) cache.delete(key); });
  return job;
}
