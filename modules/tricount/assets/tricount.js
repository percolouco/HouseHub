(function () {
  'use strict';
  const T = window.TC_I18N || {}, root = document.getElementById('tc-root');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = c => (c / 100).toLocaleString(undefined, { style: 'currency', currency: 'EUR' });
  const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  let cur = null; // groupe ouvert (données complètes)

  function toast(m, bad) { if (typeof showToast === 'function') showToast(esc(m), bad ? 'error' : 'success'); }
  async function api(action, data) {
    const opt = {};
    let url = '/modules/tricount/api.php?action=' + action;
    if (data) {
      const fd = new FormData(); fd.append('action', action); fd.append('csrf', window.TC_CSRF);
      Object.keys(data).forEach(k => Array.isArray(data[k]) ? data[k].forEach(v => fd.append(k + '[]', v)) : fd.append(k, data[k]));
      opt.method = 'POST'; opt.body = fd;
    } else if (action === 'group') url += '&id=' + cur_id;
    const r = await fetch(data ? '/modules/tricount/api.php' : url, opt);
    const j = await r.json().catch(() => ({}));
    if (!j.success) { toast(j.error || T.tc_error, true); throw new Error(j.error || 'err'); }
    return j;
  }
  let cur_id = 0;
  const modal = document.getElementById('tc-modal');
  function openModal(title, html) { document.getElementById('tc-modal-title').textContent = title; document.getElementById('tc-modal-body').innerHTML = html; modal.classList.add('is-active'); }
  function closeModal() { modal.classList.remove('is-active'); }
  document.getElementById('tc-modal-close').onclick = closeModal;
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

  async function showList() {
    cur = null; cur_id = 0;
    const { groups } = await api('list');
    root.innerHTML = `<div class="tc-bar"><button class="btn btn-primary" id="tc-new">+ ${esc(T.tc_new_group)}</button></div>` +
      (groups.length ? '<div class="tc-groups">' + groups.map(g => `<div class="tc-card tc-group" data-id="${g.id}"><div><strong>${esc(g.name)}</strong><div class="tc-muted">${g.nb_members} ${esc(T.tc_members)}</div></div><div class="tc-amt">${eur(+g.spent_cents)}</div></div>`).join('') + '</div>'
        : `<p class="tc-muted">${esc(T.tc_none)}</p>`);
    document.getElementById('tc-new').onclick = newGroup;
    root.querySelectorAll('.tc-group').forEach(el => el.onclick = () => openGroup(+el.dataset.id));
  }

  function newGroup() {
    openModal(T.tc_new_group, `<div class="tc-form"><label>${esc(T.tc_group_name)} <span class="tc-req">*</span></label><input class="pf-input" id="tc-g-name" maxlength="120">
      <label>${esc(T.tc_members)} <span class="tc-req">*</span></label><input class="pf-input" id="tc-g-members" placeholder="${esc(T.tc_members_hint)}">
      <p class="tc-muted tc-reqnote"><span class="tc-req">*</span> ${esc(T.tc_required)}</p>
      <div class="tc-actions"><button class="btn btn-secondary" id="tc-x">${esc(T.tc_cancel)}</button><button class="btn btn-primary" id="tc-ok">${esc(T.tc_create)}</button></div></div>`);
    document.getElementById('tc-x').onclick = closeModal;
    document.getElementById('tc-ok').onclick = async () => {
      const nameOk = document.getElementById('tc-g-name').value.trim(), nb = document.getElementById('tc-g-members').value.split(',').filter(x => x.trim()).length;
      if (!nameOk) { document.getElementById('tc-g-name').classList.add('tc-invalid'); toast(T.tc_err_gname, true); return; }
      if (nb < 2) { document.getElementById('tc-g-members').classList.add('tc-invalid'); toast(T.tc_members_hint, true); return; }
      const r = await api('group_create', { name: document.getElementById('tc-g-name').value, members: document.getElementById('tc-g-members').value });
      closeModal(); openGroup(r.id);
    };
  }

  async function openGroup(id) { cur_id = id; cur = await api('group'); render(); }
  const nm = id => { const m = cur.members.find(x => x.id === id); return m ? m.name : '?'; };

  function render() {
    const g = cur.group, B = cur.balances;
    const balances = cur.members.map(m => { const v = B[m.id] || 0; return `<div class="tc-row"><span>${esc(m.name)}</span><span class="tc-amt ${v > 0 ? 'tc-pos' : v < 0 ? 'tc-neg' : ''}">${v > 0 ? '+' : ''}${eur(v)}</span></div>`; }).join('');
    const moves = cur.moves.length ? cur.moves.map((m, i) => `<div class="tc-row"><span>${esc(nm(+m.from))} → ${esc(nm(+m.to))}</span><span><span class="tc-amt">${eur(m.cents)}</span> <button class="btn btn-secondary btn-sm" data-mv="${i}">${esc(T.tc_mark_paid)}</button></span></div>`).join('') : `<p class="tc-muted">${esc(T.tc_all_even)}</p>`;
    const exps = cur.expenses.length ? cur.expenses.map(e => `<div class="tc-row" data-e="${e.id}" style="cursor:pointer"><div><strong>${e.is_transfer ? '↪ ' + esc(T.tc_refund) + ' — ' : ''}${esc(e.title)}</strong><div class="tc-muted">${esc(e.spent_on.split('-').reverse().join('/'))} · ${esc(T.tc_paid_by)} ${esc(nm(e.paid_by))} · ${esc(e.shares.map(nm).join(', '))}</div></div><span class="tc-amt">${eur(e.amount_cents)}</span></div>`).join('') : `<p class="tc-muted">${esc(T.tc_no_expense)}</p>`;
    root.innerHTML = `<div class="tc-bar"><button class="btn btn-secondary btn-sm" id="tc-back">← ${esc(T.tc_back)}</button><h2 style="margin:0;font-size:1.1rem;flex:1">${esc(g.name)}</h2>
      <button class="btn btn-secondary btn-sm" id="tc-ren">✏️</button><button class="btn btn-danger btn-sm" id="tc-del">🗑️</button><button class="btn btn-primary" id="tc-add">+ ${esc(T.tc_add_expense)}</button></div>
      <div class="tc-grid"><div class="tc-col">
      <div class="tc-card"><div class="tc-chips">${cur.members.map(m => `<span class="tc-chip">${esc(m.name)}<button data-md="${m.id}" aria-label="${esc(T.tc_delete)}">×</button></span>`).join('')}<button class="btn btn-secondary btn-sm" id="tc-am">+ ${esc(T.tc_add_member)}</button></div>
        <p class="tc-muted" style="margin:10px 0 0">${esc(T.tc_spent)} : <strong>${eur(cur.spent_cents)}</strong></p></div>
      <div class="tc-card"><h3 class="tc-h">${esc(T.tc_settle)}</h3>${moves}</div>
      <div class="tc-card"><h3 class="tc-h">${esc(T.tc_balances)}</h3>${balances}</div>
      </div><div class="tc-col"><div class="tc-card"><h3 class="tc-h">${esc(T.tc_expenses)}</h3>${exps}</div></div></div>
      <button class="btn btn-primary tc-fab" id="tc-fab">+</button>`;
    const $ = id => document.getElementById(id);
    $('tc-back').onclick = showList;
    $('tc-add').onclick = $('tc-fab').onclick = () => expenseForm();
    $('tc-ren').onclick = async () => { const n = prompt(T.tc_group_name, g.name); if (n && n.trim()) { await api('group_rename', { id: g.id, name: n }); openGroup(g.id); } };
    $('tc-del').onclick = async () => { if (confirm(T.tc_confirm_group)) { await api('group_delete', { id: g.id }); showList(); } };
    $('tc-am').onclick = async () => { const n = prompt(T.tc_add_member, ''); if (n && n.trim()) { await api('member_add', { group_id: g.id, name: n }); openGroup(g.id); } };
    root.querySelectorAll('[data-md]').forEach(b => b.onclick = async () => { try { await api('member_delete', { group_id: g.id, id: b.dataset.md }); openGroup(g.id); } catch (e) {} });
    root.querySelectorAll('[data-e]').forEach(r => r.onclick = () => expenseForm(cur.expenses.find(x => x.id === +r.dataset.e)));
    root.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { const m = cur.moves[+b.dataset.mv]; expenseForm({ is_transfer: 1, title: T.tc_refund, amount_cents: m.cents, paid_by: +m.from, shares: [+m.to], spent_on: today() }, true); });
  }

  function expenseForm(e, prefill) {
    const isNew = !e || prefill; e = e || { title: '', amount_cents: 0, paid_by: cur.members[0] && cur.members[0].id, shares: cur.members.map(m => m.id), spent_on: today(), is_transfer: 0 };
    if (cur.members.length < 2) { toast(T.tc_members_hint, true); return; }
    const opts = cur.members.map(m => `<option value="${m.id}" ${m.id === e.paid_by ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
    const checks = cur.members.map(m => `<label><input type="${e.is_transfer ? 'radio' : 'checkbox'}" name="tc-sh" value="${m.id}" ${e.shares.includes(m.id) ? 'checked' : ''}> ${esc(m.name)}</label>`).join('');
    openModal(e.is_transfer ? T.tc_refund : T.tc_add_expense, `<div class="tc-form">
      <label>${esc(T.tc_title)} <span class="tc-req">*</span></label><input class="pf-input" id="tc-e-title" maxlength="160" value="${esc(e.title)}">
      <label>${esc(T.tc_amount)} (€) <span class="tc-req">*</span></label><input class="pf-input" id="tc-e-amt" inputmode="decimal" value="${e.amount_cents ? (e.amount_cents / 100).toFixed(2) : ''}">
      <label>${esc(T.tc_paid_by)} <span class="tc-req">*</span></label><select class="pf-input" id="tc-e-paid">${opts}</select>
      <label>${esc(e.is_transfer ? T.tc_to : T.tc_for)} <span class="tc-req">*</span></label><div class="tc-checks">${checks}</div>
      <label>${esc(T.tc_date)} <span class="tc-req">*</span></label><input type="date" class="pf-input" id="tc-e-date" value="${esc(e.spent_on)}">
      <p class="tc-muted tc-reqnote"><span class="tc-req">*</span> ${esc(T.tc_required)}</p>
      <div class="tc-actions">${isNew ? '' : `<button class="btn btn-danger" id="tc-e-del">${esc(T.tc_delete)}</button>`}<button class="btn btn-secondary" id="tc-x">${esc(T.tc_cancel)}</button><button class="btn btn-primary" id="tc-ok">${esc(T.tc_save)}</button></div></div>`);
    document.getElementById('tc-x').onclick = closeModal;
    const del = document.getElementById('tc-e-del');
    if (del) del.onclick = async () => { if (confirm(T.tc_confirm_delete)) { await api('expense_delete', { group_id: cur.group.id, id: e.id }); closeModal(); openGroup(cur.group.id); } };
    document.getElementById('tc-ok').onclick = async () => {
      const shares = [...document.querySelectorAll('input[name=tc-sh]:checked')].map(i => i.value);
      const fields = [['tc-e-title', !document.getElementById('tc-e-title').value.trim(), T.tc_err_title], ['tc-e-amt', !(parseFloat(document.getElementById('tc-e-amt').value.replace(',', '.')) > 0), T.tc_err_amount], [null, !shares.length, T.tc_err_shares], ['tc-e-date', !document.getElementById('tc-e-date').value, T.tc_err_date]];
      document.querySelectorAll('.tc-invalid').forEach(x => x.classList.remove('tc-invalid'));
      const bad = fields.filter(f => f[1]);
      if (bad.length) { bad.forEach(f => { const x = f[0] && document.getElementById(f[0]); if (x) x.classList.add('tc-invalid'); }); toast(bad[0][2], true); const f0 = bad[0][0] && document.getElementById(bad[0][0]); if (f0) f0.focus(); return; }
      const d = { group_id: cur.group.id, title: document.getElementById('tc-e-title').value, amount: document.getElementById('tc-e-amt').value, paid_by: document.getElementById('tc-e-paid').value, spent_on: document.getElementById('tc-e-date').value, shares };
      if (e.is_transfer) d.is_transfer = 1; if (!isNew || prefill) { if (!prefill) d.id = e.id; }
      await api('expense_save', d); closeModal(); openGroup(cur.group.id);
    };
  }

  showList();
})();
