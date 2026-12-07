<?php
require __DIR__ . '/includes/auth.php';
require_login();
require_once __DIR__ . '/includes/i18n.php';

$pageTitle  = tr('tc_page_title');
$activePage = 'tricount';
require __DIR__ . '/header.php';
$h = fn(string $k) => htmlspecialchars(tr($k), ENT_QUOTES);
$keys = ['tc_new_group','tc_group_name','tc_members_hint','tc_create','tc_none','tc_members','tc_spent','tc_back','tc_add_expense','tc_expenses','tc_balances','tc_settle','tc_all_even','tc_owes','tc_to','tc_paid_by','tc_for','tc_title','tc_amount','tc_date','tc_save','tc_cancel','tc_delete','tc_confirm_delete','tc_refund','tc_add_member','tc_no_expense','tc_is_owed','tc_owes_short','tc_even','tc_paid','tc_rename','tc_confirm_group','tc_all','tc_mark_paid','tc_error','tc_required','tc_err_title','tc_err_amount','tc_err_shares','tc_err_date','tc_err_gname'];
$I = []; foreach ($keys as $k) $I[$k] = tr($k);
?>
<link rel="stylesheet" href="<?= $hhAsset('/modules/tricount/assets/tricount.css') ?>">
<div id="toasts" class="toast-container"></div>

<div class="pf-container">
  <div class="pf-hero">
    <div class="pf-hero-title"><h1>🧾 <?= $h('menu_tricount') ?></h1></div>
  </div>
  <div id="tc-root"></div>
</div>

<div class="pf-modal" id="tc-modal">
  <div class="pf-modal-content pf-modal-sm">
    <div class="pf-modal-header"><h3 class="pf-modal-title" id="tc-modal-title"></h3><button class="pf-modal-close" id="tc-modal-close" aria-label="×">×</button></div>
    <div id="tc-modal-body"></div>
  </div>
</div>

<script>window.TC_CSRF = <?= json_encode(csrf_token()) ?>; window.TC_I18N = <?= json_encode($I, JSON_UNESCAPED_UNICODE) ?>;</script>
<script src="<?= $hhAsset('/modules/tricount/assets/tricount.js') ?>"></script>
<?php require __DIR__ . '/footer.php'; ?>
