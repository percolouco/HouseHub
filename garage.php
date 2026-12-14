<?php
require __DIR__ . '/includes/auth.php';
require_login();
require_once __DIR__ . '/includes/i18n.php';

$pageTitle = tr('garage_page_title');
$activePage = "garage";
require __DIR__ . '/header.php';
?>

<link rel="stylesheet" href="<?= $hhAsset('/modules/garage/assets/garage.css') ?>">
<div id="toasts" class="toast-container"></div>

<!-- En-tête + sous-navigation (composant commun, comme Budget et Repas) -->
<div class="pf-container">
<div class="pf-hero">
  <div class="pf-hero-title"><h1>🚗 Garage</h1></div>
  <nav class="pf-pills">
    <button class="pf-pill nav-link active" data-page="dashboard">📊 Dashboard</button>
    <button class="pf-pill nav-link" data-page="vehicles">🚗 Véhicules</button>
    <button class="pf-pill nav-link" data-page="maintenances-all">🔧 Entretiens</button>
    <button class="pf-pill nav-link" data-page="parts">🔩 Pièces</button>
    <button class="pf-pill nav-link" data-page="compare">⚖️ Comparateur</button>
  </nav>
</div>
</div>

<!-- ── DASHBOARD ─────────────────────────────────────────────────────────── -->
<div id="page-dashboard" class="page active">
  <div class="container">
    <div class="stats-grid">
      <div class="stat-pill blue"><div class="label">Véhicules</div><div class="value" id="stat-vehicles">--</div></div>
      <div class="stat-pill green"><div class="label">Entretiens</div><div class="value" id="stat-maintenances">--</div></div>
      <div class="stat-pill amber"><div class="label">Pièces</div><div class="value" id="stat-parts">--</div></div>
      <div class="stat-pill red" title="Total = main d'œuvre + pièces, tous véhicules (Polo et pièces sans véhicule compris)"><div class="label">Total tous véhicules</div><div class="value" id="stat-cost">--</div><div class="sub" id="stat-cost-detail" style="font-size:.72rem;color:var(--text-muted);margin-top:.35rem"></div></div>
    </div>
    <div class="garage-dash-layout">
      <div class="garage-dash-main">
        <div class="card-header garage-card-header" style="margin-bottom:.75rem">
          <h2 style="font-size:1rem;font-weight:600">Mes véhicules</h2>
          <button class="btn btn-primary btn-sm" onclick="openAddVehicle()">+ Ajouter</button>
        </div>
        <div id="dashboard-vehicles" class="vehicles-grid"></div>
      </div>
      <div class="card garage-dash-aside">
        <div class="card-header"><div class="card-title">🔔 Rappels & prochains entretiens</div></div>
        <div id="reminders-list"></div>
      </div>
    </div>
  </div>
</div>

<!-- ── VÉHICULES ──────────────────────────────────────────────────────────── -->
<div id="page-vehicles" class="page">
  <div class="container">
    <div class="card-header garage-card-header" style="margin-bottom:1rem">
      <h1 style="font-size:1.2rem;font-weight:700">🚗 Mes véhicules</h1>
      <button class="btn btn-primary" onclick="openAddVehicle()">+ Ajouter un véhicule</button>
    </div>
    <div id="vehicles-grid" class="vehicles-grid"></div>
  </div>
</div>

