import React, { useState } from 'react';
import { nanoid } from 'nanoid';
import { toast } from 'sonner';
import { useDispatchGazStore, type PersonnelRecordType, type StaffFunction } from '../../../../../stores/useDispatchGazStore';
import { useDispatchAuthStore } from '../../../../../stores/useDispatchAuthStore';
import { useRbacStore } from '../../../../../stores/useRbacStore';
import { DISPATCH_COMPANIES, type CompanyId } from '../../../../../lib/dispatchCompanies';
import { isPointageOn, todayLocal } from '../../../../../lib/dispatchDates';
import {
  LEVEL_LABEL, RECORD_LABEL, RECORD_TYPES, SEVERITY_LABEL, STAFF_FUNCTION_LABEL, arrivalTime, minutesLate, pointagesOf, type PersonEntry,
} from '../../../../../lib/personnel';
import { Modal, Segmented, buttonPrimary, buttonSecondary, inputClass } from '../../../../../components/dispatch/DispatchUI';

/** Dispatch inputs size to their content: fields here take the full width. */
const field = `${inputClass} w-full`;

/** Admins, or roles allowed to add/edit (or delete) on the RH page. */
export function useHrRights() {
  const user = useDispatchAuthStore((s) => s.user);
  const permissions = useRbacStore((s) => s.permissions);
  const p = user ? ((permissions as Record<string, Record<string, { addEdit?: boolean; modify?: boolean; delete?: boolean; all?: boolean } | undefined>>)[user.role]?.hr) : undefined;
  const admin = user?.role === 'admin';
  return {
    user,
    canEdit: admin || !!(p?.all || p?.addEdit || p?.modify),
    canDelete: admin || !!(p?.all || p?.delete),
  };
}

