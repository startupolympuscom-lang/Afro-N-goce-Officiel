import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Satellite } from 'lucide-react';
import { toast } from 'sonner';
import { useDispatchGazStore } from '../../../../../stores/useDispatchGazStore';
import { DISPATCH_COMPANIES, getCompany } from '../../../../../lib/dispatchCompanies';
import {
  BOTTLE_STATES, CASE_CAPACITY, STATE_LABEL, bounds, fillColor, rectInPolygon, rectsOverlap, sectionCompany, sectionGrid, snapRect, stackCell,
  type Rect, type StorageSection,
} from '../../../../../lib/warehouse';
import { buttonSecondary } from '../../../../../components/dispatch/DispatchUI';
import { pctText, useWarehouse } from './stats';
import { loadBackdrop, type Backdrop } from './satellite';

type Drag = { kind: 'move' | 'resize'; id: string; start: { x: number; y: number }; orig: Rect; rect: Rect; valid: boolean; moved: boolean };
const snap = (v: number, step = 0.1) => Math.round(v / step) * step;
const round2 = (v: number) => Math.round(v * 100) / 100;

export function validPlacement(rect: Rect, outline: { x: number; y: number }[], others: StorageSection[], ignoreId?: string) {
  return rectInPolygon(rect, outline) && !others.some((o) => o.id !== ignoreId && rectsOverlap(rect, o));
}

