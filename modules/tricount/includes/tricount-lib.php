<?php
// Module Tricount : groupes de dépenses partagées (qui a payé quoi, qui doit combien à qui).
// Montants en centimes (entiers) pour éviter les erreurs d'arrondi.

function tcEnsureSchema(PDO $pdo): void {
    $pdo->exec("CREATE TABLE IF NOT EXISTS pf_tc_groups (
        id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, name VARCHAR(120) NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP, KEY k_user (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS pf_tc_members (
        id INT AUTO_INCREMENT PRIMARY KEY, group_id INT NOT NULL, name VARCHAR(80) NOT NULL,
        KEY k_group (group_id), FOREIGN KEY (group_id) REFERENCES pf_tc_groups(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS pf_tc_expenses (
        id INT AUTO_INCREMENT PRIMARY KEY, group_id INT NOT NULL, title VARCHAR(160) NOT NULL,
        amount_cents INT NOT NULL, paid_by INT NOT NULL, spent_on DATE NOT NULL,
        is_transfer TINYINT(1) NOT NULL DEFAULT 0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        KEY k_group (group_id), FOREIGN KEY (group_id) REFERENCES pf_tc_groups(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS pf_tc_shares (
        expense_id INT NOT NULL, member_id INT NOT NULL, PRIMARY KEY (expense_id, member_id),
        FOREIGN KEY (expense_id) REFERENCES pf_tc_expenses(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

/** Parts égales en centimes ; le reste est réparti sur les premiers participants. */
function tcSplit(int $cents, array $memberIds): array {
    $n = count($memberIds); if ($n === 0) return [];
    $base = intdiv($cents, $n); $rest = $cents - $base * $n; $out = [];
    foreach (array_values($memberIds) as $i => $m) $out[$m] = $base + ($i < $rest ? 1 : 0);
    return $out;
}

/** Soldes (positif = on lui doit de l'argent) et remboursements les plus simples. */
function tcBalances(array $members, array $expenses): array {
    $bal = []; foreach ($members as $m) $bal[(int)$m['id']] = 0;
    foreach ($expenses as $e) {
        $bal[(int)$e['paid_by']] = ($bal[(int)$e['paid_by']] ?? 0) + (int)$e['amount_cents'];
        foreach (tcSplit((int)$e['amount_cents'], $e['shares']) as $mid => $part) $bal[$mid] = ($bal[$mid] ?? 0) - $part;
    }
    $cred = []; $debt = [];
    foreach ($bal as $id => $v) { if ($v > 0) $cred[$id] = $v; elseif ($v < 0) $debt[$id] = -$v; }
    arsort($cred); arsort($debt); $moves = [];
    while ($cred && $debt) {
        $c = array_key_first($cred); $d = array_key_first($debt); $x = min($cred[$c], $debt[$d]);
        $moves[] = ['from' => $d, 'to' => $c, 'cents' => $x];
        $cred[$c] -= $x; $debt[$d] -= $x;
        if ($cred[$c] === 0) unset($cred[$c]); if ($debt[$d] === 0) unset($debt[$d]);
        arsort($cred); arsort($debt);
    }
    return [$bal, $moves];
}