<!-- ── DÉTAIL VÉHICULE ─────────────────────────────────────────────────────── -->
<div id="page-vehicle" class="page">
  <div class="container">
    <div style="margin-bottom:1rem">
      <button class="btn btn-secondary btn-sm" onclick="navigate('vehicles')">← Retour</button>
    </div>
    <div id="vehicle-header"></div>
    <div class="tabs garage-tabs">
      <button class="tab-btn active" data-tab="maintenances" onclick="switchTab('maintenances')">🔧 Entretiens <span id="maintenance-total" style="color:var(--muted);font-size:.78rem"></span></button>
      <button class="tab-btn" data-tab="parts" onclick="switchTab('parts')">🔩 Pièces <span id="parts-total-vehicle" style="color:var(--muted);font-size:.78rem"></span></button>
      <button class="tab-btn" data-tab="documents" onclick="switchTab('documents')">📎 Documents <span id="vehicle-docs-tab-count" style="color:var(--muted);font-size:.78rem"></span></button>
    </div>
    <div id="tab-maintenances" class="tab-pane active">
      <div class="garage-tab-actions">
        <button class="btn btn-primary btn-sm" onclick="openAddMaintenance()">+ Ajouter un entretien</button>
      </div>
      <div id="maintenance-list"></div>
    </div>
    <div id="tab-parts" class="tab-pane">
      <div class="garage-tab-actions">
        <button class="btn btn-primary btn-sm" onclick="openAddPart()">+ Ajouter une pièce</button>
      </div>
      <div id="parts-list-vehicle"></div>
    </div>
    <div id="tab-documents" class="tab-pane">
      <div class="garage-doc-upload-bar">
        <div class="form-group" style="flex:1;min-width:0;margin:0">
          <label class="form-label" for="vehicle-doc-label">Libellé (optionnel)</label>
          <input type="text" class="form-control" id="vehicle-doc-label" placeholder="Carte grise, assurance…">
        </div>
        <div class="form-group" style="margin:0;flex:1;min-width:140px">
          <label class="form-label" for="vehicle-doc-file">Fichier</label>
          <input type="file" class="form-control" id="vehicle-doc-file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt">
        </div>
        <button type="button" class="btn btn-primary btn-sm garage-doc-upload-btn" onclick="uploadVehicleDocument()">Envoyer</button>
      </div>
      <p class="garage-doc-hint">PDF, images, Office… · max 12 Mo</p>
      <div id="vehicle-documents-list"></div>
    </div>
  </div>
</div>

<!-- ── DÉTAIL ENTRETIEN ─────────────────────────────────────────────────────── -->
<div id="page-maintenance" class="page">
  <div class="container">
    <div style="margin-bottom:1rem">
      <button class="btn btn-secondary btn-sm" id="maintenance-back-btn" onclick="navigate('vehicle',{id:currentVehicleId})">← Retour au véhicule</button>
    </div>
    <div id="maintenance-detail-header"></div>

    <div class="card garage-docs-card" style="margin-top:1rem">
      <div class="card-header garage-card-header">
        <span class="card-title">📎 Documents & factures (cette révision)</span>
      </div>
      <div style="padding:0 1.25rem 1rem">
        <div class="garage-doc-upload-bar">
          <div class="form-group" style="flex:1;min-width:0;margin:0">
            <label class="form-label" for="maint-doc-label">Libellé (ex. facture garage)</label>
            <input type="text" class="form-control" id="maint-doc-label" placeholder="Facture, devis…">
          </div>
          <div class="form-group" style="margin:0;flex:1;min-width:140px">
            <label class="form-label" for="maint-doc-file">Fichier</label>
            <input type="file" class="form-control" id="maint-doc-file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt">
          </div>
          <button type="button" class="btn btn-primary btn-sm garage-doc-upload-btn" onclick="uploadMaintenanceDocument()">Envoyer</button>
        </div>
        <p class="garage-doc-hint">PDF, images… · max 12 Mo</p>
        <div id="maintenance-documents-list"></div>
      </div>
    </div>

    <div class="card" style="padding:0;margin-top:1.5rem">
      <div class="card-header">
        <span class="card-title">🔩 Pièces utilisées <span id="maint-parts-count" class="badge badge-gray" style="margin-left:.5rem"></span></span>
        <button class="btn btn-primary btn-sm" onclick="toggleInlinePartForm()">+ Ajouter une pièce</button>
      </div>
      <!-- Formulaire inline ajout pièce -->
      <div id="inline-part-form" style="display:none;background:#f8fafc;border-bottom:1px solid #e2e8f0;padding:1.25rem 1.5rem">
        <p style="font-size:.8rem;font-weight:600;color:#64748b;margin-bottom:.75rem;text-transform:uppercase;letter-spacing:.05em">🔄 Réutiliser une pièce connue</p>
        <div id="known-parts-list"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
          <div class="form-group"><label class="form-label">Nom *</label><input class="form-control" id="ipart-name" placeholder="Filtre à huile"></div>
          <div class="form-group"><label class="form-label">Référence</label><input class="form-control" id="ipart-reference" placeholder="Ex: 06A115561B" style="font-family:monospace"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:1rem">
          <div class="form-group"><label class="form-label">Marque</label><input class="form-control" id="ipart-brand" placeholder="Bosch, NGK..."></div>
          <div class="form-group">
            <label class="form-label">Prix unitaire (€)</label>
            <input class="form-control" id="ipart-price" type="number" step="0.01" value="0" oninput="updateIPriceTTC()">
            <label style="display:flex;align-items:center;gap:.4rem;margin-top:.4rem;font-size:.8rem;color:#64748b;cursor:pointer">
              <input type="checkbox" id="ipart-prix-ht" onchange="updateIPriceTTC()" style="width:14px;height:14px"> Prix HT (+20% TVA)
            </label>
            <p id="ipart-ttc-preview" style="display:none;font-size:.8rem;color:#2563eb;margin-top:.2rem;font-family:monospace"></p>
          </div>
          <div class="form-group"><label class="form-label">Quantité</label><input class="form-control" id="ipart-quantity" type="number" value="1" min="1"></div>
        </div>
        <div class="form-group"><label class="form-label">Photo (optionnel)</label><input class="form-control" id="ipart-photo" type="file" accept="image/*"></div>
        <div style="display:flex;gap:.5rem;margin-top:.5rem">
          <button class="btn btn-primary btn-sm" onclick="saveInlinePart()">+ Ajouter</button>
          <button class="btn btn-secondary btn-sm" onclick="toggleInlinePartForm()">Annuler</button>
        </div>
      </div>
      <div id="maintenance-parts-list"></div>
    </div>
  </div>
