import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePneuStore, PneuPosition, PneuStatus, Pneu } from '../../../stores/usePneuStore';
import { useVehiculeStore } from '../../../stores/useVehiculeStore';
import { useAuthStore } from '../../../stores/useAuthStore';
import { usePrestataireStore } from '../../../stores/usePrestataireStore';
import { ArrowLeft, Calendar, ChevronRight, CircleDot, FileText, Pencil, Plus, Search, Trash2, Truck, X } from 'lucide-react';
import { formatDate, formatKm, formatMAD } from '../../../lib/formatters';
import { motion, AnimatePresence } from 'motion/react';
import { DatePicker } from '../../../components/ui/DatePicker';
import { DocumentsField } from '../../../components/fleet/DocumentsField';
import { DocumentsModal } from '../../../components/fleet/DocumentsModal';
import { DocBadges } from '../../../components/fleet/DocBadges';
import { cleanFleetDocs, type FleetDocRef } from '../../../lib/fleetDocuments';
import { TruckTiresGraphic } from './TruckTiresGraphic';
import { POSITIONS, POSITION_LABEL, POSITION_SHORT, dayOf, groupMontages, tyreCost, type Montage } from './montages';
import { downloadMontageBc, montageBcNumber } from './pneuBonDeCommande';
import { toast } from 'sonner';

