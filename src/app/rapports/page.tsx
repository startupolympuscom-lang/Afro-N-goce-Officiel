import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, Lock, Minus } from 'lucide-react';
import { useVehiculeStore } from '../../stores/useVehiculeStore';
import { useChauffeurStore } from '../../stores/useChauffeurStore';
import { useCarburantStore } from '../../stores/useCarburantStore';
import { useMaintenanceStore } from '../../stores/useMaintenanceStore';
import { useVidangeStore } from '../../stores/useVidangeStore';
import { usePneuStore } from '../../stores/usePneuStore';
import { useChargeVariableStore } from '../../stores/useChargeVariableStore';
import { useMissionStore } from '../../stores/useMissionStore';
import { useInfractionStore } from '../../stores/useInfractionStore';
import { useLeasingStore } from '../../stores/useLeasingStore';
import {
  COST_CATEGORIES, COST_LABEL, availableFrom, buildMonthlyReport, changePct, monthLabel, reportMonths,
  type FleetData, type MonthKey, type MonthlyReport,
} from '../../lib/fleetReports';
import { buildFleetReportPdf, fleetReportCsv, fleetReportFileName } from '../../lib/fleetReportPdf';
import { formatMAD } from '../../lib/formatters';
import { FT, VehicleCell } from '../../components/fleet/FleetTable';

const SEEN_KEY = 'fleetops-rapports-vus';
const readSeen = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch { return []; } };
const int = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n || 0);
const dec1 = (n: number | null | undefined) => (n === null || n === undefined ? '—' : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(n));
const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
const longDay = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const TYPE: Record<string, string> = { preventive: 'Préventive', curative: 'Curative', inspection: 'Inspection' };
const STATUS: Record<string, string> = { terminee: 'Terminée', en_cours: 'En cours', planifiee: 'Planifiée', annulee: 'Annulée', payee: 'Payée', non_payee: 'Non payée', contestee: 'Contestée' };