</div>

<!-- ── TOUS LES ENTRETIENS ─────────────────────────────────────────────────── -->
<div id="page-maintenances-all" class="page">
  <div class="container">
    <div class="card-header garage-card-header" style="margin-bottom:1rem">
      <div>
        <h1 style="font-size:1.2rem;font-weight:700">🔧 Tous les entretiens</h1>
        <p style="color:var(--muted);font-size:.85rem"><span id="all-maint-count">0</span> entretiens · Total : <span id="all-maint-total">--</span></p>
      </div>
    </div>
    <div id="all-maintenances-list"></div>
  </div>
</div>

<!-- ── TOUTES LES PIÈCES ──────────────────────────────────────────────────── -->
<div id="page-parts" class="page">
  <div class="container">
    <div class="card-header garage-card-header" style="margin-bottom:1rem">
      <div>
        <h1 style="font-size:1.2rem;font-weight:700">🔩 Toutes les pièces</h1>
        <p style="color:var(--muted);font-size:.85rem"><span id="all-parts-count">0</span> pièces · Total : <span id="all-parts-total">--</span></p>
      </div>
      <button class="btn btn-primary" onclick="openAddPart()">+ Ajouter une pièce</button>
    </div>
    <div id="all-parts-list"></div>
  </div>
</div>

<!-- ══ MODALS ════════════════════════════════════════════════════════════════ -->

