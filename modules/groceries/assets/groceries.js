// HouseHub — Liste de courses
const API = '/modules/groceries/api.php';

function escHtml(s) {
  const d = document.createElement('div');
  d.textContent = String(s ?? '');
  return d.innerHTML;
}

function T(key, fallback) {
  if (typeof tr === 'function') {
    const v = tr(key);
    if (v && v !== key) return v;
  }
  return fallback;
}

function escAttr(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}

function toast(msg, type = 'success') {
  const c = document.getElementById('groceries-toasts');
  const t = document.createElement('div');
  t.className = 'groceries-toast' + (type === 'error' ? ' error' : '');
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

async function api(action, method = 'GET', data = null, extra = '') {
  const opts = {
    method,
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
  };
  if (data) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(data);
  }
  let r;
  let text;
  try {
    r = await fetch(API + '?action=' + action + extra, opts);
    text = await r.text();
  } catch (netErr) {
    const err = new Error('offline');
    err.offline = true;
    throw err;
  }
  let j;
  try {
    j = JSON.parse(text);
  } catch (e) {
    console.error('Bad JSON from API:', text.slice(0, 200));
    throw new Error(T('error_occured', 'Erreur serveur'));
  }
  if (!j.ok) throw new Error(j.error || T('error_occured', 'Erreur'));
  return j.data;
}

// ---- Mode hors ligne : copie locale de la liste + file d'attente des actions ----
const LS_KEY = 'hh_groceries_offline_v1';
let state = { items: [], hist: null, queue: [], tmp: 0 };
let isOffline = false;

function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) state = Object.assign(state, JSON.parse(raw));
  } catch (e) {}
}

function saveState() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  } catch (e) {}
}

function setOfflineBanner() {
  let b = document.getElementById('groceries-offline-banner');
  if (!isOffline && !state.queue.length) {
    if (b) b.remove();
    return;
  }
  if (!b) {
    b = document.createElement('div');
    b.id = 'groceries-offline-banner';
    b.style.cssText =
      'background:#fff3cd;color:#664d03;border:1px solid #ffecb5;border-radius:8px;padding:8px 12px;margin:8px 0;font-size:.9rem';
    const hero = document.querySelector('.groceries-hero');
    if (hero) hero.after(b);
  }
  const n = state.queue.length;
  b.textContent =
    (isOffline ? '📡 Hors ligne — liste enregistrée sur ton téléphone' : '🔄 Synchronisation…') +
    (n ? ' · ' + n + ' modification' + (n > 1 ? 's' : '') + ' en attente' : '');
}

function applyLocal(op) {
  const it = state.items;
  const find = (id) => it.find((x) => String(x.id) === String(id));
  switch (op.a) {
    case 'add':
      state.items.push({ id: op.tmp, label: op.label, in_cart: 0, position: 9999 });
      break;
    case 'toggle': {
      const x = find(op.id);
      if (x) x.in_cart = op.next ? 1 : 0;
      break;
    }
    case 'edit': {
      const x = find(op.id);
      if (x) x.label = op.label;
      break;
    }
    case 'del':
      state.items = it.filter((x) => String(x.id) !== String(op.id));
      break;
    case 'uncheck_all':
      it.forEach((x) => (x.in_cart = 0));
      break;
    case 'delete_picked':
      state.items = it.filter((x) => !parseInt(x.in_cart, 10));
      break;
    case 'clear_all':
      state.items = [];
      break;
  }
}

function sendOp(op) {
  switch (op.a) {
    case 'add':
      return api('items', 'POST', { label: op.label });
    case 'toggle':
      return api('items', 'PUT', { in_cart: !!op.next }, '&id=' + op.id);
    case 'edit':
      return api('items', 'PUT', { label: op.label }, '&id=' + op.id);
    case 'del':
      return api('items', 'DELETE', null, '&id=' + op.id);
    default:
      return api(op.a, 'POST', {});
  }
}

