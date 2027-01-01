import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Calendar, Plus, Trash2, CheckCircle2, XCircle, FileText, AlertTriangle, Pencil, User } from 'lucide-react';
import { useChauffeurStore } from '../../stores/useChauffeurStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { TypeDocument } from '../../types';
import { formatDate } from '../../lib/formatters';
import { DatePicker } from '../../components/ui/DatePicker';
import { useVehiculeStore } from '../../stores/useVehiculeStore';
import { useCarburantStore } from '../../stores/useCarburantStore';
import { useMissionStore } from '../../stores/useMissionStore';
import { useInfractionStore } from '../../stores/useInfractionStore';
import { addMonths, monthLabel } from '../../lib/fleetReports';
import { formatMAD } from '../../lib/formatters';
import { alertText, assignedVehicle, daysUntil, driverActivity, driverAlerts, seniority, thisMonth } from './driverInfo';

interface ChauffeurDetailsModalProps {
  chauffeurId: string;
  onClose: () => void;
  /** Opens the edit form (admins). */
  onEdit?: () => void;
}

export function ChauffeurDetailsModal({ chauffeurId, onClose, onEdit }: ChauffeurDetailsModalProps) {
  const { chauffeurs } = useChauffeurStore();
  const { documents, addDocument, deleteDocument } = useDocumentStore();
  
  const chauffeur = chauffeurs.find(c => c.id === chauffeurId);
  const chauffeurDocuments = documents.filter(d => d.entiteId === chauffeurId && d.entiteType === 'chauffeur');

  const [activeTab, setActiveTab] = useState<'profil' | 'documents'>('profil');
  const vehicules = useVehiculeStore((s) => s.vehicules);
  const tickets = useCarburantStore((s) => s.tickets);
  const missions = useMissionStore((s) => s.missions);
  const infractions = useInfractionStore((s) => s.infractions);
  const [isSubmitting, setIsSubmitting] = useState(false); // before the early return: hooks always run in the same order

  // Document form state
  const [docType, setDocType] = useState<TypeDocument>('permis_conduire');
  const [docRef, setDocRef] = useState('');
  const [docDateEmission, setDocDateEmission] = useState('');
  const [docDateExpiration, setDocDateExpiration] = useState('');
  const [docFichierUrl, setDocFichierUrl] = useState('');

  if (!chauffeur) return null;

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docDateEmission || !docDateExpiration) return;

    setIsSubmitting(true);
    try {
      await addDocument({
        entiteId: chauffeurId,
        entiteType: 'chauffeur',
        type: docType,
        reference: docRef,
        dateEmission: docDateEmission,
        dateExpiration: docDateExpiration,
        fichierUrl: docFichierUrl,
      });

      setDocRef('');
      setDocDateEmission('');
      setDocDateExpiration('');
      setDocFichierUrl('');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="bg-surface w-full max-w-3xl rounded-2xl shadow-xl border border-border overflow-hidden flex flex-col max-h-[90vh]"
        >
          <div className="p-6 border-b border-border flex items-center justify-between bg-surface-2">
            <div>
              <h2 className="text-xl font-bold text-text-primary">
                {chauffeur.prenom} {chauffeur.nom}
              </h2>
              <p className="text-sm text-text-secondary mt-1">CIN: {chauffeur.cin}</p>
            </div>
            <div className="flex items-center gap-1">
              {onEdit && (
                <button onClick={onEdit} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-text-primary hover:bg-surface-2">
                  <Pencil className="h-4 w-4" /> Modifier
                </button>
              )}
              <button
                onClick={onClose}
                aria-label="Fermer"
                className="p-2 text-text-muted hover:text-text-primary hover:bg-surface rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex border-b border-border px-6 bg-surface-2">
            <button
              onClick={() => setActiveTab('profil')}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                activeTab === 'profil' ? 'border-primary text-primary' : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              <User className="w-4 h-4" />
              Profil
            </button>
            <button
              onClick={() => setActiveTab('documents')}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                activeTab === 'documents'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-text-secondary hover:text-text-primary'
              }`}
            >
              <FileText className="w-4 h-4" />
              Documents ({chauffeurDocuments.length})
            </button>
          </div>

          <div className="p-6 overflow-y-auto flex-1">
            {activeTab === 'profil' && (() => {
              const vehicule = assignedVehicle(chauffeur, vehicules);
              const alerts = driverAlerts(chauffeur, documents, 60);
              const months = [0, 1, 2].map((i) => addMonths(thisMonth(), -i));
              const recent = missions.filter((m) => m.chauffeurId === chauffeur.id)
                .sort((a, b) => (b.dateDepartReelle || b.dateDepartPlanifiee).localeCompare(a.dateDepartReelle || a.dateDepartPlanifiee)).slice(0, 5);
              const exp = (d?: string) => {
                const n = daysUntil(d);
                if (n === null) return <span className="text-text-muted">Non renseignée</span>;
                return <span className={n < 0 ? 'font-semibold text-danger' : n <= 30 ? 'font-semibold text-warning' : ''}>{formatDate(d!)}{n < 0 ? ' (expiré)' : n <= 30 ? ` (dans ${n} j)` : ''}</span>;
              };
              const info: [string, React.ReactNode][] = [
                ['Téléphone', chauffeur.telephone], ['Email', chauffeur.email || '—'], ['Adresse', chauffeur.adresse || '—'],
                ["Contact d'urgence", [chauffeur.contactUrgenceNom, chauffeur.contactUrgenceTel].filter(Boolean).join(' · ') || '—'],
                ['Véhicule assigné', vehicule ? `${vehicule.immatriculation} - ${vehicule.marque} ${vehicule.modele}` : 'Aucun'],
                ['Embauche', chauffeur.dateEmbauche ? `${formatDate(chauffeur.dateEmbauche)} (${seniority(chauffeur.dateEmbauche)})` : '—'],
                ['Permis', `${chauffeur.categoriePermis}${chauffeur.numeroPermis ? ` · n° ${chauffeur.numeroPermis}` : ''}`],
                ['Expiration du permis', exp(chauffeur.dateExpirationPermis)],
                ['Certificat médical', exp(chauffeur.dateExpirationCertificatMedical)],
                ['Carte conducteur', chauffeur.numeroCarte || chauffeur.dateExpirationCarte ? <>{chauffeur.numeroCarte ? `n° ${chauffeur.numeroCarte} · ` : ''}{exp(chauffeur.dateExpirationCarte)}</> : '—'],
              ];
              return (
                <div className="space-y-6">
                  {alerts.length > 0 && (
                    <div className="space-y-1 rounded-xl border border-warning/30 bg-warning/5 p-3">
                      {alerts.map((a) => <p key={`${a.label}${a.date}`} className={`flex items-center gap-2 text-sm font-medium ${a.days < 0 ? 'text-danger' : 'text-warning'}`}><AlertTriangle className="h-4 w-4 shrink-0" />{alertText(a)}</p>)}
                    </div>
                  )}
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                    {info.map(([k, v]) => <div key={k}><dt className="text-xs text-text-muted">{k}</dt><dd className="text-sm text-text-primary">{v}</dd></div>)}
                  </dl>
                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-text-primary">Activité des 3 derniers mois</h3>
                    <div className="overflow-hidden rounded-xl border border-border">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-border bg-surface-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                          <tr><th className="px-3 py-2">Mois</th><th className="px-3 py-2 text-right">Missions</th><th className="px-3 py-2 text-right">Km</th><th className="hidden px-3 py-2 text-right sm:table-cell">Carburant</th><th className="px-3 py-2 text-right">Infractions</th></tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {months.map((m) => {
                            const a = driverActivity(chauffeur.id, m, tickets, missions, infractions);
                            return (
                              <tr key={m}>
                                <td className="px-3 py-2 font-medium text-text-primary">{monthLabel(m)}{m === thisMonth() ? <span className="ml-1 text-xs font-normal text-text-muted">(en cours)</span> : null}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{a.done}/{a.missions}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{new Intl.NumberFormat('fr-FR').format(a.km)}</td>
                                <td className="hidden px-3 py-2 text-right tabular-nums sm:table-cell">{a.pleins} · {a.litres} L</td>
                                <td className={`px-3 py-2 text-right tabular-nums ${a.infractions ? 'text-danger' : ''}`}>{a.infractions}{a.amendes ? ` · ${formatMAD(a.amendes)}` : ''}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-text-primary">Dernières missions</h3>
                    {recent.length === 0 ? <p className="text-sm text-text-muted">Aucune mission enregistrée.</p> : (
                      <ul className="divide-y divide-border rounded-xl border border-border">
                        {recent.map((m) => (
                          <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                            <span className="min-w-0 truncate text-text-primary">{m.depart} → {m.destination}</span>
                            <span className="shrink-0 text-xs text-text-muted">{formatDate(m.dateDepartReelle || m.dateDepartPlanifiee)} · {{ planifiee: 'Planifiée', en_cours: 'En cours', terminee: 'Terminée', annulee: 'Annulée' }[m.status] || m.status}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })()}
            {activeTab === 'documents' && (
              <div className="space-y-6">
                <form onSubmit={handleAddDocument} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-text-primary mb-1">Type de document</label>
                    <select
                      value={docType}
                      onChange={(e) => setDocType(e.target.value as TypeDocument)}
                      className="w-full h-10 px-3 rounded-lg border border-border bg-surface text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    >
                      <option value="permis_conduire">Permis de conduire</option>
                      <option value="visite_medicale">Visite Médicale</option>
                      <option value="formation_continue">Formation Continue</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-text-primary mb-1">Référence (Optionnel)</label>
                    <input
                      type="text"
                      value={docRef}
                      onChange={(e) => setDocRef(e.target.value)}
                      placeholder="Ex: PER-2024-001"
                      className="w-full h-10 px-3 rounded-lg border border-border bg-surface text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-1">Date d'émission</label>
                    <DatePicker
                      value={docDateEmission}
                      onChange={setDocDateEmission}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-1">Date d'expiration</label>
                    <DatePicker
                      value={docDateExpiration}
                      onChange={setDocDateExpiration}
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-text-primary mb-1">Document scanné (Optionnel)</label>
                    <div className="relative border-2 border-dashed border-border rounded-lg p-4 text-center hover:bg-surface-2 transition-colors cursor-pointer">
                      <input 
                        type="file" 
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setDocFichierUrl(reader.result as string);
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                      {docFichierUrl ? (
                        <div className="flex items-center justify-center gap-2 text-primary">
                          <CheckCircle2 className="w-5 h-5" />
                          <span className="text-sm font-medium">Fichier prêt</span>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-2 text-text-muted">
                          <FileText className="w-5 h-5" />
                          <span className="text-sm">Cliquez pour uploader (PDF, Image)</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="sm:col-span-2 flex justify-end mt-2">
                    <button 
                      type="submit"
                      disabled={isSubmitting}
                      className={`h-10 px-4 bg-primary hover:bg-primary-hover text-white rounded-lg font-medium transition-colors flex items-center gap-2 ${isSubmitting ? 'opacity-70 cursor-not-allowed' : ''}`}
                    >
                      {isSubmitting ? (
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                      {isSubmitting ? 'Enregistrement...' : 'Ajouter le document'}
                    </button>
                  </div>
                </form>

                <div className="border border-border rounded-xl overflow-hidden">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-surface-2 text-text-secondary font-medium border-b border-border">
                      <tr>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Référence</th>
                        <th className="px-4 py-3">Expiration</th>
                        <th className="px-4 py-3">Statut</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {chauffeurDocuments.length > 0 ? (
                        chauffeurDocuments.map((doc) => (
                          <tr key={doc.id}>
                            <td className="px-4 py-3 font-medium text-text-primary capitalize">{doc.type.replace('_', ' ')}</td>
                            <td className="px-4 py-3 text-text-secondary">{doc.reference || '-'}</td>
                            <td className="px-4 py-3 text-text-secondary">
                              <div className="flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5" />
                                {formatDate(doc.dateExpiration)}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              {doc.status === 'valide' && (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-success/10 text-success text-xs font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Valide
                                </span>
                              )}
                              {doc.status === 'expire_bientot' && (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-warning/10 text-warning text-xs font-medium">
                                  <AlertTriangle className="w-3.5 h-3.5" /> Expire bientôt
                                </span>
                              )}
                              {doc.status === 'expire' && (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-danger/10 text-danger text-xs font-medium">
                                  <XCircle className="w-3.5 h-3.5" /> Expiré
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-2">
                                {doc.fichierUrl && (
                                  <a 
                                    href={doc.fichierUrl} 
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                    className="p-1.5 text-primary hover:bg-primary/10 rounded-md transition-colors"
                                    title="Voir le document"
                                  >
                                    <FileText className="w-4 h-4" />
                                  </a>
                                )}
                                <button
                                  onClick={() => deleteDocument(doc.id)}
                                  className="p-1.5 text-text-muted hover:text-danger hover:bg-danger/10 rounded-md transition-colors"
                                  title="Supprimer le document"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-text-muted">
                            Aucun document enregistré.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