/** The 2D canvas: the warehouse drawing (outline, zones, stacks) over the satellite photo of the site. */
export default function FloorPlan({ warehouseId, editing, selectedId, selectedStack, pendingRect, onSelect, onOpenCase, onDraw }: {
  warehouseId: string; editing: boolean; selectedId?: string; selectedStack?: number; pendingRect?: Rect;
  onSelect: (sectionId?: string, stack?: number) => void; onOpenCase: (caseId: string) => void; onDraw: (rect: Rect) => void;
}) {
  const data = useWarehouse(warehouseId);
  const { brands, updateStorageSection } = useDispatchGazStore();
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [draw, setDraw] = useState<null | { start: { x: number; y: number }; current: { x: number; y: number } }>(null);
  const [zoom, setZoom] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 2.25 : 1));
  const [showSat, setShowSat] = useState(true);
  const [backdrop, setBackdrop] = useState<Backdrop | null>(null);
  const [satLoading, setSatLoading] = useState(false);

  const wh = data?.warehouse;
  const outline = wh?.outline || [];
  const b = useMemo(() => (outline.length ? bounds(outline) : { minX: 0, minY: 0, maxX: 20, maxY: 12 }), [outline]);
  const size = Math.max(b.maxX - b.minX, b.maxY - b.minY);
  const margin = Math.max(1.5, size * 0.05);
  const vb = { x: b.minX - margin, y: b.minY - margin, w: b.maxX - b.minX + 2 * margin, h: b.maxY - b.minY + 2 * margin };
  const unit = vb.w / 100; // ~1 % of the width, for strokes and handles

  useEffect(() => {
    let alive = true;
    setBackdrop(null);
    if (!wh?.location || outline.length < 3 || !showSat) return;
    setSatLoading(true);
    loadBackdrop(wh).then((r) => { if (alive) { setBackdrop(r); setSatLoading(false); } });
    return () => { alive = false; };
  }, [wh?.id, wh?.location?.lat, wh?.location?.lng, wh?.rotation, outline, showSat]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!editing) { setDrag(null); setDraw(null); } }, [editing]);

  if (!data || !wh) return null;
  if (outline.length < 3) {
    return <p className="rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">Tracez d'abord le contour de l'entrepôt sur la carte (onglet Carte) ou indiquez ses dimensions dans ses paramètres.</p>;
  }

  const toPlan = (clientX: number, clientY: number) => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  // Drawing a new box: press on an empty spot of the plan, drag to the opposite corner, release.
  const startDraw = (e: React.PointerEvent) => {
    if (!editing || drag) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = toPlan(e.clientX, e.clientY);
    setDraw({ start: p, current: p });
  };
  const drawRect = draw ? (() => {
    const r = snapRect(draw.start, draw.current, wh);
    return validPlacement(r, outline, data.sections) ? r : snapRect(draw.start, draw.current, wh, 'down');
  })() : null;
  const drawValid = drawRect ? validPlacement(drawRect, outline, data.sections) : false;

  const startDrag = (e: React.PointerEvent, kind: Drag['kind'], s: StorageSection) => {
    if (!editing) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const rect = { x: s.x, y: s.y, w: s.w, h: s.h };
    setDrag({ kind, id: s.id, start: toPlan(e.clientX, e.clientY), orig: rect, rect, valid: true, moved: false });
    onSelect(s.id);
  };
  const onMove = (e: React.PointerEvent) => {
    if (draw) { setDraw({ ...draw, current: toPlan(e.clientX, e.clientY) }); return; }
    if (!drag) return;
    const p = toPlan(e.clientX, e.clientY);
    const dx = p.x - drag.start.x; const dy = p.y - drag.start.y;
    let rect: Rect;
    if (drag.kind === 'move') rect = { ...drag.orig, x: round2(snap(drag.orig.x + dx)), y: round2(snap(drag.orig.y + dy)) };
    else {
      const cols = Math.max(1, Math.round((drag.orig.w + dx) / wh.caseLength));
      const rows = Math.max(1, Math.round((drag.orig.h + dy) / wh.caseWidth));
      rect = { ...drag.orig, w: round2(cols * wh.caseLength), h: round2(rows * wh.caseWidth) };
    }
    const section = data.sections.find((s) => s.id === drag.id)!;
    const cases = data.stats.find((s) => s.section.id === drag.id)?.cases.length || 0;
    const fits = sectionGrid({ ...rect, stackHeight: section.stackHeight }, wh).slots >= cases;
    setDrag({ ...drag, rect, valid: fits && validPlacement(rect, outline, data.sections, drag.id), moved: drag.moved || Math.abs(dx) + Math.abs(dy) > 0.05 });
  };
  const onUp = () => {
    if (draw) {
      const moved = Math.hypot(draw.current.x - draw.start.x, draw.current.y - draw.start.y) > Math.min(wh.caseLength, wh.caseWidth) * 0.4;
      if (!moved) onSelect(undefined);
      else if (drawRect && drawValid) onDraw(drawRect);
      else toast.error("Dessinez la zone à l'intérieur de l'entrepôt, sans chevaucher une autre zone.");
      setDraw(null);
      return;
    }
    if (!drag) return;
    if (drag.moved) {
      if (drag.valid) updateStorageSection(drag.id, drag.rect);
      else toast.error(drag.kind === 'resize' ? 'Taille impossible : la zone sortirait de l’entrepôt, chevaucherait une autre zone ou aurait moins de places que de casiers.' : 'Emplacement impossible : la zone doit rester dans l’entrepôt sans chevaucher une autre zone.');
    }
    setDrag(null);
  };

  const brandName = (id: string) => brands.find((x) => x.id === id)?.name || id;
  const north = { x: Math.sin((wh.rotation * Math.PI) / 180), y: -Math.cos((wh.rotation * Math.PI) / 180) };
  const scaleLen = size > 60 ? 10 : size > 25 ? 5 : 2;
  const fs = Math.max(0.28, size / 45);
  const sat = showSat && backdrop;
  const pts = outline.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="space-y-3">
      {editing && (
        <p className="rounded-xl bg-blue-50 px-4 py-2.5 text-sm text-blue-900 ring-1 ring-blue-200">
          <strong>Dessiner une zone :</strong> appuyez dans l'entrepôt et faites glisser jusqu'au coin opposé, puis choisissez sa société et son état. Faites glisser une zone pour la déplacer, sa poignée bleue pour la redimensionner.
        </p>
      )}

      <div className="relative">
        <div className="absolute left-2 top-2 z-10 flex gap-1">
          {wh.location && (
            <button type="button" className={`${buttonSecondary} h-8 px-2.5 ${showSat ? 'ring-2 ring-blue-500' : ''}`} onClick={() => setShowSat((v) => !v)} aria-pressed={showSat}>
              <Satellite className="h-4 w-4" /> {satLoading ? 'Chargement…' : 'Fond satellite'}
            </button>
          )}
        </div>
        <div className="absolute bottom-2 right-2 z-10 flex gap-1">
          <button type="button" className={`${buttonSecondary} h-8 px-2`} onClick={() => setZoom((z) => Math.max(1, z / 1.5))} aria-label="Dézoomer"><ZoomOut className="h-4 w-4" /></button>
          <button type="button" className={`${buttonSecondary} h-8 px-2`} onClick={() => setZoom((z) => Math.min(4, z * 1.5))} aria-label="Zoomer"><ZoomIn className="h-4 w-4" /></button>
        </div>
        <div className="overflow-auto rounded-xl bg-white ring-1 ring-slate-200" style={{ maxHeight: '72vh' }}>
          <svg ref={svgRef} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} style={{ width: `${zoom * 100}%`, minWidth: zoom > 1 ? `${zoom * 100}%` : undefined, display: 'block', touchAction: editing ? 'none' : 'auto', cursor: editing ? 'crosshair' : undefined }}
            role="img" aria-label={`Plan de ${wh.name}`}
            onPointerDown={startDraw} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { setDrag(null); setDraw(null); }}
            onClick={(e) => { if (!editing && e.target === e.currentTarget) onSelect(undefined); }}>
            <defs>
              <clipPath id={`outline-${wh.id}`}><polygon points={pts} /></clipPath>
              <pattern id={`grid-${wh.id}`} width={1} height={1} patternUnits="userSpaceOnUse"><path d="M 1 0 L 0 0 0 1" fill="none" stroke="#e2e8f0" strokeWidth={0.02} /></pattern>
            </defs>
            {sat && (
              <g transform={`rotate(${wh.rotation})`} pointerEvents="none">
                <image href={backdrop.href} x={backdrop.x} y={backdrop.y} width={backdrop.w} height={backdrop.h} preserveAspectRatio="none" />
              </g>
            )}
            <polygon points={pts} fill={sat ? 'rgba(255,255,255,0.35)' : '#f8fafc'} />
            {!sat && size < 150 && <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill={`url(#grid-${wh.id})`} clipPath={`url(#outline-${wh.id})`} pointerEvents="none" />}
            <polygon points={pts} fill="none" stroke={sat ? '#ffffff' : '#334155'} strokeWidth={unit * 0.4} strokeLinejoin="round" pointerEvents="none" />

            {data.stats.map((st) => {
              const s = st.section;
              const live = drag?.id === s.id ? drag.rect : s;
              const grid = sectionGrid({ ...live, stackHeight: s.stackHeight }, wh);
              const selected = selectedId === s.id;
              const company = getCompany(sectionCompany(s, wh));
              const invalid = drag?.id === s.id ? !drag.valid : !rectInPolygon(s, outline);
              const perStack = new Map<number, { cases: number; bottles: number }>();
              st.cases.forEach((c) => { const v = perStack.get(c.stack) || { cases: 0, bottles: 0 }; perStack.set(c.stack, { cases: v.cases + 1, bottles: v.bottles + c.quantity }); });
              const lfs = Math.max(0.22, Math.min(fs, live.w / 11));
              return (
                <g key={s.id}>
                  {selected && <rect x={live.x - unit * 0.6} y={live.y - unit * 0.6} width={live.w + unit * 1.2} height={live.h + unit * 1.2} fill="none" stroke="#0f172a" strokeWidth={unit * 0.25} strokeDasharray={`${unit} ${unit * 0.5}`} pointerEvents="none" />}
                  <rect x={live.x} y={live.y} width={live.w} height={live.h} fill="#ffffff" fillOpacity={sat ? 0.8 : 1}
                    stroke={invalid ? '#d03b3b' : company.color} strokeWidth={unit * (selected ? 0.5 : 0.35)} strokeDasharray={invalid ? `${unit} ${unit * 0.6}` : undefined}
                    style={{ cursor: editing ? 'move' : 'pointer' }}
                    onPointerDown={(e) => startDrag(e, 'move', s)}
                    onClick={(e) => { e.stopPropagation(); if (!drag?.moved) onSelect(s.id); }} />
                  {Array.from({ length: grid.stacks }, (_, i) => {
                    const { col, row } = stackCell(i, grid.cols);
                    const v = perStack.get(i);
                    const frac = v ? v.bottles / (s.stackHeight * CASE_CAPACITY) : 0;
                    const pad = Math.min(wh.caseLength, wh.caseWidth) * 0.06;
                    return (
                      <rect key={i} x={live.x + col * wh.caseLength + pad} y={live.y + row * wh.caseWidth + pad} width={wh.caseLength - 2 * pad} height={wh.caseWidth - 2 * pad} rx={pad}
                        fill={v ? fillColor(s.state, frac) : '#ffffff'} fillOpacity={v ? 1 : sat ? 0.6 : 1}
                        stroke={selected && selectedStack === i ? '#0f172a' : v ? 'none' : '#cbd5e1'} strokeWidth={unit * (selectedStack === i && selected ? 0.4 : 0.12)}
                        strokeDasharray={v ? undefined : `${unit * 0.4} ${unit * 0.3}`}
                        style={{ cursor: editing ? 'move' : 'pointer' }}
                        onPointerDown={(e) => startDrag(e, 'move', s)}
                        onClick={(e) => { e.stopPropagation(); if (drag?.moved) return; if (!editing && v && v.cases === 1) { const only = st.cases.find((c) => c.stack === i); if (only) { onOpenCase(only.id); return; } } onSelect(s.id, i); }}>
                        <title>{`Zone ${s.name} · pile ${i + 1} : ${v ? `${v.cases} casier(s), ${v.bottles} bouteille(s)` : 'place libre'}`}</title>
                      </rect>
                    );
                  })}
                  <g pointerEvents="none" clipPath={`url(#lbl-${s.id})`}>
                    <clipPath id={`lbl-${s.id}`}><rect x={live.x} y={live.y - lfs * 2.4} width={live.w} height={lfs * 2.4} /></clipPath>
                    <rect x={live.x} y={live.y - lfs * 2.35} width={live.w} height={lfs * 2.25} fill="#ffffff" fillOpacity={0.9} />
                    <rect x={live.x} y={live.y - lfs * 2.35} width={lfs * 0.25} height={lfs * 2.25} fill={company.color} />
                    <text x={live.x + lfs * 0.45} y={live.y - lfs * 1.3} fontSize={lfs} fontWeight={700} fill="#0f172a">{`${s.name} · ${company.short} · ${brandName(s.brandId)} ${s.category} ${STATE_LABEL[s.state]}`}</text>
                    <text x={live.x + lfs * 0.45} y={live.y - lfs * 0.25} fontSize={lfs * 0.85} fill="#475569">{`${st.bottles} / ${grid.capacity} · ${pctText(grid.capacity ? st.bottles / grid.capacity : 0)}`}</text>
                    <title>{`Zone ${s.name} · ${company.name} · ${brandName(s.brandId)} ${s.category} ${STATE_LABEL[s.state]} · ${grid.cols}×${grid.rows} piles de ${s.stackHeight}`}</title>
                  </g>
                  {editing && selected && (
                    <rect x={live.x + live.w - unit * 1.2} y={live.y + live.h - unit * 1.2} width={unit * 2.4} height={unit * 2.4} rx={unit * 0.4} fill="#2a78d6" stroke="#fff" strokeWidth={unit * 0.2}
                      style={{ cursor: 'nwse-resize' }} onPointerDown={(e) => startDrag(e, 'resize', s)}>
                      <title>Agrandir ou réduire la zone</title>
                    </rect>
                  )}
                </g>
              );
            })}

            {[drawRect && { r: drawRect, ok: drawValid }, pendingRect && { r: pendingRect, ok: true }].filter(Boolean).map((d, i) => {
              const { r, ok } = d as { r: Rect; ok: boolean };
              const g = sectionGrid({ ...r, stackHeight: 1 }, wh);
              return (
                <g key={i} pointerEvents="none">
                  <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={ok ? 'rgba(42,120,214,0.18)' : 'rgba(208,59,59,0.18)'} stroke={ok ? '#2a78d6' : '#d03b3b'} strokeWidth={unit * 0.4} strokeDasharray={`${unit} ${unit * 0.5}`} />
                  <text x={r.x + r.w / 2} y={r.y + r.h / 2 + fs * 0.35} fontSize={fs} textAnchor="middle" fontWeight={700} fill={ok ? '#1d4f91' : '#a52a2a'}>{`${g.cols} × ${g.rows} piles`}</text>
                </g>
              );
            })}

            {/* north arrow and scale */}
            <g transform={`translate(${vb.x + vb.w - margin * 0.6}, ${vb.y + margin * 0.75})`} pointerEvents="none">
              <line x1={-north.x * margin * 0.35} y1={-north.y * margin * 0.35} x2={north.x * margin * 0.35} y2={north.y * margin * 0.35} stroke={sat ? '#fff' : '#334155'} strokeWidth={unit * 0.3} />
              <circle cx={north.x * margin * 0.35} cy={north.y * margin * 0.35} r={unit * 0.6} fill={sat ? '#fff' : '#334155'} />
              <text x={north.x * margin * 0.62} y={north.y * margin * 0.62 + fs * 0.35} fontSize={fs} textAnchor="middle" fontWeight={700} fill={sat ? '#fff' : '#334155'}>N</text>
            </g>
            <g transform={`translate(${vb.x + margin * 0.4}, ${vb.y + vb.h - margin * 0.35})`} pointerEvents="none">
              <line x1={0} y1={0} x2={scaleLen} y2={0} stroke={sat ? '#fff' : '#334155'} strokeWidth={unit * 0.35} />
              <line x1={0} y1={-unit} x2={0} y2={unit} stroke={sat ? '#fff' : '#334155'} strokeWidth={unit * 0.25} />
              <line x1={scaleLen} y1={-unit} x2={scaleLen} y2={unit} stroke={sat ? '#fff' : '#334155'} strokeWidth={unit * 0.25} />
              <text x={scaleLen / 2} y={-unit * 1.3} fontSize={fs * 0.9} textAnchor="middle" fill={sat ? '#fff' : '#334155'}>{scaleLen} m</text>
            </g>
          </svg>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        {BOTTLE_STATES.map((st) => (
          <span key={st} className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-2.5 w-14 overflow-hidden rounded-sm">{[0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f} className="flex-1" style={{ backgroundColor: fillColor(st, f) }} />)}</span>
            {STATE_LABEL[st]}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-sm border border-dashed border-slate-300 bg-white" />place sans casier</span>
        {DISPATCH_COMPANIES.map((c) => <span key={c.id} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-sm border-2 bg-white" style={{ borderColor: c.color }} />{c.short}</span>)}
        <span>{editing ? '' : 'Pile claire → foncée : de vide à pleine. Cliquez sur une zone ou une pile pour voir ses casiers.'}</span>
      </div>
    </div>
  );
}
