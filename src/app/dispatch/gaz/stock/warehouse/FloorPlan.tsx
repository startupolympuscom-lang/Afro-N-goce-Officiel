import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { toast } from 'sonner';
import { nanoid } from 'nanoid';
import { useDispatchGazStore } from '../../../../../stores/useDispatchGazStore';
import {
  CASE_CAPACITY, MAX_STACK, STATE_LABEL, bounds, fillColor, nextSectionName, rectInPolygon, rectsOverlap, sectionGrid, stackCell,
  type BottleState, type StorageSection,
} from '../../../../../lib/warehouse';
import { Segmented, buttonSecondary } from '../../../../../components/dispatch/DispatchUI';
import { pctText, useWarehouse } from './stats';

type Rect = { x: number; y: number; w: number; h: number };
type Drag = { kind: 'move' | 'resize'; id: string; start: { x: number; y: number }; orig: Rect; rect: Rect; valid: boolean; moved: boolean };
const snap = (v: number, step = 0.1) => Math.round(v / step) * step;
const round2 = (v: number) => Math.round(v * 100) / 100;

export function validPlacement(rect: Rect, outline: { x: number; y: number }[], others: StorageSection[], ignoreId?: string) {
  return rectInPolygon(rect, outline) && !others.some((o) => o.id !== ignoreId && rectsOverlap(rect, o));
}