const STATUS: Record<PneuStatus, { label: string; cls: string }> = {
  neuf: { label: 'Neuf', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  bon: { label: 'Bon état', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
  moyen: { label: 'Moyen', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  use: { label: 'Usé', cls: 'bg-orange-100 text-orange-800 border-orange-200' },
  a_remplacer: { label: 'À remplacer', cls: 'bg-red-100 text-red-800 border-red-200' },
};

const input = 'w-full h-11 px-4 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all';
const newMontageId = () => `mt-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const longDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export default function PneusPage() {
  const { pneus, addPneu, deletePneu, updatePneu } = usePneuStore();
  const vehicules = useVehiculeStore((s) => s.vehicules);
  const prestataires = usePrestataireStore((s) => s.prestataires);
  const user = useAuthStore((s) => s.user);
  const canManage = user?.role === 'super_admin' || user?.role === 'admin' || user?.role === 'chef_de_parc';

  const [params, setParams] = useSearchParams();
  const selectedId = params.get('vehicule') || '';
  const selectVehicle = (id: string) => setParams((p) => { const n = new URLSearchParams(p); if (id) n.set('vehicule', id); else n.delete('vehicule'); return n; });

  const [search, setSearch] = useState('');
  const [day, setDay] = useState('');
  const [selectedMontage, setSelectedMontage] = useState<string | null>(null);
  const [selectedPos, setSelectedPos] = useState<PneuPosition | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [docsFor, setDocsFor] = useState<string | null>(null);
  const [priceEdit, setPriceEdit] = useState<{ key: string; value: string } | null>(null);

  useEffect(() => { setDay(''); setSelectedMontage(null); setSelectedPos(null); }, [selectedId]);

  const supplierName = (id?: string) => (id ? prestataires.find((p) => p.id === id)?.nom || '' : '');
  const montages = useMemo(() => groupMontages(pneus), [pneus]);

  const summaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicules
      .map((v) => {
        const ms = montages.filter((m) => m.vehiculeId === v.id);
        return {
          v,
          count: ms.length,
          tyres: ms.reduce((s, m) => s + m.tyres.length, 0),
          total: ms.reduce((s, m) => s + m.total, 0),
          last: ms[0]?.date,
          haystack: `${v.immatriculation} ${v.marque} ${v.modele} ${ms.flatMap((m) => m.tyres.map((t) => `${t.marque} ${t.modele} ${t.dimensions} ${t.numeroCommande || ''} ${(t.documents || []).map((d) => d.numero).join(' ')}`)).join(' ')}`.toLowerCase(),
        };
      })
      .filter((s) => !q || s.haystack.includes(q))
      .sort((a, b) => (b.last || '').localeCompare(a.last || '') || a.v.immatriculation.localeCompare(b.v.immatriculation));
  }, [vehicules, montages, search]);

  const totals = useMemo(() => ({
    montages: montages.length,
    tyres: pneus.length,
    cost: montages.reduce((s, m) => s + m.total, 0),
    vehicles: new Set(montages.map((m) => m.vehiculeId)).size,
  }), [montages, pneus.length]);

  const vehicule = vehicules.find((v) => v.id === selectedId);
  const vehiclePneus = useMemo(() => pneus.filter((p) => p.vehiculeId === selectedId), [pneus, selectedId]);
  const vehicleMontages = useMemo(() => montages.filter((m) => m.vehiculeId === selectedId), [montages, selectedId]);
  const days = useMemo(() => [...new Set(vehicleMontages.map((m) => m.day))], [vehicleMontages]);
  const shown = day ? vehicleMontages.filter((m) => m.day === day) : vehicleMontages;
  const shownByDay = useMemo(() => {
    const map = new Map<string, Montage[]>();
    shown.forEach((m) => map.set(m.day, [...(map.get(m.day) || []), m]));
    return [...map.entries()];
  }, [shown]);

  const focus = selectedMontage ? vehicleMontages.find((m) => m.key === selectedMontage) : undefined;
  const highlight: PneuPosition[] = focus ? focus.positions
    : day ? POSITIONS.filter((p) => shown.some((m) => m.positions.includes(p)))
    : vehicleMontages[0]?.positions || [];
  const highlightLabel = focus ? formatDate(focus.date) : day ? longDay(day) : vehicleMontages[0] ? `dernier montage, ${formatDate(vehicleMontages[0].date)}` : undefined;

  const deleteMontage = (m: Montage) => {
    if (!window.confirm(`Supprimer ce montage (${m.tyres.length} pneu${m.tyres.length > 1 ? 's' : ''}, ${formatMAD(m.total)}) ?`)) return;
    m.tyres.forEach((t) => deletePneu(t.id));
    if (selectedMontage === m.key) setSelectedMontage(null);
  };
  const deleteTyre = (t: Pneu) => {
    if (window.confirm(`Supprimer le pneu ${POSITION_LABEL[t.position]} (${t.marque} ${t.modele}) ?`)) deletePneu(t.id);
  };
  const savePrice = (m: Montage, value: string) => {
    const total = parseFloat(value.replace(',', '.'));
    if (!Number.isFinite(total) || total < 0) { toast.error('Montant invalide'); return; }
    const each = Math.round((total / m.tyres.length) * 100) / 100;
    m.tyres.forEach((t, i) => updatePneu(t.id, { cout: i === m.tyres.length - 1 ? Math.round((total - each * (m.tyres.length - 1)) * 100) / 100 : each }));
    setPriceEdit(null);
    toast.success(`Prix du montage : ${formatMAD(total)}`);
  };

  const docsMontage = docsFor ? montages.find((m) => m.key === docsFor) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Gestion des pneus</h1>
          <p className="mt-1 text-sm text-text-secondary">Montages par véhicule, schéma des roues changées et historique.</p>
        </div>
        {canManage && (
          <button onClick={() => setIsModalOpen(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 font-medium text-white shadow-sm hover:bg-primary-hover">
            <Plus className="h-4 w-4" /> Nouveau montage
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Montages', String(totals.montages)],
          ['Pneus montés', String(totals.tyres)],
          ['Véhicules concernés', String(totals.vehicles)],
          ['Coût total', formatMAD(totals.cost)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border bg-surface p-4 shadow-sm">
            <div className="text-xs font-medium text-text-muted">{label}</div>
            <div className="mt-1 text-xl font-bold text-text-primary">{value}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Vehicles */}
        <aside className={`${selectedId ? 'hidden lg:block' : ''} space-y-3`}>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Véhicule, marque, dimensions, n° doc…" aria-label="Rechercher un véhicule"
              className="h-11 w-full rounded-lg border border-border bg-surface pl-10 pr-4 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
          </div>
          <ul className="space-y-2 lg:max-h-[calc(100vh-260px)] lg:overflow-y-auto lg:pr-1" aria-label="Véhicules">
            {summaries.map(({ v, count, tyres, total, last }) => {
              const active = v.id === selectedId;
              return (
                <li key={v.id}>
                  <button type="button" onClick={() => selectVehicle(v.id)} aria-current={active ? 'true' : undefined}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${active ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'border-border bg-surface hover:border-primary/40'}`}>
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${count ? 'bg-primary/10 text-primary' : 'bg-surface-2 text-text-muted'}`}><Truck className="h-5 w-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-text-primary">{v.immatriculation}</span>
                      <span className="block truncate text-xs text-text-muted">{v.marque} {v.modele}</span>
                      <span className="mt-0.5 block text-xs text-text-secondary">
                        {count ? `${count} montage${count > 1 ? 's' : ''} · ${tyres} pneu${tyres > 1 ? 's' : ''} · dernier ${formatDate(last!)}` : 'Aucun montage'}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      {count > 0 && <span className="text-xs font-bold text-text-primary">{formatMAD(total)}</span>}
                      <ChevronRight className="h-4 w-4 text-text-muted" />
                    </span>
                  </button>
                </li>
              );
            })}
            {summaries.length === 0 && <li className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-text-muted">Aucun véhicule trouvé.</li>}
          </ul>
        </aside>

        {/* Selected vehicle */}
        <section className={`${selectedId ? '' : 'hidden lg:block'} min-w-0 space-y-5`}>
          {!vehicule ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-surface p-8 text-center text-text-muted">
              <Truck className="h-10 w-10" />
              <p>Sélectionnez un véhicule pour voir ses montages de pneus, le schéma des roues changées et le détail de chaque montage.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm">
                <button type="button" onClick={() => selectVehicle('')} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium text-text-secondary hover:bg-surface-2 lg:hidden">
                  <ArrowLeft className="h-4 w-4" /> Véhicules
                </button>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-bold text-text-primary">{vehicule.immatriculation}</h2>
                  <p className="truncate text-sm text-text-muted">{vehicule.marque} {vehicule.modele} · {formatKm(vehicule.kilometrageActuel || 0)}</p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-text-muted">{vehicleMontages.length} montage(s)</div>
                  <div className="font-bold text-primary">{formatMAD(vehicleMontages.reduce((s, m) => s + m.total, 0))}</div>
                </div>
                {canManage && (
                  <button onClick={() => setIsModalOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium text-text-primary hover:border-primary/50 hover:text-primary">
                    <Plus className="h-4 w-4" /> Montage
                  </button>
                )}
              </div>

              <TruckTiresGraphic pneus={vehiclePneus} highlight={highlight} highlightLabel={highlightLabel} selectedPos={selectedPos} onSelectPos={setSelectedPos} supplierName={supplierName} />

              <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Calendar className="h-4 w-4 text-text-muted" />
                  <label htmlFor="pneus-day" className="text-sm font-medium text-text-primary">Filtrer par jour</label>
                  <input id="pneus-day" type="date" value={day} onChange={(e) => { setDay(e.target.value); setSelectedMontage(null); }}
                    className="h-9 rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-primary" />
                  {day && (
                    <button type="button" onClick={() => setDay('')} className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm text-text-secondary hover:bg-surface-2">
                      <X className="h-3.5 w-3.5" /> Tous les jours
                    </button>
                  )}
                </div>
                {days.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Jours avec montage">
                    {days.slice(0, 12).map((d) => (
                      <button key={d} type="button" onClick={() => { setDay(day === d ? '' : d); setSelectedMontage(null); }} aria-pressed={day === d}
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${day === d ? 'border-primary bg-primary text-white' : 'border-border bg-surface-2 text-text-secondary hover:border-primary/50'}`}>
                        {new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {shown.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-surface p-8 text-center text-sm text-text-muted">
                  {day ? `Aucun montage le ${longDay(day)}.` : 'Aucun montage de pneu pour ce véhicule.'}
                </div>
              ) : shownByDay.map(([d, list]) => (
                <div key={d} className="space-y-3">
                  <h3 className="text-sm font-semibold capitalize text-text-secondary">{longDay(d)}</h3>
                  {list.map((m) => {
                    const active = selectedMontage === m.key;
                    const docs = m.tyres[0].documents;
                    const suppliers = [...new Set(m.tyres.map((t) => supplierName(t.fournisseurId)).filter(Boolean))];
                    const missingPrice = m.tyres.some((t) => !Number.isFinite(t.cout));
                    return (
                      <article key={m.key} data-montage={m.key}
                        className={`rounded-xl border bg-surface shadow-sm transition-colors ${active ? 'border-primary ring-1 ring-primary/30' : 'border-border'}`}>
                        <button type="button" onClick={() => setSelectedMontage(active ? null : m.key)} aria-pressed={active}
                          className="flex w-full flex-wrap items-start gap-3 p-4 text-left">
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-text-primary">{m.tyres.length} pneu{m.tyres.length > 1 ? 's' : ''} changé{m.tyres.length > 1 ? 's' : ''}</span>
                              <span className="text-xs text-text-muted">à {formatKm(m.kilometrage || 0)}</span>
                            </span>
                            <span className="mt-1.5 flex flex-wrap gap-1">
                              {m.positions.map((p) => <span key={p} className="rounded-md border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-[11px] font-medium text-text-primary">{POSITION_SHORT[p]}</span>)}
                            </span>
                            {suppliers.length > 0 && <span className="mt-1.5 block text-xs text-text-secondary">Fournisseur : {suppliers.join(', ')}</span>}
                          </span>
                          <span className="text-right">
                            <span className="block text-lg font-bold text-primary">{formatMAD(m.total)}</span>
                            <span className="block text-xs text-text-muted">{active ? 'Affiché sur le schéma' : 'Voir sur le schéma'}</span>
                          </span>
                        </button>

                        <div className="border-t border-border px-4 pb-4 pt-3">
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[520px] text-sm">
                              <thead>
                                <tr className="text-left text-xs text-text-muted">
                                  <th className="pb-2 font-medium">Position</th>
                                  <th className="pb-2 font-medium">Pneu</th>
                                  <th className="pb-2 text-right font-medium">Prix</th>
                                  <th className="pb-2 text-right font-medium">Usure</th>
                                  <th className="pb-2 text-right font-medium">Statut</th>
                                  {canManage && <th className="w-8 pb-2" />}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {m.tyres.map((t) => (
                                  <tr key={t.id}>
                                    <td className="py-2 pr-2 font-medium text-text-primary">{POSITION_LABEL[t.position]}</td>
                                    <td className="py-2 pr-2"><span className="text-text-primary">{t.marque} {t.modele}</span> <span className="text-xs text-text-muted">{t.dimensions}</span></td>
                                    <td className="py-2 pr-2 text-right font-medium text-text-primary">{Number.isFinite(t.cout) ? formatMAD(t.cout) : <span className="text-danger">Non saisi</span>}</td>
                                    <td className="py-2 pr-2 text-right text-text-secondary">{t.usureActuelle}%</td>
                                    <td className="py-2 text-right"><span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS[t.status]?.cls || ''}`}>{STATUS[t.status]?.label || t.status}</span></td>
                                    {canManage && (
                                      <td className="py-2 text-right">
                                        <button type="button" onClick={() => deleteTyre(t)} title="Supprimer ce pneu" aria-label={`Supprimer le pneu ${POSITION_LABEL[t.position]}`}
                                          className="rounded p-1 text-text-muted hover:bg-danger/10 hover:text-danger"><Trash2 className="h-3.5 w-3.5" /></button>
                                      </td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          <DocBadges docs={docs} className="mt-3" />

                          {priceEdit?.key === m.key ? (
                            <form className="mt-3 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); savePrice(m, priceEdit.value); }}>
                              <label className="text-sm text-text-secondary" htmlFor={`price-${m.key}`}>Coût total du montage (MAD)</label>
                              <input id={`price-${m.key}`} autoFocus type="number" min={0} step="0.01" value={priceEdit.value} onChange={(e) => setPriceEdit({ key: m.key, value: e.target.value })}
                                className="h-9 w-36 rounded-lg border border-border bg-surface px-3 text-right text-sm outline-none focus:border-primary" />
                              <button type="submit" className="h-9 rounded-lg bg-primary px-3 text-sm font-medium text-white hover:bg-primary-hover">Enregistrer</button>
                              <button type="button" onClick={() => setPriceEdit(null)} className="h-9 rounded-lg px-3 text-sm text-text-secondary hover:bg-surface-2">Annuler</button>
                            </form>
                          ) : (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <button type="button" onClick={() => downloadMontageBc(m, vehicule, prestataires.find((p) => p.id === m.tyres[0].fournisseurId))}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-text-primary hover:border-primary/50 hover:text-primary" title="Télécharger le bon de commande">
                                <FileText className="h-3.5 w-3.5" /> {montageBcNumber(m)}
                              </button>
                              {canManage && (
                                <>
                                  <button type="button" onClick={() => setDocsFor(m.key)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-text-primary hover:border-primary/50 hover:text-primary">
                                    <FileText className="h-3.5 w-3.5" /> {docs?.length ? 'Documents' : 'Ajouter facture / BC / devis'}
                                  </button>
                                  <button type="button" onClick={() => setPriceEdit({ key: m.key, value: m.total ? String(Math.round(m.total * 100) / 100) : '' })}
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${missingPrice ? 'border-danger/40 text-danger hover:bg-danger/5' : 'border-border text-text-primary hover:border-primary/50 hover:text-primary'}`}>
                                    <Pencil className="h-3.5 w-3.5" /> {missingPrice ? 'Saisir le prix' : 'Modifier le prix'}
                                  </button>
                                  <button type="button" onClick={() => deleteMontage(m)}
                                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-text-muted hover:bg-danger/10 hover:text-danger">
                                    <Trash2 className="h-3.5 w-3.5" /> Supprimer le montage
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ))}
            </>
          )}
        </section>
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <NewMontageModal
            initialVehiculeId={selectedId}
            onClose={() => setIsModalOpen(false)}
            onCreate={(tyres, vehiculeId, montageKey) => {
              tyres.forEach((t) => addPneu(t));
              setIsModalOpen(false);
              selectVehicle(vehiculeId);
              setDay('');
              setSelectedMontage(montageKey);
              const total = tyres.reduce((s, t) => s + tyreCost(t), 0);
              toast.success(`Montage enregistré : ${tyres.length} pneu${tyres.length > 1 ? 's' : ''}, ${formatMAD(total)}`);
            }}
          />
        )}
      </AnimatePresence>

      {docsMontage && (
        <DocumentsModal
          subtitle={`${vehicules.find((v) => v.id === docsMontage.vehiculeId)?.immatriculation || ''} — montage du ${formatDate(docsMontage.date)} · ${formatMAD(docsMontage.total)}`}
          initial={docsMontage.tyres[0].documents}
          defaultFournisseurId={docsMontage.tyres[0].fournisseurId}
          defaultDate={dayOf(docsMontage.date)}
          onClose={() => setDocsFor(null)}
          onSave={(docs) => {
            const bc = docs?.find((d) => d.type === 'bon_commande')?.numero;
            docsMontage.tyres.forEach((t) => updatePneu(t.id, { documents: docs, ...(bc ? { numeroCommande: bc } : {}) }));
            setDocsFor(null);
          }}
        />
      )}
    </div>
  );
}