export default function RapportsPage() {
  const vehicules = useVehiculeStore((s) => s.vehicules);
  const chauffeurs = useChauffeurStore((s) => s.chauffeurs);
  const tickets = useCarburantStore((s) => s.tickets);
  const supplies = useCarburantStore((s) => s.stationInterne.historique);
  const maintenances = useMaintenanceStore((s) => s.maintenances);
  const vidanges = useVidangeStore((s) => s.vidanges);
  const pneus = usePneuStore((s) => s.pneus);
  const charges = useChargeVariableStore((s) => s.charges);
  const missions = useMissionStore((s) => s.missions);
  const infractions = useInfractionStore((s) => s.infractions);
  const contrats = useLeasingStore((s) => s.contrats);

  const data: FleetData = useMemo(() => ({ vehicules, chauffeurs, tickets, supplies, maintenances, vidanges, pneus, charges, missions, infractions, contrats }),
    [vehicules, chauffeurs, tickets, supplies, maintenances, vidanges, pneus, charges, missions, infractions, contrats]);
  const { current, closed, first } = useMemo(() => reportMonths(data), [data]);

  const [params, setParams] = useSearchParams();
  const asked = params.get('mois');
  const month: MonthKey | undefined = asked && closed.includes(asked) ? asked : closed[0];
  const report = useMemo(() => (month ? buildMonthlyReport(data, month, first) : null), [data, month, first]);
  const choose = (m: MonthKey) => setParams({ mois: m });

  const [seen, setSeen] = useState<string[]>(readSeen);
  useEffect(() => {
    if (!month || seen.includes(month)) return;
    const next = [...seen, month];
    setSeen(next);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  }, [month]); // eslint-disable-line react-hooks/exhaustive-deps
  const latestIsNew = closed[0] && !readSeen().includes(closed[0]) && month !== closed[0];

  const idx = month ? closed.indexOf(month) : -1;

  const downloadPdf = () => { if (report) buildFleetReportPdf(report).save(fleetReportFileName(report)); };
  const downloadCsv = () => {
    if (!report) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([fleetReportCsv(report)], { type: 'text/csv;charset=utf-8' }));
    a.download = `Rapport FleetOps ${report.month}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Rapports mensuels</h1>
          <p className="mt-1 text-text-secondary">Générés automatiquement à partir des données saisies. Le rapport d’un mois est disponible dès que le mois est terminé.</p>
        </div>
        {report && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={downloadCsv} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text-primary hover:bg-surface-2">
              <FileSpreadsheet className="h-4 w-4" /> Exporter (CSV)
            </button>
            <button type="button" onClick={downloadPdf} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover">
              <Download className="h-4 w-4" /> Télécharger le PDF
            </button>
          </div>
        )}
      </div>

      {/* Month selector */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3 shadow-sm md:flex-row md:items-center">
        {closed.length > 0 && month ? (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => choose(closed[idx + 1])} disabled={idx >= closed.length - 1} aria-label="Mois précédent"
              className="rounded-lg p-2 text-text-secondary hover:bg-surface-2 disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button>
            <select value={month} onChange={(e) => choose(e.target.value)} aria-label="Mois du rapport"
              className="h-10 min-w-[200px] rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-text-primary outline-none focus:border-primary">
              {closed.map((m) => <option key={m} value={m}>{monthLabel(m)}{m === closed[0] && !seen.includes(m) ? ' · nouveau' : ''}</option>)}
            </select>
            <button type="button" onClick={() => choose(closed[idx - 1])} disabled={idx <= 0} aria-label="Mois suivant"
              className="rounded-lg p-2 text-text-secondary hover:bg-surface-2 disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button>
            {latestIsNew && (
              <button type="button" onClick={() => choose(closed[0])} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/15">
                Nouveau : {monthLabel(closed[0])}
              </button>
            )}
          </div>
        ) : null}
        <p className="flex items-center gap-2 text-sm text-text-secondary md:ml-auto">
          <Lock className="h-4 w-4 shrink-0 text-text-muted" />
          <span><strong className="font-semibold text-text-primary">{monthLabel(current)}</strong> en cours · rapport disponible le {longDay(availableFrom(current))}</span>
        </p>
      </div>

      {!report ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-border-strong" />
          <p className="font-semibold text-text-primary">Aucun rapport disponible pour l’instant</p>
          <p className="mx-auto mt-1 max-w-xl text-sm text-text-secondary">
            {first
              ? `Le premier rapport (${monthLabel(current)}) sera disponible le ${longDay(availableFrom(current))}.`
              : 'Saisissez vos pleins, maintenances, vidanges, pneus, charges et missions : le rapport de chaque mois est généré automatiquement le 1er du mois suivant.'}
          </p>
        </div>
      ) : (
        <Report r={report} onPickMonth={(m) => closed.includes(m) && choose(m)} />
      )}
    </div>
  );
}

function Delta({ now, before, unit = '' }: { now: number; before?: number | null; unit?: string }) {
  const p = changePct(now, before);
  if (p === null) return <span className="text-xs text-text-muted">Pas de mois précédent{unit}</span>;
  const Icon = p > 0 ? ArrowUpRight : p < 0 ? ArrowDownRight : Minus;
  return <span className="inline-flex items-center gap-0.5 text-xs font-medium text-text-secondary"><Icon className="h-3.5 w-3.5" />{p > 0 ? '+' : ''}{dec1(p)} % vs mois précédent</span>;
}

function Kpi({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
      <div className="text-xs font-medium text-text-muted">{label}</div>
      <div className="mt-1 text-xl font-bold tabular-nums text-text-primary">{value}</div>
      {sub && <div className="mt-0.5">{sub}</div>}
    </div>
  );
}

function Card({ title, note, children, className = '' }: { title: string; note?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 ${className}`} aria-label={title}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold text-text-primary">{title}</h2>
        {note && <span className="text-xs text-text-muted">{note}</span>}
      </div>
      {children}
    </section>
  );
}

