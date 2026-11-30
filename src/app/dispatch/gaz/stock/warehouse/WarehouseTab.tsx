import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Plus, Printer, Settings2, PenLine, Check } from 'lucide-react';
import { toast } from 'sonner';
import { nanoid } from 'nanoid';
import { useDispatchGazStore } from '../../../../../stores/useDispatchGazStore';
import { getCompany, companyOf } from '../../../../../lib/dispatchCompanies';
import {
  CASE_CAPACITY, DEFAULT_CASE_LENGTH, DEFAULT_CASE_WIDTH, MAX_STACK, STATE_LABEL, fillColor, polygonArea, sectionCompany, sectionGrid, type BottleState, type Rect, type Warehouse,
} from '../../../../../lib/warehouse';
import { Card, EmptyState, Modal, NumberField, Segmented, Stat, buttonPrimary, buttonSecondary, inputClass, nf } from '../../../../../components/dispatch/DispatchUI';
import { type CompanyFilter, matchesCompany } from '../stockUtils';
import { pctText, useWarehouse } from './stats';
import FloorPlan from './FloorPlan';
import SectionPanel from './SectionPanel';
import NewZoneForm from './ZoneForm';
import { printCaseLabels } from './barcode';

const WarehouseMap = lazy(() => import('./WarehouseMap'));
const Warehouse3D = lazy(() => import('./Warehouse3D'));

type View = 'overview' | 'map' | 'plan' | '3d';
const loading = <p className="rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">Chargement…</p>;

function CompanyDot({ id }: { id?: string }) {
  const c = getCompany(id);
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />{c.short}</span>;
}