function NewMontageModal({ initialVehiculeId, onClose, onCreate }: {
  initialVehiculeId: string;
  onClose: () => void;
  onCreate: (tyres: Omit<Pneu, 'id'>[], vehiculeId: string, montageKey: string) => void;
}) {
  const vehicules = useVehiculeStore((s) => s.vehicules);
  const prestataires = usePrestataireStore((s) => s.prestataires);
  const [vehiculeId, setVehiculeId] = useState(initialVehiculeId);
  const [marque, setMarque] = useState('');
  const [modele, setModele] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [positions, setPositions] = useState<PneuPosition[]>([]);
  const [dateMontage, setDateMontage] = useState(() => new Date().toISOString().slice(0, 10));
  const [km, setKm] = useState(() => String(vehicules.find((v) => v.id === initialVehiculeId)?.kilometrageActuel || ''));
  const [cout, setCout] = useState('');
  const [fournisseurId, setFournisseurId] = useState('');
  const [documents, setDocuments] = useState<FleetDocRef[]>([]);

  const total = parseFloat(cout.replace(',', '.'));
  const perTyre = positions.length && Number.isFinite(total) ? total / positions.length : 0;
  const togglePos = (pos: PneuPosition) => setPositions((prev) => (prev.includes(pos) ? prev.filter((p) => p !== pos) : POSITIONS.filter((p) => p === pos || prev.includes(p))));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!positions.length) { toast.error('Sélectionnez au moins une position.'); return; }
    if (!Number.isFinite(total) || total < 0) { toast.error('Saisissez le coût total du montage.'); return; }
    const docs = cleanFleetDocs(documents);
    const montageId = newMontageId();
    const each = Math.round((total / positions.length) * 100) / 100;
    const date = dateMontage ? new Date(`${dateMontage.slice(0, 10)}T12:00:00`).toISOString() : new Date().toISOString();
    const tyres: Omit<Pneu, 'id'>[] = positions.map((pos, i) => ({
      vehiculeId, marque: marque.trim(), modele: modele.trim(), dimensions: dimensions.trim(), position: pos,
      dateMontage: date,
      kilometrageMontage: parseInt(km, 10) || 0,
      cout: i === positions.length - 1 ? Math.round((total - each * (positions.length - 1)) * 100) / 100 : each,
      usureActuelle: 0,
      status: 'neuf',
      fournisseurId: fournisseurId || undefined,
      numeroCommande: docs?.find((d) => d.type === 'bon_commande')?.numero,
      montageId,
      documents: docs,
    }));
    onCreate(tyres, vehiculeId, montageId);
  };

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" />
      <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
        role="dialog" aria-modal="true" aria-label="Nouveau montage de pneu"
        className="fixed left-1/2 top-1/2 z-50 flex max-h-[92vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border p-5">
          <h2 className="flex items-center gap-2 text-xl font-bold text-text-primary"><CircleDot className="h-5 w-5 text-primary" /> Nouveau montage de pneu</h2>
          <button onClick={onClose} aria-label="Fermer" className="rounded-md p-2 text-text-muted hover:bg-surface-2 hover:text-text-primary"><X className="h-4 w-4" /></button>
        </div>
        <form id="add-pneu-form" onSubmit={submit} className="flex-1 space-y-5 overflow-y-auto p-5">
          <div>
            <label htmlFor="pn-veh" className="mb-1 block text-sm font-medium text-text-primary">Véhicule</label>
            <select id="pn-veh" required value={vehiculeId} onChange={(e) => { setVehiculeId(e.target.value); const v = vehicules.find((x) => x.id === e.target.value); if (v && !km) setKm(String(v.kilometrageActuel || '')); }} className={input}>
              <option value="">Sélectionner un véhicule…</option>
              {vehicules.map((v) => <option key={v.id} value={v.id}>{v.immatriculation} - {v.marque} {v.modele}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div><label htmlFor="pn-marque" className="mb-1 block text-sm font-medium text-text-primary">Marque</label><input id="pn-marque" required value={marque} onChange={(e) => setMarque(e.target.value)} placeholder="Ex: Michelin" className={input} /></div>
            <div><label htmlFor="pn-modele" className="mb-1 block text-sm font-medium text-text-primary">Modèle</label><input id="pn-modele" required value={modele} onChange={(e) => setModele(e.target.value)} placeholder="Ex: X Multi" className={input} /></div>
            <div><label htmlFor="pn-dim" className="mb-1 block text-sm font-medium text-text-primary">Dimensions</label><input id="pn-dim" required value={dimensions} onChange={(e) => setDimensions(e.target.value)} placeholder="Ex: 315/80 R22.5" className={input} /></div>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-text-primary">Positions changées</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {POSITIONS.map((pos) => (
                <label key={pos} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${positions.includes(pos) ? 'border-primary bg-primary/5 text-text-primary' : 'border-border text-text-secondary hover:border-primary/40'}`}>
                  <input type="checkbox" checked={positions.includes(pos)} onChange={() => togglePos(pos)} className="h-4 w-4 accent-[var(--color-primary)]" />
                  {POSITION_LABEL[pos]}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="mb-1 block text-sm font-medium text-text-primary">Date du montage</label><DatePicker value={dateMontage} onChange={setDateMontage} required /></div>
            <div><label htmlFor="pn-km" className="mb-1 block text-sm font-medium text-text-primary">Kilométrage au montage</label><input id="pn-km" type="number" inputMode="numeric" required min={0} value={km} onChange={(e) => setKm(e.target.value)} placeholder="Ex: 145000" className={input} /></div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pn-cout" className="mb-1 block text-sm font-medium text-text-primary">Coût total (MAD)</label>
              <input id="pn-cout" type="number" inputMode="decimal" required min={0} step="0.01" value={cout} onChange={(e) => setCout(e.target.value)} placeholder="Ex: 9600" className={input} />
              <p className="mt-1 text-xs text-text-muted">
                {positions.length > 1 && perTyre ? `Soit ${formatMAD(perTyre)} par pneu (${positions.length} pneus).` : positions.length === 1 ? 'Prix du pneu.' : 'Réparti entre les pneus sélectionnés.'}
              </p>
            </div>
            <div>
              <label htmlFor="pn-four" className="mb-1 block text-sm font-medium text-text-primary">Fournisseur / prestataire</label>
              <select id="pn-four" value={fournisseurId} onChange={(e) => setFournisseurId(e.target.value)} className={input}>
                <option value="">Non précisé</option>
                {prestataires.map((p) => <option key={p.id} value={p.id}>{p.nom} {p.type === 'pneus' ? '(Pneus)' : `(${p.type})`}</option>)}
              </select>
            </div>
          </div>

          <DocumentsField value={documents} onChange={setDocuments} defaultFournisseurId={fournisseurId} defaultDate={dateMontage} />
        </form>
        <div className="flex justify-end gap-3 border-t border-border bg-surface-2 p-4">
          <button type="button" onClick={onClose} className="rounded-lg border border-border bg-surface px-5 py-2.5 font-medium text-text-primary hover:bg-surface-2">Annuler</button>
          <button type="submit" form="add-pneu-form" className="rounded-lg bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-hover">Enregistrer le montage</button>
        </div>
      </motion.div>
    </>
  );
}
