import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileDown, Printer, Trash2, Plus, Flame, Package, Info, Settings2, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { useDispatchGazStore, type CommandeKind, type GazCommande } from '../../../../stores/useDispatchGazStore';
import { useLandingStore } from '../../../../stores/useLandingStore';
import { formatPhoneMA } from '../../../../lib/formatters';
import { DISPATCH_COMPANIES, companyOf, getCompany, type CompanyId } from '../../../../lib/dispatchCompanies';
import { Card, EmptyState, PageHeader, Segmented, Stat, buttonPrimary, buttonSecondary, inputClass, nf } from '../../../../components/dispatch/DispatchUI';
import { BC_LETTERHEADS, bcStatusUrl, downloadPurchaseOrderPdf, newBcToken, nextBcNumber, printPurchaseOrderPdf, purchaseOrderFromLines } from './bonDeCommande';

const money = (v: number) => `${(v || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} MAD`;
const todayYmd = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const sizeOrder = (c: string) => parseFloat(c) || 0;
type StatusFilter = 'all' | 'unpaid' | 'paid';

interface OrderGroup { key: string; number: string; lines: GazCommande[]; date: string; company: CompanyId; supplier: string; total: number; paid: boolean; invoiced: boolean; legacy: boolean }

export default function DispatchCommandePage() {
  const store = useDispatchGazStore();
  const { sales, expenses, caisseTransfers, caisseAlimentations = [], brands, commandes = [], commandePrices = [], gazSuppliers = [], setCommandePrice, addCommandes, setCommandeOrderStatus, deleteCommandeLines, updateCommandeLines } = store;
  const { contactAddress, contactPhone, contactEmail } = useLandingStore();

  // ---------------- order form
  // Bensaid Mék Énergie places the gas orders on its official letterhead (stamp and signature included).
  const [company, setCompany] = useState<CompanyId>('bensaid_mek');
  const [supplierId, setSupplierId] = useState(gazSuppliers[0]?.id || '');
  const [orderDate, setOrderDate] = useState(todayYmd());
  const [deliveryDate, setDeliveryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({}); // key: kind|brand|category
  const [price, setPrice] = useState<Record<string, string>>({});
  const [withBottles, setWithBottles] = useState(false);

  const supplier = gazSuppliers.find((s) => s.id === supplierId) || gazSuppliers[0];
  const products = useMemo(() => brands
    .filter((b) => !supplier?.brandIds?.length || supplier.brandIds.includes(b.id))
    .flatMap((b) => [...b.categories].sort((x, y) => sizeOrder(x) - sizeOrder(y)).map((category) => ({ brandId: b.id, brandName: b.name, category }))), [brands, supplier]);
  const defaultPrice = (kind: CommandeKind, brandId: string, category: string) =>
    commandePrices.find((p) => p.brandId === brandId && p.category === category && (p.kind || 'gaz') === kind)?.price;
  const lineKey = (kind: CommandeKind, brandId: string, category: string) => `${kind}|${brandId}|${category}`;
  const unitPrice = (k: string, kind: CommandeKind, brandId: string, category: string) => {
    const typed = price[k];
    if (typed !== undefined && typed !== '') return parseFloat(typed);
    return defaultPrice(kind, brandId, category);
  };
  const draft = (['gaz', ...(withBottles ? ['bouteille'] : [])] as CommandeKind[]).flatMap((kind) => products.map((p) => {
    const k = lineKey(kind, p.brandId, p.category);
    const q = parseInt(qty[k] || '', 10);
    const u = unitPrice(k, kind, p.brandId, p.category);
    return { kind, ...p, key: k, quantity: Number.isFinite(q) && q > 0 ? q : 0, unitPrice: u };
  })).filter((l) => l.quantity > 0);
  const draftTotal = draft.reduce((s, l) => s + l.quantity * (l.unitPrice || 0), 0);
  const missingPrice = draft.filter((l) => !(l.unitPrice && l.unitPrice > 0));
  const issuerDetails = (c: CompanyId) => (c === 'afro_negoce' ? [contactAddress, contactPhone ? formatPhoneMA(contactPhone) : '', contactEmail].filter(Boolean) : []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplier) { toast.error('Ajoutez d’abord un fournisseur dans Paramètres GPL.'); return; }
    if (!draft.length) { toast.error('Saisissez au moins une quantité.'); return; }
    if (missingPrice.length) { toast.error(`Prix manquant pour ${missingPrice.map((l) => `${l.brandName} ${l.category}`).join(', ')}.`); return; }
    const number = nextBcNumber(commandes, company, orderDate);
    const bcToken = newBcToken();
    const stamp = Date.now();
    const lines: GazCommande[] = draft.map((l, i) => ({
      id: `cmd-${stamp}-${i}-${Math.random().toString(36).slice(2, 6)}`, date: orderDate, brandId: l.brandId, category: l.category,
      quantity: l.quantity, unitPrice: l.unitPrice!, totalPrice: Math.round(l.quantity * l.unitPrice! * 100) / 100, status: 'non payé',
      supplierId: supplier.id, supplierName: supplier.name, company, kind: l.kind, bcNumber: number, bcToken,
      ...(deliveryDate ? { deliveryDate } : {}), ...(notes.trim() ? { notes: notes.trim() } : {}),
    }));
    addCommandes(lines);
    // The price paid becomes the default for the next order.
    draft.forEach((l) => { if (l.unitPrice !== defaultPrice(l.kind, l.brandId, l.category)) setCommandePrice(l.brandId, l.category, l.unitPrice!, l.kind); });
    setQty({}); setPrice({}); setNotes('');
    const pdf = purchaseOrderFromLines({ lines, brands, suppliers: gazSuppliers, issuerDetails: issuerDetails(company) });
    try {
      await downloadPurchaseOrderPdf(pdf);
      toast.success(`Commande ${number} enregistrée : bon de commande téléchargé.`, { action: { label: 'Imprimer', onClick: () => { printPurchaseOrderPdf(pdf).catch(() => toast.error('Impression impossible.')); } } });
    } catch {
      toast.warning(`Commande ${number} enregistrée, mais le bon de commande n'a pas pu être généré. Réessayez depuis la liste.`);
    }
  };

  // ---------------- orders (grouped by bon de commande)
  const [filterCompany, setFilterCompany] = useState<'all' | CompanyId>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [showAll, setShowAll] = useState(false);
  const groups = useMemo(() => {
    const map = new Map<string, GazCommande[]>();
    commandes.forEach((c) => { const k = c.bcNumber || c.id; map.set(k, [...(map.get(k) || []), c]); });
    return [...map.entries()].map(([key, lines]): OrderGroup => ({
      key, number: lines[0].bcNumber || lines[0].id, lines, date: lines[0].date, company: companyOf(lines[0].company),
      supplier: gazSuppliers.find((s) => s.id === lines[0].supplierId)?.name || lines[0].supplierName || lines[0].supplierId || '—',
      total: lines.reduce((s, l) => s + l.totalPrice, 0), paid: lines.every((l) => l.status === 'payé'), invoiced: lines.every((l) => l.invoiceReceived), legacy: !lines[0].bcNumber,
    })).sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
  }, [commandes, gazSuppliers]);
  const visible = groups
    .filter((g) => filterCompany === 'all' || g.company === filterCompany)
    .filter((g) => status === 'all' || (status === 'paid' ? g.paid : !g.paid));
  const brandName = (id: string) => brands.find((b) => b.id === id)?.name || id;
  const summary = (lines: GazCommande[]) => lines
    .map((l) => `${nf(l.quantity)} ${(l.kind || 'gaz') === 'bouteille' ? 'bouteille' : 'recharge'}${l.quantity > 1 ? 's' : ''} ${brandName(l.brandId)} ${l.category}`)
    .join(' · ');
  /** Older orders get their QR code the first time their bon de commande is printed. */
  const withToken = (g: OrderGroup) => {
    if (g.lines[0].bcToken) return g.lines;
    const bcToken = newBcToken();
    updateCommandeLines(g.lines.map((l) => l.id), { bcToken });
    return g.lines.map((l) => ({ ...l, bcToken }));
  };
  const pdfFor = (g: OrderGroup) => purchaseOrderFromLines({ lines: withToken(g), brands, suppliers: gazSuppliers, issuerDetails: issuerDetails(g.company) });
  const toggleInvoice = (g: OrderGroup) => {
    const ids = g.lines.map((l) => l.id);
    if (g.invoiced) {
      if (window.confirm(`La facture de ${g.number} n'est finalement pas reçue ?`)) updateCommandeLines(ids, { invoiceReceived: false, invoiceRef: undefined, invoiceDate: undefined });
      return;
    }
    const ref = window.prompt(`Facture reçue pour ${g.number}. Numéro de la facture du fournisseur (facultatif) :`, '');
    if (ref === null) return;
    updateCommandeLines(ids, { invoiceReceived: true, invoiceRef: ref.trim() || undefined, invoiceDate: todayYmd() });
    toast.success(`Facture enregistrée pour ${g.number}.`);
  };

  // ---------------- payment coverage (same cash figures as before)
  const totalSalesPaid = sales.filter((s) => s.status !== 'non payé').reduce((sum, s) => sum + s.totalPrice, 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const totalTransfers = (caisseTransfers || []).reduce((sum, t) => sum + t.amount, 0);
  const totalAlimentations = (caisseAlimentations || []).filter((a) => a.type !== 'pret').reduce((sum, a) => sum + a.amount, 0);
  const cash = Math.max(0, totalSalesPaid + totalAlimentations - totalExpenses - totalTransfers);
  const unpaidTotal = commandes.filter((c) => c.status === 'non payé').reduce((s, c) => s + c.totalPrice, 0);
  const coverage = unpaidTotal ? Math.min(1, cash / unpaidTotal) : 1;
  const nextPayDay = useMemo(() => {
    const d = new Date();
    do d.setDate(d.getDate() + 1); while (d.getDay() !== 1 && d.getDay() !== 4);
    return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  }, []);
  const settleAll = () => {
    const pending = commandes.filter((c) => c.status === 'non payé');
    if (!pending.length) return;
    if (cash < unpaidTotal) { toast.error('Trésorerie insuffisante pour régler toutes les commandes.'); return; }
    if (!window.confirm(`Marquer comme payées toutes les commandes à payer (${money(unpaidTotal)}) ?`)) return;
    setCommandeOrderStatus(pending.map((c) => c.id), 'payé');
    toast.success(`${money(unpaidTotal)} réglés aux fournisseurs.`);
  };

  const qtyInput = (kind: CommandeKind, p: { brandId: string; brandName: string; category: string }) => {
    const k = lineKey(kind, p.brandId, p.category);
    const u = unitPrice(k, kind, p.brandId, p.category);
    const q = parseInt(qty[k] || '', 10) || 0;
    return (
      <tr key={k}>
        <td className="px-4 py-2 font-medium text-slate-900">{p.brandName} <span className="text-slate-500">{p.category}</span></td>
        <td className="px-3 py-1.5 text-right">
          <input type="number" inputMode="numeric" min={0} value={qty[k] ?? ''} placeholder="0" aria-label={`${kind === 'gaz' ? 'Recharges' : 'Bouteilles'} ${p.brandName} ${p.category}`}
            onChange={(e) => setQty((s) => ({ ...s, [k]: e.target.value }))} className={`${inputClass} w-24 text-right tabular-nums`} />
        </td>
        <td className="px-3 py-1.5 text-right">
          <input type="number" inputMode="decimal" min={0} step="0.01" value={price[k] ?? (u ?? '')} placeholder="prix" aria-label={`Prix ${kind === 'gaz' ? 'recharge' : 'bouteille'} ${p.brandName} ${p.category}`}
            onChange={(e) => setPrice((s) => ({ ...s, [k]: e.target.value }))}
            className={`${inputClass} w-24 text-right tabular-nums ${q > 0 && !(u && u > 0) ? 'border-amber-400! bg-amber-50!' : ''}`} />
        </td>
        <td className="px-4 py-2 text-right tabular-nums text-slate-700">{q > 0 && u ? money(q * u) : '—'}</td>
      </tr>
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 md:p-8">
      <PageHeader title="Commandes gaz" subtitle="Commandez le gaz (recharges de vos bouteilles) et, si besoin, des bouteilles neuves. Chaque commande génère son bon de commande au nom du fournisseur." />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Card title="Nouvelle commande" subtitle="Le bon de commande est créé et téléchargé dès la validation.">
            <form onSubmit={submit} className="space-y-4 p-5">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500">Société qui commande</p>
                <Segmented<CompanyId> label="Société qui commande" value={company} onChange={setCompany} options={DISPATCH_COMPANIES.map((c) => ({ id: c.id, label: c.name }))} />
                <p className="text-xs text-slate-500">{BC_LETTERHEADS[company]?.stamped ? 'Bon de commande sur papier en-tête officiel, avec cachet et signature.' : 'Pas encore de papier en-tête pour cette société : en-tête simple et case « Cachet et signature » à remplir.'}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-medium text-slate-500">Fournisseur
                  <select value={supplier?.id || ''} onChange={(e) => { setSupplierId(e.target.value); setQty({}); setPrice({}); }} className={`${inputClass} mt-1 block w-full`}>
                    {gazSuppliers.length === 0 && <option value="">Aucun fournisseur</option>}
                    {gazSuppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-500">Date de la commande
                  <input type="date" value={orderDate} onChange={(e) => e.target.value && setOrderDate(e.target.value)} className={`${inputClass} mt-1 block w-full`} />
                </label>
                <label className="block text-xs font-medium text-slate-500">Livraison souhaitée (facultatif)
                  <input type="date" value={deliveryDate} min={orderDate} onChange={(e) => setDeliveryDate(e.target.value)} className={`${inputClass} mt-1 block w-full`} />
                </label>
              </div>
              {supplier && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span>{[supplier.city, supplier.ice && `ICE ${supplier.ice}`, supplier.clientCodes?.[company] && `code client ${getCompany(company).short} : ${supplier.clientCodes[company]}`, supplier.paymentTerms].filter(Boolean).join(' · ') || 'Coordonnées du fournisseur à compléter.'}</span>
                  <Link to="/dispatch/gaz/settings?tab=fournisseurs" className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700"><Settings2 className="h-3.5 w-3.5" /> Gérer les fournisseurs</Link>
                </p>
              )}

              <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
                <table className="w-full min-w-[520px] text-sm">
                  <thead className="bg-slate-50/60 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-semibold"><span className="inline-flex items-center gap-1.5"><Flame className="h-3.5 w-3.5 text-orange-500" /> Gaz : recharges</span></th>
                      <th className="px-3 py-2.5 text-right font-semibold">Quantité</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Prix unitaire (MAD)</th>
                      <th className="px-4 py-2.5 text-right font-semibold">Montant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.length === 0 ? <tr><td colSpan={4}><EmptyState>Ce fournisseur n'a aucune marque. Choisissez ses marques dans Paramètres GPL.</EmptyState></td></tr> : products.map((p) => qtyInput('gaz', p))}
                  </tbody>
                  {withBottles && (
                    <>
                      <thead className="bg-slate-50/60 text-xs text-slate-500">
                        <tr><th colSpan={4} className="border-t border-slate-200 px-4 py-2.5 text-left font-semibold"><span className="inline-flex items-center gap-1.5"><Package className="h-3.5 w-3.5 text-slate-500" /> Bouteilles neuves (emballages)</span></th></tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">{products.map((p) => qtyInput('bouteille', p))}</tbody>
                    </>
                  )}
                </table>
              </div>
              <button type="button" className="text-sm font-medium text-blue-600 hover:text-blue-700" onClick={() => { setWithBottles((v) => !v); if (withBottles) setQty((s) => Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith('bouteille|')))); }}>
                {withBottles ? 'Retirer les bouteilles neuves de la commande' : '+ Commander aussi des bouteilles neuves (emballages)'}
              </button>

              <label className="block text-xs font-medium text-slate-500">Observations (imprimées sur le bon de commande)
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="ex : livraison au dépôt de Meknès, contact sur place…" className="mt-1 block w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15" />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div>
                  <p className="text-xs text-slate-500">Total de la commande</p>
                  <p className="text-2xl font-bold tabular-nums text-slate-900">{money(draftTotal)}</p>
                  {missingPrice.length > 0 && <p className="text-xs text-amber-700">Prix à saisir pour {missingPrice.length} ligne(s).</p>}
                </div>
                <button type="submit" className={buttonPrimary} disabled={!draft.length || !supplier}><Plus className="h-4 w-4" /> Valider et générer le bon de commande</button>
              </div>
            </form>
          </Card>

        </div>

        <div className="space-y-5">
          <Card title="Règlement des fournisseurs" subtitle={`Prochain jour de règlement : ${nextPayDay}`} bodyClass="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-3">
              <Stat label="À payer" value={money(unpaidTotal)} />
              <Stat label="Trésorerie" value={money(cash)} sub="hors prêts" />
            </div>
            <div>
              <div className="flex items-baseline justify-between text-sm"><span className="text-slate-600">Couverture</span><span className="font-semibold tabular-nums text-slate-900">{Math.round(coverage * 100)} %</span></div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${coverage * 100}%`, backgroundColor: coverage >= 1 ? '#0ca30c' : '#fab219' }} /></div>
              <p className="mt-1.5 text-xs text-slate-500">{coverage >= 1 ? 'La trésorerie couvre toutes les commandes à payer.' : `Il manque ${money(unpaidTotal - cash)} pour régler toutes les commandes.`}</p>
            </div>
            <button type="button" className={`${buttonSecondary} w-full`} disabled={!unpaidTotal || cash < unpaidTotal} onClick={settleAll}>Régler toutes les commandes à payer</button>
            <p className="flex gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />Trésorerie = ventes encaissées + alimentations (hors prêts) − dépenses − versements au coffre.</p>
          </Card>

          <Card title="Prix d'achat" subtitle="Prix par défaut proposés dans le formulaire ; le dernier prix saisi devient le prix par défaut." bodyClass="p-0">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/60 text-xs text-slate-500"><tr><th className="px-4 py-2 text-left font-semibold">Produit</th><th className="px-3 py-2 text-right font-semibold">Recharge</th><th className="px-4 py-2 text-right font-semibold">Bouteille</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={`${p.brandId}|${p.category}`}>
                    <td className="px-4 py-2 text-slate-800">{p.brandName} {p.category}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{defaultPrice('gaz', p.brandId, p.category) !== undefined ? money(defaultPrice('gaz', p.brandId, p.category)!) : <span className="text-amber-700">—</span>}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{defaultPrice('bouteille', p.brandId, p.category) !== undefined ? money(defaultPrice('bouteille', p.brandId, p.category)!) : <span className="text-slate-300">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-slate-100 px-4 py-2.5 text-xs"><Link to="/dispatch/gaz/settings?tab=fournisseurs" className="font-medium text-blue-600 hover:text-blue-700">Modifier dans Paramètres GPL</Link></p>
          </Card>
        </div>
      </div>

      <Card title="Bons de commande" subtitle="Téléchargez ou imprimez un bon à tout moment, et suivez son règlement."
        actions={<div className="flex flex-wrap gap-2">
          <Segmented<'all' | CompanyId> label="Société" value={filterCompany} onChange={setFilterCompany} options={[{ id: 'all', label: 'Toutes' }, ...DISPATCH_COMPANIES.map((c) => ({ id: c.id, label: c.short }))]} />
          <Segmented<StatusFilter> label="Règlement" value={status} onChange={setStatus} options={[{ id: 'all', label: 'Tous' }, { id: 'unpaid', label: 'À payer' }, { id: 'paid', label: 'Payés' }]} />
        </div>}>
        {visible.length === 0 ? <EmptyState>Aucun bon de commande.</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-slate-50/60 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Bon de commande</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Fournisseur</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Contenu</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Montant</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Facture</th>
                  <th className="px-3 py-2.5 text-left font-semibold">Règlement</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(showAll ? visible : visible.slice(0, 25)).map((g) => {
                  const c = getCompany(g.company);
                  return (
                    <tr key={g.key}>
                      <td className="px-4 py-2.5">
                        <p className="whitespace-nowrap font-mono text-sm font-semibold text-slate-900">{g.legacy ? 'Ancienne commande' : g.number}</p>
                        <p className="flex items-center gap-1.5 text-xs text-slate-500"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />{c.short} · {new Date(`${g.date.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR')}</p>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{g.supplier}</td>
                      <td className="max-w-xs px-3 py-2.5 text-xs text-slate-600">{summary(g.lines)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">{money(g.total)}</td>
                      <td className="px-3 py-2.5">
                        <button type="button" onClick={() => toggleInvoice(g)} title={g.invoiced ? 'Annuler la réception' : 'Marquer la facture reçue'}
                          className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${g.invoiced ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                          {g.invoiced ? `Reçue${g.lines[0].invoiceRef ? ` · ${g.lines[0].invoiceRef}` : ''}` : 'En attente'}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <button type="button" onClick={() => { setCommandeOrderStatus(g.lines.map((l) => l.id), g.paid ? 'non payé' : 'payé'); toast.success(g.paid ? 'Commande remise à payer.' : 'Commande marquée payée.'); }}
                          className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${g.paid ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-amber-50 text-amber-800 hover:bg-amber-100'}`}
                          title={g.paid ? 'Remettre à payer' : 'Marquer payée'}>
                          {g.paid ? 'Payée' : 'À payer'}
                        </button>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="flex justify-end gap-1">
                          <button type="button" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label={`Télécharger ${g.number}`} title="Télécharger le bon de commande"
                            onClick={() => downloadPurchaseOrderPdf(pdfFor(g)).catch(() => toast.error('Bon de commande impossible à générer.'))}><FileDown className="h-4 w-4" /></button>
                          <button type="button" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label={`Imprimer ${g.number}`} title="Imprimer"
                            onClick={() => printPurchaseOrderPdf(pdfFor(g)).catch(() => toast.error('Impression impossible.'))}><Printer className="h-4 w-4" /></button>
                          <button type="button" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label={`Page de suivi ${g.number}`} title="Ouvrir la page de suivi (QR code)"
                            onClick={() => { const lines = withToken(g); window.open(bcStatusUrl(lines[0].bcToken!), '_blank', 'noopener'); }}><QrCode className="h-4 w-4" /></button>
                          <button type="button" className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label={`Supprimer ${g.number}`} title="Supprimer"
                            onClick={() => { if (window.confirm(`Supprimer ${g.legacy ? 'cette commande' : `le bon de commande ${g.number}`} (${money(g.total)}) ?`)) { deleteCommandeLines(g.lines.map((l) => l.id)); toast.success('Commande supprimée.'); } }}><Trash2 className="h-4 w-4" /></button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {visible.length > 25 && !showAll && <button type="button" onClick={() => setShowAll(true)} className="w-full border-t border-slate-100 py-2.5 text-sm font-medium text-blue-600 hover:bg-slate-50">Afficher les {visible.length - 25} plus anciens</button>}
          </div>
        )}
      </Card>
    </div>
  );
}