function FillBar({ fill, state }: { fill: number; state: BottleState }) {
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, fill * 100)}%`, backgroundColor: fillColor(state, 0.85) }} /></span>
      <span className="w-11 whitespace-nowrap text-right tabular-nums text-slate-700">{pctText(fill)}</span>
    </span>
  );
}

function Overview({ warehouseId, onOpenZone }: { warehouseId: string; onOpenZone: (sectionId: string) => void }) {
  const data = useWarehouse(warehouseId);
  const brands = useDispatchGazStore((s) => s.brands);
  if (!data) return null;
  const brandName = (id: string) => brands.find((b) => b.id === id)?.name || id;
  const outside = data.reconciliation.reduce((s, r) => s + r.outside, 0);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Bouteilles en casiers" value={nf(data.totals.bottles)} sub={`${data.sections.length} zone(s)`} />
        <Stat label="Capacité" value={nf(data.totals.capacity)} sub={`${nf(data.totals.slots)} places de casier`} />
        <Stat label="Remplissage" value={pctText(data.fill)} sub="bouteilles / capacité" />
        <Stat label="Casiers" value={nf(data.totals.cases)} sub={`sur ${nf(data.totals.slots)} places`} />
        <Stat label="Hors casiers" value={nf(outside)} sub={outside ? 'au dépôt, à ranger' : 'tout est rangé'} tone={outside ? 'warning' : 'good'} />
      </div>

      <Card title="Zones de stockage" subtitle="Quantité et taux de remplissage de chaque zone. Cliquez sur une zone pour l'ouvrir sur le plan.">
        {data.stats.length === 0 ? <EmptyState>Aucune zone. Ouvrez « Plan 2D », cliquez sur « Modifier le plan » et glissez un produit sur le plan.</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-slate-50/60 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Zone</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Société</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Produit</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Bouteilles</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Casiers</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Capacité</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Remplissage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.stats.map((st) => (
                  <tr key={st.section.id} onClick={() => onOpenZone(st.section.id)} className="cursor-pointer hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{st.section.name}</td>
                    <td className="px-3 py-2.5 text-slate-700"><CompanyDot id={sectionCompany(st.section, data.warehouse)} /></td>
                    <td className="px-3 py-2.5 text-slate-700">{brandName(st.section.brandId)} {st.section.category} <span className="text-slate-400">· {STATE_LABEL[st.section.state]}</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{nf(st.bottles)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{st.cases.length} / {st.slots}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{nf(st.capacity)}</td>
                    <td className="px-4 py-2.5"><FillBar fill={st.fill} state={st.section.state} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50/60 font-semibold text-slate-900">
                <tr>
                  <td className="px-4 py-2.5" colSpan={3}>Total</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{nf(data.totals.bottles)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{data.totals.cases} / {data.totals.slots}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{nf(data.totals.capacity)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{pctText(data.fill)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      <Card title="Concordance avec le stock global"
        subtitle="Stock global = bouteilles en casiers + hors casiers. Quand le stock baisse (chargement, avaries, inventaire), les casiers sont mis à jour automatiquement.">
        {data.reconciliation.length === 0 ? <EmptyState>Aucune zone pour le moment : la concordance s'affiche pour chaque société qui a une zone ici.</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-slate-50/60 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Société</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Produit</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Stock global</th>
                  <th className="px-3 py-2.5 text-right font-semibold">En casiers</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Hors casiers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.reconciliation.map((r) => (
                  <tr key={`${r.company}|${r.brandId}|${r.category}|${r.state}`}>
                    <td className="px-4 py-2.5 text-slate-700"><CompanyDot id={r.company} /></td>
                    <td className="px-3 py-2.5 text-slate-900">{r.brandName} {r.category} <span className="text-slate-400">· {STATE_LABEL[r.state]}</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{nf(r.global)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{nf(r.inCases)}</td>
                    <td className={`px-4 py-2.5 text-right tabular-nums ${r.outside ? 'font-semibold text-amber-700' : 'text-slate-300'}`}>{nf(r.outside)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function CreateWarehouseModal({ company, onClose, onCreated }: { company: CompanyFilter; onClose: () => void; onCreated: (w: Warehouse, view: View) => void }) {
  const { addWarehouse, warehouses } = useDispatchGazStore();
  const [name, setName] = useState('');
  const [method, setMethod] = useState<'map' | 'dims'>('map');
  const [length, setLength] = useState(40);
  const [width, setWidth] = useState(25);
  const create = () => {
    const w: Warehouse = {
      id: nanoid(), name: name.trim() || `Entrepôt ${warehouses.length + 1}`,
      rotation: 0, outline: method === 'dims' ? [{ x: 0, y: 0 }, { x: length, y: 0 }, { x: length, y: width }, { x: 0, y: width }] : [],
      caseLength: DEFAULT_CASE_LENGTH, caseWidth: DEFAULT_CASE_WIDTH, createdAt: new Date().toISOString(),
    };
    addWarehouse(w);
    onCreated(w, method === 'map' ? 'map' : 'plan');
  };
  return (
    <Modal title="Nouvel entrepôt" onClose={onClose}
      footer={<><button type="button" className={buttonSecondary} onClick={onClose}>Annuler</button><button type="button" className={buttonPrimary} onClick={create} disabled={method === 'dims' && (length < 2 || width < 2)}>Créer</button></>}>
      <div className="space-y-4 p-5">
        <label className="block text-xs font-medium text-slate-500">Nom
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Entrepôt ${warehouses.length + 1}`} className={`${inputClass} mt-1 block w-full`} />
        </label>
        <p className="text-sm text-slate-600">Un entrepôt peut être partagé : chaque zone que vous dessinez à l'intérieur indique sa société (Afro Négoce, Chakirine Gaz ou Bensaid Mek Énergie) et son état (pleines, vides ou avariées).</p>
        <div>
          <p className="mb-1 text-xs font-medium text-slate-500">Surface</p>
          <Segmented<'map' | 'dims'> label="Méthode" value={method} onChange={setMethod} options={[{ id: 'map', label: 'Tracer sur la carte' }, { id: 'dims', label: 'Saisir les dimensions' }]} />
        </div>
        {method === 'dims' ? (
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-slate-500">Longueur (m)<NumberField value={length} min={2} onChange={setLength} className="mt-1 block w-full" /></label>
            <label className="block text-xs font-medium text-slate-500">Largeur (m)<NumberField value={width} min={2} onChange={setWidth} className="mt-1 block w-full" /></label>
            <p className="col-span-2 text-xs text-slate-500">{nf(length * width)} m². Vous pourrez placer l'entrepôt sur la carte plus tard.</p>
          </div>
        ) : <p className="text-sm text-slate-600">Sur la carte satellite, vous placerez le repère, cliquerez sur chaque coin du bâtiment, puis dessinerez les zones à l'intérieur.</p>}
      </div>
    </Modal>
  );
}

