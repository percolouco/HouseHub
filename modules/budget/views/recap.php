<?php
// modules/budget/views/recap.php

// 1. Récupération des Catégories dynamiques
$stmtCats = $pdo->query("SELECT code, label, icon, type FROM pf_budget_categories ORDER BY type DESC, label ASC");
$dbCategories = $stmtCats->fetchAll(PDO::FETCH_ASSOC);

// 2. Récupération des Salaires/Mensualités configurés (Revenus automatiques)
$currentYear = isset($_GET['y']) ? (int)$_GET['y'] : date('Y');
require_once __DIR__ . '/../includes/budget_year.php';
require_once __DIR__ . '/../includes/budget_months.php';
budgetEnsureSalaryYear($pdo, (int)$currentYear);
$stmtSalaries = $pdo->prepare("SELECT id, person, mensualite FROM pf_salary_config WHERE year = ?");
$stmtSalaries->execute([$currentYear]);
$salaries = $stmtSalaries->fetchAll(PDO::FETCH_ASSOC);

// 3. Récupération des Items du Budget (Charges Fixes et Estimations)
$stmt = $pdo->query("SELECT * FROM pf_budget_items WHERE category != 'SAVINGS' ORDER BY is_estimate ASC, sort_order ASC, name ASC");
$items = $stmt->fetchAll(PDO::FETCH_ASSOC);

// 4. Gestion du mois actif
$stmtActive = $pdo->query("SELECT content FROM pf_notes WHERE note_type = 'active_gestion_month' LIMIT 1");
$defaultActiveMonth = $stmtActive->fetchColumn() ?: date('Y-m-01');
$currentMonth = isset($_GET['m']) ? str_pad((int)$_GET['m'], 2, '0', STR_PAD_LEFT) : date('m', strtotime($defaultActiveMonth));
$viewMonthDate = "$currentYear-$currentMonth-01";