<!-- MODAL: VEHICLE -->
<div id="modal-vehicle" class="pf-modal">
  <div class="pf-modal-content pf-modal-flush pf-modal-md garage-modal">
    <div class="pf-modal-header">
      <div class="pf-modal-title" id="modal-vehicle-title">Ajouter un véhicule</div>
      <button class="pf-modal-close" onclick="closeModal('modal-vehicle')">✕</button>
    </div>
    <div class="pf-modal-body">
      <form id="form-vehicle" onsubmit="return false">
        <input type="hidden" id="form-vehicle-id" name="id">
        <div class="form-row">
          <div class="form-group"><label class="form-label">Surnom (optionnel)</label><input class="form-control" id="vehicle-name" name="name" placeholder="Ma Clio"></div>
          <div class="form-group"><label class="form-label">Marque *</label><input class="form-control" id="vehicle-brand" name="brand" required placeholder="Renault"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Modèle *</label><input class="form-control" id="vehicle-model" name="model" required placeholder="Clio 4"></div>
          <div class="form-group"><label class="form-label">Année</label><input class="form-control" id="vehicle-year" name="year" type="number" placeholder="2019"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Immatriculation</label><input class="form-control" id="vehicle-license-plate" name="license_plate" placeholder="AB-123-CD"></div>
          <div class="form-group"><label class="form-label">Carburant</label>
            <select class="form-control" id="vehicle-fuel-type" name="fuel_type">
              <option>Essence</option><option>Diesel</option><option>Hybride</option><option>Electrique</option><option>GPL</option>
            </select>
          </div>
        </div>
        
        <div class="form-row">
          <div class="form-group"><label class="form-label">Km actuel</label><input class="form-control" id="vehicle-current-km" name="current_km" type="number" placeholder="85000"><small style="color:var(--muted)">Mis à jour à chaque entretien ajouté</small></div>
          <div class="form-group"><label class="form-label">Km à l'achat</label><input class="form-control" id="vehicle-purchase-km" name="purchase_km" type="number" placeholder="60000"></div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Conso. moy. (L/100km)</label>
            <input class="form-control" id="vehicle-consumption" name="consumption" type="number" step="0.1" min="0" placeholder="ex: 6.5">
          </div>
        </div>

        <div class="form-row">
          <div class="form-group"><label class="form-label">Date d'achat</label><input class="form-control" id="vehicle-purchase-date" name="purchase_date" type="date"></div>
          <div class="form-group"><label class="form-label">Prix d'achat (€)</label><input class="form-control" id="vehicle-purchase-price" name="purchase_price" type="number" step="0.01"></div>
        </div>
        
        <div class="form-row">
            <div class="form-group"><label class="form-label">VIN</label><input class="form-control" id="vehicle-vin" name="vin" placeholder="VF1..."></div>
            <div class="form-group"><label class="form-label">Couleur</label><input class="form-control" id="vehicle-color" name="color" placeholder="Blanc nacré"></div>
        </div>

        <div class="form-group">
          <label class="form-label">Photo</label>
          <input class="form-control" id="vehicle-photo" name="photo" type="file" accept="image/*" onchange="previewPhoto('vehicle-photo','vehicle-photo-preview')">
          <img id="vehicle-photo-preview" style="display:none;max-height:120px;margin-top:.5rem;border-radius:6px" alt="">
        </div>
        <div class="form-group"><label class="form-label">Notes</label><textarea class="form-control" id="vehicle-notes" name="notes" rows="2"></textarea></div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="closeModal('modal-vehicle')">Annuler</button>
      <button class="btn btn-primary" onclick="saveVehicle()">Enregistrer</button>
    </div>
  </div>
</div>

<!-- MODAL: MAINTENANCE -->
<div id="modal-maintenance" class="pf-modal">
  <div class="pf-modal-content pf-modal-flush pf-modal-md garage-modal">
    <div class="pf-modal-header">
      <div class="pf-modal-title" id="modal-maintenance-title">Ajouter un entretien</div>
      <button class="pf-modal-close" onclick="closeModal('modal-maintenance')">✕</button>
    </div>
    <div class="pf-modal-body">
      <form id="form-maintenance" onsubmit="return false">
        <input type="hidden" id="form-maintenance-id" name="id">
        <input type="hidden" id="maintenance-vehicle-id" name="vehicle_id">
        <div class="form-group" style="margin-bottom:.75rem"><label class="form-label">Type(s) * <small style="font-weight:400;color:var(--muted)">(plusieurs choix possibles)</small></label>
          <div class="type-chips" id="maintenance-type-box"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Date *</label><input class="form-control" id="maintenance-date" name="date" type="date" required></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Kilométrage</label><input class="form-control" id="maintenance-km" name="km" type="number" placeholder="85000"></div>
          <div class="form-group"><label class="form-label">Coût main d'œuvre (€)</label><input class="form-control" id="maintenance-cost" name="cost" type="number" step="0.01" placeholder="0"></div>
        </div>
        <div class="form-group"><label class="form-label">Description</label><textarea class="form-control" id="maintenance-description" name="description" rows="2"></textarea></div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Mécanicien</label><input class="form-control" id="maintenance-mechanic" name="mechanic"></div>
          <div class="form-group"><label class="form-label">Garage / Atelier</label><input class="form-control" id="maintenance-garage" name="garage_name"></div>
        </div>
        <div style="background:rgba(37,99,235,.05);border:1px solid rgba(37,99,235,.1);border-radius:8px;padding:1rem;margin-top:.5rem">
          <div style="font-size:.82rem;color:var(--muted);margin-bottom:.75rem;font-weight:600">🔔 Prochain entretien</div>
          <div class="form-row">
            <div class="form-group"><label class="form-label">Date prévue</label><input class="form-control" id="maintenance-next-date" name="next_date" type="date"></div>
            <div class="form-group"><label class="form-label">Kilométrage prévu</label><input class="form-control" id="maintenance-next-km" name="next_km" type="number" placeholder="95000"></div>
          </div>
        </div>
        <div class="form-group" style="margin-top:1rem"><label class="form-label">Notes</label><textarea class="form-control" id="maintenance-notes" name="notes" rows="2"></textarea></div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="closeModal('modal-maintenance')">Annuler</button>
      <button class="btn btn-primary" onclick="saveMaintenance()">Enregistrer</button>
    </div>
  </div>
