import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polygon, Polyline, CircleMarker, Tooltip, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, MapPin, PenLine, Search, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDispatchGazStore } from '../../../../../stores/useDispatchGazStore';
import {
  fillColor, latLngToPlan, planToLatLng, polygonArea, rotationFromLongestEdge, STATE_LABEL, type LatLng, type PlanPoint,
} from '../../../../../lib/warehouse';
import { Segmented, buttonPrimary, buttonSecondary, inputClass, nf } from '../../../../../components/dispatch/DispatchUI';
import { pctText, useWarehouse } from './stats';

type Mode = 'view' | 'pin' | 'trace';
type Layer = 'satellite' | 'plan';
const DEFAULT_CENTER: [number, number] = [33.8935, -5.5473]; // Meknès

const pinIcon = L.divIcon({
  className: '',
  html: '<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;background:#2a78d6;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35)"></div>',
  iconSize: [26, 26], iconAnchor: [13, 26],
});

function Clicks({ onClick }: { onClick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onClick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

export default function WarehouseMap({ warehouseId }: { warehouseId: string }) {
  const data = useWarehouse(warehouseId);
  const { brands, updateWarehouse, updateStorageSection } = useDispatchGazStore();
  const [map, setMap] = useState<L.Map | null>(null);
  const [mode, setMode] = useState<Mode>('view');
  const [layer, setLayer] = useState<Layer>('satellite');
  const [draft, setDraft] = useState<LatLng[]>([]);
  const [query, setQuery] = useState('');
  const wh = data?.warehouse;

  const outlineLatLng = useMemo(() => (wh?.location ? wh.outline.map((p) => planToLatLng(wh.location!, wh.rotation, p)) : []), [wh]);

  // Frame the warehouse once the map is ready.
  useEffect(() => {
    if (!map || !wh) return;
    if (outlineLatLng.length >= 3) map.fitBounds(L.latLngBounds(outlineLatLng.map((p) => [p.lat, p.lng])), { padding: [30, 30], maxZoom: 20 });
    else if (wh.location) map.setView([wh.location.lat, wh.location.lng], 18);
  }, [map, wh?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!map) return;
    if (mode === 'trace') map.doubleClickZoom.disable(); else map.doubleClickZoom.enable();
  }, [map, mode]);

  if (!data || !wh) return null;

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
    toast.success(`Contour enregistré : ${nf(polygonArea(outline))} m². Dessinez maintenant les zones dans « Plan 2D ».`);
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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={search} className="flex min-w-0 flex-1 gap-2">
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
          <button type="button" className={buttonSecondary} onClick={() => setMode('pin')}><MapPin className="h-4 w-4" /> {wh.location ? 'Déplacer le repère' : "Placer l'entrepôt"}</button>
          <button type="button" className={wh.outline.length >= 3 ? buttonSecondary : buttonPrimary} onClick={() => { setDraft([]); setMode('trace'); }}><PenLine className="h-4 w-4" /> {wh.outline.length >= 3 ? 'Retracer le contour' : 'Tracer le contour'}</button>
          <span className="text-sm text-slate-600">{wh.outline.length >= 3 ? `Surface : ${nf(polygonArea(wh.outline))} m²` : 'Placez le repère puis cliquez sur chaque coin du bâtiment.'}</span>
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
      </div>

      <div className="h-[60vh] min-h-[360px] overflow-hidden rounded-xl ring-1 ring-slate-200">
        <MapContainer ref={setMap} center={center} zoom={wh.location ? 18 : 6} maxZoom={21} style={{ width: '100%', height: '100%', cursor: mode === 'view' ? undefined : 'crosshair' }}>
          {layer === 'satellite'
            ? <TileLayer key="sat" maxZoom={21} maxNativeZoom={19} attribution="Imagerie &copy; Esri" url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />
            : <TileLayer key="osm" maxZoom={21} maxNativeZoom={19} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />}
          <Clicks onClick={(p) => { if (mode === 'pin') movePin(p); else if (mode === 'trace') setDraft((d) => [...d, p]); }} />

          {mode !== 'trace' && outlineLatLng.length >= 3 && (
            <Polygon positions={outlineLatLng.map((p) => [p.lat, p.lng])} pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#2a78d6', fillOpacity: 0.12 }}>
              <Tooltip sticky>{wh.name} · {nf(polygonArea(wh.outline))} m²</Tooltip>
            </Polygon>
          )}
          {mode !== 'trace' && wh.location && data.stats.map((st) => {
            const s = st.section;
            const corners = [{ x: s.x, y: s.y }, { x: s.x + s.w, y: s.y }, { x: s.x + s.w, y: s.y + s.h }, { x: s.x, y: s.y + s.h }].map((p) => planToLatLng(wh.location!, wh.rotation, p));
            return (
              <Polygon key={s.id} positions={corners.map((p) => [p.lat, p.lng])} pathOptions={{ color: '#0f172a', weight: 1, fillColor: fillColor(s.state, Math.max(0.15, st.fill)), fillOpacity: 0.85 }}>
                <Tooltip sticky>Zone {s.name} · {brandName(s.brandId)} {s.category} {STATE_LABEL[s.state]} · {nf(st.bottles)} / {nf(st.capacity)} ({pctText(st.fill)})</Tooltip>
              </Polygon>
            );
          })}
          {mode === 'trace' && draft.length > 0 && <>
            <Polyline positions={[...draft, ...(draft.length >= 3 ? [draft[0]] : [])].map((p) => [p.lat, p.lng])} pathOptions={{ color: '#fab219', weight: 3, dashArray: '6 6' }} />
            {draft.map((p, i) => <CircleMarker key={i} center={[p.lat, p.lng]} radius={5} pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#fab219', fillOpacity: 1 }} />)}
          </>}
          {wh.location && <Marker position={[wh.location.lat, wh.location.lng]} icon={pinIcon}><Tooltip>{wh.name}</Tooltip></Marker>}
        </MapContainer>
      </div>
    </div>
  );
}
