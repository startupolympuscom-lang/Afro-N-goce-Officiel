import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Polygon, Polyline, CircleMarker, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, MapPin, PenLine, Search, Undo2, SquareDashed, LayoutGrid } from 'lucide-react';
import { toast } from 'sonner';
import { useDispatchGazStore } from '../../../../../stores/useDispatchGazStore';
import { getCompany } from '../../../../../lib/dispatchCompanies';
import {
  IMAGERY_URL, STATE_LABEL, fillColor, latLngToPlan, planToLatLng, polygonArea, rotationFromLongestEdge, sectionCompany, sectionGrid, snapRect,
  type LatLng, type PlanPoint, type Rect,
} from '../../../../../lib/warehouse';
import { Segmented, buttonPrimary, buttonSecondary, inputClass, nf } from '../../../../../components/dispatch/DispatchUI';
import { pctText, useWarehouse } from './stats';
import { validPlacement } from './FloorPlan';

type Mode = 'view' | 'pin' | 'trace' | 'zone';
type Layer = 'satellite' | 'plan';
const DEFAULT_CENTER: [number, number] = [33.8935, -5.5473]; // Meknès

/**
 * Esri tiles where imagery exists stop at a zoom that depends on the place (18 around Meknès).
 * Asked with blankTile=false, a missing tile answers 404: this layer then shows the closest lower
 * zoom tile, magnified and cropped, instead of a "Map data not yet available" image.
 */
const FallbackTileLayer = (L.TileLayer as unknown as { extend: (p: object) => new (url: string, o: L.TileLayerOptions) => L.TileLayer }).extend({
  createTile(this: L.TileLayer, coords: L.Coords, done: L.DoneCallback) {
    const tile = (L.TileLayer.prototype as unknown as { createTile: (c: L.Coords, d: L.DoneCallback) => HTMLImageElement }).createTile.call(this, coords, done);
    (tile as unknown as { _fb: object })._fb = { x: coords.x, y: coords.y, z: coords.z, depth: 0 };
    return tile;
  },
  _tileOnError(this: L.TileLayer & { _url: string }, done: L.DoneCallback, tile: HTMLImageElement, e: Error) {
    const fb = (tile as unknown as { _fb?: { x: number; y: number; z: number; depth: number } })._fb;
    if (!fb || fb.depth >= 6 || fb.z - fb.depth <= 2) { done(e, tile); return; }
    fb.depth += 1;
    const f = 2 ** fb.depth;
    const px = Math.floor(fb.x / f); const py = Math.floor(fb.y / f);
    const size = this.getTileSize().x;
    const offX = (fb.x - px * f) * size; const offY = (fb.y - py * f) * size; const big = size * f;
    Object.assign(tile.style, {
      width: `${big}px`, height: `${big}px`, marginLeft: `${-offX}px`, marginTop: `${-offY}px`,
      clipPath: `inset(${offY}px ${big - offX - size}px ${big - offY - size}px ${offX}px)`,
    });
    tile.src = L.Util.template(this._url, { ...this.options, x: px, y: py, z: fb.z - fb.depth, s: 'a', r: '' });
  },
});

function BaseLayer({ layer }: { layer: Layer }) {
  const map = useMap();
  useEffect(() => {
    const l = layer === 'satellite'
      ? new FallbackTileLayer(IMAGERY_URL, { maxZoom: 21, maxNativeZoom: 19, attribution: 'Imagerie &copy; Esri' })
      : L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 21, maxNativeZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
    l.addTo(map);
    return () => { l.remove(); };
  }, [map, layer]);
  return null;
}

function MapEvents({ onClick, onMove, onZoom }: { onClick: (p: LatLng) => void; onMove: (p: LatLng) => void; onZoom: (z: number) => void }) {
  const map = useMapEvents({
    click: (e) => onClick({ lat: e.latlng.lat, lng: e.latlng.lng }),
    mousemove: (e) => onMove({ lat: e.latlng.lat, lng: e.latlng.lng }),
    zoomend: () => onZoom(map.getZoom()),
  });
  return null;
}