function SettingsModal({ warehouseId, onClose, onDeleted }: { warehouseId: string; onClose: () => void; onDeleted: () => void }) {
  const data = useWarehouse(warehouseId);
  const { updateWarehouse, deleteWarehouse } = useDispatchGazStore();
  const [name, setName] = useState(data?.warehouse.name || '');
  const [caseLength, setCaseLength] = useState(data?.warehouse.caseLength || DEFAULT_CASE_LENGTH);
  const [caseWidth, setCaseWidth] = useState(data?.warehouse.caseWidth || DEFAULT_CASE_WIDTH);
  if (!data) return null;
  const save = () => {
    const tooSmall = data.stats.find((st) => sectionGrid(st.section, { caseLength, caseWidth }).slots < st.cases.length);
    if (tooSmall) { toast.error(`Avec ces dimensions, la zone ${tooSmall.section.name} n'aurait plus assez de places pour ses ${tooSmall.cases.length} casiers.`); return; }
    updateWarehouse(warehouseId, { name: name.trim() || data.warehouse.name, caseLength, caseWidth });
    toast.success('Paramètres enregistrés.');
    onClose();
  };
  return (
    <Modal title="Paramètres de l'entrepôt" subtitle={data.companies.length ? data.companies.map((c) => getCompany(c).name).join(', ') : 'Aucune zone'} onClose={onClose}
      footer={<><button type="button" className="mr-auto text-sm font-medium text-red-600 hover:text-red-700" onClick={() => {
        if (window.confirm(`Supprimer ${data.warehouse.name}, ses ${data.sections.length} zone(s) et ${data.totals.cases} casier(s) ? Les bouteilles restent dans le stock global, hors casiers.`)) { deleteWarehouse(warehouseId); onDeleted(); }
      }}>Supprimer l'entrepôt</button><button type="button" className={buttonSecondary} onClick={onClose}>Annuler</button><button type="button" className={buttonPrimary} onClick={save}>Enregistrer</button></>}>
      <div className="space-y-4 p-5">
        <label className="block text-xs font-medium text-slate-500">Nom<input value={name} onChange={(e) => setName(e.target.value)} className={`${inputClass} mt-1 block w-full`} /></label>
        <div>
          <p className="text-xs font-medium text-slate-500">Encombrement au sol d'un casier ({CASE_CAPACITY} bouteilles, empilable sur {MAX_STACK} niveaux)</p>
          <div className="mt-1 grid grid-cols-2 gap-3">
            <label className="block text-xs text-slate-500">Longueur (m)<NumberField value={caseLength} min={0.5} step={0.1} onChange={(v) => setCaseLength(Math.max(0.5, v))} className="mt-1 block w-full" /></label>
            <label className="block text-xs text-slate-500">Largeur (m)<NumberField value={caseWidth} min={0.5} step={0.1} onChange={(v) => setCaseWidth(Math.max(0.5, v))} className="mt-1 block w-full" /></label>
          </div>
        </div>
        {data.warehouse.outline.length >= 3 && <p className="text-sm text-slate-600">Surface : {nf(polygonArea(data.warehouse.outline))} m²{data.warehouse.location ? '' : ' (non placé sur la carte)'}</p>}
      </div>
    </Modal>
  );
}

export default function WarehouseTab({ company, onOpenCase }: { company: CompanyFilter; onOpenCase: (caseId: string) => void }) {
  const store = useDispatchGazStore();
  // A warehouse shows for a company when it has a zone of that company (or was created for it before zones had a company).
  const list = (store.warehouses || []).filter((w) => {
    if (company === 'all') return true;
    const zones = (store.storageSections || []).filter((s) => s.warehouseId === w.id);
    return zones.length ? zones.some((s) => sectionCompany(s, w) === company) : !w.company || companyOf(w.company) === company;
  });
  const [selectedId, setSelectedId] = useState<string | undefined>(list[0]?.id);
  const [view, setView] = useState<View>(() => (list[0] && list[0].outline.length < 3 ? 'map' : 'overview'));
  const [editing, setEditing] = useState(false);
  const [sel, setSel] = useState<{ sectionId?: string; stack?: number }>({});
  const [pending, setPending] = useState<Rect | null>(null);
  const [dialog, setDialog] = useState<null | 'create' | 'settings'>(null);
  const current = list.find((w) => w.id === selectedId) ? selectedId : list[0]?.id;
  const data = useWarehouse(current);

  useEffect(() => { setSel({}); setPending(null); }, [current]);

  const steps = (
    <ol className="mx-auto max-w-xl space-y-2 px-5 py-6 text-left text-sm text-slate-600">
      <li><strong className="text-slate-900">1. Placer l'entrepôt</strong> sur la carte satellite et tracer ses limites en cliquant sur chaque coin du bâtiment (ou saisir ses dimensions).</li>
      <li><strong className="text-slate-900">2. Dessiner les zones à l'intérieur</strong> : pour chaque zone, choisir la société (Afro Négoce, Chakirine Gaz, Bensaid Mek Énergie), l'état (pleines, vides, avariées) et le produit.</li>
      <li><strong className="text-slate-900">3. Ajouter les casiers</strong> ({CASE_CAPACITY} bouteilles, jusqu'à {MAX_STACK} empilés), imprimer leurs codes-barres et les scanner pour ajouter ou retirer des bouteilles.</li>
    </ol>
  );

  const side = data && (
    pending ? (
      <NewZoneForm warehouseId={data.warehouse.id} rect={pending} onCancel={() => setPending(null)} onCreated={(id) => { setPending(null); setSel({ sectionId: id }); }} />
    ) : sel.sectionId && data.sections.some((s) => s.id === sel.sectionId) ? (
      <SectionPanel warehouseId={data.warehouse.id} sectionId={sel.sectionId} stack={sel.stack} editing={editing}
        onClose={() => setSel({})} onShowAll={() => setSel({ sectionId: sel.sectionId })} onOpenCase={onOpenCase} />
    ) : (
      <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm text-slate-600 ring-1 ring-slate-200">
        {data.warehouse.outline.length < 3
          ? <p>Commencez par placer l'entrepôt sur la carte et tracer ses limites.</p>
          : data.sections.length === 0
            ? <p>Dessinez la première zone : {view === 'map' ? <>bouton <strong>Dessiner une zone</strong>, puis cliquez sur deux coins opposés.</> : <>cliquez sur <strong>Modifier</strong>, puis faites glisser dans l'entrepôt.</>}</p>
            : <p>Sélectionnez une zone pour voir ses casiers, en ajouter et imprimer leurs étiquettes.</p>}
        {data.companies.length > 0 && <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">{data.companies.map((c) => <CompanyDot key={c} id={c} />)}</p>}
      </div>
    )
  );

  return (
    <div className="space-y-5">
      {list.length === 0 ? (
        <Card>
          <div className="px-5 pt-6 text-center">
            <p className="text-base font-semibold text-slate-900">Aucun entrepôt{company !== 'all' ? ` avec une zone ${getCompany(company).name}` : ''}</p>
            <p className="mt-1 text-sm text-slate-500">Cartographiez vos entrepôts pour savoir où se trouve chaque bouteille.</p>
          </div>
          {steps}
          <div className="pb-6 text-center"><button type="button" className={buttonPrimary} onClick={() => setDialog('create')}><Plus className="h-4 w-4" /> Créer un entrepôt</button></div>
        </Card>
      ) : data && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {list.length > 1 && (
              <Segmented<string> label="Entrepôt" value={current!} onChange={(id) => { setSelectedId(id); setEditing(false); }} options={list.map((w) => ({ id: w.id, label: w.name }))} />
            )}
            <button type="button" className={buttonSecondary} onClick={() => setDialog('create')}><Plus className="h-4 w-4" /> Nouvel entrepôt</button>
          </div>

          <Card
            title={<span className="flex flex-wrap items-center gap-2">{data.warehouse.name}{data.companies.map((c) => <span key={c} className={`rounded-md px-2 py-0.5 text-xs font-semibold ${getCompany(c).badge}`}>{getCompany(c).short}</span>)}</span>}
            subtitle={`${data.warehouse.outline.length >= 3 ? `${nf(polygonArea(data.warehouse.outline))} m² · ` : ''}${data.sections.length} zone(s) · ${nf(data.totals.bottles)} bouteilles en casiers sur ${nf(data.totals.capacity)} (${pctText(data.fill)})`}
            actions={<div className="flex flex-wrap gap-2">
              <button type="button" className={buttonSecondary} disabled={!data.totals.cases} onClick={() => printCaseLabels(store.stockCases.filter((c) => data.sections.some((s) => s.id === c.sectionId)), data.sections, [data.warehouse], store.brands, `etiquettes-${data.warehouse.name}.pdf`)}><Printer className="h-4 w-4" /> Étiquettes</button>
              <button type="button" className={buttonSecondary} onClick={() => setDialog('settings')}><Settings2 className="h-4 w-4" /> Paramètres</button>
            </div>}
            bodyClass="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Segmented<View> label="Vue" value={view} onChange={(v) => { setView(v); if (v === 'overview' || v === '3d') { setEditing(false); setPending(null); } }}
                options={[{ id: 'overview', label: "Vue d'ensemble" }, { id: 'map', label: 'Carte' }, { id: 'plan', label: 'Plan 2D' }, { id: '3d', label: 'Vue 3D' }]} />
              {(view === 'plan' || view === 'map') && data.warehouse.outline.length >= 3 && (
                <button type="button" className={editing ? buttonPrimary : buttonSecondary} onClick={() => { setEditing((e) => !e); setPending(null); }}>
                  {editing ? <><Check className="h-4 w-4" /> Terminer</> : <><PenLine className="h-4 w-4" /> Modifier les zones</>}
                </button>
              )}
            </div>

            {view === 'overview' && <Overview warehouseId={data.warehouse.id} onOpenZone={(id) => { setSel({ sectionId: id }); setView('plan'); }} />}
            {(view === 'plan' || view === 'map') && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
                {view === 'plan'
                  ? <FloorPlan warehouseId={data.warehouse.id} editing={editing} selectedId={sel.sectionId} selectedStack={sel.stack} pendingRect={pending || undefined}
                      onSelect={(sectionId, stack) => { setSel({ sectionId, stack }); if (sectionId) setPending(null); }} onOpenCase={onOpenCase} onDraw={(r) => { setSel({}); setPending(r); }} />
                  : <Suspense fallback={loading}>
                      <WarehouseMap warehouseId={data.warehouse.id} editing={editing} selectedId={sel.sectionId} pendingRect={pending || undefined}
                        onSelect={(sectionId) => { setSel({ sectionId }); if (sectionId) setPending(null); }} onDraw={(r) => { setSel({}); setPending(r); }}
                        onEdit={() => setEditing(true)} onShow2D={() => setView('plan')} />
                    </Suspense>}
                {side}
              </div>
            )}
            {view === '3d' && <Suspense fallback={loading}><Warehouse3D warehouseId={data.warehouse.id} onPickCase={onOpenCase} /></Suspense>}
          </Card>
        </>
      )}

      {dialog === 'create' && <CreateWarehouseModal company={company} onClose={() => setDialog(null)} onCreated={(w, v) => { setDialog(null); setSelectedId(w.id); setView(v); setEditing(v === 'plan'); toast.success(`${w.name} créé.`); }} />}
      {dialog === 'settings' && current && <SettingsModal warehouseId={current} onClose={() => setDialog(null)} onDeleted={() => { setDialog(null); setSelectedId(undefined); setView('overview'); }} />}
    </div>
  );
}