// Exécute une action : en ligne direct, sinon appliquée localement et mise en file
async function doOp(op) {
  if (!isOffline && state.queue.length) {
    await flushQueue();
  }
  if (!isOffline && !state.queue.length) {
    try {
      await sendOp(op);
      return { sent: true };
    } catch (e) {
      if (!e.offline) throw e;
      isOffline = true;
    }
  }
  if (op.a === 'add') {
    if (state.items.some((x) => String(x.label).toLowerCase() === op.label.toLowerCase())) {
      throw new Error(T('groceries_err_duplicate', 'Ce produit est déjà dans la liste.'));
    }
    op.tmp = 'tmp' + ++state.tmp;
  }
  state.queue.push(op);
  applyLocal(op);
  saveState();
  render(state.items);
  updateSubtitle(state.items);
  setOfflineBanner();
  return { sent: false };
}

async function flushQueue() {
  while (state.queue.length) {
    const op = state.queue[0];
    // un id temporaire encore non résolu → l'action n'a plus de cible côté serveur
    if (String(op.id || '').startsWith('tmp')) {
      state.queue.shift();
      continue;
    }
    try {
      const res = await sendOp(op);
      if (op.a === 'add' && res && res.id) {
        state.queue.forEach((o) => {
          if (o.id === op.tmp) o.id = res.id;
        });
      }
    } catch (e) {
      if (e.offline) {
        isOffline = true;
        return false;
      }
      // erreur serveur (ex. doublon) : on abandonne cette action et on continue
      console.warn('Action hors ligne ignorée', op, e.message);
    }
    state.queue.shift();
    saveState();
  }
  return true;
}

async function loadAll() {
  loadStateOnce();
  try {
    if (state.queue.length) {
      isOffline = false;
      setOfflineBanner();
      await flushQueue();
    }
    const [items, hist] = await Promise.all([api('items', 'GET'), api('history', 'GET')]);
    isOffline = false;
    state.items = items;
    state.hist = hist;
    saveState();
    render(items);
    updateSubtitle(items);
    renderHistory(hist);
    setOfflineBanner();
  } catch (e) {
    if (e.offline) {
      isOffline = true;
      render(state.items);
      updateSubtitle(state.items);
      if (state.hist) renderHistory(state.hist);
      setOfflineBanner();
      return;
    }
    toast(e.message || T('error_occured', 'Erreur'), 'error');
  }
}

let stateLoaded = false;
function loadStateOnce() {
  if (stateLoaded) return;
  stateLoaded = true;
  loadState();
}

function updateSubtitle(items) {
  const el = document.getElementById('groceries-subtitle');
  if (!el) return;
  const pending = items.filter((i) => !parseInt(i.in_cart, 10)).length;
  const cart = items.filter((i) => parseInt(i.in_cart, 10)).length;
  if (!items.length) {
    el.textContent = '';
    return;
  }
  const tpl = typeof tr === 'function' ? tr('groceries_subtitle') : '';
  el.textContent = (tpl && tpl !== 'groceries_subtitle' ? tpl : '{pending} à prendre · {cart} dans le caddie')
    .replace('{pending}', String(pending))
    .replace('{cart}', String(cart));
}

