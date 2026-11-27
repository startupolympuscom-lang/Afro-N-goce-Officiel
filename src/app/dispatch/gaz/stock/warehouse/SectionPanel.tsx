import React, { useState } from 'react';
import { Printer, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { useDispatchGazStore } from '../../../../../stores/useDispatchGazStore';
import { CASE_CAPACITY, MAX_STACK, STATE_LABEL, fillColor, sectionGrid, type BottleState } from '../../../../../lib/warehouse';
import { NumberField, buttonPrimary, buttonSecondary, inputClass, nf } from '../../../../../components/dispatch/DispatchUI';
import { pctText, useWarehouse } from './stats';
import { validPlacement } from './FloorPlan';
import { printCaseLabels } from './barcode';

export default function SectionPanel({ warehouseId, sectionId, stack, editing, onClose, onShowAll, onOpenCase }: {
  warehouseId: string; sectionId: string; stack?: number; editing: boolean; onClose: () => void; onShowAll: () => void; onOpenCase: (caseId: string) => void;
}) {
  const data = useWarehouse(warehouseId);
  const store = useDispatchGazStore();
  const { brands, updateStorageSection, deleteStorageSection, addStockCases, deleteStockCase } = store;
  const [count, setCount] = useState(1);
  const st = data?.stats.find((s) => s.section.id === sectionId);
  if (!data || !st) return null;
  const { warehouse: wh } = data;
  const s = st.section;
  const free = st.slots - st.cases.length;
  const filled = st.cases.some((c) => c.quantity > 0);
  const brandName = (id: string) => brands.find((b) => b.id === id)?.name || id;
  const shown = (stack === undefined ? st.cases : st.cases.filter((c) => c.stack === stack)).sort((a, b) => a.stack - b.stack || b.level - a.level);

  const resize = (cols: number, rows: number) => {
    const rect = { x: s.x, y: s.y, w: Math.round(cols * wh.caseLength * 100) / 100, h: Math.round(rows * wh.caseWidth * 100) / 100 };
    if (sectionGrid({ ...rect, stackHeight: s.stackHeight }, wh).slots < st.cases.length) { toast.error(`Cette zone a ${st.cases.length} casiers : gardez au moins autant de places.`); return; }
    if (!validPlacement(rect, wh.outline, data.sections, s.id)) { toast.error("À cette taille, la zone sortirait de l'entrepôt ou chevaucherait une autre zone."); return; }
    updateStorageSection(s.id, rect);
  };
  const setHeight = (h: number) => {
    if (sectionGrid({ ...s, stackHeight: h }, wh).slots < st.cases.length) { toast.error(`Avec des piles de ${h}, il n'y aurait pas assez de places pour les ${st.cases.length} casiers.`); return; }
    updateStorageSection(s.id, { stackHeight: h });
  };
  const add = (n: number) => {
    const created = addStockCases(s.id, n);
    if (!created.length) { toast.error('Plus de place libre dans cette zone.'); return; }
    toast.success(`${created.length} casier(s) ajouté(s) avec leur code-barres.`, {
      action: { label: 'Imprimer les étiquettes', onClick: () => printCaseLabels(created, data.sections, [wh], brands, `etiquettes-zone-${s.name}.pdf`) },
    });
  };
  const products = brands.flatMap((b) => b.categories.map((c) => ({ key: `${b.id}|${c}`, label: `${b.name} ${c}` })));

  return (
    <div className="space-y-4 rounded-xl bg-white p-4 ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-slate-500">Zone {s.name}</p>
          <p className="text-base font-semibold text-slate-900">{brandName(s.brandId)} {s.category} · {STATE_LABEL[s.state]}</p>
        </div>
        <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Fermer la zone"><X className="h-4 w-4" /></button>
      </div>

      <div>
        <div className="flex items-baseline justify-between text-sm"><span className="text-slate-600">{nf(st.bottles)} / {nf(st.capacity)} bouteilles</span><span className="font-semibold text-slate-900">{pctText(st.fill)}</span></div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${Math.min(100, st.fill * 100)}%`, backgroundColor: fillColor(s.state, 0.85) }} /></div>
        <p className="mt-1.5 text-xs text-slate-500">{st.cols} × {st.rows} piles de {s.stackHeight} casiers · {st.cases.length} casier(s) sur {st.slots} places · {CASE_CAPACITY} bouteilles par casier</p>
      </div>

      {editing && (
        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
          <label className="col-span-2 block text-xs font-medium text-slate-500">Produit
            <select value={`${s.brandId}|${s.category}`} disabled={filled} onChange={(e) => { const [brandId, category] = e.target.value.split('|'); updateStorageSection(s.id, { brandId, category }); }} className={`${inputClass} mt-1 block w-full`}>
              {products.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-500">Bouteilles
            <select value={s.state} disabled={filled} onChange={(e) => updateStorageSection(s.id, { state: e.target.value as BottleState })} className={`${inputClass} mt-1 block w-full`}>
              <option value="full">Pleines</option><option value="empty">Vides</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-500">Casiers empilés
            <select value={s.stackHeight} onChange={(e) => setHeight(Number(e.target.value))} className={`${inputClass} mt-1 block w-full`}>
              {Array.from({ length: MAX_STACK }, (_, i) => i + 1).map((h) => <option key={h} value={h}>{h}</option>)}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-500">Piles en longueur
            <NumberField value={st.cols} min={1} onChange={(v) => v >= 1 && resize(Math.round(v), st.rows)} className="mt-1 block w-full" />
          </label>
          <label className="block text-xs font-medium text-slate-500">Piles en profondeur
            <NumberField value={st.rows} min={1} onChange={(v) => v >= 1 && resize(st.cols, Math.round(v))} className="mt-1 block w-full" />
          </label>
          <label className="block text-xs font-medium text-slate-500">Nom
            <input value={s.name} maxLength={6} onChange={(e) => e.target.value.trim() && updateStorageSection(s.id, { name: e.target.value.trim().toUpperCase() })} className={`${inputClass} mt-1 block w-full uppercase`} />
          </label>
          <p className="col-span-2 text-xs text-slate-500">{(s.w).toLocaleString('fr-FR')} m × {(s.h).toLocaleString('fr-FR')} m{filled ? ' · videz les casiers pour changer de produit.' : ''}</p>
        </div>
      )}

      <div className="space-y-2 border-t border-slate-100 pt-3">
        <p className="text-xs font-semibold text-slate-600">Casiers</p>
        <div className="flex flex-wrap items-center gap-2">
          <NumberField value={count} min={1} max={Math.max(1, free)} onChange={(v) => setCount(Math.max(1, Math.round(v)))} aria-label="Nombre de casiers à ajouter" className="w-16 text-center" />
          <button type="button" className={buttonPrimary} disabled={free <= 0} onClick={() => add(count)}>Ajouter</button>
          <button type="button" className={buttonSecondary} disabled={free <= 0} onClick={() => add(free)}>Toutes les places ({free})</button>
          <button type="button" className={buttonSecondary} disabled={!st.cases.length} onClick={() => printCaseLabels(st.cases, data.sections, [wh], brands, `etiquettes-zone-${s.name}.pdf`)}><Printer className="h-4 w-4" /> Étiquettes</button>
        </div>
        {stack !== undefined && <p className="text-xs text-slate-500">Pile {stack + 1} · <button type="button" className="font-medium text-blue-600" onClick={onShowAll}>voir toute la zone</button></p>}
        {shown.length === 0 ? <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">{stack === undefined ? 'Aucun casier : ajoutez-en puis imprimez leurs étiquettes.' : 'Place libre.'}</p> : (
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg ring-1 ring-slate-200">
            {shown.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-3 py-2">
                <button type="button" onClick={() => onOpenCase(c.id)} className="min-w-0 flex-1 text-left">
                  <span className="block font-mono text-sm font-semibold text-slate-900">{c.barcode}</span>
                  <span className="block text-xs text-slate-500">pile {c.stack + 1} · niveau {c.level + 1}</span>
                </button>
                <span className="w-24">
                  <span className="block text-right text-sm tabular-nums text-slate-900">{c.quantity}<span className="text-slate-400"> / {CASE_CAPACITY}</span></span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full" style={{ width: `${(c.quantity / CASE_CAPACITY) * 100}%`, backgroundColor: fillColor(s.state, 0.85) }} /></span>
                </span>
                {editing && (
                  <button type="button" aria-label={`Supprimer le casier ${c.barcode}`} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    onClick={() => { if (window.confirm(c.quantity ? `Supprimer le casier ${c.barcode} ? Ses ${c.quantity} bouteilles restent dans le stock global, hors casiers.` : `Supprimer le casier ${c.barcode} ?`)) deleteStockCase(c.id); }}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing && (
        <button type="button" className="text-sm font-medium text-red-600 hover:text-red-700"
          onClick={() => { if (window.confirm(`Supprimer la zone ${s.name} et ses ${st.cases.length} casier(s) ? Les bouteilles restent dans le stock global, hors casiers.`)) { deleteStorageSection(s.id); onClose(); } }}>
          Supprimer la zone
        </button>
      )}
    </div>
  );
}
