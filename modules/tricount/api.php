<?php
require_once dirname(__DIR__, 2) . '/includes/auth.php';
require_once dirname(__DIR__, 2) . '/includes/db.php';
require_once __DIR__ . '/includes/tricount-lib.php';
require_login();
header('Content-Type: application/json; charset=utf-8');

function tOk($d = []) { echo json_encode(['success' => true] + $d, JSON_UNESCAPED_UNICODE); exit; }
function tErr($m, $c = 400) { http_response_code($c); echo json_encode(['success' => false, 'error' => $m], JSON_UNESCAPED_UNICODE); exit; }
function tClean($v, $n) { return trim(mb_substr(preg_replace('/[\x00-\x1f]/u', '', (string)$v), 0, $n)); }

try {
    tcEnsureSchema($pdo);
    $uid = (int)($_SESSION['user']['id'] ?? 0);
    if ($uid <= 0) tErr('Non connecté', 401);
    $action = $_POST['action'] ?? $_GET['action'] ?? 'list';

    // Groupe appartenant à l'utilisateur connecté (jamais celui d'un autre)
    $own = function ($gid) use ($pdo, $uid) {
        $s = $pdo->prepare("SELECT * FROM pf_tc_groups WHERE id = ? AND user_id = ?"); $s->execute([(int)$gid, $uid]);
        $g = $s->fetch(PDO::FETCH_ASSOC); if (!$g) tErr('Groupe introuvable', 404); return $g;
    };
    $load = function ($gid) use ($pdo) {
        $m = $pdo->prepare("SELECT id, name FROM pf_tc_members WHERE group_id = ? ORDER BY id"); $m->execute([$gid]);
        $members = $m->fetchAll(PDO::FETCH_ASSOC);
        $e = $pdo->prepare("SELECT id, title, amount_cents, paid_by, spent_on, is_transfer FROM pf_tc_expenses WHERE group_id = ? ORDER BY spent_on DESC, id DESC"); $e->execute([$gid]);
        $exp = $e->fetchAll(PDO::FETCH_ASSOC);
        $sh = $pdo->prepare("SELECT s.expense_id, s.member_id FROM pf_tc_shares s JOIN pf_tc_expenses x ON x.id = s.expense_id WHERE x.group_id = ?"); $sh->execute([$gid]);
        $by = []; foreach ($sh->fetchAll(PDO::FETCH_ASSOC) as $r) $by[(int)$r['expense_id']][] = (int)$r['member_id'];
        foreach ($exp as &$x) { $x['id'] = (int)$x['id']; $x['amount_cents'] = (int)$x['amount_cents']; $x['paid_by'] = (int)$x['paid_by']; $x['is_transfer'] = (int)$x['is_transfer']; $x['shares'] = $by[$x['id']] ?? []; }
        unset($x);
        foreach ($members as &$mm) $mm['id'] = (int)$mm['id']; unset($mm);
        [$bal, $moves] = tcBalances($members, $exp);
        $spent = 0; foreach ($exp as $x) if (!$x['is_transfer']) $spent += $x['amount_cents'];
        return ['members' => $members, 'expenses' => $exp, 'balances' => $bal, 'moves' => $moves, 'spent_cents' => $spent];
    };

    if ($action === 'list') {
        $s = $pdo->prepare("SELECT g.id, g.name, (SELECT COUNT(*) FROM pf_tc_members m WHERE m.group_id = g.id) AS nb_members,
            (SELECT COALESCE(SUM(amount_cents),0) FROM pf_tc_expenses e WHERE e.group_id = g.id AND e.is_transfer = 0) AS spent_cents
            FROM pf_tc_groups g WHERE g.user_id = ? ORDER BY g.id DESC");
        $s->execute([$uid]); tOk(['groups' => $s->fetchAll(PDO::FETCH_ASSOC)]);
    }
    if ($action === 'group') { $g = $own($_GET['id'] ?? 0); tOk(['group' => ['id' => (int)$g['id'], 'name' => $g['name']]] + $load((int)$g['id'])); }

    // Actions qui écrivent : POST + jeton CSRF
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !verify_csrf($_POST['csrf'] ?? null)) tErr(tr('error_csrf'), 403);

    if ($action === 'group_create') {
        $name = tClean($_POST['name'] ?? '', 120); if ($name === '') tErr('Nom requis');
        $names = array_values(array_unique(array_filter(array_map(fn($n) => tClean($n, 80), explode(',', (string)($_POST['members'] ?? ''))))));
        if (count($names) > 30) tErr('30 participants maximum');
        $pdo->prepare("INSERT INTO pf_tc_groups (user_id, name) VALUES (?, ?)")->execute([$uid, $name]); $gid = (int)$pdo->lastInsertId();
        $ins = $pdo->prepare("INSERT INTO pf_tc_members (group_id, name) VALUES (?, ?)"); foreach ($names as $n) $ins->execute([$gid, $n]);
        tOk(['id' => $gid]);
    }
    if ($action === 'group_rename') {
        $g = $own($_POST['id'] ?? 0); $name = tClean($_POST['name'] ?? '', 120); if ($name === '') tErr('Nom requis');
        $pdo->prepare("UPDATE pf_tc_groups SET name = ? WHERE id = ?")->execute([$name, $g['id']]); tOk();
    }
    if ($action === 'group_delete') { $g = $own($_POST['id'] ?? 0); $pdo->prepare("DELETE FROM pf_tc_groups WHERE id = ?")->execute([$g['id']]); tOk(); }

    if ($action === 'member_add') {
        $g = $own($_POST['group_id'] ?? 0); $name = tClean($_POST['name'] ?? '', 80); if ($name === '') tErr('Nom requis');
        $c = $pdo->prepare("SELECT COUNT(*) FROM pf_tc_members WHERE group_id = ?"); $c->execute([$g['id']]); if ((int)$c->fetchColumn() >= 30) tErr('30 participants maximum');
        $pdo->prepare("INSERT INTO pf_tc_members (group_id, name) VALUES (?, ?)")->execute([$g['id'], $name]); tOk();
    }
    if ($action === 'member_delete') {
        $g = $own($_POST['group_id'] ?? 0); $mid = (int)($_POST['id'] ?? 0);
        $u = $pdo->prepare("SELECT (SELECT COUNT(*) FROM pf_tc_expenses WHERE group_id = ? AND paid_by = ?) + (SELECT COUNT(*) FROM pf_tc_shares s JOIN pf_tc_expenses x ON x.id = s.expense_id WHERE x.group_id = ? AND s.member_id = ?)");
        $u->execute([$g['id'], $mid, $g['id'], $mid]);
        if ((int)$u->fetchColumn() > 0) tErr('Ce participant apparaît dans des dépenses : supprime-les d’abord.');
        $pdo->prepare("DELETE FROM pf_tc_members WHERE id = ? AND group_id = ?")->execute([$mid, $g['id']]); tOk();
    }

    if ($action === 'expense_save') {
        $g = $own($_POST['group_id'] ?? 0); $gid = (int)$g['id'];
        $title = tClean($_POST['title'] ?? '', 160); if ($title === '') tErr('Titre requis');
        $amount = (float)str_replace(',', '.', (string)($_POST['amount'] ?? '0')); $cents = (int)round($amount * 100);
        if ($cents <= 0 || $cents > 100000000) tErr('Montant invalide');
        $date = (string)($_POST['spent_on'] ?? ''); if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !strtotime($date)) tErr('Date invalide');
        $valid = $pdo->prepare("SELECT id FROM pf_tc_members WHERE group_id = ?"); $valid->execute([$gid]); $valid = array_map('intval', $valid->fetchAll(PDO::FETCH_COLUMN));
        $paid = (int)($_POST['paid_by'] ?? 0); if (!in_array($paid, $valid, true)) tErr('Payeur invalide');
        $shares = array_values(array_unique(array_map('intval', (array)($_POST['shares'] ?? [])))); $shares = array_values(array_intersect($shares, $valid));
        if (!$shares) tErr('Choisis au moins un participant concerné');
        $transfer = !empty($_POST['is_transfer']) ? 1 : 0; if ($transfer && count($shares) !== 1) tErr('Un remboursement a un seul bénéficiaire');
        $eid = (int)($_POST['id'] ?? 0);
        $pdo->beginTransaction();
        if ($eid) {
            $chk = $pdo->prepare("SELECT id FROM pf_tc_expenses WHERE id = ? AND group_id = ?"); $chk->execute([$eid, $gid]); if (!$chk->fetch()) { $pdo->rollBack(); tErr('Dépense introuvable', 404); }
            $pdo->prepare("UPDATE pf_tc_expenses SET title=?, amount_cents=?, paid_by=?, spent_on=?, is_transfer=? WHERE id=?")->execute([$title, $cents, $paid, $date, $transfer, $eid]);
            $pdo->prepare("DELETE FROM pf_tc_shares WHERE expense_id = ?")->execute([$eid]);
        } else {
            $pdo->prepare("INSERT INTO pf_tc_expenses (group_id, title, amount_cents, paid_by, spent_on, is_transfer) VALUES (?,?,?,?,?,?)")->execute([$gid, $title, $cents, $paid, $date, $transfer]);
            $eid = (int)$pdo->lastInsertId();
        }
        $ins = $pdo->prepare("INSERT INTO pf_tc_shares (expense_id, member_id) VALUES (?, ?)"); foreach ($shares as $m) $ins->execute([$eid, $m]);
        $pdo->commit(); tOk(['id' => $eid]);
    }
    if ($action === 'expense_delete') {
        $g = $own($_POST['group_id'] ?? 0);
        $pdo->prepare("DELETE FROM pf_tc_expenses WHERE id = ? AND group_id = ?")->execute([(int)($_POST['id'] ?? 0), $g['id']]); tOk();
    }
    tErr('Action inconnue');
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    tErr('Erreur serveur', 500);
}