const pinIcon = L.divIcon({
  className: '',
  html: '<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;background:#2a78d6;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)"></div>',
  iconSize: [26, 26], iconAnchor: [13, 26],
});
// Created once: a new icon on each render would make Leaflet rebuild the marker's drag handler mid-drag.
const makeHandleIcon = (kind: 'move' | 'resize') => L.divIcon({
  className: '',
  html: `<div title="${kind === 'move' ? 'Déplacer la zone' : 'Redimensionner la zone'}" style="width:22px;height:22px;border-radius:${kind === 'move' ? '50%' : '5px'};background:#2a78d6;border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45);cursor:${kind === 'move' ? 'move' : 'nwse-resize'}"></div>`,
  iconSize: [22, 22], iconAnchor: [11, 11],
});
const HANDLE_ICONS = { move: makeHandleIcon('move'), resize: makeHandleIcon('resize') };
const handleIcon = (kind: 'move' | 'resize') => HANDLE_ICONS[kind];

const corners = (r: Rect): PlanPoint[] => [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }];

export default function WarehouseMap({ warehouseId, editing, selectedId, pendingRect, onSelect, onDraw, onEdit, onShow2D }: {
  warehouseId: string; editing: boolean; selectedId?: string; pendingRect?: Rect;
  onSelect: (sectionId?: string) => void; onDraw: (rect: Rect) => void; onEdit: () => void; onShow2D: () => void;
}) {
  const data = useWarehouse(warehouseId);
  const { brands, updateWarehouse, updateStorageSection } = useDispatchGazStore();
  const [map, setMap] = useState<L.Map | null>(null);
  const [mode, setMode] = useState<Mode>('view');
  const [layer, setLayer] = useState<Layer>('satellite');
  const [draft, setDraft] = useState<LatLng[]>([]);
  const [zoneStart, setZoneStart] = useState<PlanPoint | null>(null);
  const [hover, setHover] = useState<PlanPoint | null>(null);
  const [preview, setPreview] = useState<{ id: string; rect: Rect } | null>(null);
  const [handleKey, setHandleKey] = useState(0);
  const [query, setQuery] = useState('');
  const [zoomLevel, setZoomLevel] = useState(18);
  const wh = data?.warehouse;

  const outlineLatLng = useMemo(() => (wh?.location ? wh.outline.map((p) => planToLatLng(wh.location!, wh.rotation, p)) : []), [wh]);

  useEffect(() => {
    if (!map || !wh) return;
    map.once('zoomend', () => setZoomLevel(map.getZoom()));
    // The container gets its final size after the first paint: measure again before framing the building.
    const frame = () => {
      map.invalidateSize();
      if (outlineLatLng.length >= 3) map.fitBounds(L.latLngBounds(outlineLatLng.map((p) => [p.lat, p.lng])), { padding: [24, 24], maxZoom: 20 });
      else if (wh.location) map.setView([wh.location.lat, wh.location.lng], 18);
    };
    frame();
    const t = window.setTimeout(frame, 250);
    return () => window.clearTimeout(t);
  }, [map, wh?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!map) return;
    if (mode === 'view') map.doubleClickZoom.enable(); else map.doubleClickZoom.disable();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMode('view'); setZoneStart(null); setDraft([]); } };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [map, mode]);

  if (!data || !wh) return null;
  const canDrawZones = !!wh.location && wh.outline.length >= 3;
  const toPlan = (p: LatLng) => latLngToPlan(wh.location!, wh.rotation, p);
  const toLatLng = (p: PlanPoint): [number, number] => { const q = planToLatLng(wh.location!, wh.rotation, p); return [q.lat, q.lng]; };

  /** Moves the pin while keeping the outline and the zones where they are on the ground. */
  const movePin = (p: LatLng) => {
    if (!wh.location || wh.outline.length < 3) {
      updateWarehouse(wh.id, { location: p });
      map?.setView([p.lat, p.lng], Math.max(map.getZoom(), 18));
      toast.success('Repère placé. Cliquez maintenant sur chaque coin du bâtiment.');
      setDraft([]); setMode('trace');
      return;
    }
    const off = latLngToPlan(wh.location, wh.rotation, p);
    const shift = (q: PlanPoint) => ({ x: Math.round((q.x - off.x) * 100) / 100, y: Math.round((q.y - off.y) * 100) / 100 });
    updateWarehouse(wh.id, { location: p, outline: wh.outline.map(shift) });
    data.sections.forEach((s) => updateStorageSection(s.id, shift(s)));
    toast.success('Repère déplacé : le contour et les zones restent en place.');
    setMode('view');
  };

  const finishTrace = () => {
    if (draft.length < 3) { toast.error('Placez au moins 3 coins du bâtiment.'); return; }
    const origin = wh.location || { lat: draft.reduce((s, p) => s + p.lat, 0) / draft.length, lng: draft.reduce((s, p) => s + p.lng, 0) / draft.length };
    // Keep the existing orientation when zones were already drawn, so they do not turn with the new outline.
    const rotation = data.sections.length ? wh.rotation : rotationFromLongestEdge(origin, draft);
    const outline = draft.map((p) => { const q = latLngToPlan(origin, rotation, p); return { x: Math.round(q.x * 100) / 100, y: Math.round(q.y * 100) / 100 }; });
    if (polygonArea(outline) > 200_000) { toast.error(`Contour de ${nf(polygonArea(outline))} m² : zoomez sur le bâtiment avant de cliquer sur ses coins.`); return; }
    if (polygonArea(outline) < 4) { toast.error('Contour trop petit : zoomez moins et cliquez sur les coins du bâtiment.'); return; }
    updateWarehouse(wh.id, { location: origin, rotation, outline });
    setDraft([]); setMode('view');
    toast.success(`Contour enregistré : ${nf(polygonArea(outline))} m². Dessinez maintenant les zones à l'intérieur.`);
  };

  const zoneClick = (p: LatLng) => {
    const q = toPlan(p);
    if (!zoneStart) { setZoneStart(q); return; }
    // Rounded to whole cases; if that pushes it past a wall, round down instead.
    let rect = snapRect(zoneStart, q, wh);
    if (!validPlacement(rect, wh.outline, data.sections)) rect = snapRect(zoneStart, q, wh, 'down');
    setZoneStart(null);
    if (!validPlacement(rect, wh.outline, data.sections)) { toast.error("La zone doit être à l'intérieur de l'entrepôt, sans chevaucher une autre zone. Recommencez."); return; }
    setMode('view');
    onDraw(rect);
  };

  const onMapClick = (p: LatLng) => {
    if (mode === 'pin') movePin(p);
    else if (mode === 'trace') setDraft((d) => [...d, p]);
    else if (mode === 'zone') zoneClick(p);
    else onSelect(undefined);
  };

  const dragHandle = (sectionId: string, kind: 'move' | 'resize', p: LatLng, end: boolean) => {
    const s = data.sections.find((x) => x.id === sectionId);
    if (!s) return;
    const q = toPlan(p);
    const snap = (v: number) => Math.round(v * 10) / 10;
    const rect = kind === 'move'
      ? { ...s, x: snap(q.x - s.w / 2), y: snap(q.y - s.h / 2) }
      : { ...s, w: Math.max(1, Math.round((q.x - s.x) / wh.caseLength)) * wh.caseLength, h: Math.max(1, Math.round((q.y - s.y) / wh.caseWidth)) * wh.caseWidth };
    const r = { x: rect.x, y: rect.y, w: Math.round(rect.w * 100) / 100, h: Math.round(rect.h * 100) / 100 };
    if (!end) { setPreview({ id: sectionId, rect: r }); return; }
    setPreview(null);
    setHandleKey((k) => k + 1);
    const cases = data.stats.find((st) => st.section.id === sectionId)?.cases.length || 0;
    if (sectionGrid({ ...r, stackHeight: s.stackHeight }, wh).slots < cases) { toast.error(`Cette zone a ${cases} casiers : gardez au moins autant de places.`); return; }
    if (!validPlacement(r, wh.outline, data.sections, sectionId)) { toast.error("La zone doit rester dans l'entrepôt sans chevaucher une autre zone."); return; }
    updateStorageSection(sectionId, r);
  };

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || !map) return;
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query.trim())}`, { headers: { Accept: 'application/json' } });
      const list = await r.json() as { lat: string; lon: string }[];
      if (!list.length) { toast.error('Adresse introuvable.'); return; }
      map.setView([parseFloat(list[0].lat), parseFloat(list[0].lon)], 18);
    } catch { toast.error('Recherche indisponible.'); }
  };
  const locate = () => {
    if (!navigator.geolocation) { toast.error('Localisation indisponible sur cet appareil.'); return; }
    navigator.geolocation.getCurrentPosition((p) => map?.setView([p.coords.latitude, p.coords.longitude], 19), () => toast.error("Impossible d'obtenir votre position."));
  };

  const draftArea = draft.length >= 3 && (() => { const o = draft[0]; return polygonArea(draft.map((p) => latLngToPlan(o, 0, p))); })();
  const brandName = (id: string) => brands.find((b) => b.id === id)?.name || id;
  const center: [number, number] = wh.location ? [wh.location.lat, wh.location.lng] : DEFAULT_CENTER;
  const zonePreview = mode === 'zone' && zoneStart && hover ? (() => {
    const r = snapRect(zoneStart, hover, wh);
    return validPlacement(r, wh.outline, data.sections) ? r : snapRect(zoneStart, hover, wh, 'down');
  })() : null;
  const selected = data.sections.find((s) => s.id === selectedId);
  const selRect = selected ? (preview?.id === selected.id ? preview.rect : selected) : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={search} className="flex min-w-0 flex-1 basis-full gap-2 sm:basis-auto">
          <span className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher une adresse ou une ville" aria-label="Chercher une adresse" className={`${inputClass} w-full pl-8`} />
          </span>
          <button type="submit" className={buttonSecondary}>Chercher</button>
        </form>
        <button type="button" className={buttonSecondary} onClick={locate}><Crosshair className="h-4 w-4" /> Ma position</button>
        <Segmented<Layer> label="Fond de carte" value={layer} onChange={setLayer} options={[{ id: 'satellite', label: 'Satellite' }, { id: 'plan', label: 'Plan' }]} />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
        {mode === 'view' && <>
          <button type="button" className={buttonSecondary} onClick={() => setMode('pin')}><MapPin className="h-4 w-4" /> {wh.location ? 'Déplacer le repère' : "1. Placer l'entrepôt"}</button>
          <button type="button" className={wh.outline.length >= 3 ? buttonSecondary : buttonPrimary} onClick={() => { setDraft([]); setMode('trace'); }}><PenLine className="h-4 w-4" /> {wh.outline.length >= 3 ? 'Retracer le contour' : '2. Tracer le contour'}</button>
          <button type="button" className={canDrawZones ? buttonPrimary : buttonSecondary} disabled={!canDrawZones} onClick={() => { if (!editing) onEdit(); setZoneStart(null); setMode('zone'); onSelect(undefined); }}>
            <SquareDashed className="h-4 w-4" /> {canDrawZones && data.sections.length ? 'Dessiner une zone' : '3. Dessiner une zone'}
          </button>
          {canDrawZones && <button type="button" className={buttonSecondary} onClick={onShow2D}><LayoutGrid className="h-4 w-4" /> Voir en 2D</button>}
          <span className="text-sm text-slate-600">{wh.outline.length >= 3 ? `Surface : ${nf(polygonArea(wh.outline))} m² · ${data.sections.length} zone(s)` : 'Placez le repère puis cliquez sur chaque coin du bâtiment.'}</span>
        </>}
        {mode === 'pin' && <>
          <span className="text-sm font-medium text-blue-700">Cliquez sur la carte à l'emplacement de l'entrepôt.</span>
          <button type="button" className={buttonSecondary} onClick={() => setMode('view')}>Annuler</button>
        </>}
        {mode === 'trace' && <>
          <span className="text-sm font-medium text-blue-700">Cliquez sur chaque coin du bâtiment ({draft.length} point{draft.length > 1 ? 's' : ''}{draftArea ? ` · ${nf(draftArea)} m²` : ''}).</span>
          <button type="button" className={buttonSecondary} disabled={!draft.length} onClick={() => setDraft((d) => d.slice(0, -1))}><Undo2 className="h-4 w-4" /> Dernier point</button>
          <button type="button" className={buttonPrimary} disabled={draft.length < 3} onClick={finishTrace}>Terminer le contour</button>
          <button type="button" className={buttonSecondary} onClick={() => { setDraft([]); setMode('view'); }}>Annuler</button>
        </>}
        {mode === 'zone' && <>
          <span className="text-sm font-medium text-blue-700">{zoneStart ? 'Cliquez sur le coin opposé de la zone.' : "Cliquez sur un coin de la zone, à l'intérieur de l'entrepôt."}</span>
          <button type="button" className={buttonSecondary} onClick={() => { setZoneStart(null); setMode('view'); }}>Annuler</button>
        </>}
      </div>

      <div className="h-[60vh] min-h-[360px] overflow-hidden rounded-xl ring-1 ring-slate-200">
        <MapContainer ref={setMap} center={center} zoom={wh.location ? 18 : 6} maxZoom={21} style={{ width: '100%', height: '100%', cursor: mode === 'view' ? undefined : 'crosshair' }}>
          <BaseLayer layer={layer} />
          <MapEvents onClick={onMapClick} onMove={(p) => { if (mode === 'zone' && zoneStart) setHover(toPlan(p)); }} onZoom={setZoomLevel} />

          {mode !== 'trace' && outlineLatLng.length >= 3 && (
            <Polygon positions={outlineLatLng.map((p) => [p.lat, p.lng])} interactive={false} pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#2a78d6', fillOpacity: 0.1 }} />
          )}
          {mode !== 'trace' && wh.location && data.stats.map((st) => {
            const s = st.section;
            const company = getCompany(sectionCompany(s, wh));
            const live = preview?.id === s.id ? preview.rect : s;
            return (
              <Polygon key={`${s.id}-${live.x}-${live.y}-${live.w}-${live.h}`} positions={corners(live).map(toLatLng)}
                pathOptions={{ color: company.color, weight: selectedId === s.id ? 5 : 3, fillColor: fillColor(s.state, Math.max(0.2, st.fill)), fillOpacity: 0.8 }}
                eventHandlers={{ click: (e) => { L.DomEvent.stopPropagation(e); if (mode === 'zone') zoneClick({ lat: e.latlng.lat, lng: e.latlng.lng }); else if (mode === 'view') onSelect(s.id); } }}>
                {/* Labels stay on screen when zoomed in; further out they would overlap, so they show on hover. */}
                <Tooltip key={zoomLevel >= 19 ? 'on' : 'hover'} permanent={zoomLevel >= 19} direction="center" opacity={0.9}>
                  <span style={{ fontSize: 11, fontWeight: 700 }}>{s.name} · {company.short}</span><br />
                  <span style={{ fontSize: 10 }}>{brandName(s.brandId)} {s.category} {STATE_LABEL[s.state]} · {pctText(st.fill)}</span>
                </Tooltip>
              </Polygon>
            );
          })}
          {[zonePreview && { r: zonePreview, ok: validPlacement(zonePreview, wh.outline, data.sections) }, pendingRect && { r: pendingRect, ok: true }].filter(Boolean).map((d, i) => {
            const { r, ok } = d as { r: Rect; ok: boolean };
            return <Polygon key={`draw-${i}`} interactive={false} positions={corners(r).map(toLatLng)} pathOptions={{ color: ok ? '#fab219' : '#d03b3b', weight: 3, dashArray: '6 6', fillOpacity: 0.15 }} />;
          })}
          {mode === 'zone' && zoneStart && <CircleMarker center={toLatLng(zoneStart)} radius={5} pathOptions={{ color: '#fff', weight: 2, fillColor: '#fab219', fillOpacity: 1 }} />}
          {editing && mode === 'view' && selected && selRect && wh.location && <>
            <Marker key={`m-${handleKey}`} draggable position={toLatLng({ x: selRect.x + selRect.w / 2, y: selRect.y + selRect.h / 2 })} icon={handleIcon('move')}
              eventHandlers={{ drag: (e) => dragHandle(selected.id, 'move', (e.target as L.Marker).getLatLng(), false), dragend: (e) => dragHandle(selected.id, 'move', (e.target as L.Marker).getLatLng(), true) }} />
            <Marker key={`r-${handleKey}`} draggable position={toLatLng({ x: selRect.x + selRect.w, y: selRect.y + selRect.h })} icon={handleIcon('resize')}
              eventHandlers={{ drag: (e) => dragHandle(selected.id, 'resize', (e.target as L.Marker).getLatLng(), false), dragend: (e) => dragHandle(selected.id, 'resize', (e.target as L.Marker).getLatLng(), true) }} />
          </>}
          {mode === 'trace' && draft.length > 0 && <>
            <Polyline positions={[...draft, ...(draft.length >= 3 ? [draft[0]] : [])].map((p) => [p.lat, p.lng])} pathOptions={{ color: '#fab219', weight: 3, dashArray: '6 6' }} />
            {draft.map((p, i) => <CircleMarker key={i} center={[p.lat, p.lng]} radius={5} pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#fab219', fillOpacity: 1 }} />)}
          </>}
          {wh.location && <Marker position={[wh.location.lat, wh.location.lng]} icon={pinIcon} interactive={false} />}
        </MapContainer>
      </div>
      <p className="text-xs text-slate-500">
        Couleur du bord : société · couleur de fond : état et remplissage. {editing ? 'Zone sélectionnée : rond bleu pour la déplacer, carré bleu pour la redimensionner.' : 'Cliquez sur une zone pour voir ses casiers.'}
      </p>
    </div>
  );
}