// 5. Récupération optimisée et unifiée du Réel
// On récupère tout en une seule requête pour éviter les décalages entre ID et Catégorie
$stmtReal = $pdo->prepare("
    SELECT budget_item_id, category, SUM(amount) as total_real 
    FROM pf_expenses 
    WHERE gestion_month = ? 
    GROUP BY budget_item_id, category
");
$stmtReal->execute([$viewMonthDate]);
$allExpenses = $stmtReal->fetchAll(PDO::FETCH_ASSOC);

// On initialise les tableaux de correspondance
$realTotalsById = []; // Pour les lignes liées par ID
$realTotalsByCat = []; // Pour les lignes orphelines (NULL) liées par Catégorie

foreach ($allExpenses as $row) {
    if (!empty($row['budget_item_id'])) {
        $realTotalsById[$row['budget_item_id']] = (float)$row['total_real'];
    } else {
        $realTotalsByCat[$row['category']] = (float)$row['total_real'];
    }
}

$stmtSalariesReal = $pdo->prepare("SELECT salary_id, SUM(amount) as total_salary FROM pf_expenses WHERE gestion_month = ? AND salary_id IS NOT NULL GROUP BY salary_id");
$stmtSalariesReal->execute([$viewMonthDate]);
$realTotalsBySalary = $stmtSalariesReal->fetchAll(PDO::FETCH_KEY_PAIR);

// Rapprochement automatique : un virement de revenu non lié à une personne, du montant de l'apport (à 0,10 € près),
// compte pour un apport encore non couvert. Les liens manuels (salary_id) restent prioritaires ; un virement ne sert qu'une fois.
$stmtOrphInc = $pdo->prepare("SELECT id, amount FROM pf_expenses WHERE gestion_month = ? AND salary_id IS NULL AND budget_item_id IS NULL AND category = 'INCOME' AND amount > 0 ORDER BY date_exp, id");
$stmtOrphInc->execute([$viewMonthDate]);
$orphanIncome = $stmtOrphInc->fetchAll(PDO::FETCH_ASSOC);
foreach ($salaries as $sal) {
    $cible = (float)$sal['mensualite'];
    if ((float)($realTotalsBySalary[$sal['id']] ?? 0) >= $cible - 0.10) continue;
    foreach ($orphanIncome as $k => $o) {
        if (abs((float)$o['amount'] - $cible) <= 0.10) {
            $realTotalsBySalary[$sal['id']] = (float)($realTotalsBySalary[$sal['id']] ?? 0) + (float)$o['amount'];
            unset($orphanIncome[$k]);
            break;
        }
    }
}

// Récupération des détails pour le mapping par mots-clés (si besoin de précision)
$stmtLabels = $pdo->prepare("SELECT label, amount, category FROM pf_expenses WHERE gestion_month = ? AND budget_item_id IS NULL");
$stmtLabels->execute([$viewMonthDate]);
$unlinkedExpenses = $stmtLabels->fetchAll(PDO::FETCH_ASSOC);

// Gestion des libellés et totaux
$currentMonthName = tr('month_' . str_pad((int)$currentMonth, 2, '0', STR_PAD_LEFT)) . ' ' . $currentYear;
$totalDepenses = 0;
$totalRevenus = 0;
?>

<div class="budget-view">
    <div class="view-header" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
        <h2 style="margin:0;"><?= tr('bud_recap_monthly_title') ?></h2>
        <button onclick="openRecapModal('add')" class="pf-btn">＋ <?= tr('bud_recap_btn_add') ?></button>
    </div>

    <div class="table-responsive" style="background:var(--bg-panel); border-radius:16px; box-shadow:var(--shadow-sm); border:1px solid var(--border-light); overflow:hidden;">
        <table class="pf-table" style="margin:0; box-shadow:none;">
            <thead style="background:var(--bg-page);">
                <tr>
                    <th><?= tr('bud_label_name') ?></th>
                    <th><?= tr('bud_planned_amount') ?></th>
                    <th><?= tr('bud_type') ?></th>
                    <th><?= tr('bud_day') ?></th>
                    <th><?= tr('bud_month_state') ?> (<?= $currentMonthName ?>)</th>
                    <th style="text-align:right;"><?= tr('actions') ?></th>
                </tr>
            </thead>
            <tbody>
                <?php foreach ($salaries as $salary): 
                    $mensualite = (float)$salary['mensualite'];
                    $totalRevenus += $mensualite;
                    
                    // Calcul du réel perçu
                    $realPerçu = isset($realTotalsBySalary[$salary['id']]) ? (float)$realTotalsBySalary[$salary['id']] : 0;
                    $gap = $realPerçu - $mensualite;
                    $isAutoChecked = ($realPerçu >= ($mensualite - 0.10));
                ?>
                <tr class="row-income" style="border-bottom:1px solid var(--border-light); background:var(--tint-green-bg);">
                    <td style="padding:15px;">
                        <strong>Apport <?= htmlspecialchars($salary['person']) ?></strong>
                        <span title="Le montant cible est défini dans les paramètres" style="font-size:0.8rem; cursor:help;">⚙️</span>
                    </td>
                    <td class="cell-amount" style="font-weight:600; padding:15px; color:#10b981;">
                        + <?= number_format($mensualite, 2, ',', ' ') ?> €
                        
                        <?php if ($realPerçu > 0): ?>
                            <?php if ($gap > 0.05): ?>
                                <div style="font-size:0.75rem; color:#10b981; font-weight:bold;">Bonus : +<?= number_format($gap, 2, ',', ' ') ?> €</div>
                            <?php elseif ($gap < -0.05): ?>
                                <div style="font-size:0.75rem; color:#f59e0b;">Manque : <?= number_format(abs($gap), 2, ',', ' ') ?> €</div>
                            <?php else: ?>
                                <div style="font-size:0.75rem; color:#10b981;">Atteint ✓</div>
                            <?php endif; ?>
                        <?php endif; ?>
                    </td>
                    <td style="padding:15px;">
                        <span class="badge-type" style="background:var(--tint-green-bg); color:var(--tint-green-text); padding:4px 8px; border-radius:12px; font-size:0.8rem; font-weight:600;">Revenu Mensuel</span>
                    </td>
                    <td style="padding:15px; color:var(--text-muted); font-weight:bold;">-</td>
                    <td style="padding:15px;">
                        <?php if ($isAutoChecked): ?>
                            <div style="display:inline-flex; align-items:center; gap:5px; background:var(--tint-green-bg); color:var(--tint-green-text); padding:4px 10px; border-radius:20px; font-size:0.85rem; border:1px solid #bbf7d0;"><span>✓</span> Reçu</div>
                        <?php elseif ($realPerçu > 0): ?>
                            <div style="display:inline-flex; align-items:center; gap:5px; background:var(--alert-warning-bg); color:#d97706; padding:4px 10px; border-radius:20px; font-size:0.85rem; border:1px solid #fde68a;"><span>⏳</span> Partiel</div>
                        <?php else: ?>
                            <div style="display:inline-flex; align-items:center; gap:5px; background:var(--bg-page); color:#94a3b8; padding:4px 10px; border-radius:20px; font-size:0.85rem; border:1px solid var(--border-light);"><span>○</span> En attente</div>
                        <?php endif; ?>
                    </td>
                    <td style="padding:15px; text-align:right;">
                        <small style="color:#94a3b8;">Via Paramètres</small>
                    </td>
                </tr>
                <?php endforeach; ?>

                <?php 
foreach ($items as $item): 
    // 1. Calculs de base
    $targetAbs = abs((float)$item['amount']); 

    // --- 🚀 INTERCEPTION DYNAMIQUE ---
    $calcDetails = "";
    if (isset($item['is_dynamic']) && $item['is_dynamic'] == 1 && !empty($item['dynamic_code'])) {
        require_once __DIR__ . '/../includes/DynamicBudgetCalculator.php';
        // Facturation à terme échu : on recule d'un mois pour le calcul
        $prevDate = date('Y-m-d', strtotime('-1 month', strtotime("$currentYear-$currentMonth-01")));
        $calcYear = date('Y', strtotime($prevDate));
        $calcMonth = date('m', strtotime($prevDate));

        $calc = new DynamicBudgetCalculator($pdo, $calcYear, $calcMonth);
        $estimateData = $calc->getEstimate($item['dynamic_code']);
        $targetAbs = $estimateData['amount'];
        $calcDetails = $estimateData['details'];
    }
    // --------------------------------

    $amountToAdd = ($item['type'] === 'Annuel') ? $targetAbs / 12 : $targetAbs;
    // Ligne sans prélèvement ce mois-ci (ex. taxe foncière en nov.-déc.) : visible mais non comptée
    $isInactiveMonth = !budgetItemActiveIn($item, (int)$currentMonth);
    if (!$isInactiveMonth) $totalDepenses += $amountToAdd;
    $monthsLabel = '';
    if (!empty($item['active_months'])) {
        $actifs = budgetItemActiveMonths($item);
        $monthsLabel = implode(', ', array_map(fn($mm) => tr('month_short_' . str_pad((string)$mm, 2, '0', STR_PAD_LEFT)), $actifs));
    }
    
    // 2. RÉINITIALISATION STRICTE
    $realSum = 0;
    $hasMatchingExpense = false;

    // A. Correspondance par ID direct (Le lien dur)
    if (isset($realTotalsById[$item['id']])) {
        $realSum = (float)$realTotalsById[$item['id']];
        $hasMatchingExpense = true;
    } 
    // B. Correspondance par mots-clés bancaires (Le lien intelligent pour les orphelines)
    elseif (!empty($item['mapping_keywords'])) {
        $keywords = array_map('trim', explode(',', $item['mapping_keywords']));
        foreach ($unlinkedExpenses as $uexp) {
            foreach ($keywords as $kw) {
                if (!empty($kw) && stripos($uexp['label'], $kw) !== false) {
                    $realSum += (float)$uexp['amount'];
                    $hasMatchingExpense = true;
                    break; // On a trouvé un mot clé sur cette dépense, on passe à l'orpheline suivante
                }
            }
        }
    }

    // C. Absorption des orphelines par catégories (Le lien Macro/Micro)
    if (!empty($item['category'])) {
        $catCodes = array_map('trim', explode(',', $item['category']));
        foreach ($catCodes as $cCode) {
            // Si la catégorie existe dans les orphelines et n'a pas encore été consommée
            if (!empty($cCode) && isset($realTotalsByCat[$cCode]) && $realTotalsByCat[$cCode] != 0) {
                $realSum += $realTotalsByCat[$cCode];
                $hasMatchingExpense = true;
                // On la vide pour ne pas la compter 2 fois si une autre ligne utilise la même catégorie
                $realTotalsByCat[$cCode] = 0; 
            }
        }
    }   

    // 3. Finalisation des variables d'affichage
    $realAbs = abs($realSum);
    $isAutoChecked = ($hasMatchingExpense && ($realAbs >= ($targetAbs - 0.10)));
    $rowClass = 'row-expense' . ($item['is_estimate'] ? ' row-estimate' : '');
?>
                <tr class="<?= $rowClass ?>" style="border-bottom:1px solid var(--border-light);<?= $isInactiveMonth ? ' opacity:.55;' : '' ?>">
                    <td style="padding:15px;">
                        <strong><?= htmlspecialchars($item['name']) ?></strong>
                        <?= $item['is_estimate'] ? ' <small style="color:var(--text-muted);">(Variable)</small>' : '' ?>
                        <?php if ($monthsLabel !== ''): ?>
                            <div style="font-size:0.72rem; color:<?= $isInactiveMonth ? '#b45309' : '#64748b' ?>;" title="Mois concernés par cette ligne">📅 <?= $isInactiveMonth ? 'Pas de prélèvement ce mois-ci.' : htmlspecialchars($monthsLabel) ?></div>
                        <?php endif; ?>
                        <?php if(!empty($item['mapping_keywords'])): ?>
                            <span title="Reconnaissance bancaire : <?= htmlspecialchars($item['mapping_keywords']) ?>" style="font-size:0.7rem; cursor:help;">🔗</span>
                        <?php endif; ?>
                    </td>
                    
                    <td class="cell-amount" style="font-weight:600; padding:15px; color:var(--text-main);">
                        - <?= number_format($targetAbs, 2, ',', ' ') ?> €
                        
                        <?php if (!empty($calcDetails)): ?>
                            <span role="button" tabindex="0" title="<?= htmlspecialchars($calcDetails) ?>" aria-label="Détail du calcul"
                                  onclick="var d=this.nextElementSibling; d.style.display = d.style.display === 'block' ? 'none' : 'block';"
                                  onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}"
                                  style="cursor:pointer; margin-left:4px; font-size:0.85rem;">ℹ️</span>
                            <div style="display:none; font-size:0.72rem; font-weight:400; color:#64748b; margin-top:2px; white-space:pre-line;"><?= htmlspecialchars($calcDetails) ?></div>
                        <?php endif; ?>
                        
                        <?php if ($hasMatchingExpense): ?>
                            <?php $gap = $realAbs - $targetAbs; 
                            if ($gap > 0.05): ?>
                                <div style="font-size:0.75rem; color:#ef4444; font-weight:bold;">Dépassé : +<?= number_format($gap, 2, ',', ' ') ?> €</div>
                            <?php elseif ($gap < -0.05): ?>
                                <div style="font-size:0.75rem; color:#f59e0b;">Reste : <?= number_format(abs($gap), 2, ',', ' ') ?> €</div>
                            <?php else: ?>
                                <div style="font-size:0.75rem; color:#10b981;">Atteint ✓</div>
                            <?php endif; ?>
                        <?php elseif ($item['type'] === 'Annuel'): ?>
                            <div style="font-size:0.75rem; color:#94a3b8;"><?= number_format($amountToAdd, 2, ',', ' ') ?>/mois</div>
                        <?php endif; ?>
                    </td>

                    <td style="padding:15px;">
                        <span class="badge-type" style="background:var(--border-light); padding:4px 8px; border-radius:12px; font-size:0.8rem; font-weight:600; color:var(--text-secondary);">
                            <?= htmlspecialchars($item['type']) ?>
                        </span>
                    </td>
                    <td style="padding:15px; color:var(--text-muted); font-weight:bold;"><?= $item['payment_day'] ?: '-' ?></td>
                    
                    <td style="padding:15px;">
                        <?php if ($isInactiveMonth && !$hasMatchingExpense): ?>
                            <div style="display:inline-flex; align-items:center; gap:5px; background:var(--bg-page); color:#94a3b8; padding:4px 10px; border-radius:20px; font-size:0.85rem; border:1px solid var(--border-light);"><span>—</span> Hors mois</div>
                        <?php elseif ($isAutoChecked): ?>
                            <div style="display:inline-flex; align-items:center; gap:5px; background:var(--tint-green-bg); color:var(--tint-green-text); padding:4px 10px; border-radius:20px; font-size:0.85rem; border:1px solid #bbf7d0;"><span>✓</span> Validé</div>
                        <?php elseif($hasMatchingExpense): ?>
                            <div style="display:inline-flex; align-items:center; gap:5px; background:var(--alert-warning-bg); color:#d97706; padding:4px 10px; border-radius:20px; font-size:0.85rem; border:1px solid #fde68a;"><span>⏳</span> Partiel</div>
                        <?php else: ?>
                            <div style="display:inline-flex; align-items:center; gap:5px; background:var(--bg-page); color:#94a3b8; padding:4px 10px; border-radius:20px; font-size:0.85rem; border:1px solid var(--border-light);"><span>○</span> En attente</div>
                        <?php endif; ?>
                    </td>

                    <td style="padding:15px; text-align:right;">
                        <div class="action-buttons" style="display:flex; gap:5px; justify-content:flex-end;">
                            <button class="btn-icon-action edit" onclick='editRecapItem(<?= htmlspecialchars(json_encode($item), ENT_QUOTES, 'UTF-8') ?>)' title="Modifier">✏️</button>
                            <button class="btn-icon-action delete" onclick="deleteRecapItem(<?= $item['id'] ?>)" title="Supprimer">🗑️</button>
                        </div>
                    </td>
                </tr>
                <?php endforeach; ?>
            </tbody>
            <tfoot style="background:var(--bg-page);">
                <tr>
                    <td colspan="1" style="padding:15px;"><strong>Total Revenus Lissés</strong></td>
                    <td colspan="5" style="padding:15px; color:#10b981;"><strong>+ <?= number_format($totalRevenus, 2, ',', ' ') ?> €</strong></td>
                </tr>
                <tr>
                    <td colspan="1" style="padding:15px;"><strong>Total Dépenses & Estimations</strong></td>
                    <td colspan="5" style="padding:15px; color:#ef4444;"><strong>- <?= number_format($totalDepenses, 2, ',', ' ') ?> €</strong></td>
                </tr>
                <tr style="border-top: 2px solid var(--border-light); background: var(--bg-panel);">
                    <td colspan="1" style="padding:15px; font-size:1.1rem;"><strong>Reste à Vivre (Équilibre)</strong></td>
                    <?php $balance = $totalRevenus - $totalDepenses; ?>
                    <td colspan="5" style="padding:15px; font-size: 1.3em;">
                        <strong style="color:<?= $balance >= 0 ? '#10b981' : '#ef4444' ?>;"><?= number_format($balance, 2, ',', ' ') ?> € / mois</strong>
                    </td>
                </tr>
            </tfoot>
        </table>
    </div>
