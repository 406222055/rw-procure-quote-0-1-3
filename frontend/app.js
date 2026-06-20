const state = {
  requests: [],
  quotes: [],
  orders: [],
  budgets: [],
  role: 'finance',
  department: '运营部',
};

const money = new Intl.NumberFormat('zh-CN', {
  style: 'currency',
  currency: 'CNY',
});

const $ = (selector) => document.querySelector(selector);

const DEPARTMENTS = ['运营部', '质检部', '采购部', '研发部', '行政部'];
const CATEGORIES = ['电子设备', '办公耗材', '安全防护', '原材料', '软件服务'];
const BUDGET_YEARS = [2025, 2026, 2027, 2028];
const PURCHASER_DEPARTMENT = '运营部';

document.addEventListener('DOMContentLoaded', () => {
  const requiredDate = new Date();
  requiredDate.setDate(requiredDate.getDate() + 21);
  $('#request-form').requiredDate.value = requiredDate.toISOString().slice(0, 10);

  const validUntil = new Date();
  validUntil.setDate(validUntil.getDate() + 10);
  $('#quote-form').validUntil.value = validUntil.toISOString().slice(0, 10);

  document.querySelectorAll('.nav-item').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
      document.getElementById(button.dataset.target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  $('#refresh-btn').addEventListener('click', loadOverview);
  $('#request-form').addEventListener('submit', createRequest);
  $('#quote-form').addEventListener('submit', createQuote);
  $('#budget-form').addEventListener('submit', createBudget);
  $('#role-select').addEventListener('change', onRoleChange);
  $('#dept-select').addEventListener('change', onDeptChange);

  populateSelect('#budget-form [name="department"]', DEPARTMENTS);
  populateSelect('#budget-form [name="category"]', CATEGORIES);
  populateSelect('#budget-form [name="year"]', BUDGET_YEARS);
  populateSelect('#request-form [name="department"]', DEPARTMENTS);
  populateSelect('#request-form [name="category"]', CATEGORIES);
  populateSelect('#request-form [name="budgetYear"]', BUDGET_YEARS);
  const currentYear = new Date().getFullYear();
  $('#request-form [name="budgetYear"]').value = currentYear;
  populateSelect('#dept-select', DEPARTMENTS);
  state.department = $('#dept-select').value || DEPARTMENTS[0];
  $('#dept-select').value = state.department;
  applyRoleToDepartmentSelects();

  loadOverview();
  loadBudgets();
});

function populateSelect(selector, items) {
  const el = $(selector);
  if (!el) return;
  const current = el.value;
  el.innerHTML = items.map((item) => `<option value="${item}">${item}</option>`).join('');
  if (current && items.includes(current)) el.value = current;
}

function applyRoleToDepartmentSelects() {
  const isPurchaser = state.role === 'purchaser';
  const deptSelect = $('#dept-select');
  const requestDeptSelect = $('#request-form [name="department"]');
  const budgetDeptSelect = $('#budget-form [name="department"]');
  const lockedDept = PURCHASER_DEPARTMENT;

  if (isPurchaser) {
    state.department = lockedDept;
    deptSelect.disabled = true;
    deptSelect.value = lockedDept;
    deptSelect.closest('label').style.display = '';
    if (requestDeptSelect) {
      requestDeptSelect.disabled = true;
      requestDeptSelect.value = lockedDept;
    }
    if (budgetDeptSelect) {
      budgetDeptSelect.disabled = true;
      budgetDeptSelect.value = lockedDept;
    }
  } else {
    deptSelect.disabled = false;
    deptSelect.closest('label').style.display = 'none';
    if (requestDeptSelect) requestDeptSelect.disabled = false;
    if (budgetDeptSelect) budgetDeptSelect.disabled = false;
  }
  renderBudgetHint();
}

function onRoleChange() {
  state.role = $('#role-select').value;
  applyRoleToDepartmentSelects();
  loadBudgets();
}

function onDeptChange() {
  if (state.role === 'purchaser') {
    state.department = PURCHASER_DEPARTMENT;
    $('#dept-select').value = PURCHASER_DEPARTMENT;
  } else {
    state.department = $('#dept-select').value || DEPARTMENTS[0];
    $('#dept-select').value = state.department;
  }
  loadBudgets();
}

async function loadOverview() {
  const data = await api('/api/overview');
  applyState(data);
  toast('数据已刷新');
}

async function loadBudgets() {
  let requestRole = state.role;
  let requestDept = state.department || '';
  if (requestRole === 'purchaser') {
    requestDept = PURCHASER_DEPARTMENT;
    if (!requestDept) {
      state.budgets = [];
      renderBudgetTable();
      renderBudgetHint();
      return;
    }
  }
  const params = new URLSearchParams({ role: requestRole, department: requestDept });
  const budgets = await api(`/api/budgets?${params}`);
  state.budgets = budgets || [];
  renderBudgetTable();
  renderBudgetHint();
}

async function createRequest(event) {
  event.preventDefault();
  const form = event.currentTarget;
  let deptValue = form.department.value;
  if (state.role === 'purchaser') {
    deptValue = PURCHASER_DEPARTMENT;
  }
  const payload = {
    itemName: form.itemName.value.trim(),
    quantity: Number(form.quantity.value),
    unit: form.unit.value.trim(),
    budgetCents: toCents(form.budget.value),
    budgetYear: Number(form.budgetYear.value),
    requiredDate: form.requiredDate.value,
    requester: form.requester.value.trim(),
    department: deptValue,
    category: form.category.value,
    note: form.note.value.trim(),
  };
  try {
    const data = await api('/api/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    applyState(data);
    form.reset();
    form.requiredDate.value = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
    populateSelect('#request-form [name="department"]', DEPARTMENTS);
    populateSelect('#request-form [name="category"]', CATEGORIES);
    populateSelect('#request-form [name="budgetYear"]', BUDGET_YEARS);
    $('#request-form [name="budgetYear"]').value = new Date().getFullYear();
    toast('询价单已创建');
    loadBudgets();
  } catch (error) {
    toast(error.message);
  }
}

async function createQuote(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const requestId = form.requestId.value;
  if (!requestId) {
    toast('请先选择询价单');
    return;
  }
  const payload = {
    supplierName: form.supplierName.value.trim(),
    unitPriceCents: toCents(form.unitPrice.value),
    freightCents: toCents(form.freight.value),
    leadDays: Number(form.leadDays.value),
    paymentTerms: form.paymentTerms.value.trim(),
    validUntil: form.validUntil.value,
    remark: form.remark.value.trim(),
  };
  const data = await api(`/api/requests/${requestId}/quotes`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  applyState(data);
  toast('报价已保存');
}

async function createOrder(requestId, quoteId) {
  try {
    const data = await api(`/api/requests/${requestId}/orders`, {
      method: 'POST',
      body: JSON.stringify({ quoteId }),
    });
    applyState(data);
    toast('采购订单已生成');
    loadBudgets();
  } catch (error) {
    toast(error.message);
  }
}

async function createBudget(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = {
    department: form.department.value,
    category: form.category.value,
    year: Number(form.year.value),
    annualAmountCents: toCents(form.annualAmount.value),
  };
  await api('/api/budgets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  toast('预算台账已创建');
  loadBudgets();
}

async function updateBudgetAmount(budgetId, annualAmountCents) {
  await api(`/api/budgets/${budgetId}`, {
    method: 'PUT',
    body: JSON.stringify({ annualAmountCents }),
  });
  toast('预算额度已更新');
  loadBudgets();
}

async function deleteBudget(budgetId) {
  try {
    await api(`/api/budgets/${budgetId}`, {
      method: 'DELETE',
    });
    toast('预算台账已删除');
    loadBudgets();
  } catch (error) {
    toast(error.message);
  }
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'request failed');
  }
  return data;
}

function applyState(data) {
  state.requests = data.requests || [];
  state.quotes = data.quotes || [];
  state.orders = data.orders || [];
  renderMetrics();
  renderSelects();
  renderRequests();
}

function renderMetrics() {
  const openRequests = state.requests.filter((item) => item.status === 'quoting').length;
  const quoteCount = state.quotes.length;
  const orderCount = state.orders.length;
  const totalSpend = state.orders.reduce((sum, order) => sum + order.totalCents, 0);
  const totalBudget = state.budgets.reduce((sum, b) => sum + b.annualAmountCents, 0);
  const totalRemaining = state.budgets.reduce((sum, b) => sum + b.remainingCents, 0);
  $('#metrics').innerHTML = [
    metric('待比价询价单', openRequests),
    metric('已收报价', quoteCount),
    metric('已生成订单', orderCount),
    metric('订单金额', formatCents(totalSpend)),
    metric('年度预算总额', formatCents(totalBudget)),
    metric('预算余额', formatCents(totalRemaining)),
  ].join('');
}

function metric(label, value) {
  return `<div class="metric"><span>${escapeHTML(label)}</span><strong>${escapeHTML(String(value))}</strong></div>`;
}

function renderSelects() {
  const quoting = state.requests.filter((item) => item.status === 'quoting');
  $('#quote-request-select').innerHTML = quoting.length
    ? quoting.map((request) => `<option value="${request.id}">${escapeHTML(request.itemName)} · ${request.quantity}${escapeHTML(request.unit)}</option>`).join('')
    : '<option value="">暂无可报价询价单</option>';
}

function renderRequests() {
  if (!state.requests.length) {
    $('#request-list').innerHTML = '<div class="empty">暂无询价单。</div>';
    return;
  }
  $('#request-list').innerHTML = state.requests.map(renderRequestCard).join('');
  document.querySelectorAll('[data-order]').forEach((button) => {
    button.addEventListener('click', () => {
      createOrder(button.dataset.requestId, button.dataset.quoteId).catch((error) => toast(error.message));
    });
  });
}

function renderRequestCard(request) {
  const quotes = state.quotes.filter((quote) => quote.requestId === request.id);
  const order = state.orders.find((item) => item.requestId === request.id);
  const statusBadge = order
    ? `<span class="badge done">已下单 ${escapeHTML(order.orderNo)}</span>`
    : '<span class="badge warn">报价中</span>';
  const deptBadge = request.department ? `<span class="badge">部门 ${escapeHTML(request.department)}</span>` : '';
  const catBadge = request.category ? `<span class="badge">品类 ${escapeHTML(request.category)}</span>` : '';
  return `
    <article class="request-card">
      <div class="request-head">
        <div>
          <h3>${escapeHTML(request.itemName)}</h3>
          <div class="request-meta">
            <span class="badge">${request.quantity}${escapeHTML(request.unit)}</span>
            <span class="badge">预算 ${formatCents(request.budgetCents)}</span>
            <span class="badge">需求 ${escapeHTML(request.requiredDate)}</span>
            <span class="badge">申请 ${escapeHTML(request.requester)}</span>
            ${deptBadge}${catBadge}${statusBadge}
          </div>
        </div>
        <div>${quotes.length} 家报价</div>
      </div>
      ${quotes.length ? renderQuoteTable(request, quotes, order) : '<div class="empty">尚未录入供应商报价。</div>'}
    </article>
  `;
}

function renderQuoteTable(request, quotes, order) {
  return `
    <table class="quote-table">
      <thead>
        <tr>
          <th>供应商</th>
          <th>单价</th>
          <th>运费</th>
          <th>总价</th>
          <th>交期</th>
          <th>付款</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        ${quotes.map((quote) => `
          <tr>
            <td>${escapeHTML(quote.supplierName)} ${quote.isRecommended ? '<span class="badge done">推荐</span>' : ''}</td>
            <td>${formatCents(quote.unitPriceCents)}</td>
            <td>${formatCents(quote.freightCents)}</td>
            <td><strong>${formatCents(quote.totalCents)}</strong></td>
            <td>${quote.leadDays} 天</td>
            <td>${escapeHTML(quote.paymentTerms)}</td>
            <td>
              <button class="order-button" data-order data-request-id="${request.id}" data-quote-id="${quote.id}" ${order ? 'disabled' : ''}>
                ${order ? '已下单' : '生成订单'}
              </button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function renderBudgetTable() {
  const container = $('#budget-list');
  if (!container) return;
  if (!state.budgets.length) {
    container.innerHTML = '<div class="empty">暂无预算台账数据。</div>';
    return;
  }
  const byYear = {};
  for (const b of state.budgets) {
    if (!byYear[b.year]) byYear[b.year] = {};
    if (!byYear[b.year][b.department]) byYear[b.year][b.department] = [];
    byYear[b.year][b.department].push(b);
  }
  let html = '';
  for (const year of Object.keys(byYear).sort().reverse()) {
    const depts = byYear[year];
    const yearTotal = Object.values(depts).flat().reduce((s, b) => s + b.annualAmountCents, 0);
    const yearRemaining = Object.values(depts).flat().reduce((s, b) => s + b.remainingCents, 0);
    const yearOrdered = Object.values(depts).flat().reduce((s, b) => s + b.orderedAmountCents, 0);
    html += `
      <div class="budget-year-group">
        <div class="budget-year-header">
          <h3>${year} 年度预算</h3>
          <div class="budget-dept-summary">
            <span>年度总额 <strong>${formatCents(yearTotal)}</strong></span>
            <span>已下单 <strong>${formatCents(yearOrdered)}</strong></span>
            <span class="${yearRemaining < 0 ? 'text-danger' : 'text-ok'}">余额 <strong>${formatCents(yearRemaining)}</strong></span>
          </div>
        </div>
    `;
    for (const dept of Object.keys(depts).sort()) {
      const items = depts[dept];
      const deptTotal = items.reduce((s, b) => s + b.annualAmountCents, 0);
      const deptRemaining = items.reduce((s, b) => s + b.remainingCents, 0);
      const deptOrdered = items.reduce((s, b) => s + b.orderedAmountCents, 0);
      html += `
        <div class="budget-dept-group">
          <div class="budget-dept-header">
            <h4>${escapeHTML(dept)}</h4>
            <div class="budget-dept-summary">
              <span>部门额度 <strong>${formatCents(deptTotal)}</strong></span>
              <span>已下单 <strong>${formatCents(deptOrdered)}</strong></span>
              <span class="${deptRemaining < 0 ? 'text-danger' : 'text-ok'}">余额 <strong>${formatCents(deptRemaining)}</strong></span>
            </div>
          </div>
          <table class="budget-table">
            <thead>
              <tr>
                <th>品类</th>
                <th>年度额度</th>
                <th>询价占用</th>
                <th>已下单</th>
                <th>剩余额度</th>
                <th>使用率</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${items.map((b) => {
                const usageRate = b.annualAmountCents > 0 ? Math.round(((b.annualAmountCents - b.remainingCents) / b.annualAmountCents) * 100) : 0;
                const rateClass = usageRate >= 90 ? 'text-danger' : usageRate >= 70 ? 'text-warn' : 'text-ok';
                return `
                  <tr>
                    <td>${escapeHTML(b.category)}</td>
                    <td>${formatCents(b.annualAmountCents)}</td>
                    <td>${formatCents(b.reservedCents)}</td>
                    <td>${formatCents(b.orderedAmountCents)}</td>
                    <td class="${b.remainingCents < 0 ? 'text-danger' : ''}"><strong>${formatCents(b.remainingCents)}</strong></td>
                    <td class="${rateClass}"><strong>${usageRate}%</strong></td>
                    <td>
                      <button class="btn-sm btn-edit" data-budget-edit="${b.id}" data-amount="${b.annualAmountCents}">调整额度</button>
                      <button class="btn-sm btn-danger" data-budget-delete="${b.id}">删除</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    html += `</div>`;
  }
  container.innerHTML = html;

  container.querySelectorAll('[data-budget-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const budgetId = btn.dataset.budgetEdit;
      const currentAmount = Number(btn.dataset.amount) / 100;
      const newAmount = prompt('请输入新的年度额度（元）：', currentAmount);
      if (newAmount !== null && !isNaN(Number(newAmount))) {
        updateBudgetAmount(budgetId, toCents(newAmount));
      }
    });
  });
  container.querySelectorAll('[data-budget-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirm('确定要删除该预算台账吗？已有占用的台账无法删除。')) {
        deleteBudget(btn.dataset.budgetDelete);
      }
    });
  });
}