type Col<T> = { label: string; cell: (row: T) => React.ReactNode; hide?: string; right?: boolean; foot?: React.ReactNode };
function ReportTable<T>({ cols, rows, rowKey, empty = 'Aucune donnée ce mois-ci.' }: { cols: Col<T>[]; rows: T[]; rowKey: (r: T, i: number) => string; empty?: string }) {
  const hasFoot = cols.some((c) => c.foot !== undefined);
  if (!rows.length) return <p className="rounded-xl border border-dashed border-border bg-surface px-4 py-6 text-center text-sm text-text-muted">{empty}</p>;
  return (
    <div className={FT.wrap}>
      <table className={FT.table}>
        <thead className={FT.head}>
          <tr>{cols.map((c) => <th key={c.label} className={`${FT.th} ${c.hide || ''} ${c.right ? 'text-right' : ''}`}>{c.label}</th>)}</tr>
        </thead>
        <tbody className={FT.body}>
          {rows.map((r, i) => (
            <tr key={rowKey(r, i)} className={FT.row}>
              {cols.map((c) => <td key={c.label} className={`${FT.td} ${c.hide || ''} ${c.right ? FT.num : ''}`}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
        {hasFoot && (
          <tfoot className="border-t border-border bg-surface-2 font-bold text-text-primary">
            <tr>{cols.map((c) => <td key={c.label} className={`${FT.td} ${c.hide || ''} ${c.right ? FT.num : ''}`}>{c.foot}</td>)}</tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** Horizontal bars: one series, values labelled, share in %. */
function CostBars({ r }: { r: MonthlyReport }) {
  const rows = COST_CATEGORIES.filter((k) => r.costs[k] > 0).sort((a, b) => r.costs[b] - r.costs[a]);
  const max = rows.length ? r.costs[rows[0]] : 1;
  if (!rows.length) return <p className="text-sm text-text-muted">Aucune dépense ce mois-ci.</p>;
  return (
    <ul className="space-y-3">
      {rows.map((k) => {
        const share = r.costs.total ? (r.costs[k] / r.costs.total) * 100 : 0;
        return (
          <li key={k} title={`${COST_LABEL[k]} : ${formatMAD(r.costs[k])} (${dec1(share)} %)`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-text-primary">{COST_LABEL[k]}</span>
              <span className="whitespace-nowrap tabular-nums font-semibold text-text-primary">{formatMAD(r.costs[k])} <span className="font-normal text-text-muted">· {dec1(share)} %</span></span>
            </div>
            <div className="mt-1 h-2 w-full rounded-r bg-surface-2">
              <div className="h-full rounded-r bg-primary" style={{ width: `${Math.max(1.5, (r.costs[k] / max) * 100)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Columns: total cost per month, the report's month emphasised; a click opens that month. */
function CostTrend({ r, onPick }: { r: MonthlyReport; onPick: (m: MonthKey) => void }) {
  const max = Math.max(1, ...r.history.map((h) => h.total));
  return (
    <div>
      <div className="flex h-44 items-end gap-1.5 border-b border-border" role="list" aria-label="Coût total par mois">
        {r.history.map((h) => {
          const selected = h.month === r.month;
          return (
            <button key={h.month} type="button" role="listitem" onClick={() => onPick(h.month)} title={`${monthLabel(h.month)} : ${formatMAD(h.total)}`}
              aria-label={`${monthLabel(h.month)} : ${formatMAD(h.total)}`}
              className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
              {selected && <span className="absolute whitespace-nowrap text-[11px] font-semibold tabular-nums text-text-primary" style={{ bottom: `calc(${(h.total / max) * 100}% + 4px)` }}>{int(h.total)}</span>}
              <span className={`w-full max-w-[32px] rounded-t transition-colors ${selected ? 'bg-primary' : 'bg-primary/30 group-hover:bg-primary/50'}`} style={{ height: `${Math.max(1, (h.total / max) * 100)}%` }} />
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5">
        {r.history.map((h) => (
          <span key={h.month} className={`min-w-0 flex-1 truncate text-center text-[10px] ${h.month === r.month ? 'font-semibold text-text-primary' : 'text-text-muted'}`}>
            {monthLabel(h.month).slice(0, 3)}{r.history.length <= 6 ? ` ${h.month.slice(2, 4)}` : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

function Report({ r, onPickMonth }: { r: MonthlyReport; onPickMonth: (m: MonthKey) => void }) {
  const p = r.previous;
  const upkeep = (v: MonthlyReport['vehicles'][number]) => v.maintenance + v.vidange + v.pneus;
  const others = (v: MonthlyReport['vehicles'][number]) => v.charges + v.leasing + v.amendes;
  return (
    <div className="space-y-8">
      {r.isEmpty && (
        <p className="rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm text-text-secondary">Aucune activité enregistrée en {r.label.toLowerCase()} (ni plein, ni mission, ni maintenance).</p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <Kpi label="Coût total" value={formatMAD(r.costs.total)} sub={<Delta now={r.costs.total} before={p?.total} />} />
        <Kpi label="Kilomètres (relevés aux pleins)" value={`${int(r.km)} km`} sub={<Delta now={r.km} before={p?.km} />} />
        <Kpi label="Carburant" value={`${dec1(r.fuel.litres)} L`} sub={<span className="text-xs text-text-secondary">{formatMAD(r.fuel.cost)} · {r.fuel.pleins} plein(s)</span>} />
        <Kpi label="Consommation moyenne" value={r.l100 === null ? '—' : `${dec1(r.l100)} L/100`} sub={<span className="text-xs text-text-secondary">{r.fuel.avgPrice ? `Prix moyen ${dec1(r.fuel.avgPrice)} MAD/L` : 'Deux pleins nécessaires'}</span>} />
        <Kpi label="Coût par km" value={r.costPerKm === null ? '—' : formatMAD(r.costPerKm)} sub={<span className="text-xs text-text-secondary">{r.missions.done}/{r.missions.total} mission(s) · {r.maintenance.done} maintenance(s)</span>} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Répartition des coûts">
          <div className="rounded-xl border border-border bg-surface p-4 shadow-sm"><CostBars r={r} /></div>
        </Card>
        <Card title="Coût total par mois" note="Cliquez sur un mois pour ouvrir son rapport">
          <div className="rounded-xl border border-border bg-surface p-4 pt-6 shadow-sm"><CostTrend r={r} onPick={onPickMonth} /></div>
        </Card>
      </div>

      <Card title="Coûts par véhicule">
        <ReportTable rows={r.vehicles} rowKey={(v) => v.id} cols={[
          { label: 'Véhicule', cell: (v) => <VehicleCell immatriculation={v.immatriculation} sub={<><span className="sm:hidden">{int(v.km)} km · </span>{v.modele}</>} />, foot: 'Total' },
          { label: 'Km', hide: 'hidden sm:table-cell', right: true, cell: (v) => int(v.km), foot: int(r.km) },
          { label: 'Carburant', hide: 'hidden md:table-cell', right: true, cell: (v) => formatMAD(v.carburant), foot: formatMAD(r.costs.carburant) },
          { label: 'Entretien', hide: 'hidden xl:table-cell', right: true, cell: (v) => formatMAD(upkeep(v)), foot: formatMAD(r.costs.maintenance + r.costs.vidange + r.costs.pneus) },
          { label: 'Autres', hide: 'hidden xl:table-cell', right: true, cell: (v) => formatMAD(others(v)), foot: formatMAD(r.costs.charges + r.costs.leasing + r.costs.amendes) },
          { label: 'Total', right: true, cell: (v) => <strong>{formatMAD(v.total)}</strong>, foot: formatMAD(r.costs.total) },
          { label: 'Coût/km', hide: 'hidden sm:table-cell', right: true, cell: (v) => (v.costPerKm === null ? '—' : formatMAD(v.costPerKm)), foot: r.costPerKm === null ? '—' : formatMAD(r.costPerKm) },
        ]} />
        <p className="mt-2 text-xs text-text-muted">Entretien = maintenance, vidanges et pneus. Autres = charges variables, leasing et amendes.</p>
      </Card>

      <Card title="Carburant" note={r.supplies.count ? `Station interne : ${r.supplies.count} approvisionnement(s), ${dec1(r.supplies.litres)} L achetés pour ${formatMAD(r.supplies.cost)}` : undefined}>
        <ReportTable rows={r.vehicles.filter((v) => v.pleins)} rowKey={(v) => v.id} empty="Aucun plein ce mois-ci." cols={[
          { label: 'Véhicule', cell: (v) => <VehicleCell immatriculation={v.immatriculation} sub={v.modele} />, foot: 'Total' },
          { label: 'Pleins', hide: 'hidden sm:table-cell', right: true, cell: (v) => v.pleins, foot: r.fuel.pleins },
          { label: 'Litres', right: true, cell: (v) => dec1(v.litres), foot: dec1(r.fuel.litres) },
          { label: 'Km', hide: 'hidden md:table-cell', right: true, cell: (v) => int(v.km), foot: int(r.km) },
          { label: 'L/100 km', hide: 'hidden sm:table-cell', right: true, cell: (v) => dec1(v.l100), foot: dec1(r.l100) },
          { label: 'Coût', right: true, cell: (v) => formatMAD(v.carburant), foot: formatMAD(r.fuel.cost) },
        ]} />
      </Card>

      <Card title="Chauffeurs">
        <ReportTable rows={r.drivers} rowKey={(d) => d.id} empty="Aucune activité de chauffeur ce mois-ci." cols={[
          { label: 'Chauffeur', cell: (d) => <span className="font-semibold text-text-primary">{d.name}</span> },
          { label: 'Carburant', hide: 'hidden md:table-cell', right: true, cell: (d) => `${d.pleins} plein(s) · ${dec1(d.litres)} L` },
          { label: 'Missions', right: true, cell: (d) => `${d.missionsDone} / ${d.missions}` },
          { label: 'Km missions', hide: 'hidden md:table-cell', right: true, cell: (d) => int(d.missionKm) },
          { label: 'Infractions', right: true, cell: (d) => (d.infractions ? `${d.infractions} · ${formatMAD(d.amendes)}` : '0') },
        ]} />
      </Card>

      <Card title="Maintenance" note={r.maintenance.planned || r.maintenance.cancelled ? `${r.maintenance.planned} planifiée(s) non clôturée(s) et ${r.maintenance.cancelled} annulée(s), non comptées dans les coûts` : undefined}>
        <ReportTable rows={r.maintenance.items} rowKey={(m) => m.id} empty="Aucune maintenance ce mois-ci." cols={[
          { label: 'Date', hide: 'hidden sm:table-cell', cell: (m) => <span className="whitespace-nowrap">{day(m.date)}</span> },
          { label: 'Véhicule', cell: (m) => <span className="whitespace-nowrap font-semibold text-text-primary">{m.vehicule}</span> },
          { label: 'Intervention', cell: (m) => <><span className="text-xs text-text-muted">{TYPE[m.type] || m.type} · </span>{m.description}</> },
          { label: 'Statut', hide: 'hidden md:table-cell', cell: (m) => STATUS[m.status] || m.status },
          { label: 'Coût', right: true, cell: (m) => (m.counted ? formatMAD(m.cost) : <span className="text-text-muted line-through">{formatMAD(m.cost)}</span>) },
        ]} />
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Vidanges">
          <ReportTable rows={r.vidanges} rowKey={(v) => v.id} empty="Aucune vidange ce mois-ci." cols={[
            { label: 'Date', cell: (v) => <span className="whitespace-nowrap">{day(v.date)}</span> },
            { label: 'Véhicule', cell: (v) => <span className="whitespace-nowrap font-semibold text-text-primary">{v.vehicule}</span> },
            { label: 'Huile', hide: 'hidden sm:table-cell', right: true, cell: (v) => (v.litres ? `${dec1(v.litres)} L` : '—') },
            { label: 'Coût', right: true, cell: (v) => formatMAD(v.cost) },
          ]} />
        </Card>
        <Card title="Pneus">
          <ReportTable rows={r.pneus} rowKey={(x, i) => `${x.date}-${i}`} empty="Aucun montage de pneu ce mois-ci." cols={[
            { label: 'Date', hide: 'hidden sm:table-cell', cell: (x) => <span className="whitespace-nowrap">{day(x.date)}</span> },
            { label: 'Véhicule', cell: (x) => <><span className="whitespace-nowrap font-semibold text-text-primary">{x.vehicule}</span><span className="block text-xs text-text-muted sm:hidden">{day(x.date)}</span></> },
            { label: 'Pneus', right: true, cell: (x) => x.tyres },
            { label: 'Coût', right: true, cell: (x) => formatMAD(x.cost) },
          ]} />
        </Card>
        <Card title="Charges variables">
          <ReportTable rows={r.charges} rowKey={(c) => c.id} empty="Aucune charge variable ce mois-ci." cols={[
            { label: 'Date', cell: (c) => <span className="whitespace-nowrap">{day(c.date)}</span> },
            { label: 'Véhicule', cell: (c) => <span className="whitespace-nowrap font-semibold text-text-primary">{c.vehicule}</span> },
            { label: 'Description', hide: 'hidden sm:table-cell', cell: (c) => c.description },
            { label: 'Montant', right: true, cell: (c) => formatMAD(c.amount) },
          ]} />
        </Card>
        <Card title="Infractions">
          <ReportTable rows={r.infractions} rowKey={(i) => i.id} empty="Aucune infraction ce mois-ci." cols={[
            { label: 'Date', cell: (i) => <span className="whitespace-nowrap">{day(i.date)}</span> },
            { label: 'Véhicule', cell: (i) => <><span className="whitespace-nowrap font-semibold text-text-primary">{i.vehicule}</span>{i.driver && <span className="block text-xs text-text-muted">{i.driver}</span>}</> },
            { label: 'Type', hide: 'hidden sm:table-cell', cell: (i) => i.type },
            { label: 'Montant', right: true, cell: (i) => <>{formatMAD(i.amount)}<span className="block text-xs font-normal text-text-muted">{STATUS[i.status] || i.status}</span></> },
          ]} />
        </Card>
        {r.leasing.length > 0 && (
          <Card title="Leasing">
            <ReportTable rows={r.leasing} rowKey={(l, i) => `${l.vehicule}-${i}`} cols={[
              { label: 'Véhicule', cell: (l) => <span className="whitespace-nowrap font-semibold text-text-primary">{l.vehicule}</span> },
              { label: 'Organisme', cell: (l) => l.organisme },
              { label: 'Mensualité', right: true, cell: (l) => formatMAD(l.amount) },
            ]} />
          </Card>
        )}
      </div>
    </div>
  );
}