</div>

<div id="budgetRecapModal" class="pf-modal" style="display:none; position:fixed; inset:0; z-index:9999; background:rgba(15, 23, 42, 0.6); backdrop-filter:blur(4px); align-items:center; justify-content:center;">
    <div class="pf-modal-content" style="background:var(--bg-panel); width:95%; max-width:500px; border-radius:20px; box-shadow:0 20px 25px -5px rgba(0,0,0,0.1); padding:30px; position:relative;">
        
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
            <h3 id="recapModalTitle" style="margin:0; font-size:1.2rem; color:var(--text-main);">Ajouter une ligne</h3>
            <button type="button" onclick="closeRecapModal()" style="border:none; background:none; font-size:1.8rem; cursor:pointer; color:var(--text-muted); line-height:1;">&times;</button>
        </div>
        
        <form action="modules/budget/includes/api/manage-item.php" method="POST" id="recapForm">
            <input type="hidden" name="action" value="save">
            <input type="hidden" name="id" id="item_id">
            
            <div class="form-group" style="margin-bottom:15px;">
                <label class="pf-label" style="display:block; margin-bottom:5px; font-weight:600; color:var(--text-secondary); font-size:0.9rem;">Nom de la ligne</label>
                <input type="text" name="name" id="item_name" required class="pf-input" placeholder="ex: Assurance Auto, Estimation Courses..." style="width:100%; padding:10px; border:1px solid var(--border-strong); border-radius:8px;">
            </div>

            <div style="display:flex; gap:15px; margin-bottom:15px;">
                <div style="flex:1;">
                    <label class="pf-label" style="display:block; margin-bottom:5px; font-weight:600; color:var(--text-secondary); font-size:0.9rem;">Montant Prévu (€)</label>
                    <input type="number" step="0.01" name="amount" id="item_amount" required class="pf-input" style="width:100%; padding:10px; border:1px solid var(--border-strong); border-radius:8px;">
                </div>
                <div style="flex:1;">
                    <label class="pf-label" style="display:block; margin-bottom:5px; font-weight:600; color:var(--text-secondary); font-size:0.9rem;">Type de Dépense</label>
                    <select name="is_estimate" id="item_is_estimate" class="pf-input" style="width:100%; padding:10px; border:1px solid var(--border-strong); border-radius:8px; background:var(--bg-panel);">
                        <option value="0">Fixe (Facture, Prélèvement)</option>
                        <option value="1">Variable (Estimation, Enveloppe)</option>
                    </select>
                </div>
            </div>

            <div style="display:flex; gap:15px; margin-bottom:15px;">
                <div style="flex:1;">
                    <label class="pf-label" style="display:block; margin-bottom:5px; font-weight:600; color:var(--text-secondary); font-size:0.9rem;">
                        Catégorie(s) Cible(s) <small style="font-weight:normal;">(Maintenez Ctrl/Cmd pour choix multiple)</small>
                    </label>
                    <select name="category_multi[]" id="item_category" class="pf-input" style="width:100%; padding:10px; border:1px solid var(--border-strong); border-radius:8px; background:var(--bg-panel); min-height: 120px;" multiple required>
                        <?php foreach ($dbCategories as $c): ?>
                            <?php if(strtolower($c['type']) === 'expense'): ?>
                            <option value="<?= htmlspecialchars($c['code']) ?>">
                                <?= htmlspecialchars($c['icon'] . ' ' . $c['label']) ?>
                            </option>
                            <?php endif; ?>
                        <?php endforeach; ?>
                    </select>
                </div>
                <div style="flex:1;">
                    <label class="pf-label" style="display:block; margin-bottom:5px; font-weight:600; color:var(--text-secondary); font-size:0.9rem;">Fréquence</label>
                    <select name="type" id="item_type" class="pf-input" style="width:100%; padding:10px; border:1px solid var(--border-strong); border-radius:8px; background:var(--bg-panel);">
                        <option value="Mensuel">Mensuel</option>
                        <option value="Annuel">Annuel</option>
                    </select>
                </div>
            </div>
            
            <div class="form-group" style="margin-bottom:15px;">
                <label class="pf-label" style="display:block; margin-bottom:5px; font-weight:600; color:var(--text-secondary); font-size:0.9rem;">Mois concernés <small style="font-weight:normal;">(décochez les mois sans prélèvement)</small></label>
                <div id="item_months" style="display:grid; grid-template-columns:repeat(6, 1fr); gap:6px;">
                    <?php for ($mm = 1; $mm <= 12; $mm++): ?>
                        <label style="display:flex; align-items:center; gap:4px; font-size:0.85rem; color:var(--text-secondary); background:var(--bg-page); border:1px solid var(--border-light); border-radius:8px; padding:4px 6px; cursor:pointer;">
                            <input type="checkbox" name="active_months[]" value="<?= $mm ?>" checked> <?= htmlspecialchars(tr('month_short_' . str_pad((string)$mm, 2, '0', STR_PAD_LEFT))) ?>
                        </label>
                    <?php endfor; ?>
                </div>
            </div>

            <div class="form-group" style="margin-bottom:15px;">
                <label class="pf-label" style="display:block; margin-bottom:5px; font-weight:600; color:var(--text-secondary); font-size:0.9rem;">Mots-clés (Reconnaissance Bancaire)</label>
                <input type="text" name="mapping_keywords" id="item_keywords" class="pf-input" placeholder="ex: NETFLIX, DOMOFINANCE..." style="width:100%; padding:10px; border:1px solid var(--border-strong); border-radius:8px; background:var(--bg-soft); border-color:#bae6fd;">
                <small style="color:var(--text-muted); font-size:0.75rem;">Optionnel. Permet au système de lier automatiquement un import CSV à cette ligne.</small>
            </div>

            <div style="display:flex; justify-content:flex-end; gap:10px; margin-top: 25px;">
                <button type="button" onclick="closeRecapModal()" class="pf-btn btn-secondary" style="width:auto; margin:0; background:var(--bg-subtle); color:var(--text-secondary); border:none; padding:10px 20px; border-radius:8px; font-weight:600; cursor:pointer;">Annuler</button>
                <button type="submit" class="pf-btn" style="width:auto; margin:0; background:#2563eb; color:white; border:none; padding:10px 20px; border-radius:8px; font-weight:600; cursor:pointer;">Enregistrer</button>
            </div>
        </form>
    </div>