</div>

<!-- ── COMPARATEUR DE COÛT (neuf / occasion / LLD / leasing) ───────────────── -->
<div id="page-compare" class="page">
  <div class="container">
    <div class="card-header garage-card-header" style="margin-bottom:1rem">
      <h1 style="font-size:1.2rem;font-weight:700">⚖️ Comparateur de coût</h1>
      <button class="btn btn-primary" id="tco-add">+ Nouveau scénario</button>
    </div>
    <p class="tco-muted">Comparez le coût réel par mois et par an d'un même véhicule acheté neuf, d'occasion, en location longue durée ou en leasing, avec tous les frais réguliers et ponctuels. Chaque scénario est enregistré par marque / modèle / année pour être retrouvé plus tard.</p>

    <div class="tco-layout">
      <div class="card tco-lib">
        <div class="tco-filters">
          <select class="form-control" id="tco-f-brand"></select>
          <select class="form-control" id="tco-f-model"></select>
          <select class="form-control" id="tco-f-year"></select>
          <select class="form-control" id="tco-f-mode"></select>
          <input class="form-control" id="tco-f-q" type="search" placeholder="Rechercher…">
        </div>
        <div class="tco-lib-head"><span>Scénarios <small id="tco-count"></small></span>
          <span><a href="#" id="tco-sel-all" onclick="return false">Tout cocher</a> · <a href="#" id="tco-sel-none" onclick="return false">Aucun</a></span></div>
        <div id="tco-list"></div>
      </div>
      <div class="tco-res">
        <div class="card"><div id="tco-result"></div></div>
        <div class="card" id="tco-chart-wrap" hidden><canvas id="tco-chart"></canvas></div>
        <p class="tco-muted">Les montants sont des estimations basées sur vos saisies. Le coût mensuel est le coût total sur la durée (dépréciation ou loyers, frais, financement, usage) divisé par le nombre de mois.</p>
      </div>
    </div>
  </div>
</div>

<!-- MODAL: PART -->
<div id="modal-part" class="pf-modal">
  <div class="pf-modal-content pf-modal-flush pf-modal-md garage-modal">
    <div class="pf-modal-header">
      <div class="pf-modal-title" id="modal-part-title">Ajouter une pièce</div>
      <button class="pf-modal-close" onclick="closeModal('modal-part')">✕</button>
    </div>
    <div class="pf-modal-body">
      <form id="form-part" onsubmit="return false">
        <input type="hidden" id="form-part-id" name="id">
        <input type="hidden" id="part-vehicle-id" name="vehicle_id">
        <input type="hidden" id="part-maintenance-id" name="maintenance_id">
        <div class="form-row">
          <div class="form-group"><label class="form-label">Nom *</label><input class="form-control" id="part-name" name="name" required placeholder="Filtre à huile"></div>
          <div class="form-group"><label class="form-label">Catégorie</label>
            <select class="form-control" id="part-category" name="category">
              <option>Moteur</option><option>Freinage</option><option>Suspension</option><option>Transmission</option><option>Embrayage</option>
              <option>Carrosserie</option><option>Electricite</option><option>Eclairage</option><option>Filtration</option>
              <option>Refroidissement</option><option>Echappement</option><option>Pneumatiques</option><option>Autre</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Marque</label><input class="form-control" id="part-brand" name="brand" placeholder="Bosch, NGK..."></div>
          <div class="form-group"><label class="form-label">Référence</label><input class="form-control" id="part-reference" name="reference"></div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Prix unitaire (€)</label>
            <input class="form-control" id="part-price" name="price" type="number" step="0.01" placeholder="12.50" oninput="updatePartPriceTTC()">
            <label style="display:flex;align-items:center;gap:.4rem;margin-top:.4rem;font-size:.8rem;color:#64748b;cursor:pointer">
              <input type="checkbox" id="part-prix-ht" onchange="updatePartPriceTTC()" style="width:14px;height:14px"> Prix HT (+20% TVA)
            </label>
            <p id="part-ttc-preview" style="display:none;font-size:.8rem;color:#2563eb;margin-top:.2rem;font-family:monospace"></p>
          </div>
          <div class="form-group"><label class="form-label">Quantité</label><input class="form-control" id="part-quantity" name="quantity" type="number" value="1" min="1"></div>
        </div>
        <div class="form-group">
          <label class="form-label">Photo</label>
          <input class="form-control" id="part-photo" name="photo" type="file" accept="image/*" onchange="previewPhoto('part-photo','part-photo-preview')">
          <img id="part-photo-preview" style="display:none;max-height:100px;margin-top:.5rem;border-radius:6px" alt="">
        </div>
        <div class="form-group"><label class="form-label">Notes</label><textarea class="form-control" id="part-notes" name="notes" rows="2"></textarea></div>
      </form>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="closeModal('modal-part')">Annuler</button>
      <button class="btn btn-primary" onclick="savePart()">Enregistrer</button>
    </div>
  </div>