function Field({ label, id, children, span, hint }: { label: string; id: string; children: React.ReactNode; span?: boolean; hint?: string }) {
  return (
    <div className={span ? 'sm:col-span-2' : ''}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

type Fonction = 'chauffeur' | 'convoyeur' | StaffFunction;
const FONCTIONS: { id: Fonction; label: string }[] = [
  { id: 'chauffeur', label: 'Chauffeur' }, { id: 'convoyeur', label: 'Convoyeur' },
  ...(Object.keys(STAFF_FUNCTION_LABEL) as StaffFunction[]).map((f) => ({ id: f as Fonction, label: STAFF_FUNCTION_LABEL[f] })),
];

/** Add someone to the directory (driver, convoyeur or other staff), or edit their file. */
export function PersonFormModal({ person, onClose, onSaved }: { person?: PersonEntry; onClose: () => void; onSaved?: (key: string) => void }) {
  const store = useDispatchGazStore();
  const staffMember = person?.kind === 'staff' ? (store.staff || []).find((s) => s.id === person.id) : undefined;
  const [f, setF] = useState(() => ({
    fonction: (person ? (person.kind === 'driver' ? 'chauffeur' : person.kind === 'convoyeur' ? 'convoyeur' : staffMember?.fonction || 'autre') : 'convoyeur') as Fonction,
    fonctionLabel: staffMember?.fonctionLabel || '',
    prenom: person?.prenom || '', nom: person?.nom || '', phone: person?.phone || '', email: person?.email || '', cin: person?.cin || '',
    cnss: person?.cnss || '', address: person?.address || '', company: (person?.company || 'afro_negoce') as CompanyId,
    status: person?.status || 'actif', dateEmbauche: person?.dateEmbauche || '', urgenceNom: person?.urgenceNom || '', urgenceTel: person?.urgenceTel || '', notes: person?.notes || '',
  }));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((v) => ({ ...v, [k]: e.target.value }));
  const isDriver = f.fonction === 'chauffeur';
  const isConvoyeur = f.fonction === 'convoyeur';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.prenom.trim() || !f.nom.trim()) { toast.error('Le prénom et le nom sont obligatoires.'); return; }
    const base = { nom: f.nom.trim(), prenom: f.prenom.trim(), phone: f.phone.trim(), cin: f.cin.trim().toUpperCase(), status: f.status as 'actif' | 'inactif' };
    let kind = person?.kind;
    let id = person?.id;
    if (person) {
      if (person.kind === 'driver') store.updateDriver(person.id, { ...base, email: f.email.trim(), cnss: f.cnss.trim(), address: f.address.trim(), company: f.company });
      else if (person.kind === 'convoyeur') store.updateConvoyeur(person.id, base);
      else store.updateStaff(person.id, { ...base, fonction: f.fonction as StaffFunction, fonctionLabel: f.fonction === 'autre' ? f.fonctionLabel.trim() || undefined : undefined, email: f.email.trim(), cnss: f.cnss.trim(), address: f.address.trim(), company: f.company });
    } else {
      id = nanoid();
      if (isDriver) { kind = 'driver'; store.addDriver({ id, ...base, email: f.email.trim(), cnss: f.cnss.trim(), address: f.address.trim(), company: f.company }); }
      else if (isConvoyeur) { kind = 'convoyeur'; store.addConvoyeur({ id, ...base }); }
      else {
        kind = 'staff';
        store.addStaff({ id, ...base, fonction: f.fonction as StaffFunction, fonctionLabel: f.fonction === 'autre' ? f.fonctionLabel.trim() || undefined : undefined, email: f.email.trim(), cnss: f.cnss.trim(), address: f.address.trim(), company: f.company, createdAt: new Date().toISOString() });
      }
    }
    store.setPersonnelExtra(`${kind}:${id}`, { dateEmbauche: f.dateEmbauche || undefined, urgenceNom: f.urgenceNom.trim() || undefined, urgenceTel: f.urgenceTel.trim() || undefined, notes: f.notes.trim() || undefined });
    toast.success(person ? 'Fiche mise à jour' : `${base.prenom} ${base.nom} ajouté(e) au répertoire`);
    onSaved?.(`${kind}-${id}`);
    onClose();
  };

  return (
    <Modal title={person ? `Modifier la fiche de ${person.fullName}` : 'Ajouter un membre du personnel'} onClose={onClose} size="lg"
      footer={<><button type="button" className={buttonSecondary} onClick={onClose}>Annuler</button><button type="submit" form="person-form" className={buttonPrimary}>{person ? 'Enregistrer' : 'Ajouter'}</button></>}>
      <form id="person-form" onSubmit={submit} className="grid grid-cols-1 gap-4 px-5 py-4 sm:grid-cols-2">
        <Field label="Fonction" id="pf-fonction" hint={!person && isDriver ? 'Sans compte de connexion : créez-le depuis la page Chauffeurs pour qu’il utilise l’application.' : undefined}>
          <select id="pf-fonction" value={f.fonction} onChange={set('fonction')} disabled={!!person && person.kind !== 'staff'} className={field}>
            {FONCTIONS.filter((x) => !person || person.kind !== 'staff' || (x.id !== 'chauffeur' && x.id !== 'convoyeur')).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </Field>
        {f.fonction === 'autre'
          ? <Field label="Intitulé du poste" id="pf-label"><input id="pf-label" value={f.fonctionLabel} onChange={set('fonctionLabel')} className={field} placeholder="Ex : Chef d'équipe" /></Field>
          : <div className="hidden sm:block" />}
        <Field label="Prénom *" id="pf-prenom"><input id="pf-prenom" autoFocus value={f.prenom} onChange={set('prenom')} className={field} /></Field>
        <Field label="Nom *" id="pf-nom"><input id="pf-nom" value={f.nom} onChange={set('nom')} className={field} /></Field>
        <Field label="Téléphone" id="pf-phone"><input id="pf-phone" type="tel" value={f.phone} onChange={set('phone')} className={field} /></Field>
        <Field label="CIN" id="pf-cin"><input id="pf-cin" value={f.cin} onChange={set('cin')} className={field} /></Field>
        {!isConvoyeur && <Field label="N° CNSS" id="pf-cnss"><input id="pf-cnss" value={f.cnss} onChange={set('cnss')} className={field} /></Field>}
        {!isConvoyeur && <Field label="Email" id="pf-email"><input id="pf-email" type="email" value={f.email} onChange={set('email')} className={field} /></Field>}
        {!isConvoyeur && <Field label="Adresse" id="pf-address" span><input id="pf-address" value={f.address} onChange={set('address')} className={field} /></Field>}
        {!isConvoyeur && (
          <Field label="Société" id="pf-company">
            <select id="pf-company" value={f.company} onChange={set('company')} className={field}>{DISPATCH_COMPANIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </Field>
        )}
        <Field label="Statut" id="pf-status">
          <select id="pf-status" value={f.status} onChange={set('status')} className={field}><option value="actif">Actif</option><option value="inactif">Inactif (départ, suspension)</option></select>
        </Field>
        <Field label="Date d'embauche" id="pf-embauche"><input id="pf-embauche" type="date" value={f.dateEmbauche} onChange={set('dateEmbauche')} className={field} /></Field>
        <Field label="Contact d'urgence" id="pf-urgnom"><input id="pf-urgnom" value={f.urgenceNom} onChange={set('urgenceNom')} className={field} placeholder="Nom et lien" /></Field>
        <Field label="Téléphone d'urgence" id="pf-urgtel"><input id="pf-urgtel" type="tel" value={f.urgenceTel} onChange={set('urgenceTel')} className={field} /></Field>
        <Field label="Notes" id="pf-notes" span><textarea id="pf-notes" rows={2} value={f.notes} onChange={set('notes')} className={`${field} h-auto py-2`} /></Field>
      </form>
    </Modal>
  );
}

const PLACEHOLDER: Record<PersonnelRecordType, string> = {
  retard: 'Motif donné, remarque (facultatif)',
  absence: 'Motif, justificatif fourni… (facultatif)',
  comportement: 'Ce qui s’est passé : faits, lieu, témoins…',
  avertissement: 'Motif de l’avertissement',
  incident: 'Description de l’incident : circonstances, dégâts, suites…',
  felicitation: 'Ce qui mérite d’être souligné',
  note: 'Note à garder sur la fiche',
};
const DESCRIPTION_REQUIRED: PersonnelRecordType[] = ['comportement', 'avertissement', 'incident', 'felicitation', 'note'];

/** Declare a late arrival, an absence, a behaviour, a warning, an incident, praise or a note on someone's file. */
export function DeclareModal({ person, initial, onClose }: {
  person: PersonEntry;
  initial?: { type?: PersonnelRecordType; date?: string; time?: string; minutes?: number };
  onClose: () => void;
}) {
  const { pointages, hrStartTime, addPersonnelRecord } = useDispatchGazStore();
  const user = useDispatchAuthStore((s) => s.user);
  const start = hrStartTime || '08:00';
  /** Earliest real check-in time of the person on that day, if any. */
  const arrivalOn = (day: string) =>
    (pointagesOf(person, pointages).filter((p) => isPointageOn(p, day)).map(arrivalTime).filter(Boolean) as string[]).sort()[0] || '';
  const [type, setType] = useState<PersonnelRecordType>(initial?.type || 'retard');
  const [date, setDate] = useState(initial?.date || todayLocal());
  const [time, setTime] = useState(() => initial?.time || arrivalOn(initial?.date || todayLocal()));
  const [late, setLate] = useState(() => String(initial?.minutes ?? (initial?.time || arrivalOn(initial?.date || todayLocal()) ? minutesLate(initial?.time || arrivalOn(initial?.date || todayLocal()), start) : '')));
  const [justified, setJustified] = useState(false);
  const [days, setDays] = useState('1');
  const [severity, setSeverity] = useState<'mineure' | 'moyenne' | 'grave'>('moyenne');
  const [level, setLevel] = useState<'verbal' | 'ecrit' | 'mise_a_pied'>('verbal');
  const [description, setDescription] = useState('');

  const changeDate = (d: string) => {
    setDate(d);
    if (type === 'retard') { const t = arrivalOn(d); if (t) { setTime(t); setLate(String(minutesLate(t, start))); } }
  };
  const changeTime = (t: string) => { setTime(t); if (/^\d{2}:\d{2}$/.test(t)) setLate(String(minutesLate(t, start))); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || date > todayLocal()) { toast.error('Choisissez une date passée ou aujourd’hui.'); return; }
    if (DESCRIPTION_REQUIRED.includes(type) && !description.trim()) { toast.error('Décrivez ce qui s’est passé.'); return; }
    const minutes = parseInt(late, 10);
    if (type === 'retard' && !(minutes > 0) && !time) { toast.error('Indiquez l’heure d’arrivée ou les minutes de retard.'); return; }
    addPersonnelRecord({
      id: nanoid(), personKind: person.kind, personId: person.id, type, date,
      ...(type === 'retard' ? { time: time || undefined, minutesLate: minutes > 0 ? minutes : undefined } : {}),
      ...(type === 'absence' ? { justified, days: Math.max(1, parseFloat(days.replace(',', '.')) || 1) } : {}),
      ...(type === 'comportement' || type === 'incident' ? { severity } : {}),
      ...(type === 'avertissement' ? { level } : {}),
      description: description.trim(),
      recordedBy: user ? `${user.prenom} ${user.nom}`.trim() : undefined,
      createdAt: new Date().toISOString(),
    });
    toast.success(`${RECORD_LABEL[type]} déclaré(e) pour ${person.fullName}`);
    onClose();
  };

  return (
    <Modal title={`Déclarer pour ${person.fullName}`} subtitle={person.fonction} onClose={onClose}
      footer={<><button type="button" className={buttonSecondary} onClick={onClose}>Annuler</button><button type="submit" form="declare-form" className={buttonPrimary}>Enregistrer</button></>}>
      <form id="declare-form" onSubmit={submit} className="space-y-4 px-5 py-4">
        <Field label="Type" id="dc-type">
          <select id="dc-type" value={type} onChange={(e) => setType(e.target.value as PersonnelRecordType)} className={field}>
            {RECORD_TYPES.map((t) => <option key={t} value={t}>{RECORD_LABEL[t]}</option>)}
          </select>
        </Field>
        <Field label="Date" id="dc-date"><input id="dc-date" type="date" max={todayLocal()} value={date} onChange={(e) => changeDate(e.target.value)} className={field} /></Field>
        {type === 'retard' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Heure d'arrivée" id="dc-time" hint={`Arrivée prévue : ${start}`}><input id="dc-time" type="time" value={time} onChange={(e) => changeTime(e.target.value)} className={field} /></Field>
            <Field label="Minutes de retard" id="dc-late"><input id="dc-late" type="number" inputMode="numeric" min={0} value={late} onChange={(e) => setLate(e.target.value)} className={field} /></Field>
          </div>
        )}
        {type === 'absence' && (
          <div className="grid grid-cols-2 items-end gap-3">
            <Field label="Nombre de jours" id="dc-days"><input id="dc-days" type="number" inputMode="decimal" min={0.5} step={0.5} value={days} onChange={(e) => setDays(e.target.value)} className={field} /></Field>
            <label className="flex h-10 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={justified} onChange={(e) => setJustified(e.target.checked)} className="h-4 w-4 rounded border-slate-300" /> Absence justifiée</label>
          </div>
        )}
        {(type === 'comportement' || type === 'incident') && (
          <div><span className="mb-1 block text-sm font-medium text-slate-700">Gravité</span>
            <Segmented<keyof typeof SEVERITY_LABEL> label="Gravité" value={severity} onChange={setSeverity} options={(Object.keys(SEVERITY_LABEL) as (keyof typeof SEVERITY_LABEL)[]).map((k) => ({ id: k, label: SEVERITY_LABEL[k] }))} />
          </div>
        )}
        {type === 'avertissement' && (
          <div><span className="mb-1 block text-sm font-medium text-slate-700">Niveau</span>
            <Segmented<keyof typeof LEVEL_LABEL> label="Niveau" value={level} onChange={setLevel} options={(Object.keys(LEVEL_LABEL) as (keyof typeof LEVEL_LABEL)[]).map((k) => ({ id: k, label: LEVEL_LABEL[k] }))} />
          </div>
        )}
        <Field label={DESCRIPTION_REQUIRED.includes(type) ? 'Description *' : 'Description'} id="dc-desc">
          <textarea id="dc-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={PLACEHOLDER[type]} className={`${field} h-auto py-2`} />
        </Field>
      </form>
    </Modal>
  );
}