</div>

<script>
function openRecapModal(mode) {
    if (mode === "add") {
        document.getElementById("recapModalTitle").innerText = 'Ajouter une ligne';
        document.getElementById("item_id").value = "";
        document.getElementById("recapForm").reset();
    }
    document.getElementById("budgetRecapModal").style.display = "flex";
    document.body.classList.add('no-scroll');
}

function closeRecapModal() {
    document.getElementById("budgetRecapModal").style.display = "none";
    document.body.classList.remove('no-scroll');
}

window.onclick = function(event) {
    if (event.target == document.getElementById('budgetRecapModal')) closeRecapModal();
}

function editRecapItem(item) {
    const data = typeof item === "string" ? JSON.parse(item) : item;
    document.getElementById("recapModalTitle").innerText = "Editer : " + data.name;
    document.getElementById("item_id").value = data.id;
    document.getElementById("item_name").value = data.name;
    document.getElementById("item_keywords").value = data.mapping_keywords || ''; 
    document.getElementById("item_amount").value = Math.abs(data.amount);
    const selectedCats = data.category ? data.category.split(',') : [];
    const selectEl = document.getElementById("item_category");
    Array.from(selectEl.options).forEach(opt => {
        opt.selected = selectedCats.includes(opt.value);
    });
    document.getElementById("item_type").value = data.type;
    document.getElementById("item_is_estimate").value = data.is_estimate;
    const actifs = data.active_months ? data.active_months.split(',') : null; // null = tous les mois
    document.querySelectorAll('#item_months input').forEach(cb => { cb.checked = !actifs || actifs.includes(cb.value); });

    document.getElementById("budgetRecapModal").style.display = "flex";
    document.body.classList.add('no-scroll');
}

