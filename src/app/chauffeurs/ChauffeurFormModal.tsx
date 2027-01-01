import React, { useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { useChauffeurStore } from '../../stores/useChauffeurStore';
import { useVehiculeStore } from '../../stores/useVehiculeStore';
import type { CategoriePermis, Chauffeur, ChauffeurStatus } from '../../types';
import { assignedVehicle } from './driverInfo';

const PERMIS: CategoriePermis[] = ['B', 'C', 'C1', 'C1E', 'D', 'EC'];
const STATUS: { id: ChauffeurStatus; label: string }[] = [{ id: 'actif', label: 'Actif' }, { id: 'conge', label: 'En congé' }, { id: 'suspendu', label: 'Suspendu' }];
const input = 'w-full h-11 px-3 rounded-lg border border-border bg-surface text-sm text-text-primary outline-none focus:border-primary focus:ring-2 focus:ring-primary/20';
const day = (d?: string) => (d ? d.slice(0, 10) : '');

type Form = {
  prenom: string; nom: string; cin: string; dateNaissance: string;
  telephone: string; email: string; adresse: string; contactUrgenceNom: string; contactUrgenceTel: string;
  numeroPermis: string; categoriePermis: CategoriePermis; dateExpirationPermis: string;
  dateCertificatMedical: string; dateExpirationCertificatMedical: string; numeroCarte: string; dateExpirationCarte: string;
  dateEmbauche: string; status: ChauffeurStatus; vehiculeId: string;
};

function Field({ label, id, children, span }: { label: string; id: string; children: React.ReactNode; span?: boolean }) {
  return (
    <div className={span ? 'sm:col-span-2' : ''}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-text-primary">{label}</label>
      {children}
    </div>
  );
}

/** Add a driver, or edit one (identity, contact, permit and certificates, status, assigned vehicle). */
export function ChauffeurFormModal({ chauffeur, onClose }: { chauffeur?: Chauffeur; onClose: () => void }) {
  const { chauffeurs, addChauffeur, updateChauffeur } = useChauffeurStore();
  const { vehicules, updateVehicule } = useVehiculeStore();
  const current = chauffeur ? assignedVehicle(chauffeur, vehicules) : undefined;
  const [f, setF] = useState<Form>(() => ({
    prenom: chauffeur?.prenom || '', nom: chauffeur?.nom || '', cin: chauffeur?.cin || '', dateNaissance: day(chauffeur?.dateNaissance),
    telephone: chauffeur?.telephone || '', email: chauffeur?.email || '', adresse: chauffeur?.adresse || '',
    contactUrgenceNom: chauffeur?.contactUrgenceNom || '', contactUrgenceTel: chauffeur?.contactUrgenceTel || '',
    numeroPermis: chauffeur?.numeroPermis || '', categoriePermis: chauffeur?.categoriePermis || 'C', dateExpirationPermis: day(chauffeur?.dateExpirationPermis),
    dateCertificatMedical: day(chauffeur?.dateCertificatMedical), dateExpirationCertificatMedical: day(chauffeur?.dateExpirationCertificatMedical),
    numeroCarte: chauffeur?.numeroCarte || '', dateExpirationCarte: day(chauffeur?.dateExpirationCarte),
    dateEmbauche: day(chauffeur?.dateEmbauche) || new Date().toISOString().slice(0, 10), status: chauffeur?.status || 'actif', vehiculeId: current?.id || '',
  }));
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((v) => ({ ...v, [k]: e.target.value }));
  const text = (k: keyof Form, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}, span = false) => (
    <Field label={label} id={`ch-${k}`} span={span}><input id={`ch-${k}`} value={f[k] as string} onChange={set(k)} className={input} {...extra} /></Field>
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.prenom.trim() || !f.nom.trim() || !f.cin.trim() || !f.telephone.trim()) { toast.error('Prénom, nom, CIN et téléphone sont obligatoires.'); return; }
    const cin = f.cin.trim().toUpperCase();
    if (chauffeurs.some((c) => c.id !== chauffeur?.id && c.cin.trim().toUpperCase() === cin)) { toast.error(`Un chauffeur avec la CIN ${cin} existe déjà.`); return; }
    const opt = (s: string) => s.trim() || undefined;
    const data = {
      prenom: f.prenom.trim(), nom: f.nom.trim(), cin, dateNaissance: opt(f.dateNaissance),
      telephone: f.telephone.trim(), email: opt(f.email), adresse: opt(f.adresse), contactUrgenceNom: opt(f.contactUrgenceNom), contactUrgenceTel: opt(f.contactUrgenceTel),
      numeroPermis: opt(f.numeroPermis), categoriePermis: f.categoriePermis, dateExpirationPermis: opt(f.dateExpirationPermis),
      dateCertificatMedical: opt(f.dateCertificatMedical), dateExpirationCertificatMedical: opt(f.dateExpirationCertificatMedical),
      numeroCarte: opt(f.numeroCarte), dateExpirationCarte: opt(f.dateExpirationCarte), dateEmbauche: f.dateEmbauche || new Date().toISOString().slice(0, 10),
    };
    let id = chauffeur?.id;
    if (chauffeur) updateChauffeur(chauffeur.id, { ...data, status: f.status });
    else {
      const created = addChauffeur(data);
      id = created.id;
      if (f.status !== 'actif') updateChauffeur(id, { status: f.status });
    }
    // The vehicle keeps the assignment (as on the Véhicules page); the driver record mirrors it.
    if (id && f.vehiculeId !== (current?.id || '')) {
      if (current && current.chauffeurAssigneId === id) updateVehicule(current.id, { chauffeurAssigneId: undefined });
      if (f.vehiculeId) {
        const previousDriver = vehicules.find((v) => v.id === f.vehiculeId)?.chauffeurAssigneId;
        if (previousDriver && previousDriver !== id) updateChauffeur(previousDriver, { vehiculeAssigneId: undefined });
        updateVehicule(f.vehiculeId, { chauffeurAssigneId: id });
      }
      updateChauffeur(id, { vehiculeAssigneId: f.vehiculeId || undefined });
    }
    toast.success(chauffeur ? 'Chauffeur modifié' : 'Chauffeur ajouté');
    onClose();
  };

  const driverOf = (vid: string) => {
    const did = vehicules.find((v) => v.id === vid)?.chauffeurAssigneId;
    const c = did && did !== chauffeur?.id ? chauffeurs.find((x) => x.id === did) : undefined;
    return c ? ` (actuellement ${c.prenom} ${c.nom})` : '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={chauffeur ? 'Modifier le chauffeur' : 'Ajouter un chauffeur'}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 className="text-lg font-bold text-text-primary">{chauffeur ? `Modifier ${chauffeur.prenom} ${chauffeur.nom}` : 'Ajouter un chauffeur'}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg p-2 text-text-muted hover:bg-surface-2 hover:text-text-primary"><X className="h-5 w-5" /></button>
        </div>
        <form id="chauffeur-form" onSubmit={submit} className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <legend className="mb-3 text-xs font-semibold uppercase tracking-wide text-text-muted">Identité</legend>
            {text('prenom', 'Prénom *', { autoFocus: true })}
            {text('nom', 'Nom *')}
            {text('cin', 'CIN *')}
            {text('dateNaissance', 'Date de naissance', { type: 'date' })}
          </fieldset>
          <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <legend className="mb-3 text-xs font-semibold uppercase tracking-wide text-text-muted">Contact</legend>
            {text('telephone', 'Téléphone *', { type: 'tel' })}
            {text('email', 'Email', { type: 'email' })}
            {text('adresse', 'Adresse', {}, true)}
            {text('contactUrgenceNom', "Contact d'urgence")}
            {text('contactUrgenceTel', "Téléphone d'urgence", { type: 'tel' })}
          </fieldset>
          <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <legend className="mb-3 text-xs font-semibold uppercase tracking-wide text-text-muted">Permis et certificats</legend>
            {text('numeroPermis', 'N° de permis')}
            <Field label="Catégorie de permis" id="ch-categoriePermis">
              <select id="ch-categoriePermis" value={f.categoriePermis} onChange={set('categoriePermis')} className={input}>{PERMIS.map((p) => <option key={p}>{p}</option>)}</select>
            </Field>
            {text('dateExpirationPermis', 'Expiration du permis', { type: 'date' })}
            {text('dateExpirationCertificatMedical', 'Expiration du certificat médical', { type: 'date' })}
            {text('numeroCarte', 'N° carte conducteur')}
            {text('dateExpirationCarte', 'Expiration de la carte', { type: 'date' })}
          </fieldset>
          <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <legend className="mb-3 text-xs font-semibold uppercase tracking-wide text-text-muted">Emploi</legend>
            {text('dateEmbauche', "Date d'embauche", { type: 'date' })}
            <Field label="Statut" id="ch-status">
              <select id="ch-status" value={f.status} onChange={set('status')} className={input}>{STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
            </Field>
            <Field label="Véhicule assigné" id="ch-vehicule" span>
              <select id="ch-vehicule" value={f.vehiculeId} onChange={set('vehiculeId')} className={input}>
                <option value="">Aucun</option>
                {vehicules.map((v) => <option key={v.id} value={v.id}>{v.immatriculation} - {v.marque} {v.modele}{driverOf(v.id)}</option>)}
              </select>
            </Field>
          </fieldset>
        </form>
        <div className="flex justify-end gap-3 border-t border-border bg-surface-2 px-5 py-3">
          <button type="button" onClick={onClose} className="h-10 rounded-lg border border-border bg-surface px-5 text-sm font-medium text-text-primary hover:bg-surface-2">Annuler</button>
          <button type="submit" form="chauffeur-form" className="h-10 rounded-lg bg-primary px-5 text-sm font-medium text-white hover:bg-primary-hover">{chauffeur ? 'Enregistrer' : 'Ajouter'}</button>
        </div>
      </div>
    </div>
  );
}
