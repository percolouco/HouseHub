<?php
// Étiquette « véhicule » des dépenses de carburant (catégorie FUEL).
// Priorité : 1) le libellé cite un véhicule du Garage (nom, marque + modèle, modèle ou plaque) ; 2) à défaut, règle « montant > 45 € → Audi Q5, sinon VW Polo »
// (appliquée seulement si ces deux véhicules existent dans le Garage de la famille). Sans correspondance, la dépense reste sans véhicule.
function pf_expenses_vehicle_column(PDO $pdo): void {
    static $ok = false;
    if ($ok) return;
    if (!$pdo->query("SHOW COLUMNS FROM pf_expenses LIKE 'vehicle_id'")->fetch()) {
        $pdo->exec("ALTER TABLE pf_expenses ADD COLUMN vehicle_id INT DEFAULT NULL");
    }
    $ok = true;
}
function pf_fuel_vehicle_id(PDO $pdo, string $label, float $amount): ?int {
    $lab = mb_strtolower($label);
    $veh = $pdo->query("SELECT id, name, brand, model, license_plate FROM pf_vehicles")->fetchAll(PDO::FETCH_ASSOC);
    $q5 = $polo = null;
    $marques = [];
    foreach ($veh as $v) { $m = mb_strtolower(trim((string)$v['brand'])); $marques[$m] = ($marques[$m] ?? 0) + 1; }
    foreach ($veh as $v) {
        $model = mb_strtolower(trim((string)$v['model']));
        if ($model === 'q5') $q5 = (int)$v['id'];
        if ($model === 'polo') $polo = (int)$v['id'];
        foreach ([$v['name'], $v['license_plate'], $model, trim($v['brand'] . ' ' . $v['model']), ($marques[mb_strtolower(trim((string)$v['brand']))] ?? 0) === 1 ? $v['brand'] : ''] as $k) { // la marque seule ne compte que si un seul véhicule la porte
            $k = mb_strtolower(trim((string)$k));
            if (mb_strlen($k) >= 2 && mb_strpos($lab, $k) !== false) return (int)$v['id'];
        }
    }
    if ($q5 !== null && $polo !== null) return abs($amount) > 45 ? $q5 : $polo;
    return null;
}
// À appeler après l'écriture d'une dépense. $keep = ne touche pas à un véhicule déjà choisi.
function pf_tag_fuel_expense(PDO $pdo, int $expenseId, ?string $cat, string $label, float $amount, bool $keep = true): void {
    if ($cat !== 'FUEL' || $expenseId <= 0) return;
    try {
        pf_expenses_vehicle_column($pdo);
        $vid = pf_fuel_vehicle_id($pdo, $label, $amount);
        if ($vid === null) return;
        $pdo->prepare("UPDATE pf_expenses SET vehicle_id = ? WHERE id = ?" . ($keep ? " AND vehicle_id IS NULL" : ""))->execute([$vid, $expenseId]);
    } catch (Throwable $e) { /* l'étiquette est un plus : une erreur ne doit jamais bloquer l'enregistrement */ }
}