function renderHistory(hist) {
  const root = document.getElementById('groceries-history-root');
  if (!root) return;
  const max = hist && typeof hist.history_max === 'number' ? hist.history_max : 20;
  const labels = (hist && hist.labels) || [];
  const title = escHtml(T('groceries_history_title', 'Historique'));
  const metaTpl = T('groceries_history_meta', 'Jusqu’à {max} produits · ');
  const meta = escHtml(metaTpl.replace('{max}', String(max)));
  const linkLabel = escHtml(T('groceries_settings_link', 'Paramètres'));
  let chips = '';
  labels.forEach((lab) => {
    const l = String(lab);
    chips +=
      '<button type="button" class="groceries-history-chip" data-label="' +
      escAttr(l) +
      '"><span class="groceries-history-chip-plus">+</span>' +
      escHtml(l) +
      '</button>';
  });
  const emptyHint = labels.length
    ? ''
    : '<p class="groceries-history-empty">' + escHtml(T('groceries_history_empty', '')) + '</p>';
  root.innerHTML =
    '<div class="groceries-history-inner">' +
    '<div class="groceries-history-head">' +
    '<h2 class="groceries-history-h2">' +
    title +
    '</h2>' +
    '<p class="groceries-history-meta">' +
    meta +
    '<a href="/settings.php" class="groceries-history-settings-link">' +
    linkLabel +
    '</a></p></div>' +
    '<div class="groceries-history-chips">' +
    chips +
    '</div>' +
    emptyHint +
    '</div>';
}

function render(items) {
  const wrap = document.getElementById('groceries-lists');
  if (!items.length) {
    const msg = T('groceries_empty', 'Rien pour le moment. Ajoutez un produit ci-dessus.');
    wrap.innerHTML =
      '<div class="groceries-empty"><div class="groceries-empty-icon">🛒</div><p>' + escHtml(msg) + '</p></div>';
    return;
  }
  const pending = items.filter((i) => !parseInt(i.in_cart, 10));
  const cart = items.filter((i) => parseInt(i.in_cart, 10));
  const labPending = escHtml(T('groceries_section_pending', 'À prendre'));
  const labCart = escHtml(T('groceries_section_cart', 'Dans le caddie'));
  let html = '';
  if (pending.length) {
    html += '<div class="groceries-section-title">' + labPending + '</div><div class="groceries-list">';
    pending.forEach((i) => {
      html += rowHtml(i, false);
    });
    html += '</div>';
  }
  if (cart.length) {
    html += '<div class="groceries-section-title">' + labCart + '</div><div class="groceries-list">';
    cart.forEach((i) => {
      html += rowHtml(i, true);
    });
    html += '</div>';
  }
  wrap.innerHTML = html;
}

function rowHtml(i, inCart) {
  const id = i.id;
  const checkClass = 'groceries-check' + (inCart ? ' checked' : '');
  const rowClass = 'groceries-row' + (inCart ? ' in-cart' : '');
  const aria = escAttr(T('groceries_aria_toggle', 'Marquer dans le caddie'));
  return (
    '<div class="' +
    rowClass +
    '" data-id="' +
    id +
    '">' +
    '<button type="button" class="' +
    checkClass +
    '" onclick="toggleCart(' +
    id +
    ',' +
    (inCart ? '0' : '1') +
    ')" aria-label="' +
    aria +
    '"></button>' +
    '<div class="groceries-label">' +
    escHtml(i.label) +
    '</div>' +
    '<div class="groceries-row-actions">' +
    '<button type="button" class="btn-icon-action edit" onclick="editItem(' +
    id +
    ')" title="' +
    escAttr(T('edit', 'Modifier')) +
    '" aria-label="' +
    escAttr(T('edit', 'Modifier')) +
    '">✏️</button>' +
    '<button type="button" class="btn-icon-action delete" onclick="deleteItem(' +
    id +
    ')" title="' +
    escAttr(T('delete', 'Supprimer')) +
    '" aria-label="' +
    escAttr(T('delete', 'Supprimer')) +
    '">🗑️</button>' +
    '</div></div>'
  );
}

async function addFromInput() {
  const input = document.getElementById('groceries-new');
  const label = (input.value || '').trim();
  if (!label) return;
  try {
    await doOp({ a: 'add', label: label });
    input.value = '';
    input.focus();
    toast(T('groceries_added', 'Ajouté'));
    loadAll();
  } catch (e) {
    toast(e.message || T('error_occured', 'Erreur'), 'error');
  }
}