export default function FloorPlan({ warehouseId, editing, selectedId, selectedStack, onSelect, onOpenCase }: {
  warehouseId: string; editing: boolean; selectedId?: string; selectedStack?: number;
  onSelect: (sectionId?: string, stack?: number) => void; onOpenCase: (caseId: string) => void;
}) {
  const data = useWarehouse(warehouseId);
  const { brands, addStorageSection, updateStorageSection } = useDispatchGazStore();
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [zoom, setZoom] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 2.25 : 1));
  const [paletteState, setPaletteState] = useState<BottleState>('full');
  const [ghost, setGhost] = useState<null | { brandId: string; category: string; x: number; y: number; moved: boolean }>(null);
  const [armed, setArmed] = useState<null | { brandId: string; category: string }>(null);

  const wh = data?.warehouse;
  const outline = wh?.outline || [];
  const b = useMemo(() => (outline.length ? bounds(outline) : { minX: 0, minY: 0, maxX: 20, maxY: 12 }), [outline]);
  const size = Math.max(b.maxX - b.minX, b.maxY - b.minY);
  const margin = Math.max(1.5, size * 0.05);
  const vb = { x: b.minX - margin, y: b.minY - margin, w: b.maxX - b.minX + 2 * margin, h: b.maxY - b.minY + 2 * margin };
  const unit = vb.w / 100; // ~1 % of the width, for strokes and handles

  const toPlan = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return { x: 0, y: 0 };
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  const createAt = (brandId: string, category: string, at: { x: number; y: number }) => {
    if (!wh || !data) return;
    const tries: [number, number][] = [[3, 2], [2, 2], [2, 1], [1, 1]];
    for (const [c, r] of tries) {
      const w = c * wh.caseLength; const h = r * wh.caseWidth;
      const rect = { x: round2(snap(at.x - w / 2)), y: round2(snap(at.y - h / 2)), w: round2(w), h: round2(h) };
      if (validPlacement(rect, outline, data.sections)) {
        const section: StorageSection = { id: nanoid(), warehouseId: wh.id, name: nextSectionName(data.sections.map((s) => s.name)), brandId, category, state: paletteState, ...rect, stackHeight: MAX_STACK };
        addStorageSection(section);
        onSelect(section.id);
        toast.success(`Zone ${section.name} créée : agrandissez-la avec la poignée en bas à droite, puis ajoutez les casiers.`);
        return;
      }
    }
    toast.error("Déposez la zone à l'intérieur de l'entrepôt, sans chevaucher une autre zone.");
  };

  // Palette drag (mouse and touch): a ghost follows the pointer, the zone is created where it is released.
  // A tap without moving arms the product instead: the next tap on the plan places it.
  const createRef = useRef(createAt);
  createRef.current = createAt;
  const startPaletteDrag = (e: React.PointerEvent, brandId: string, category: string) => {
    e.preventDefault();
    const origin = { x: e.clientX, y: e.clientY };
    let moved = false;
    setGhost({ brandId, category, x: e.clientX, y: e.clientY, moved: false });
    const move = (ev: PointerEvent) => {
      moved = moved || Math.hypot(ev.clientX - origin.x, ev.clientY - origin.y) > 6;
      setGhost({ brandId, category, x: ev.clientX, y: ev.clientY, moved });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setGhost(null);
      const r = svgRef.current?.getBoundingClientRect();
      if (moved && ev.type === 'pointerup' && r && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) createRef.current(brandId, category, toPlan(ev.clientX, ev.clientY));
      else if (!moved && ev.type === 'pointerup') { setArmed({ brandId, category }); toast('Touchez le plan à l’endroit où placer la zone.'); }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  useEffect(() => { if (!editing) { setArmed(null); setDrag(null); } }, [editing]);

  if (!data || !wh) return null;
  if (outline.length < 3) {
    return <p className="rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">Tracez d'abord le contour de l'entrepôt sur la carte (onglet Carte) ou indiquez ses dimensions dans ses paramètres.</p>;
  }

  const startDrag = (e: React.PointerEvent, kind: Drag['kind'], s: StorageSection) => {
    if (!editing) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const rect = { x: s.x, y: s.y, w: s.w, h: s.h };
    setDrag({ kind, id: s.id, start: toPlan(e.clientX, e.clientY), orig: rect, rect, valid: true, moved: false });
    onSelect(s.id);
  };
  const onDragMove = (e: React.PointerEvent) => {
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
  const endDrag = () => {
    if (!drag) return;
    if (drag.moved) {
      if (drag.valid) updateStorageSection(drag.id, drag.rect);
      else toast.error(drag.kind === 'resize' ? 'Taille impossible : la zone sortirait de l’entrepôt, chevaucherait une autre zone ou aurait moins de places que de casiers.' : 'Emplacement impossible : la zone doit rester dans l’entrepôt sans chevaucher une autre zone.');
    }
    setDrag(null);
  };

  const products = brands.flatMap((br) => br.categories.map((category) => ({ brandId: br.id, category, label: `${br.name} ${category}` })));
  const brandName = (id: string) => brands.find((x) => x.id === id)?.name || id;
  const north = { x: Math.sin((wh.rotation * Math.PI) / 180), y: -Math.cos((wh.rotation * Math.PI) / 180) };
  const scaleLen = size > 60 ? 10 : size > 25 ? 5 : 2;
  const fs = Math.max(0.28, Math.min(0.8, size / 45));

  return (
    <div className="space-y-3">
      {editing && (
        <div className="space-y-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">Glissez un produit sur le plan :</span>
            <Segmented<BottleState> label="État des bouteilles" value={paletteState} onChange={setPaletteState} options={[{ id: 'full', label: 'Pleines' }, { id: 'empty', label: 'Vides' }]} />
            {armed && <span className="text-xs font-medium text-blue-700">Touchez le plan pour placer {brandName(armed.brandId)} {armed.category} · <button type="button" className="underline" onClick={() => setArmed(null)}>annuler</button></span>}
          </div>
          <div className="flex flex-wrap gap-2">
            {products.map((p) => (
              <button key={`${p.brandId}|${p.category}`} type="button"
                onPointerDown={(e) => startPaletteDrag(e, p.brandId, p.category)}
                className={`touch-none select-none rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ${armed?.brandId === p.brandId && armed?.category === p.category ? 'bg-blue-600 text-white ring-blue-600' : 'cursor-grab bg-white text-slate-800 ring-slate-200 hover:ring-blue-400'}`}
                style={{ boxShadow: `inset 3px 0 0 ${fillColor(paletteState, 0.85)}` }}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="relative">
        <div className="absolute bottom-2 right-2 z-10 flex gap-1">
          <button type="button" className={`${buttonSecondary} h-8 px-2`} onClick={() => setZoom((z) => Math.max(1, z / 1.5))} aria-label="Dézoomer"><ZoomOut className="h-4 w-4" /></button>
          <button type="button" className={`${buttonSecondary} h-8 px-2`} onClick={() => setZoom((z) => Math.min(4, z * 1.5))} aria-label="Zoomer"><ZoomIn className="h-4 w-4" /></button>
        </div>
        <div className="overflow-auto rounded-xl bg-white ring-1 ring-slate-200" style={{ maxHeight: '72vh' }}>
          <svg ref={svgRef} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} style={{ width: `${zoom * 100}%`, minWidth: zoom > 1 ? `${zoom * 100}%` : undefined, display: 'block', touchAction: editing ? 'none' : 'auto' }}
            role="img" aria-label={`Plan de ${wh.name}`}
            onPointerMove={onDragMove} onPointerUp={endDrag} onPointerCancel={() => setDrag(null)}
            onClick={(e) => { if (armed && editing) { createAt(armed.brandId, armed.category, toPlan(e.clientX, e.clientY)); setArmed(null); } else if (e.target === e.currentTarget) onSelect(undefined); }}>
            <defs>
              <clipPath id={`outline-${wh.id}`}><polygon points={outline.map((p) => `${p.x},${p.y}`).join(' ')} /></clipPath>
              <pattern id={`grid-${wh.id}`} width={1} height={1} patternUnits="userSpaceOnUse"><path d="M 1 0 L 0 0 0 1" fill="none" stroke="#e2e8f0" strokeWidth={0.02} /></pattern>
            </defs>
            <polygon points={outline.map((p) => `${p.x},${p.y}`).join(' ')} fill="#f8fafc" />
            {size < 150 && <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill={`url(#grid-${wh.id})`} clipPath={`url(#outline-${wh.id})`} />}
            <polygon points={outline.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#334155" strokeWidth={unit * 0.35} strokeLinejoin="round" />

            {data.stats.map((st) => {
              const s = st.section;
              const live = drag?.id === s.id ? drag.rect : s;
              const grid = sectionGrid({ ...live, stackHeight: s.stackHeight }, wh);
              const selected = selectedId === s.id;
              const invalid = drag?.id === s.id ? !drag.valid : !rectInPolygon(s, outline);
              const perStack = new Map<number, { cases: number; bottles: number }>();
              st.cases.forEach((c) => { const v = perStack.get(c.stack) || { cases: 0, bottles: 0 }; perStack.set(c.stack, { cases: v.cases + 1, bottles: v.bottles + c.quantity }); });
              const lfs = Math.max(0.22, Math.min(fs, live.w / 11));
              return (
                <g key={s.id}>
                  <rect x={live.x} y={live.y} width={live.w} height={live.h} fill="#ffffff" stroke={invalid ? '#d03b3b' : selected ? '#2a78d6' : '#64748b'} strokeWidth={unit * (selected ? 0.45 : 0.22)} strokeDasharray={invalid ? `${unit} ${unit * 0.6}` : undefined}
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
                        fill={v ? fillColor(s.state, frac) : '#ffffff'} stroke={selectedId === s.id && selectedStack === i ? '#0f172a' : v ? 'none' : '#cbd5e1'} strokeWidth={unit * (selectedStack === i && selected ? 0.4 : 0.12)}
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
                    <rect x={live.x} y={live.y - lfs * 2.35} width={live.w} height={lfs * 2.25} fill="#ffffff" fillOpacity={0.85} />
                    <text x={live.x + lfs * 0.2} y={live.y - lfs * 1.3} fontSize={lfs} fontWeight={700} fill="#0f172a">{`${s.name} · ${brandName(s.brandId)} ${s.category} ${STATE_LABEL[s.state]}`}</text>
                    <text x={live.x + lfs * 0.2} y={live.y - lfs * 0.25} fontSize={lfs * 0.85} fill="#475569">{`${st.bottles} / ${grid.capacity} · ${pctText(grid.capacity ? st.bottles / grid.capacity : 0)}`}</text>
                    <title>{`Zone ${s.name} · ${brandName(s.brandId)} ${s.category} ${STATE_LABEL[s.state]} · ${grid.cols}×${grid.rows} piles de ${s.stackHeight}`}</title>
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

            {/* north arrow and scale */}
            <g transform={`translate(${vb.x + vb.w - margin * 0.6}, ${vb.y + margin * 0.75})`} pointerEvents="none">
              <line x1={-north.x * margin * 0.35} y1={-north.y * margin * 0.35} x2={north.x * margin * 0.35} y2={north.y * margin * 0.35} stroke="#334155" strokeWidth={unit * 0.3} markerEnd="" />
              <circle cx={north.x * margin * 0.35} cy={north.y * margin * 0.35} r={unit * 0.6} fill="#334155" />
              <text x={north.x * margin * 0.62} y={north.y * margin * 0.62 + fs * 0.35} fontSize={fs} textAnchor="middle" fontWeight={700} fill="#334155">N</text>
            </g>
            <g transform={`translate(${vb.x + margin * 0.4}, ${vb.y + vb.h - margin * 0.35})`} pointerEvents="none">
              <line x1={0} y1={0} x2={scaleLen} y2={0} stroke="#334155" strokeWidth={unit * 0.35} />
              <line x1={0} y1={-unit} x2={0} y2={unit} stroke="#334155" strokeWidth={unit * 0.25} />
              <line x1={scaleLen} y1={-unit} x2={scaleLen} y2={unit} stroke="#334155" strokeWidth={unit * 0.25} />
              <text x={scaleLen / 2} y={-unit * 1.3} fontSize={fs * 0.9} textAnchor="middle" fill="#334155">{scaleLen} m</text>
            </g>
          </svg>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        {(['full', 'empty'] as BottleState[]).map((st) => (
          <span key={st} className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-2.5 w-16 overflow-hidden rounded-sm">{[0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f} className="flex-1" style={{ backgroundColor: fillColor(st, f) }} />)}</span>
            Pile {STATE_LABEL[st]} : vide → pleine
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-sm border border-dashed border-slate-300 bg-white" />Place sans casier</span>
        <span>{editing ? 'Faites glisser une zone pour la déplacer, la poignée bleue pour la redimensionner.' : 'Cliquez sur une zone ou une pile pour voir ses casiers.'}</span>
      </div>

      {ghost?.moved && (
        <div className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-1/2 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white shadow-lg" style={{ left: ghost.x, top: ghost.y }}>
          {brandName(ghost.brandId)} {ghost.category} · {STATE_LABEL[paletteState]}
        </div>
      )}
    </div>
  );
}