document.getElementById('recapForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    const btn = this.querySelector('button[type="submit"]');
    btn.disabled = true; btn.innerText = '⏳ ...';

    const formData = new FormData(this);
    
    const cats = formData.getAll('category_multi[]');
    formData.delete('category_multi[]');
    formData.append('category', cats.join(','));
    
    formData.append('ajax', '1');
    const url = this.getAttribute('action');

    try {
        const res = await fetch(url.startsWith('/') ? url.substring(1) : url, { method: 'POST', body: formData });
        const data = await res.json();
        if (data.success) window.location.reload();
        else alert("Erreur : " + data.error);
    } catch (err) {
        alert("Erreur technique lors de la sauvegarde.");
    } finally {
        btn.disabled = false; btn.innerText = 'Enregistrer';
    }
});

async function deleteRecapItem(id) {
    if (!confirm("Confirmer la suppression ?")) return;
    const formData = new FormData();
    formData.append("action", "delete"); formData.append("id", id); formData.append("ajax", "1");
    try {
        const res = await fetch("modules/budget/includes/api/manage-item.php", { method: "POST", body: formData });
        const data = await res.json();
        if (data.success !== false) window.location.reload();
        else alert("Erreur : " + data.error);
    } catch (err) {
        window.location.reload(); 
    }
}
</script>