async function addFromHistory(label) {
  const t = String(label || '').trim();
  if (!t) return;
  try {
    await doOp({ a: 'add', label: t });
    toast(T('groceries_added', 'Ajouté'));
    loadAll();
  } catch (e) {
    toast(e.message || T('error_occured', 'Erreur'), 'error');
  }
}

async function toggleCart(id, next) {
  try {
    const r = await doOp({ a: 'toggle', id: id, next: !!parseInt(next, 10) });
    if (r.sent) loadAll();
  } catch (e) {
    toast(e.message || T('error_occured', 'Erreur'), 'error');
  }
}

async function editItem(id) {
  const row = document.querySelector('.groceries-row[data-id="' + id + '"]');
  const current = row ? row.querySelector('.groceries-label').textContent : '';
  const label = window.prompt(T('groceries_prompt_edit', 'Modifier le produit'), current);
  if (label === null) return;
  const t = label.trim();
  if (!t) {
    toast(T('groceries_label_empty', 'Libellé vide'), 'error');
    return;
  }
  try {
    const r = await doOp({ a: 'edit', id: id, label: t });
    toast(T('groceries_updated', 'Mis à jour'));
    if (r.sent) loadAll();
  } catch (e) {
    toast(e.message || T('error_occured', 'Erreur'), 'error');
  }
}

async function deleteItem(id) {
  const ok = await pachaConfirm(
    T('groceries_confirm_del_title', 'Supprimer ?'),
    T('groceries_confirm_del_body', 'Retirer ce produit de la liste ?')
  );
  if (!ok) return;
  try {
    const r = await doOp({ a: 'del', id: id });
    toast(T('groceries_deleted', 'Supprimé'));
    if (r.sent) loadAll();
  } catch (e) {
    toast(e.message || T('error_occured', 'Erreur'), 'error');
  }
}

async function uncheckAll() {
  const ok = await pachaConfirm(
    T('groceries_confirm_uncheck_title', 'Tout remettre à prendre'),
    T('groceries_confirm_uncheck_body', '')
  );
  if (!ok) return;
  try {
    const r = await doOp({ a: 'uncheck_all' });
    toast(T('groceries_reset_next', 'Liste prête pour la prochaine sortie'));
    loadAll();
  } catch (e) {
    toast(e.message || T('error_occured', 'Erreur'), 'error');
  }
}

async function deletePicked() {
  const ok = await pachaConfirm(
    T('groceries_confirm_clear_title', 'Retirer les produits du caddie'),
    T('groceries_confirm_clear_body', '')
  );
  if (!ok) return;
  try {
    const r = await doOp({ a: 'delete_picked' });
    toast(T('groceries_picked_removed', 'Articles retirés'));
    loadAll();
  } catch (e) {
    toast(e.message || T('error_occured', 'Erreur'), 'error');
  }
}

async function clearWholeList() {
  const ok = await pachaConfirm(
    T('groceries_confirm_empty_list_title', 'Vider toute la liste ?'),
    T('groceries_confirm_empty_list_body', '')
  );
  if (!ok) return;
  try {
    const r = await doOp({ a: 'clear_all' });
    toast(T('groceries_list_cleared', 'Liste vidée'));
    loadAll();
  } catch (e) {
    toast(e.message || T('error_occured', 'Erreur'), 'error');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('groceries-new');
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addFromInput();
      }
    });
  }
  const histRoot = document.getElementById('groceries-history-root');
  if (histRoot) {
    histRoot.addEventListener('click', (e) => {
      const btn = e.target.closest('.groceries-history-chip');
      if (!btn || !histRoot.contains(btn)) return;
      const raw = btn.getAttribute('data-label');
      if (raw) addFromHistory(raw);
    });
  }
  window.addEventListener('online', () => loadAll());
  window.addEventListener('offline', () => {
    isOffline = true;
    setOfflineBanner();
  });
  loadStateOnce();
  if (state.items.length) {
    render(state.items);
    updateSubtitle(state.items);
    if (state.hist) renderHistory(state.hist);
  }
  loadAll();
});