function renderBudgetHint() {
  const hintEl = $('#budget-hint');
  if (!hintEl) return;
  const dept = $('#request-form [name="department"]')?.value;
  const cat = $('#request-form [name="category"]')?.value;
  const year = Number($('#request-form [name="budgetYear"]')?.value);
  if (!dept || !cat || !year) {
    hintEl.textContent = '请选择部门、品类和年度查看预算余额';
    hintEl.className = 'budget-hint';
    return;
  }
  const budget = state.budgets.find((b) => b.department === dept && b.category === cat && b.year === year);
  if (!budget) {
    hintEl.textContent = `部门[${dept}]品类[${cat}]${year}年度暂无预算台账，提交后将不受预算管控`;
    hintEl.className = 'budget-hint hint-none';
    return;
  }
  if (budget.remainingCents <= 0) {
    hintEl.innerHTML = `⚠️ 部门[${dept}]品类[${cat}]${year}年度预算已用尽，剩余 <strong class="text-danger">${formatCents(budget.remainingCents)}</strong>`;
    hintEl.className = 'budget-hint hint-exhausted';
  } else {
    hintEl.innerHTML = `部门[${dept}]品类[${cat}]${year}年度剩余额度 <strong class="text-ok">${formatCents(budget.remainingCents)}</strong>（总额 ${formatCents(budget.annualAmountCents)}，已占用 ${formatCents(budget.annualAmountCents - budget.remainingCents)}）`;
    hintEl.className = 'budget-hint hint-ok';
  }
}

function formatCents(cents) {
  return money.format((Number(cents) || 0) / 100);
}

function toCents(value) {
  return Math.round(Number(value || 0) * 100);
}

function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2500);
}

function escapeHTML(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

document.addEventListener('change', (e) => {
  if (e.target.matches('#request-form [name="department"], #request-form [name="category"], #request-form [name="budgetYear"]')) {
    renderBudgetHint();
  }
});