</div>

<!-- MODAL: SCÉNARIO COMPARATEUR -->
<div id="modal-tco" class="pf-modal">
  <div class="pf-modal-content pf-modal-flush pf-modal-lg garage-modal tco-modal">
    <div class="pf-modal-header">
      <div class="pf-modal-title" id="tco-m-title">Nouveau scénario</div>
      <button class="pf-modal-close" id="tco-close">✕</button>
    </div>
    <div class="pf-modal-body">
      <select class="form-control" id="tco-from-vehicle" style="margin-bottom:.75rem"></select>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Marque *</label><select class="form-control" id="tco-brand"></select><input class="form-control" id="tco-brand-o" placeholder="Saisir la marque" autocomplete="off" hidden></div>
        <div class="form-group"><label class="form-label">Modèle *</label><select class="form-control" id="tco-model"></select><input class="form-control" id="tco-model-o" placeholder="Saisir le modèle" autocomplete="off" hidden></div>
        <div class="form-group"><label class="form-label">Année de mise en circulation</label><select class="form-control" id="tco-year"></select></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Nom du scénario</label><input class="form-control" id="tco-label" placeholder="ex. Clio neuve comptant"></div>
        <div class="form-group"><label class="form-label">Mode d'acquisition</label><select class="form-control" id="tco-mode"></select></div>
        <div class="form-group"><label class="form-label">Énergie</label><select class="form-control" id="tco-fuel"></select></div>
      </div>
      <div id="tco-form-fields"></div>
    </div>
    <div class="modal-footer tco-foot">
      <div id="tco-preview" class="tco-preview"></div>
      <div><button class="btn btn-secondary" id="tco-cancel">Annuler</button> <button class="btn btn-primary" id="tco-save">Enregistrer</button></div>
    </div>
  </div>
</div>

<!-- MODAL: UPLOAD PHOTO VÉHICULE -->
<div id="modal-upload-photo" class="pf-modal">
  <div class="pf-modal-content pf-modal-flush pf-modal-sm garage-modal">
    <div class="pf-modal-header">
      <div class="pf-modal-title">📷 Changer la photo</div>
      <button class="pf-modal-close" onclick="closeModal('modal-upload-photo')">✕</button>
    </div>
    <div class="pf-modal-body">
      <input type="hidden" id="upload-vehicle-id">
      <div class="form-group"><label class="form-label">Nouvelle photo</label><input class="form-control" id="upload-photo-file" type="file" accept="image/*"></div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="closeModal('modal-upload-photo')">Annuler</button>
      <button class="btn btn-primary" onclick="doUploadPhoto()">Mettre à jour</button>
    </div>
  </div>
</div>

<script src="<?= $hhAsset('/modules/budget/vendor/chart.umd.min.js') ?>"></script>
<script src="<?= $hhAsset('/modules/garage/assets/tco-calc.js') ?>"></script>
<script src="<?= $hhAsset('/modules/garage/assets/garage.js') ?>"></script>
<script src="<?= $hhAsset('/modules/garage/assets/compare.js') ?>"></script>

<?php require __DIR__ . '/footer.php'; ?>
