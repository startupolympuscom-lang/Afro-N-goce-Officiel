import React, { useState, useEffect, useMemo } from 'react';
import { useVidangeStore, Vidange, VidangeFilter } from '../../../stores/useVidangeStore';
import { useVehiculeStore } from '../../../stores/useVehiculeStore';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useChauffeurStore } from '../../../stores/useChauffeurStore';
import { useMagasinStore } from '../../../stores/useMagasinStore';
import { 
  Plus, 
  Search, 
  Droplet, 
  Trash2,
  Calendar,
  AlertTriangle,
  Edit2,
  Download
} from 'lucide-react';
import { formatMAD, formatDate } from '../../../lib/formatters';
import { motion, AnimatePresence } from 'motion/react';
import { DatePicker } from '../../../components/ui/DatePicker';
import { DocumentsField } from '../../../components/fleet/DocumentsField';
import { DocBadges } from '../../../components/fleet/DocBadges';
import { FT } from '../../../components/fleet/FleetTable';
import { cleanFleetDocs, type FleetDocRef } from '../../../lib/fleetDocuments';
import { jsPDF } from 'jspdf';

// PDF Ticket Generator for Vidange
function generateVidangePDF(v: Vidange, vehicule: any, oilTypeName: string) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, 160] // receipt roll format
  });

  // Header background
  doc.setFillColor(11, 17, 32);
  doc.rect(0, 0, 80, 25, 'F');

  // Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('FLEETOPS - VIDANGE', 40, 10, { align: 'center' });
  
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('TICKET D\'ENTRETIEN TECHNIQUE', 40, 16, { align: 'center' });

  // Reset text color to dark
  doc.setTextColor(33, 33, 33);
  doc.setFontSize(8);

  let y = 35;
  const lineSpacing = 5.5;

  // Vehicle Info Section
  doc.setFont('helvetica', 'bold');
  doc.text('DÉTAILS DU VÉHICULE', 5, y);
  doc.line(5, y + 1, 75, y + 1);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.text(`Immatriculation :`, 5, y);
  doc.setFont('helvetica', 'bold');
  doc.text(`${vehicule?.immatriculation || 'N/A'}`, 35, y);
  y += lineSpacing;

  doc.setFont('helvetica', 'normal');
  doc.text(`Marque / Modèle :`, 5, y);
  doc.setFont('helvetica', 'bold');
  doc.text(`${vehicule?.marque || ''} ${vehicule?.modele || ''}`, 35, y);
  y += lineSpacing;

  doc.setFont('helvetica', 'normal');
  doc.text(`Parc :`, 5, y);
  doc.text(`${vehicule?.parc || 'N/A'}`, 35, y);
  y += lineSpacing + 2;

  // Vidange Details Section
  doc.setFont('helvetica', 'bold');
  doc.text('DÉTAILS DE LA VIDANGE', 5, y);
  doc.line(5, y + 1, 75, y + 1);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.text(`Date d'exécution :`, 5, y);
  doc.text(`${new Date(v.date).toLocaleDateString('fr-FR')}`, 35, y);
  y += lineSpacing;

  doc.setFont('helvetica', 'normal');
  doc.text(`Type d'huile :`, 5, y);
  doc.setFont('helvetica', 'bold');
  doc.text(`${oilTypeName}`, 35, y);
  y += lineSpacing;

  if (v.quantiteHuile) {
    doc.setFont('helvetica', 'normal');
    doc.text(`Quantité d'huile :`, 5, y);
    doc.setFont('helvetica', 'bold');
    doc.text(`${v.quantiteHuile.toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} L`, 35, y);
    y += lineSpacing;
  }

  doc.setFont('helvetica', 'normal');
  doc.text(`Kilométrage actuel :`, 5, y);
  doc.setFont('helvetica', 'bold');
  doc.text(`${v.kilometrage.toLocaleString()} km`, 35, y);
  y += lineSpacing;

  doc.setFont('helvetica', 'normal');
  doc.text(`Prochaine vidange :`, 5, y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(220, 38, 38);
  doc.text(`${v.prochainKilometrage.toLocaleString()} km`, 35, y);
  doc.setTextColor(33, 33, 33);
  y += lineSpacing + 2;

  // Filters Section
  doc.setFont('helvetica', 'bold');
  doc.text('FILTRES REMPLACÉS', 5, y);
  doc.line(5, y + 1, 75, y + 1);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.text(`Filtre à Huile :`, 5, y);
  doc.setFont('helvetica', 'bold');
  doc.text(`${v.filtreHuile ? `OUI (${v.coutFiltreHuile} MAD)` : 'NON'}`, 35, y);
  y += lineSpacing;

  doc.setFont('helvetica', 'normal');
  doc.text(`Filtre à Gasoil :`, 5, y);
  doc.text(`${v.filtreGasoil ? `OUI (${v.coutFiltreGasoil} MAD)` : 'NON'}`, 35, y);
  y += lineSpacing;

  doc.setFont('helvetica', 'normal');
  doc.text(`Filtre à Air :`, 5, y);
  doc.text(`${v.filtreAir ? `OUI (${v.coutFiltreAir} MAD)` : 'NON'}`, 35, y);
  y += lineSpacing + 4;

  // Cost total
  doc.setFillColor(243, 244, 246);
  doc.rect(4, y - 2, 72, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.text('COÛT TOTAL :', 6, y + 3.5);
  doc.text(`${v.cout.toLocaleString()} MAD`, 35, y + 3.5);
  y += 12;

  // Signatures
  doc.setFontSize(7);
  doc.text('Signature Technicien', 10, y);
  doc.text('Signature Chef de Parc', 50, y);
  doc.line(10, y + 6, 30, y + 6);
  doc.line(50, y + 6, 70, y + 6);

  // Footer
  doc.setFontSize(6);
  doc.setTextColor(156, 163, 175);
  doc.text('Document généré par FleetOps. Conserver dans le véhicule.', 40, y + 11, { align: 'center' });

  // Save PDF
  doc.save(`Ticket_Vidange_${vehicule?.immatriculation || 'vehicule'}_${v.kilometrage}km.pdf`);
}

export default function VidangePage() {
  const { vidanges, oilTypes, addVidange, updateVidange, deleteVidange } = useVidangeStore();
  const vehicules = useVehiculeStore(s => s.vehicules);
  const magasinItems = useMagasinStore(s => s.items);
  const removeStock = useMagasinStore(s => s.removeStock);
  const chauffeurs = useChauffeurStore(s => s.chauffeurs);
  const user = useAuthStore(s => s.user);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filterVehicule, setFilterVehicule] = useState('');
  const [filterChauffeur, setFilterChauffeur] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  
  const [editingId, setEditingId] = useState<string | null>(null);

  const canManage = user?.role === 'super_admin' || user?.role === 'admin' || user?.role === 'chef_de_parc';

  // Form state
  const [vehiculeId, setVehiculeId] = useState('');
  const [date, setDate] = useState(new Date().toISOString());
  const [kilometrage, setKilometrage] = useState(0);
  const [prochainKilometrage, setProchainKilometrage] = useState(0);
  const [typeHuileId, setTypeHuileId] = useState('');
  
  const [coutHuile, setCoutHuile] = useState<string>('');
  const [quantiteHuile, setQuantiteHuile] = useState<string>('');
  const [coutFiltreHuile, setCoutFiltreHuile] = useState<string>('');
  const [coutFiltreGasoil, setCoutFiltreGasoil] = useState<string>('');
  const [coutFiltreAir, setCoutFiltreAir] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [documents, setDocuments] = useState<FleetDocRef[]>([]);

  const [selectedFilters, setSelectedFilters] = useState<VidangeFilter[]>([]);

  // Alarms: List of vehicles whose current kilometrage exceeds recommended prochainKilometrage
  const exceededVidangeVehicules = useMemo(() => {
    return vehicules.filter(v => {
      const vVidanges = vidanges.filter(vid => vid.vehiculeId === v.id);
      if (vVidanges.length === 0) return false;
      const latest = [...vVidanges].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
      return v.kilometrageActuel >= latest.prochainKilometrage;
    });
  }, [vehicules, vidanges]);

  useEffect(() => {
    if (typeHuileId && kilometrage) {
      const oil = oilTypes.find(o => o.id === typeHuileId);
      if (oil) {
        setProchainKilometrage(kilometrage + oil.intervalKm);
      }
    }
  }, [typeHuileId, kilometrage, oilTypes]);

  const resetForm = () => {
    setEditingId(null);
    setVehiculeId('');
    setDate(new Date().toISOString());
    setKilometrage(0);
    setProchainKilometrage(0);
    setTypeHuileId('');
    setCoutHuile('');
    setQuantiteHuile('');
    setCoutFiltreHuile('');
    setCoutFiltreGasoil('');
    setCoutFiltreAir('');
    setNotes('');
    setDocuments([]);
    setSelectedFilters([]);
  }

  const openAddForm = () => {
    resetForm();
    setIsDrawerOpen(true);
  }

  const openEditForm = (v: Vidange) => {
    setEditingId(v.id);
    setVehiculeId(v.vehiculeId);
    setDate(v.date);
    setKilometrage(v.kilometrage);
    setProchainKilometrage(v.prochainKilometrage);
    setTypeHuileId(v.typeHuileId || '');
    setCoutHuile(v.coutHuile ? String(v.coutHuile) : '');
    setQuantiteHuile(v.quantiteHuile ? String(v.quantiteHuile) : '');
    setCoutFiltreHuile(v.coutFiltreHuile ? String(v.coutFiltreHuile) : '');
    setCoutFiltreGasoil(v.coutFiltreGasoil ? String(v.coutFiltreGasoil) : '');
    setCoutFiltreAir(v.coutFiltreAir ? String(v.coutFiltreAir) : '');
    setNotes(v.notes || '');
    setDocuments(v.documents || []);
    setSelectedFilters(v.filters || []);
    setIsDrawerOpen(true);
  }

  const handleSaveVidange = (e: React.FormEvent) => {
    e.preventDefault();
    const ch = parseFloat(coutHuile) || 0;
    const filtersCost = selectedFilters.reduce((sum, f) => sum + f.prix, 0);
    
    const totalCout = ch + filtersCost;

    const data = {
      vehiculeId,
      date: new Date(date).toISOString(),
      kilometrage,
      prochainKilometrage,
      typeHuileId,
      quantiteHuile: (() => { const q = parseFloat(String(quantiteHuile).replace(',', '.')); return Number.isFinite(q) && q > 0 ? Math.round(q * 10) / 10 : undefined; })(),
      coutHuile: ch,
      filters: selectedFilters,
      cout: totalCout,
      notes,
      documents: cleanFleetDocs(documents),
    };

    if (editingId) {
      updateVidange(editingId, data);
    } else {
      addVidange(data);
      selectedFilters.forEach(f => {
        if (f.source === 'magasin' && f.magasinItemId) {
          removeStock(f.magasinItemId, 1, `Vidange sur ${vehicules.find(v => v.id === vehiculeId)?.immatriculation || 'vehicule'}`, vehiculeId);
        }
      });
      // Automatically update the vehicle's kilometrageActuel on new vidange
      useVehiculeStore.getState().updateVehicule(vehiculeId, { kilometrageActuel: kilometrage });
    }
    
    setIsDrawerOpen(false);
    resetForm();
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Êtes-vous sûr de vouloir supprimer cette vidange ?')) {
      deleteVidange(id);
    }
  };

  const filteredVidanges = useMemo(() => {
    return vidanges.filter(v => {
      const vehicule = vehicules.find(veh => veh.id === v.vehiculeId);
      
      const searchLower = search.toLowerCase();
      const matchesSearch = !search || 
        vehicule?.immatriculation.toLowerCase().includes(searchLower) ||
        vehicule?.marque.toLowerCase().includes(searchLower) ||
        vehicule?.modele.toLowerCase().includes(searchLower);
        
      if (!matchesSearch) return false;

      if (filterVehicule && v.vehiculeId !== filterVehicule) return false;

      if (filterChauffeur) {
        const hasChauffeur = vehicule?.chauffeurAssigneId === filterChauffeur;
        if (!hasChauffeur) return false;
      }

      if (filterStartDate) {
        const vDate = new Date(v.date);
        const startDate = new Date(filterStartDate);
        startDate.setHours(0, 0, 0, 0);
        if (vDate < startDate) return false;
      }
      if (filterEndDate) {
        const vDate = new Date(v.date);
        const endDate = new Date(filterEndDate);
        endDate.setHours(23, 59, 59, 999);
        if (vDate > endDate) return false;
      }

      return true;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [vidanges, vehicules, search, filterVehicule, filterChauffeur, filterStartDate, filterEndDate]);

  const [capaciteMoyenne, setCapaciteMoyenne] = useState<number>(30); // Default 30L per truck
  const [litersHuileBrulee, setLitersHuileBrulee] = useState<number>(filteredVidanges.length * capaciteMoyenne);

  useEffect(() => {
    // Litres entered on each vidange; the average capacity only fills in for entries without a quantity.
    setLitersHuileBrulee(Math.round(filteredVidanges.reduce((s, v) => s + (v.quantiteHuile || capaciteMoyenne), 0) * 10) / 10);
  }, [filteredVidanges, capaciteMoyenne]);

  const addFilter = () => {
    setSelectedFilters([...selectedFilters, {
      id: Math.random().toString(36).substring(2, 9),
      type: 'air',
      prix: 0,
      source: 'externe',
    }]);
  };

  const updateFilter = (index: number, updates: Partial<VidangeFilter>) => {
    const newFilters = [...selectedFilters];
    if (updates.source === 'magasin' && updates.magasinItemId) {
      const item = magasinItems.find(i => i.id === updates.magasinItemId);
      if (item) {
         updates.prix = item.unitPrice;
         updates.name = item.name;
      }
    } else if (updates.source === 'externe') {
       if (!newFilters[index].name) {
         updates.name = '';
       }
    }
    
    newFilters[index] = { ...newFilters[index], ...updates };
    setSelectedFilters(newFilters);
  };

  const removeFilter = (index: number) => {
    const newFilters = [...selectedFilters];
    newFilters.splice(index, 1);
    setSelectedFilters(newFilters);
  };

  return (
    <div className="space-y-6 relative h-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary flex items-center gap-3">
            Gestion des Vidanges
          </h1>
          <p className="text-text-secondary mt-1">Suivi des changements d'huile et entretiens réguliers</p>
        </div>
        
        <div className="flex items-center gap-3">
          {canManage && (
            <button 
              onClick={openAddForm}
              className="bg-primary hover:bg-primary-hover text-white px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouvelle Vidange</span>
            </button>
          )}
        </div>
      </div>

      {/* ALERTE VIDANGE DÉPASSÉ */}
      {exceededVidangeVehicules.length > 0 && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-600 rounded-xl p-4 flex items-start gap-4 animate-in slide-in-from-top duration-500 shadow-sm">
          <div className="p-2 bg-red-500/20 rounded-lg text-red-600 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-red-600 uppercase tracking-widest leading-none mb-1.5">🚨 Alerte Vidange Dépassé</h3>
            <p className="text-xs text-text-primary font-bold mb-1.5">
              Les véhicules suivants ont dépassé le kilométrage recommandé pour leur prochaine vidange :
            </p>
            <ul className="text-xs list-disc pl-4 space-y-1 text-text-secondary font-medium">
              {exceededVidangeVehicules.map(v => {
                const vVidanges = vidanges.filter(vid => vid.vehiculeId === v.id);
                const latest = [...vVidanges].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
                return (
                  <li key={v.id}>
                    Le camion <span className="font-bold text-red-600">{v.immatriculation}</span> ({v.marque} {v.modele}) - Kilométrage actuel: <span className="font-bold">{v.kilometrageActuel.toLocaleString()} km</span> (Vidange conseillée à: <span className="font-bold text-red-600">{latest?.prochainKilometrage.toLocaleString()} km</span>)
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {canManage && (
        <div className="bg-surface border border-border rounded-xl shadow-sm p-6 flex flex-col sm:flex-row items-center gap-6">
          <div className="p-4 bg-primary/10 rounded-full text-primary">
            <Droplet className="w-8 h-8" />
          </div>
          <div className="flex-1">
             <h3 className="text-lg font-bold text-text-primary">Calculateur Huile Brûlée</h3>
             <p className="text-sm text-text-secondary">Huile usagée des {filteredVidanges.length} vidange(s) affichée(s) : quantités saisies, et capacité moyenne pour celles sans quantité ({filteredVidanges.filter(v => !v.quantiteHuile).length}).</p>
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 sm:border-l sm:border-border sm:pl-6">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1">Capacité moyenne (L, si non saisie)</label>
              <input 
                type="number"
                value={capaciteMoyenne}
                onChange={e => setCapaciteMoyenne(parseFloat(e.target.value) || 0)}
                className="w-32 h-11 px-3 bg-surface border border-border rounded-lg outline-none focus:border-primary text-sm font-medium"
              />
            </div>
            <div className="text-right">
              <div className="text-xs font-medium text-text-secondary mb-1">Stock Estimé</div>
              <div className="text-2xl font-bold text-primary">{litersHuileBrulee.toLocaleString()} L</div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-surface border border-border rounded-xl shadow-sm">
        <div className="p-4 border-b border-border flex flex-col gap-4 bg-surface-2/50 rounded-t-xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
            {/* Search Input */}
            <div className="relative w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input
                type="text"
                placeholder="Immatriculation, marque..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 h-10 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
              />
            </div>

            {/* Vehicle Select */}
            <div>
              <select
                value={filterVehicule}
                onChange={(e) => setFilterVehicule(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
              >
                <option value="">Tous les véhicules</option>
                {vehicules.map(v => (
                  <option key={v.id} value={v.id}>{v.immatriculation} - {v.marque} {v.modele}</option>
                ))}
              </select>
            </div>

            {/* Driver Select */}
            <div>
              <select
                value={filterChauffeur}
                onChange={(e) => setFilterChauffeur(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
              >
                <option value="">Tous les chauffeurs</option>
                {chauffeurs.map(c => (
                  <option key={c.id} value={c.id}>{c.prenom} {c.nom}</option>
                ))}
              </select>
            </div>

            {/* Date range - Start */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-text-secondary font-medium shrink-0">Du</span>
              <input
                type="date"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                className="w-full h-10 px-2 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
              />
            </div>

            {/* Date range - End */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-text-secondary font-medium shrink-0">Au</span>
              <input
                type="date"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                className="w-full h-10 px-2 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all text-sm"
              />
            </div>
          </div>

          {/* Reset Filters action */}
          {(search || filterVehicule || filterChauffeur || filterStartDate || filterEndDate) && (
            <div className="flex justify-end">
              <button
                onClick={() => {
                  setSearch('');
                  setFilterVehicule('');
                  setFilterChauffeur('');
                  setFilterStartDate('');
                  setFilterEndDate('');
                }}
                className="text-xs text-primary hover:underline font-bold"
              >
                Réinitialiser tous les filtres
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className={FT.table}>
            <thead className={FT.head}>
              <tr>
                <th className={`${FT.th} hidden sm:table-cell`}>Date</th>
                <th className={FT.th}>Véhicule</th>
                <th className={`${FT.th} hidden xl:table-cell`}>Huile & filtres</th>
                <th className={`${FT.th} hidden xl:table-cell text-right`}>Kilométrage</th>
                <th className={`${FT.th} hidden sm:table-cell text-right`}>Prochaine vidange</th>
                <th className={`${FT.th} hidden sm:table-cell text-right`}>Coût</th>
                {canManage && <th className={`${FT.th} text-right`}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody className={FT.body}>
              {filteredVidanges.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 7 : 6} className="px-4 py-12 text-center text-text-secondary">
                    <Droplet className="w-12 h-12 mx-auto text-border-strong mb-4" />
                    <p className="text-lg font-medium text-text-primary">Aucune vidange enregistrée</p>
                    <p className="text-sm">Créez une nouvelle vidange pour commencer le suivi.</p>
                  </td>
                </tr>
              ) : (
                filteredVidanges.map(v => {
                  const vehicule = vehicules.find(veh => veh.id === v.vehiculeId);
                  const oilType = oilTypes.find(o => o.id === v.typeHuileId);
                  
                  // Only check for exceedance if this is the absolute latest vidange for this vehicle
                  const vVidanges = vidanges.filter(vid => vid.vehiculeId === v.vehiculeId);
                  const latestVidange = [...vVidanges].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
                  const isLatest = latestVidange && latestVidange.id === v.id;

                  // Check if close to next vidange (less than 1000km away)
                  const isCloseToNext = isLatest && vehicule && v.prochainKilometrage && 
                    (vehicule.kilometrageActuel >= v.prochainKilometrage - 1000);
                  const isOverdue = isLatest && vehicule && v.prochainKilometrage && 
                    (vehicule.kilometrageActuel >= v.prochainKilometrage);

                  return (
                    <tr key={v.id} className={FT.row}>
                      <td className={`${FT.td} hidden whitespace-nowrap text-text-secondary sm:table-cell`}>{formatDate(v.date)}</td>
                      <td className={FT.td}>
                        <div className="whitespace-nowrap font-bold text-text-primary">{vehicule?.immatriculation}</div>
                        <div className="text-text-muted text-xs">{vehicule?.marque} {vehicule?.modele}</div>
                        <div className="mt-0.5 text-xs text-text-secondary xl:hidden">{oilType?.name || 'Standard'}{v.quantiteHuile ? ` · ${v.quantiteHuile.toLocaleString('fr-FR')} L` : ''}</div>
                        <div className="mt-0.5 text-xs text-text-secondary sm:hidden">{formatDate(v.date)} · <span className="font-semibold text-text-primary">{formatMAD(v.cout)}</span></div>
                        <div className={`mt-0.5 text-xs font-semibold sm:hidden ${isOverdue ? 'text-danger' : isCloseToNext ? 'text-warning' : 'text-success'}`}>Prochaine : {v.prochainKilometrage.toLocaleString('fr-FR')} km</div>
                      </td>
                      <td className={`${FT.td} hidden xl:table-cell`}>
                        <div className="text-text-primary font-medium">{oilType?.name || 'Standard'}{v.quantiteHuile ? <span className="ml-1.5 font-normal text-text-secondary">· {v.quantiteHuile.toLocaleString('fr-FR')} L</span> : null}</div>
                        <div className="text-xs text-text-muted flex gap-1 mt-0.5 flex-wrap">
                          {v.filters?.length ? v.filters.map(f => (
                            <span key={f.id} className="px-1.5 bg-surface-2 rounded">{f.name || f.type}</span>
                          )) : null}
                          {/* Fallbacks for older data */}
                          {v.filtreHuile && !v.filters?.length && <span className="px-1.5 bg-surface-2 rounded">F.Huile</span>}
                          {v.filtreGasoil && !v.filters?.length && <span className="px-1.5 bg-surface-2 rounded">F.Gas</span>}
                          {v.filtreAir && !v.filters?.length && <span className="px-1.5 bg-surface-2 rounded">F.Air</span>}
                        </div>
                      </td>
                      <td className={`${FT.td} ${FT.num} hidden font-medium xl:table-cell`}>{v.kilometrage.toLocaleString('fr-FR')} km</td>
                      <td className={`${FT.td} hidden text-right sm:table-cell`}>
                        <div className={`whitespace-nowrap font-bold inline-flex items-center gap-1.5 ${isOverdue ? 'text-danger' : isCloseToNext ? 'text-warning' : 'text-success'}`}>
                          {v.prochainKilometrage.toLocaleString()} km
                          {(isCloseToNext || isOverdue) && <AlertTriangle className="w-4 h-4" />}
                        </div>
                        {vehicule && (isCloseToNext || isOverdue) && (
                           <div className="text-xs text-text-muted mt-0.5 whitespace-nowrap">
                             (Actuel: {vehicule.kilometrageActuel.toLocaleString()})
                           </div>
                        )}
                      </td>
                      <td className={`${FT.td} hidden text-right font-bold text-text-primary sm:table-cell`}>
                        <span className="whitespace-nowrap tabular-nums">{formatMAD(v.cout)}</span>
                        <DocBadges docs={v.documents} className="mt-1 justify-end" />
                      </td>
                      {canManage && (
                        <td className={`${FT.td} text-right`}>
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => generateVidangePDF(v, vehicule, oilType?.name || 'Standard')}
                              className="p-1.5 sm:p-2 text-text-muted hover:text-success hover:bg-success/10 rounded-lg transition-colors"
                              title="Télécharger Ticket PDF"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                             <button
                              onClick={() => openEditForm(v)}
                              className="p-1.5 sm:p-2 text-text-muted hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                              title="Modifier"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(v.id)}
                              className="p-1.5 sm:p-2 text-text-muted hover:text-error hover:bg-error/10 rounded-lg transition-colors"
                              title="Supprimer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drawer Overlay */}
      <AnimatePresence>
        {isDrawerOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDrawerOpen(false)}
              className="fixed inset-0 bg-black/50 z-40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed top-0 right-0 h-full w-full max-w-md bg-surface shadow-2xl z-50 flex flex-col border-l border-border"
            >
              <div className="p-6 border-b border-border flex items-center justify-between bg-surface">
                <h2 className="text-xl font-bold text-text-primary flex items-center gap-2">
                  <Droplet className="w-5 h-5 text-primary" />
                  {editingId ? 'Modifier Vidange' : 'Nouvelle Vidange'}
                </h2>
                <button 
                  onClick={() => setIsDrawerOpen(false)}
                  className="p-2 text-text-muted hover:text-text-primary hover:bg-surface-2 rounded-md transition-colors"
                >
                  ✕
                </button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6">
                <form id="add-vidange-form" onSubmit={handleSaveVidange} className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-1">Véhicule</label>
                    <select 
                      required
                      value={vehiculeId}
                      onChange={e => setVehiculeId(e.target.value)}
                      className="w-full h-11 px-4 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                    >
                      <option value="">Sélectionner un véhicule...</option>
                      {vehicules.map(v => (
                        <option key={v.id} value={v.id}>{v.immatriculation} - {v.marque} {v.modele}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-1">Date</label>
                    <DatePicker
                      value={date}
                      onChange={setDate}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-1">Type d'huile</label>
                     <select 
                      value={typeHuileId}
                      onChange={e => setTypeHuileId(e.target.value)}
                      className="w-full h-11 px-4 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                    >
                      <option value="">Standard (Sans intervalle auto)</option>
                      {oilTypes.map(o => (
                        <option key={o.id} value={o.id}>{o.name} ({o.intervalKm} km)</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="vidange-litres" className="block text-sm font-medium text-text-primary mb-1">Quantité d'huile (litres)</label>
                    <div className="relative">
                      <input
                        id="vidange-litres"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.1"
                        value={quantiteHuile}
                        onChange={e => setQuantiteHuile(e.target.value)}
                        placeholder="Ex : 32"
                        className="w-full h-11 pl-4 pr-10 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                      />
                      <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-text-muted">L</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-text-primary mb-1">Kilométrage actuel</label>
                      <input 
                        type="number" 
                        required
                        min="0"
                        value={kilometrage}
                        onChange={e => setKilometrage(parseInt(e.target.value) || 0)}
                        className="w-full h-11 px-4 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" 
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-text-primary mb-1">Prochaine vidange (km)</label>
                      <input 
                        type="number" 
                        required
                        min="0"
                        value={prochainKilometrage}
                        onChange={e => setProchainKilometrage(parseInt(e.target.value) || 0)}
                        className="w-full h-11 px-4 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" 
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-border">
                     <h3 className="text-sm font-bold text-text-primary mb-3">Sélection des Filtres à Remplacer</h3>
                     
                     <div className="space-y-4 mb-4">
                       {selectedFilters.map((filter, index) => (
                         <div key={filter.id} className="p-3 border rounded-lg bg-surface-50 space-y-3">
                           <div className="flex items-center justify-between">
                             <select value={filter.source} onChange={e => updateFilter(index, { source: e.target.value as any, magasinItemId: '' })} className="h-9 px-2 text-sm border rounded bg-white">
                               <option value="externe">Achat Externe</option>
                               <option value="magasin">Depuis Magasin (Stock)</option>
                             </select>
                             <button type="button" onClick={() => removeFilter(index)} className="text-red-500 p-1"><Trash2 className="w-4 h-4" /></button>
                           </div>
                           
                           {filter.source === 'magasin' ? (
                             <select value={filter.magasinItemId || ''} onChange={e => updateFilter(index, { magasinItemId: e.target.value })} className="w-full h-9 px-2 text-sm border rounded bg-white">
                               <option value="">Sélectionner dans le magasin...</option>
                               {magasinItems.map(item => (
                                 <option key={item.id} value={item.id}>{item.name} ({item.quantity} en stock) - {item.unitPrice} MAD</option>
                               ))}
                             </select>
                           ) : (
                             <div className="flex gap-2">
                               <input 
                                 type="text" 
                                 placeholder="Nom du filtre" 
                                 value={filter.name || ''} 
                                 onChange={e => updateFilter(index, { name: e.target.value })} 
                                 className="flex-1 h-9 px-2 text-sm border rounded bg-white"
                               />
                               <select value={filter.type} onChange={e => updateFilter(index, { type: e.target.value as any })} className="w-24 h-9 px-2 text-sm border rounded bg-white">
                                 <option value="air">Air</option>
                                 <option value="gasoil">Gasoil</option>
                                 <option value="huile">Huile</option>
                                 <option value="habitacle">Habitacle</option>
                                 <option value="autre">Autre</option>
                               </select>
                               <input 
                                 type="number" 
                                 placeholder="Prix (MAD)" 
                                 value={filter.prix || ''} 
                                 onChange={e => updateFilter(index, { prix: Number(e.target.value) })} 
                                 className="w-24 h-9 px-2 text-sm border rounded bg-white"
                               />
                             </div>
                           )}
                         </div>
                       ))}
                       <button type="button" onClick={addFilter} className="w-full py-2 border-2 border-dashed rounded-lg text-sm font-medium text-text-secondary hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2 bg-surface">
                         <Plus className="w-4 h-4" /> Ajouter un filtre
                       </button>
                     </div>

                     <h3 className="text-sm font-bold text-text-primary mb-3 pt-2 border-t border-border/50">Saisie des Coûts</h3>
                     <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-medium text-text-secondary mb-1">Huile Vidange (MAD)</label>
                          <input 
                            type="number" 
                            step="any"
                            value={coutHuile}
                            onChange={e => setCoutHuile(e.target.value)}
                            placeholder="0.00" 
                            className="w-full h-10 px-3 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all" 
                          />
                        </div>
                     </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-text-primary mb-1">Notes (optionnel)</label>
                    <textarea 
                      rows={2} 
                      value={notes}
                      onChange={e => setNotes(e.target.value)}
                      className="w-full p-3 rounded-lg border border-border bg-surface focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all resize-none text-sm" 
                      placeholder="Remarques..."
                    ></textarea>
                  </div>

                  <DocumentsField value={documents} onChange={setDocuments} defaultDate={date ? String(date).slice(0, 10) : undefined} />
                  
                  <div className="p-3 bg-surface-2 rounded-lg border border-border flex justify-between items-center">
                    <span className="text-sm font-medium text-text-secondary">Total Estimé</span>
                    <span className="text-lg font-bold text-primary">
                      {formatMAD(
                        (parseFloat(coutHuile) || 0) + 
                        selectedFilters.reduce((sum, f) => sum + f.prix, 0)
                      )}
                    </span>
                  </div>
                </form>
              </div>

              <div className="p-6 border-t border-border bg-surface-2 flex gap-3">
                <button 
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex-1 h-11 bg-surface border border-border hover:bg-surface-2 text-text-primary rounded-lg font-medium transition-colors"
                >
                  Annuler
                </button>
                <button 
                  type="submit"
                  form="add-vidange-form"
                  className="flex-1 h-11 bg-primary hover:bg-primary-hover text-white rounded-lg font-medium transition-colors"
                >
                  Enregistrer
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
