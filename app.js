/* ==========================================================
   سهلي حساب — سيستم محاسبة بقيد مزدوج (نسخة تجريبية)
   ========================================================== */
(function () {
  'use strict';
  var KEY = 'sahly_acc_v2';
  var CUR = 'ج.م';
  var TYPES = { asset: 'أصول', liability: 'التزامات', equity: 'حقوق ملكية', revenue: 'إيرادات', expense: 'مصروفات' };
  var TYPES_D = { asset: 'مدين', liability: 'دائن', equity: 'دائن', revenue: 'دائن', expense: 'مدين' };
  var db = null, view = 'dash', tab = 'pl';

  function uid(p) { return (p || 'x') + Math.random().toString(36).slice(2, 8); }
  function money(n) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + CUR; }
  function num(n, d) { return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function dayKey(d) { var x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }
  function fmtDate(iso) {
    var d = new Date(iso);
    return d.getDate() + ' ' + ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][d.getMonth()] + ' ' + d.getFullYear();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function sum(a, f) { return a.reduce(function (x, y) { return x + (f ? f(y) : y); }, 0); }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  function toast(msg, kind) {
    var t = document.createElement('div');
    t.className = 'toast ' + (kind || 'ok'); t.textContent = msg;
    $('#toastRoot').appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; t.style.transition = '.25s'; }, 2200);
    setTimeout(function () { t.remove(); }, 2600);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('مش قادر أحفظ', 'err'); } }
  function load() { try { var r = localStorage.getItem(KEY); if (r) { var d = JSON.parse(r); if (d && d.accounts && d.entries) return d; } } catch (e) {} return null; }

  /* ---------- بيانات تجريبية ---------- */
  function seed() {
    var A = [
      ['1000', 'النقدية بالصندوق', 'asset'], ['1010', 'البنك الأهلي — حساب جاري', 'asset'],
      ['1100', 'العملاء (ذمم مدينة)', 'asset'], ['1200', 'المخزون', 'asset'],
      ['1500', 'أثاث وأجهزة (أصول ثابتة)', 'asset'],
      ['2000', 'الموردون (ذمم دائنة)', 'liability'], ['2100', 'ضريبة القيمة المضافة المستحقة', 'liability'],
      ['2200', 'مصروفات مستحقة', 'liability'],
      ['3000', 'رأس المال', 'equity'], ['3100', 'أرباح محتجزة', 'equity'],
      ['4000', 'إيرادات المبيعات', 'revenue'], ['4100', 'إيرادات خدمات', 'revenue'],
      ['5000', 'تكلفة البضاعة المباعة', 'expense'], ['5100', 'رواتب وأجور', 'expense'],
      ['5200', 'إيجار', 'expense'], ['5300', 'كهرباء ومياه وإنترنت', 'expense'],
      ['5400', 'تسويق وإعلانات', 'expense'], ['5500', 'مصروفات تشغيلية أخرى', 'expense']
    ];
    var d = {
      company: 'شركة النور للتجارة', vatRate: 14,
      accounts: A.map(function (a, i) { return { id: 'a' + (i + 1), code: a[0], name: a[1], type: a[2] }; }),
      entries: [], invoices: [], expenses: [],
      contacts: [
        { id: 'k1', name: 'مؤسسة الأمل للتوريدات', type: 'vendor', phone: '01000112233' },
        { id: 'k2', name: 'شركة دلتا للأجهزة', type: 'vendor', phone: '01122334455' },
        { id: 'k3', name: 'معرض النخبة', type: 'customer', phone: '01233445566' },
        { id: 'k4', name: 'شركة الرياض للمقاولات', type: 'customer', phone: '01555667788' },
        { id: 'k5', name: 'مطاعم البحر', type: 'customer', phone: '01099887766' }
      ],
      counter: 1, ecounter: 1, invcounter: 1001, expcounter: 501
    };
    var by = function (code) { return d.accounts.filter(function (a) { return a.code === code; })[0].id; };
    function entry(date, memo, lines, source) {
      d.entries.push({ id: uid('e'), no: 'JV-' + String(d.ecounter++).padStart(4, '0'), date: date, memo: memo, source: source || 'manual', lines: lines });
    }
    // قيد افتتاحي
    var openDate = new Date(); openDate.setMonth(openDate.getMonth() - 3); openDate.setDate(1);
    entry(openDate.toISOString(), 'قيد افتتاحي — بداية النشاط', [
      { accId: by('1000'), debit: 120000, credit: 0 },
      { accId: by('1010'), debit: 280000, credit: 0 },
      { accId: by('1200'), debit: 150000, credit: 0 },
      { accId: by('1500'), debit: 90000, credit: 0 },
      { accId: by('3000'), debit: 0, credit: 640000 }
    ], 'opening');

    var customers = d.contacts.filter(function (c) { return c.type === 'customer'; });
    var vendors = d.contacts.filter(function (c) { return c.type === 'vendor'; });
    var items = [
      ['توريد أجهزة منزلية', 24000], ['توريد مفروشات', 17500], ['أدوات كهربائية', 32000],
      ['خدمات تركيب وصيانة', 9000], ['توريد مستلزمات مكتبية', 6800], ['أجهزة تكييف', 46000]
    ];
    // فواتير مبيعات على آخر 3 شهور
    for (var m = 2; m >= 0; m--) {
      for (var k = 0; k < 4; k++) {
        var dt = new Date(); dt.setMonth(dt.getMonth() - m); dt.setDate(3 + k * 7);
        if (dt > new Date()) continue;
        var it = items[(m * 4 + k) % items.length];
        var sub = round2(it[1] * (1 + (k % 3) * 0.15));
        var vat = round2(sub * d.vatRate / 100);
        var total = round2(sub + vat);
        var paid = (k % 3 !== 0);
        var cust = customers[(m + k) % customers.length];
        var inv = { id: uid('i'), no: 'INV-' + (d.invcounter++), date: dt.toISOString(), contactId: cust.id, contactName: cust.name, desc: it[0], sub: sub, vat: vat, total: total, paid: paid, entryId: null };
        var lines = [{ accId: by(paid ? (k % 2 ? '1010' : '1000') : '1100'), debit: total, credit: 0 },
          { accId: by('4000'), debit: 0, credit: sub },
          { accId: by('2100'), debit: 0, credit: vat }];
        var e = { id: uid('e'), no: 'JV-' + String(d.ecounter++).padStart(4, '0'), date: inv.date, memo: 'فاتورة مبيعات ' + inv.no + ' — ' + cust.name, source: 'invoice', refId: inv.id, lines: lines };
        d.entries.push(e); inv.entryId = e.id; d.invoices.push(inv);
      }
    }
    // مصروفات
    var exps = [
      ['إيجار المقر', '5200', 12000, 2, false], ['رواتب الفريق', '5100', 38000, 1, false],
      ['كهرباء ومياه', '5300', 2400, 1, true], ['حملة إعلانات فيسبوك', '5400', 3500, 2, true],
      ['إيجار المقر', '5200', 12000, 1, false], ['رواتب الفريق', '5100', 38000, 0, false],
      ['إنترنت وخط أرضي', '5300', 900, 0, true], ['صيانة أجهزة', '5500', 1750, 0, true]
    ];
    exps.forEach(function (x, idx) {
      var dt = new Date(); dt.setMonth(dt.getMonth() - x[3]); dt.setDate(5 + idx);
      if (dt > new Date()) return;
      var amount = x[2], vat = x[4] ? round2(amount * d.vatRate / 100) : 0, total = round2(amount + vat);
      var vend = vendors[idx % vendors.length];
      var paid = idx % 3 !== 0;
      var exp = { id: uid('x'), no: 'EXP-' + (d.expcounter++), date: dt.toISOString(), contactId: vend.id, contactName: vend.name, desc: x[0], accId: by(x[1]), sub: amount, vat: vat, total: total, paid: paid, entryId: null };
      var lines = [{ accId: by(x[1]), debit: amount, credit: 0 }];
      if (vat) lines.push({ accId: by('2100'), debit: vat, credit: 0 });
      lines.push({ accId: by(paid ? '1000' : '2000'), debit: 0, credit: total });
      var e = { id: uid('e'), no: 'JV-' + String(d.ecounter++).padStart(4, '0'), date: exp.date, memo: 'مصروف ' + exp.no + ' — ' + x[0], source: 'expense', refId: exp.id, lines: lines };
      d.entries.push(e); exp.entryId = e.id; d.expenses.push(exp);
    });
    // قيد يدوي: استحقاق ضريبة ومصروف مستحق
    var mDate = new Date(); mDate.setDate(mDate.getDate() - 12);
    entry(mDate.toISOString(), 'استحقاق فاتورة كهرباء الشهر', [
      { accId: by('5300'), debit: 1400, credit: 0 },
      { accId: by('2200'), debit: 0, credit: 1400 }
    ]);
    var dDate = new Date(); dDate.setDate(dDate.getDate() - 20);
    entry(dDate.toISOString(), 'تحصيل دفعة من عميل', [
      { accId: by('1000'), debit: 8000, credit: 0 },
      { accId: by('1100'), debit: 0, credit: 8000 }
    ]);
    d.entries.sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
    return d;
  }

  /* ---------- محرك الحسابات ---------- */
  function accById(id) { return db.accounts.filter(function (a) { return a.id === id; })[0]; }
  function entriesUntil(until) {
    if (!until) return db.entries;
    return db.entries.filter(function (e) { return dayKey(e.date) <= until; });
  }
  function accMove(accId, until) {
    var dr = 0, cr = 0;
    entriesUntil(until).forEach(function (e) {
      e.lines.forEach(function (l) { if (l.accId === accId) { dr += l.debit || 0; cr += l.credit || 0; } });
    });
    return { dr: round2(dr), cr: round2(cr) };
  }
  function accBalance(accId, until) {
    var a = accById(accId); if (!a) return 0;
    var m = accMove(accId, until);
    return a.type === 'asset' || a.type === 'expense' ? round2(m.dr - m.cr) : round2(m.cr - m.dr);
  }
  function totalByType(type, until) {
    return round2(sum(db.accounts.filter(function (a) { return a.type === type; }), function (a) { return accBalance(a.id, until); }));
  }
  function netProfit(until) { return round2(totalByType('revenue', until) - totalByType('expense', until)); }
  function trialBalance(until) {
    var rows = db.accounts.map(function (a) {
      var m = accMove(a.id, until);
      var net = round2(m.dr - m.cr);
      return { a: a, dr: m.dr, cr: m.cr, net: net };
    });
    return { rows: rows, totalDr: round2(sum(rows, function (r) { return r.dr; })), totalCr: round2(sum(rows, function (r) { return r.cr; })) };
  }
  function arBalance() { return accBalance(db.accounts.filter(function (a) { return a.code === '1100'; })[0].id); }
  function periodRange(months) {
    var to = dayKey(new Date());
    var from = new Date(); from.setMonth(from.getMonth() - (months - 1)); from.setDate(1);
    return { from: dayKey(from), to: to };
  }
  function entriesInRange(from, to) {
    return db.entries.filter(function (e) { var k = dayKey(e.date); return (!from || k >= from) && (!to || k <= to); });
  }
  function plInRange(from, to) {
    var rev = {}, exp = {};
    entriesInRange(from, to).forEach(function (e) {
      e.lines.forEach(function (l) {
        var a = accById(l.accId); if (!a) return;
        var v = (l.credit || 0) - (l.debit || 0);
        if (a.type === 'revenue') rev[a.id] = round2((rev[a.id] || 0) + v);
        if (a.type === 'expense') exp[a.id] = round2((exp[a.id] || 0) - v);
      });
    });
    return { rev: rev, exp: exp, totalRev: round2(sum(Object.keys(rev), function (k) { return rev[k]; })), totalExp: round2(sum(Object.keys(exp), function (k) { return exp[k]; })) };
  }
  function accountOptions(sel, filter) {
    var list = db.accounts.slice().sort(function (a, b) { return a.code.localeCompare(b.code); });
    if (filter) list = list.filter(filter);
    return list.map(function (a) {
      return '<option value="' + a.id + '"' + (a.id === sel ? ' selected' : '') + '>' + a.code + ' — ' + esc(a.name) + '</option>';
    }).join('');
  }

  /* ---------- مودال ---------- */
  function modal(o) {
    closeModal();
    var ov = document.createElement('div');
    ov.className = 'ov';
    ov.innerHTML = '<div class="dlg ' + (o.wide ? 'wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="dlg-h"><b>' + esc(o.title) + '</b><button type="button" data-close aria-label="إغلاق">✕</button></div>' +
      '<div class="dlg-b">' + o.body + '</div>' + (o.footer ? '<div class="dlg-f">' + o.footer + '</div>' : '') + '</div>';
    $('#modalRoot').appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.hasAttribute('data-close')) closeModal(); });
    document.addEventListener('keydown', escClose);
    if (o.onOpen) o.onOpen(ov);
    return ov;
  }
  function escClose(e) { if (e.key === 'Escape') closeModal(); }
  function closeModal() { $('#modalRoot').innerHTML = ''; document.removeEventListener('keydown', escClose); }

  function pageHead(t, s, acts) {
    return '<div class="page-h"><div class="ttl"><h1>' + t + '</h1><p>' + s + '</p></div><div class="acts">' + (acts || '') + '</div></div>';
  }
  function kpi(label, val, sub, hl) {
    return '<div class="kpi' + (hl ? ' hl' : '') + '"><span>' + label + '</span><b>' + val + '</b><small>' + sub + '</small></div>';
  }

  function render() {
    $$('#nav .navitem').forEach(function (b) { b.classList.toggle('on', b.dataset.view === view); });
    var v = $('#view');
    if (view === 'dash') v.innerHTML = dashHTML(), wireDash();
    else if (view === 'accounts') v.innerHTML = accountsHTML(), wireAccounts();
    else if (view === 'journal') v.innerHTML = journalHTML(), wireJournal();
    else if (view === 'invoices') v.innerHTML = invoicesHTML(), wireInvoices();
    else if (view === 'expenses') v.innerHTML = expensesHTML(), wireExpenses();
    else if (view === 'tb') v.innerHTML = tbHTML(), wireTB();
    else if (view === 'vat') v.innerHTML = vatHTML(), wireVAT();
    else if (view === 'aging') v.innerHTML = agingHTML(), wireAging();
    else if (view === 'creditors') v.innerHTML = creditorsHTML(), wireCreditors();
    else if (view === 'cash') v.innerHTML = cashHTML(), wireCash();
    else if (view === 'reports') v.innerHTML = reportsHTML(), wireReports();
  }

  /* ===================== لوحة التحكم ===================== */
  function dashHTML() {
    var today = dayKey(new Date());
    var rv = totalByType('revenue'), ex = totalByType('expense'), np = netProfit();
    var cash = accBalance(db.accounts.filter(function (a) { return a.code === '1000'; })[0].id) +
      accBalance(db.accounts.filter(function (a) { return a.code === '1010'; })[0].id);
    var tb = trialBalance();
    var balanced = Math.abs(tb.totalDr - tb.totalCr) < 0.01;
    var unpaid = db.invoices.filter(function (i) { return !i.paid; });

    // إيراد ومصروف آخر 6 شهور
    var months = [];
    for (var m = 5; m >= 0; m--) {
      var d0 = new Date(); d0.setDate(1); d0.setMonth(d0.getMonth() - m);
      var d1 = new Date(d0); d1.setMonth(d1.getMonth() + 1); d1.setDate(0);
      var p = plInRange(dayKey(d0), dayKey(d1));
      months.push({ label: ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][d0.getMonth()], rev: p.totalRev, exp: p.totalExp });
    }
    var maxV = Math.max.apply(null, months.map(function (x) { return Math.max(x.rev, x.exp); }).concat([1]));

    return pageHead('لوحة التحكم', esc(db.company) + ' — نظرة على الأرقام والمركز المالي.',
      '<span class="badge ' + (balanced ? '' : 'danger') + '">' + (balanced ? 'الميزان متوازن ✓' : 'الميزان مش متوازن') + '</span>') +
      '<div class="kpis">' +
      kpi('إجمالي الإيرادات', money(rv), db.invoices.length + ' فاتورة مبيعات', true) +
      kpi('إجمالي المصروفات', money(ex), db.expenses.length + ' مستند مصروف') +
      kpi('صافي الربح', money(np), np >= 0 ? 'ربح حتى تاريخه' : 'خسارة') +
      kpi('النقدية والبنك', money(cash), 'ذمم مدينة ' + money(arBalance())) +
      '</div>' +
      '<div class="two"><div class="card"><h3>الإيراد والمصروف آخر 6 شهور</h3>' +
      '<div class="bars">' + months.map(function (x) {
        return '<div class="bar"><span class="val">' + num(Math.round(x.rev / 1000)) + 'k</span>' +
          '<div style="display:flex;gap:3px;align-items:flex-end;width:100%;justify-content:center">' +
          '<div class="col" style="height:' + Math.max(2, Math.round(x.rev / maxV * 100)) + 'px;background:linear-gradient(180deg,#3A86FF,#7FB0FF)"></div>' +
          '<div class="col" style="height:' + Math.max(2, Math.round(x.exp / maxV * 100)) + 'px;background:linear-gradient(180deg,#0D3B66,#4a6684)"></div>' +
          '</div><span class="lbl">' + x.label + '</span></div>';
      }).join('') + '</div>' +
      '<div style="display:flex;gap:16px;margin-top:10px;font-size:12px;color:var(--ink2)"><span>■ إيراد</span><span style="color:var(--navy)">■ مصروف</span></div></div>' +
      '<div class="card"><h3>فواتير غير محصلة</h3>' +
      (unpaid.length ? '<div class="tw"><table><thead><tr><th>الفاتورة</th><th>العميل</th><th class="num">المبلغ</th></tr></thead><tbody>' +
        unpaid.slice(0, 6).map(function (i) {
          return '<tr><td><b>' + esc(i.no) + '</b></td><td>' + esc(i.contactName) + '</td><td class="num">' + money(i.total) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div class="totline"><span>إجمالي الذمم المدينة</span><span>' + money(sum(unpaid, function (i) { return i.total; })) + '</span></div>'
        : '<div class="empty">كل الفواتير محصلة</div>') +
      '</div></div>' +
      '<div class="card" style="margin-top:16px"><h3>آخر القيود <a href="#" class="badge" data-go="journal">كل القيود</a></h3>' +
      entryTable(db.entries.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); }).slice(0, 6)) + '</div>';
  }
  function wireDash() {
    $$('#view [data-go]').forEach(function (b) {
      b.addEventListener('click', function (e) { e.preventDefault(); view = b.dataset.go; render(); window.scrollTo(0, 0); });
    });
  }

  function entryTable(list) {
    return '<div class="tw"><table><thead><tr><th>القيد</th><th>التاريخ</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (e) {
        var dr = sum(e.lines, function (l) { return l.debit || 0; });
        return '<tr><td><b>' + esc(e.no) + '</b></td><td>' + fmtDate(e.date) + '</td><td>' + esc(e.memo) + '</td>' +
          '<td class="num">' + money(dr) + '</td><td class="num">' + money(dr) + '</td>' +
          '<td class="num"><button class="btn ghost sm" type="button" data-entry="' + e.id + '">عرض</button></td></tr>';
      }).join('') : '<tr><td colspan="6"><div class="empty">مفيش قيود</div></td></tr>') + '</tbody></table></div>';
  }

  /* ===================== دليل الحسابات ===================== */
  function accountsHTML() {
    return pageHead('دليل الحسابات', db.accounts.length + ' حساب — الأرصدة محسوبة من القيود المسجلة.',
      '<button class="btn sm" type="button" id="aAdd">+ حساب جديد</button>') +
      '<div class="card" id="accList"></div>';
  }
  function drawAccounts() {
    var html = '';
    ['asset', 'liability', 'equity', 'revenue', 'expense'].forEach(function (t) {
      var list = db.accounts.filter(function (a) { return a.type === t; }).sort(function (x, y) { return x.code.localeCompare(y.code); });
      if (!list.length) return;
      var tot = round2(sum(list, function (a) { return accBalance(a.id); }));
      html += '<div class="typehead"><span>' + TYPES[t] + ' <span class="badge mute">' + TYPES_D[t] + '</span></span><span>' + money(tot) + '</span></div>';
      html += list.map(function (a) {
        var bal = accBalance(a.id);
        return '<div class="acc-row"><span class="code">' + esc(a.code) + '</span><span class="nm">' + esc(a.name) + '</span>' +
          '<span class="bl">' + money(bal) + '</span>' +
          '<button class="btn ghost sm" type="button" data-aedit="' + a.id + '">تعديل</button>' +
          '<button class="btn ghost sm" type="button" data-aledger="' + a.id + '">الأستاذ</button></div>';
      }).join('');
    });
    $('#accList').innerHTML = html || '<div class="empty">مفيش حسابات</div>';
  }
  function wireAccounts() {
    drawAccounts();
    $('#aAdd').addEventListener('click', function () { accountForm(null); });
    $('#accList').addEventListener('click', function (e) {
      var ed = e.target.closest('[data-aedit]'), lg = e.target.closest('[data-aledger]');
      if (ed) accountForm(accById(ed.dataset.aedit));
      if (lg) showLedger(lg.dataset.aledger);
    });
  }
  function accountForm(a) {
    var isNew = !a;
    a = a || { code: '', name: '', type: 'asset' };
    modal({
      title: isNew ? 'حساب جديد' : 'تعديل حساب',
      body: '<div class="f2"><div class="field"><label for="cCode">كود الحساب</label><input id="cCode" value="' + esc(a.code) + '" placeholder="1100"></div>' +
        '<div class="field"><label for="cType">نوع الحساب</label><select id="cType">' +
        Object.keys(TYPES).map(function (t) { return '<option value="' + t + '"' + (t === a.type ? ' selected' : '') + '>' + TYPES[t] + ' — طبيعته ' + TYPES_D[t] + '</option>'; }).join('') +
        '</select></div></div>' +
        '<div class="field"><label for="cName">اسم الحساب</label><input id="cName" value="' + esc(a.name) + '"></div>' +
        '<p class="hint">الأرصدة بتتحسب من القيود، مفيش رصيد افتتاحي مباشر. سجّل رصيد البداية في قيد افتتاحي.</p>',
      footer: '<button class="btn" type="button" id="cSave">حفظ</button><button class="btn ghost" type="button" data-close>إلغاء</button>',
      onOpen: function (ov) {
        $('#cSave', ov).addEventListener('click', function () {
          var code = $('#cCode', ov).value.trim(), name = $('#cName', ov).value.trim();
          if (!code || !name) { toast('الكود والاسم مطلوبين', 'err'); return; }
          if (db.accounts.filter(function (x) { return x.code === code && x.id !== a.id; }).length) { toast('الكود مستخدم قبل كده', 'err'); return; }
          if (isNew) db.accounts.push({ id: uid('a'), code: code, name: name, type: $('#cType', ov).value });
          else { a.code = code; a.name = name; a.type = $('#cType', ov).value; }
          save(); closeModal(); render(); toast('تم الحفظ');
        });
        $('#cCode', ov).focus();
      }
    });
  }

  /* ===================== قيود اليومية ===================== */
  function journalHTML() {
    return pageHead('قيود اليومية', db.entries.length + ' قيد — كل قيد لازم يكون مدين = دائن.',
      '<button class="btn sm" type="button" id="jAdd">+ قيد جديد</button>') +
      '<div class="card"><div class="searchrow"><input id="jq" type="search" placeholder="ابحث برقم القيد أو البيان…">' +
      '<select id="jfilter" style="max-width:190px"><option value="">كل المصادر</option><option value="manual">يدوي</option><option value="invoice">فواتير</option><option value="expense">مصروفات</option><option value="opening">افتتاحي</option></select></div>' +
      '<div id="jTable"></div></div>';
  }
  function drawJournal() {
    var q = ($('#jq').value || '').trim().toLowerCase();
    var f = $('#jfilter').value;
    var list = db.entries.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); }).filter(function (e) {
      return (!q || e.no.toLowerCase().indexOf(q) >= 0 || e.memo.toLowerCase().indexOf(q) >= 0) && (!f || e.source === f);
    });
    $('#jTable').innerHTML = entryTable(list.slice(0, 80));
  }
  function wireJournal() {
    drawJournal();
    $('#jq').addEventListener('input', drawJournal);
    $('#jfilter').addEventListener('change', drawJournal);
    $('#jAdd').addEventListener('click', function () { journalForm(); });
    $('#jTable').addEventListener('click', function (e) {
      var b = e.target.closest('[data-entry]');
      if (b) showEntry(db.entries.filter(function (x) { return x.id === b.dataset.entry; })[0]);
    });
  }
  function showEntry(e) {
    if (!e) return;
    var rows = e.lines.map(function (l) {
      var a = accById(l.accId) || { code: '—', name: 'حساب محذوف' };
      return '<tr><td>' + esc(a.code) + ' — ' + esc(a.name) + '</td><td class="num">' + (l.debit ? money(l.debit) : '—') + '</td><td class="num">' + (l.credit ? money(l.credit) : '—') + '</td></tr>';
    }).join('');
    var dr = sum(e.lines, function (l) { return l.debit || 0; });
    modal({
      title: 'قيد ' + esc(e.no), wide: true,
      body: '<div class="inv-meta"><div>التاريخ: <b>' + fmtDate(e.date) + '</b></div><div>المصدر: <b>' + ({ manual: 'يدوي', invoice: 'فاتورة مبيعات', expense: 'مصروف', opening: 'افتتاحي' }[e.source] || e.source) + '</b></div>' +
        '<div style="grid-column:1/-1">البيان: <b>' + esc(e.memo) + '</b></div></div>' +
        '<div class="tw"><table><thead><tr><th>الحساب</th><th class="num">مدين</th><th class="num">دائن</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="totline"><span>الإجمالي</span><span>' + money(dr) + ' = ' + money(dr) + '</span></div>',
      footer: '<button class="btn ghost" type="button" id="eDel">مسح القيد</button><button class="btn ghost" type="button" data-close>إغلاق</button>',
      onOpen: function (ov) {
        $('#eDel', ov).addEventListener('click', function () {
          if (e.source !== 'manual') { toast('القيد ده جاي من فاتورة أو مصروف، امسح المستند نفسه', 'err'); return; }
          if (!confirm('تمسح القيد ' + e.no + '؟')) return;
          db.entries = db.entries.filter(function (x) { return x.id !== e.id; });
          save(); closeModal(); render(); toast('تم مسح القيد');
        });
      }
    });
  }

  function journalForm() {
    var lines = [{ accId: '', debit: '', credit: '' }, { accId: '', debit: '', credit: '' }];
    modal({
      title: 'قيد يومية جديد', wide: true,
      body: '<div class="f2"><div class="field"><label for="jDate">التاريخ</label><input id="jDate" type="date" value="' + dayKey(new Date()) + '"></div>' +
        '<div class="field"><label for="jRef">مستند / مرجع (اختياري)</label><input id="jRef" placeholder="مثال: إيصال 2451"></div></div>' +
        '<div class="field"><label for="jMemo">البيان</label><input id="jMemo" placeholder="مثال: استحقاق إيجار شهر ديسمبر"></div>' +
        '<label style="margin-top:6px">بنود القيد</label><div id="jLines"></div>' +
        '<button class="btn ghost sm" type="button" id="jAddLine" style="margin-top:6px">+ بند</button>' +
        '<div class="bal" id="jBal">المجموع: مدين 0.00 / دائن 0.00</div>',
      footer: '<button class="btn" type="button" id="jSave">حفظ القيد</button><button class="btn ghost" type="button" data-close>إلغاء</button>',
      onOpen: function (ov) {
        function drawLines() {
          $('#jLines', ov).innerHTML = lines.map(function (l, i) {
            return '<div class="entry-line" data-i="' + i + '">' +
              '<select data-acc="' + i + '"><option value="">اختار الحساب…</option>' + accountOptions(l.accId) + '</select>' +
              '<input data-dr="' + i + '" type="number" min="0" step="0.01" placeholder="مدين" value="' + (l.debit || '') + '">' +
              '<input data-cr="' + i + '" type="number" min="0" step="0.01" placeholder="دائن" value="' + (l.credit || '') + '">' +
              '<button class="x" type="button" data-del="' + i + '" aria-label="مسح البند">✕</button></div>';
          }).join('');
          var dr = sum(lines, function (l) { return Number(l.debit) || 0; });
          var cr = sum(lines, function (l) { return Number(l.credit) || 0; });
          var ok = Math.abs(dr - cr) < 0.005 && dr > 0;
          var bal = $('#jBal', ov);
          bal.className = 'bal ' + (ok ? 'ok' : 'bad');
          bal.textContent = 'المجموع: مدين ' + num(dr, 2) + ' / دائن ' + num(cr, 2) + (ok ? ' — متوازن ✓' : ' — لازم يتساوى');
        }
        drawLines();
        ov.addEventListener('input', function (e) {
          var t = e.target;
          if (t.dataset.acc !== undefined) lines[+t.dataset.acc].accId = t.value;
          if (t.dataset.dr !== undefined) { lines[+t.dataset.dr].debit = t.value; if (t.value) lines[+t.dataset.dr].credit = ''; }
          if (t.dataset.cr !== undefined) { lines[+t.dataset.cr].credit = t.value; if (t.value) lines[+t.dataset.cr].debit = ''; }
          if (t.dataset.dr !== undefined || t.dataset.cr !== undefined) {
            var dr = sum(lines, function (l) { return Number(l.debit) || 0; });
            var cr = sum(lines, function (l) { return Number(l.credit) || 0; });
            var ok = Math.abs(dr - cr) < 0.005 && dr > 0;
            var bal = $('#jBal', ov);
            bal.className = 'bal ' + (ok ? 'ok' : 'bad');
            bal.textContent = 'المجموع: مدين ' + num(dr, 2) + ' / دائن ' + num(cr, 2) + (ok ? ' — متوازن ✓' : ' — لازم يتساوى');
          }
        });
        ov.addEventListener('click', function (e) {
          var d = e.target.closest('[data-del]');
          if (d) { if (lines.length <= 2) { toast('القيد لازم يكون بندين على الأقل', 'err'); return; } lines.splice(+d.dataset.del, 1); drawLines(); }
        });
        $('#jAddLine', ov).addEventListener('click', function () { lines.push({ accId: '', debit: '', credit: '' }); drawLines(); });
        $('#jSave', ov).addEventListener('click', function () {
          var memo = $('#jMemo', ov).value.trim();
          var date = $('#jDate', ov).value;
          var good = lines.filter(function (l) { return l.accId && ((Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0); });
          if (!memo) { toast('اكتب بيان القيد', 'err'); return; }
          if (good.length < 2) { toast('لازم بندين على الأقل بحسابات', 'err'); return; }
          var dr = sum(good, function (l) { return Number(l.debit) || 0; });
          var cr = sum(good, function (l) { return Number(l.credit) || 0; });
          if (Math.abs(dr - cr) > 0.005) { toast('القيد مش متوازن: مدين ≠ دائن', 'err'); return; }
          db.entries.push({
            id: uid('e'), no: 'JV-' + String(db.ecounter++).padStart(4, '0'),
            date: new Date(date + 'T12:00:00').toISOString(), memo: memo, ref: $('#jRef', ov).value.trim(), source: 'manual',
            lines: good.map(function (l) { return { accId: l.accId, debit: round2(l.debit), credit: round2(l.credit) }; })
          });
          db.entries.sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
          save(); closeModal(); render(); toast('تم تسجيل القيد');
        });
        $('#jMemo', ov).focus();
      }
    });
  }

  /* ===================== فواتير المبيعات ===================== */
  function invoicesHTML() {
    var unpaid = db.invoices.filter(function (i) { return !i.paid; });
    return pageHead('فواتير المبيعات', db.invoices.length + ' فاتورة — كل فاتورة بتعمل قيد تلقائي متوازن.',
      '<button class="btn sm" type="button" id="iAdd">+ فاتورة جديدة</button>') +
      '<div class="kpis">' +
      kpi('إجمالي الفواتير', money(sum(db.invoices, function (i) { return i.total; })), db.invoices.length + ' فاتورة', true) +
      kpi('غير محصلة', money(sum(unpaid, function (i) { return i.total; })), unpaid.length + ' فاتورة') +
      kpi('ضريبة القيمة المضافة', money(sum(db.invoices, function (i) { return i.vat; })), 'نسبة ' + db.vatRate + '%') +
      '</div>' +
      '<div class="card"><div class="searchrow"><input id="iq" type="search" placeholder="ابحث برقم الفاتورة أو العميل…"></div>' +
      '<div id="iTable"></div></div>';
  }
  function drawInvoices() {
    var q = ($('#iq').value || '').trim().toLowerCase();
    var list = db.invoices.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); }).filter(function (i) {
      return !q || i.no.toLowerCase().indexOf(q) >= 0 || i.contactName.toLowerCase().indexOf(q) >= 0;
    });
    $('#iTable').innerHTML = '<div class="tw"><table><thead><tr><th>الفاتورة</th><th>التاريخ</th><th>العميل</th><th>الوصف</th><th class="num">قبل الضريبة</th><th class="num">الإجمالي</th><th>الحالة</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (i) {
        return '<tr><td><b>' + esc(i.no) + '</b></td><td>' + fmtDate(i.date) + '</td><td>' + esc(i.contactName) + '</td><td>' + esc(i.desc) + '</td>' +
          '<td class="num">' + money(i.sub) + '</td><td class="num"><b>' + money(i.total) + '</b></td>' +
          '<td>' + (i.paid ? '<span class="badge">محصلة</span>' : '<span class="badge warn">آجل</span>') + '</td>' +
          '<td class="num" style="white-space:nowrap">' + (i.paid ? '' : '<button class="btn ghost sm" type="button" data-collect="' + i.id + '">تحصيل</button> ') +
          '<button class="btn ghost sm" type="button" data-iprint="' + i.id + '">طباعة</button> ' +
          '<button class="btn ghost sm" type="button" data-ientry="' + i.id + '">القيد</button></td></tr>';
      }).join('') : '<tr><td colspan="8"><div class="empty">مفيش فواتير</div></td></tr>') + '</tbody></table></div>';
  }
  function wireInvoices() {
    drawInvoices();
    $('#iq').addEventListener('input', drawInvoices);
    $('#iAdd').addEventListener('click', invoiceForm);
    $('#iTable').addEventListener('click', function (e) {
      var c = e.target.closest('[data-collect]'), en = e.target.closest('[data-ientry]'), ip = e.target.closest('[data-iprint]');
      if (ip) {
        var pinv = db.invoices.filter(function (x) { return x.id === ip.dataset.iprint; })[0];
        if (pinv) printAccInvoice(pinv);
        return;
      }
      if (c) collect(c.dataset.collect);
      if (en) {
        var inv = db.invoices.filter(function (x) { return x.id === en.dataset.ientry; })[0];
        showEntry(db.entries.filter(function (x) { return x.id === inv.entryId; })[0]);
      }
    });
  }
  function collect(id) {
    var inv = db.invoices.filter(function (x) { return x.id === id; })[0];
    if (!inv) return;
    if (!confirm('تحصيل ' + inv.no + ' بمبلغ ' + money(inv.total) + ' نقدية؟')) return;
    var cash = db.accounts.filter(function (a) { return a.code === '1000'; })[0];
    var ar = db.accounts.filter(function (a) { return a.code === '1100'; })[0];
    db.entries.push({
      id: uid('e'), no: 'JV-' + String(db.ecounter++).padStart(4, '0'), date: new Date().toISOString(),
      memo: 'تحصيل فاتورة ' + inv.no + ' — ' + inv.contactName, source: 'manual',
      lines: [{ accId: cash.id, debit: inv.total, credit: 0 }, { accId: ar.id, debit: 0, credit: inv.total }]
    });
    inv.paid = true;
    db.entries.sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
    save(); render(); toast('تم التحصيل وتسجيل القيد');
  }
  function invoiceForm() {
    var customers = db.contacts.filter(function (c) { return c.type === 'customer'; });
    modal({
      title: 'فاتورة مبيعات جديدة',
      body: '<div class="f2"><div class="field"><label for="vDate">التاريخ</label><input id="vDate" type="date" value="' + dayKey(new Date()) + '"></div>' +
        '<div class="field"><label for="vCust">العميل</label><select id="vCust">' + customers.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="field"><label for="vDesc">الوصف</label><input id="vDesc" placeholder="مثال: توريد أجهزة منزلية"></div>' +
        '<div class="f2"><div class="field"><label for="vAmount">المبلغ قبل الضريبة</label><input id="vAmount" type="number" min="0" step="0.01" value="10000"></div>' +
        '<div class="field"><label for="vPay">الدفع</label><select id="vPay"><option value="cash">نقدية (بتدخل الصندوق)</option><option value="bank">بنك</option><option value="credit">آجل (ذمم مدينة)</option></select></div></div>' +
        '<div class="dl sub" id="vCalc"></div>' +
        '<p class="hint">القيد: من ح/ النقدية أو البنك أو العملاء — إلى ح/ إيرادات المبيعات + ضريبة القيمة المضافة المستحقة.</p>',
      footer: '<button class="btn" type="button" id="vSave">حفظ الفاتورة</button><button class="btn ghost" type="button" data-close>إلغاء</button>',
      onOpen: function (ov) {
        function calc() {
          var amt = Number($('#vAmount', ov).value) || 0;
          var vat = round2(amt * db.vatRate / 100);
          $('#vCalc', ov).innerHTML = '<div class="dl"><span>قبل الضريبة</span><b>' + money(amt) + '</b></div>' +
            '<div class="dl"><span>ضريبة ' + db.vatRate + '%</span><b>' + money(vat) + '</b></div>' +
            '<div class="dl total"><span>الإجمالي</span><span>' + money(amt + vat) + '</span></div>';
        }
        calc();
        $('#vAmount', ov).addEventListener('input', calc);
        $('#vSave', ov).addEventListener('click', function () {
          var amt = Number($('#vAmount', ov).value) || 0;
          if (!(amt > 0)) { toast('اكتب مبلغ أكبر من صفر', 'err'); return; }
          var cid = $('#vCust', ov).value;
          var cust = db.contacts.filter(function (c) { return c.id === cid; })[0];
          var vat = round2(amt * db.vatRate / 100), total = round2(amt + vat);
          var pay = $('#vPay', ov).value;
          var debitCode = pay === 'cash' ? '1000' : (pay === 'bank' ? '1010' : '1100');
          var inv = {
            id: uid('i'), no: 'INV-' + (db.invcounter++), date: new Date($('#vDate', ov).value + 'T12:00:00').toISOString(),
            contactId: cust.id, contactName: cust.name, desc: $('#vDesc', ov).value.trim() || 'مبيعات',
            sub: amt, vat: vat, total: total, paid: pay !== 'credit', entryId: null
          };
          var e = {
            id: uid('e'), no: 'JV-' + String(db.ecounter++).padStart(4, '0'), date: inv.date,
            memo: 'فاتورة مبيعات ' + inv.no + ' — ' + cust.name, source: 'invoice', refId: inv.id,
            lines: [
              { accId: db.accounts.filter(function (a) { return a.code === debitCode; })[0].id, debit: total, credit: 0 },
              { accId: db.accounts.filter(function (a) { return a.code === '4000'; })[0].id, debit: 0, credit: amt },
              { accId: db.accounts.filter(function (a) { return a.code === '2100'; })[0].id, debit: 0, credit: vat }
            ]
          };
          db.entries.push(e); inv.entryId = e.id; db.invoices.push(inv);
          db.entries.sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
          save(); closeModal(); render(); toast('تم حفظ الفاتورة وقيدها');
        });
      }
    });
  }

  /* ===================== المصروفات ===================== */
  function expensesHTML() {
    return pageHead('المصروفات', db.expenses.length + ' مستند — كل مصروف بيتسجل على حسابه في القيود.',
      '<button class="btn sm" type="button" id="xAdd">+ مصروف جديد</button>') +
      '<div class="kpis">' +
      kpi('إجمالي المصروفات', money(sum(db.expenses, function (x) { return x.total; })), db.expenses.length + ' مستند', true) +
      kpi('مستحقة (آجل)', money(sum(db.expenses.filter(function (x) { return !x.paid; }), function (x) { return x.total; })), 'على الموردين') +
      kpi('مدفوعة', money(sum(db.expenses.filter(function (x) { return x.paid; }), function (x) { return x.total; })), 'من الصندوق') +
      '</div>' +
      '<div class="card"><div class="searchrow"><input id="xq" type="search" placeholder="ابحث بالوصف أو المورد…"></div><div id="xTable"></div></div>';
  }
  function drawExpenses() {
    var q = ($('#xq').value || '').trim().toLowerCase();
    var list = db.expenses.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); }).filter(function (x) {
      return !q || x.desc.toLowerCase().indexOf(q) >= 0 || x.contactName.toLowerCase().indexOf(q) >= 0;
    });
    $('#xTable').innerHTML = '<div class="tw"><table><thead><tr><th>المستند</th><th>التاريخ</th><th>الوصف</th><th>الحساب</th><th>المورد</th><th class="num">المبلغ</th><th>الحالة</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (x) {
        var a = accById(x.accId) || { name: '—' };
        return '<tr><td><b>' + esc(x.no) + '</b></td><td>' + fmtDate(x.date) + '</td><td>' + esc(x.desc) + '</td><td>' + esc(a.name) + '</td>' +
          '<td>' + esc(x.contactName) + '</td><td class="num"><b>' + money(x.total) + '</b></td>' +
          '<td>' + (x.paid ? '<span class="badge">مدفوع</span>' : '<span class="badge warn">آجل</span>') + '</td>' +
          '<td class="num" style="white-space:nowrap"><button class="btn ghost sm" type="button" data-xprint="' + x.id + '">طباعة</button> ' +
          '<button class="btn ghost sm" type="button" data-xentry="' + x.id + '">القيد</button></td></tr>';
      }).join('') : '<tr><td colspan="8"><div class="empty">مفيش مصروفات</div></td></tr>') + '</tbody></table></div>';
  }
  function wireExpenses() {
    drawExpenses();
    $('#xq').addEventListener('input', drawExpenses);
    $('#xAdd').addEventListener('click', expenseForm);
    $('#xTable').addEventListener('click', function (e) {
      var xp = e.target.closest('[data-xprint]');
      if (xp) {
        var px = db.expenses.filter(function (y) { return y.id === xp.dataset.xprint; })[0];
        if (px) printAccExpense(px);
        return;
      }
      var b = e.target.closest('[data-xentry]');
      if (b) {
        var x = db.expenses.filter(function (y) { return y.id === b.dataset.xentry; })[0];
        showEntry(db.entries.filter(function (y) { return y.id === x.entryId; })[0]);
      }
    });
  }
  function expenseForm() {
    var vendors = db.contacts.filter(function (c) { return c.type === 'vendor'; });
    modal({
      title: 'مصروف جديد',
      body: '<div class="f2"><div class="field"><label for="wDate">التاريخ</label><input id="wDate" type="date" value="' + dayKey(new Date()) + '"></div>' +
        '<div class="field"><label for="wAmount">المبلغ</label><input id="wAmount" type="number" min="0" step="0.01" value="1000"></div></div>' +
        '<div class="field"><label for="wDesc">الوصف</label><input id="wDesc" placeholder="مثال: إيجار شهر ديسمبر"></div>' +
        '<div class="f2"><div class="field"><label for="wAcc">حساب المصروف</label><select id="wAcc">' +
        accountOptions('', function (a) { return a.type === 'expense'; }) + '</select></div>' +
        '<div class="field"><label for="wVendor">المورد</label><select id="wVendor">' + vendors.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="f2"><div class="field"><label for="wPay">الدفع</label><select id="wPay"><option value="cash">نقدية من الصندوق</option><option value="bank">من البنك</option><option value="credit">آجل (ذمم دائنة)</option></select></div>' +
        '<div class="field"><label for="wVat">ضريبة القيمة المضافة %</label><input id="wVat" type="number" min="0" max="100" step="0.01" value="0"></div></div>',
      footer: '<button class="btn" type="button" id="wSave">حفظ</button><button class="btn ghost" type="button" data-close>إلغاء</button>',
      onOpen: function (ov) {
        $('#wSave', ov).addEventListener('click', function () {
          var amt = round2($('#wAmount', ov).value);
          if (!(amt > 0)) { toast('اكتب مبلغ صحيح', 'err'); return; }
          var desc = $('#wDesc', ov).value.trim();
          if (!desc) { toast('اكتب وصف المصروف', 'err'); return; }
          var vend = db.contacts.filter(function (c) { return c.id === $('#wVendor', ov).value; })[0];
          var pay = $('#wPay', ov).value;
          var creditCode = pay === 'cash' ? '1000' : (pay === 'bank' ? '1010' : '2000');
          var pct = Math.min(Math.max(Number($('#wVat', ov).value) || 0, 0), 100);
          var vatAmt = round2(amt * pct / 100);
          var totalAmt = round2(amt + vatAmt);
          var x = {
            id: uid('x'), no: 'EXP-' + (db.expcounter++), date: new Date($('#wDate', ov).value + 'T12:00:00').toISOString(),
            contactId: vend.id, contactName: vend.name, desc: desc, accId: $('#wAcc', ov).value,
            sub: amt, vat: vatAmt, total: totalAmt, paid: pay !== 'credit', entryId: null
          };
          var e = {
            id: uid('e'), no: 'JV-' + String(db.ecounter++).padStart(4, '0'), date: x.date, memo: 'مصروف ' + x.no + ' — ' + desc,
            source: 'expense', refId: x.id,
            lines: (function () {
              var ls = [{ accId: x.accId, debit: amt, credit: 0 }];
              if (vatAmt > 0) ls.push({ accId: db.accounts.filter(function (a) { return a.code === '2100'; })[0].id, debit: vatAmt, credit: 0 });
              ls.push({ accId: db.accounts.filter(function (a) { return a.code === creditCode; })[0].id, debit: 0, credit: totalAmt });
              return ls;
            })()
          };
          db.entries.push(e); x.entryId = e.id; db.expenses.push(x);
          db.entries.sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
          save(); closeModal(); render(); toast('تم تسجيل المصروف');
        });
      }
    });
  }

  /* ===================== ميزان المراجعة ===================== */
  function tbHTML() {
    return pageHead('ميزان المراجعة', 'كل الحسابات بأرصدتها — مجموع المدين لازم يساوي مجموع الدائن.',
      '<input id="tbUntil" type="date" value="' + dayKey(new Date()) + '" style="max-width:180px" aria-label="حتى تاريخ">') +
      '<div id="tbBody"></div>';
  }
  function drawTB() {
    var until = $('#tbUntil').value || dayKey(new Date());
    var t = trialBalance(until);
    var balanced = Math.abs(t.totalDr - t.totalCr) < 0.01;
    var rows = t.rows.filter(function (r) { return r.dr || r.cr; }).sort(function (a, b) { return a.a.code.localeCompare(b.a.code); });
    $('#tbBody').innerHTML =
      '<div class="kpis">' + kpi('مجموع المدين', money(t.totalDr), rows.length + ' حساب', true) +
      kpi('مجموع الدائن', money(t.totalCr), balanced ? 'متوازن ✓' : 'فرق ' + money(Math.abs(t.totalDr - t.totalCr))) +
      kpi('عدد الحسابات المستخدمة', num(rows.length), 'من ' + db.accounts.length) + '</div>' +
      '<div class="card"><div class="tw"><table><thead><tr><th>الكود</th><th>الحساب</th><th>النوع</th><th class="num">مدين</th><th class="num">دائن</th><th class="num">الرصيد</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(r.a.code) + '</td><td><b>' + esc(r.a.name) + '</b></td><td><span class="badge mute">' + TYPES[r.a.type] + '</span></td>' +
          '<td class="num">' + (r.dr ? money(r.dr) : '—') + '</td><td class="num">' + (r.cr ? money(r.cr) : '—') + '</td>' +
          '<td class="num"><b>' + money(Math.abs(r.net)) + '</b> <span class="mini">' + (r.net >= 0 ? 'مدين' : 'دائن') + '</span></td></tr>';
      }).join('') + '</tbody><tfoot><tr style="background:var(--ice);font-weight:800"><td colspan="3">الإجمالي</td>' +
      '<td class="num">' + money(t.totalDr) + '</td><td class="num">' + money(t.totalCr) + '</td><td class="num">' + (balanced ? '✓ متوازن' : '✗ فرق') + '</td></tr></tfoot></table></div></div>';
  }
  function wireTB() {
    drawTB();
    $('#tbUntil').addEventListener('change', drawTB);
  }

  /* ===================== التقارير ===================== */
  function reportsHTML() {
    return pageHead('التقارير المالية', 'قائمة الدخل، الميزانية العمومية، ودفتر الأستاذ.',
      '<select id="repMonths" style="max-width:200px"><option value="3">آخر 3 شهور</option><option value="6">آخر 6 شهور</option><option value="12">آخر سنة</option></select>') +
      '<div class="tabs" id="repTabs"><button data-tab="pl" class="on" type="button">قائمة الدخل</button><button data-tab="bs" type="button">الميزانية العمومية</button><button data-tab="gl" type="button">دفتر الأستاذ</button></div>' +
      '<div id="repBody"></div>';
  }
  function wireReports() {
    drawReports();
    $('#repMonths').addEventListener('change', drawReports);
    $('#repTabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-tab]'); if (!b) return;
      tab = b.dataset.tab;
      $$('#repTabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
      drawReports();
    });
  }
  function drawReports() {
    var months = Number($('#repMonths').value) || 3;
    var r = periodRange(months);
    if (tab === 'pl') {
      var p = plInRange(r.from, r.to);
      var revRows = db.accounts.filter(function (a) { return a.type === 'revenue' && p.rev[a.id]; });
      var expRows = db.accounts.filter(function (a) { return a.type === 'expense' && p.exp[a.id]; });
      $('#repBody').innerHTML = '<div class="card"><h3>قائمة الدخل — من ' + r.from + ' إلى ' + r.to + '</h3>' +
        revRows.map(function (a) { return '<div class="dl"><span>' + esc(a.code) + ' — ' + esc(a.name) + '</span><b>' + money(p.rev[a.id]) + '</b></div>'; }).join('') +
        '<div class="dl sub"><span>إجمالي الإيرادات</span><b>' + money(p.totalRev) + '</b></div>' +
        expRows.map(function (a) { return '<div class="dl"><span>' + esc(a.code) + ' — ' + esc(a.name) + '</span><b>(' + money(p.exp[a.id]) + ')</b></div>'; }).join('') +
        '<div class="dl sub"><span>إجمالي المصروفات</span><b>(' + money(p.totalExp) + ')</b></div>' +
        '<div class="dl total"><span>' + (p.totalRev - p.totalExp >= 0 ? 'صافي الربح' : 'صافي الخسارة') + '</span><span>' + money(Math.abs(p.totalRev - p.totalExp)) + '</span></div>' +
        '<div class="gauge"><i style="width:' + Math.min(100, p.totalRev ? Math.round(p.totalExp / p.totalRev * 100) : 0) + '%"></i></div>' +
        '<p class="mini" style="margin-top:6px">نسبة المصروفات من الإيراد: ' + (p.totalRev ? Math.round(p.totalExp / p.totalRev * 100) : 0) + '%</p></div>';
    } else if (tab === 'bs') {
      var until = dayKey(new Date());
      var assets = db.accounts.filter(function (a) { return a.type === 'asset'; });
      var liab = db.accounts.filter(function (a) { return a.type === 'liability'; });
      var eq = db.accounts.filter(function (a) { return a.type === 'equity'; });
      var ta = totalByType('asset', until), tl = totalByType('liability', until), te = totalByType('equity', until);
      var np = netProfit(until);
      var eqTotal = round2(te + np);
      $('#repBody').innerHTML = '<div class="two"><div class="card"><h3>الأصول</h3>' +
        assets.map(function (a) { var b = accBalance(a.id, until); return b ? '<div class="dl"><span>' + esc(a.name) + '</span><b>' + money(b) + '</b></div>' : ''; }).join('') +
        '<div class="dl total"><span>إجمالي الأصول</span><span>' + money(ta) + '</span></div></div>' +
        '<div class="card"><h3>الالتزامات وحقوق الملكية</h3>' +
        liab.map(function (a) { var b = accBalance(a.id, until); return b ? '<div class="dl"><span>' + esc(a.name) + '</span><b>' + money(b) + '</b></div>' : ''; }).join('') +
        eq.map(function (a) { var b = accBalance(a.id, until); return b ? '<div class="dl"><span>' + esc(a.name) + '</span><b>' + money(b) + '</b></div>' : ''; }).join('') +
        '<div class="dl"><span>صافي ربح الفترة (غير موزع)</span><b>' + money(np) + '</b></div>' +
        '<div class="dl total"><span>الإجمالي</span><span>' + money(round2(tl + eqTotal)) + '</span></div>' +
        (Math.abs(ta - (tl + eqTotal)) < 0.01 ? '<p class="mini" style="margin-top:8px">الميزانية متوازنة ✓</p>' : '<p class="mini" style="margin-top:8px;color:var(--danger)">فرق ' + money(Math.abs(ta - (tl + eqTotal))) + '</p>') +
        '</div></div>';
    } else {
      $('#repBody').innerHTML = '<div class="card"><h3>دفتر الأستاذ</h3>' +
        '<div class="searchrow"><select id="glAcc" style="max-width:340px">' + accountOptions('') + '</select></div><div id="glBody"></div></div>';
      drawLedger();
      $('#glAcc').addEventListener('change', drawLedger);
    }
  }
  function ledgerRows(accId) {
    var a = accById(accId);
    var bal = 0, rows = [];
    db.entries.slice().sort(function (x, y) { return new Date(x.date) - new Date(y.date); }).forEach(function (e) {
      e.lines.forEach(function (l) {
        if (l.accId !== accId) return;
        var d = l.debit || 0, c = l.credit || 0;
        bal += (a.type === 'asset' || a.type === 'expense') ? (d - c) : (c - d);
        rows.push({ date: e.date, no: e.no, memo: e.memo, d: d, c: c, bal: round2(bal) });
      });
    });
    return rows;
  }
  function drawLedger() {
    var sel = $('#glAcc'); if (!sel) return;
    var accId = sel.value;
    var rows = ledgerRows(accId);
    $('#glBody').innerHTML = '<div class="tw"><table><thead><tr><th>التاريخ</th><th>القيد</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th><th class="num">الرصيد</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        return '<tr><td>' + fmtDate(r.date) + '</td><td>' + esc(r.no) + '</td><td>' + esc(r.memo) + '</td>' +
          '<td class="num">' + (r.d ? money(r.d) : '—') + '</td><td class="num">' + (r.c ? money(r.c) : '—') + '</td>' +
          '<td class="num"><b>' + money(r.bal) + '</b></td></tr>';
      }).join('') : '<tr><td colspan="6"><div class="empty">مفيش حركة على الحساب ده</div></td></tr>') + '</tbody></table></div>';
  }
  function showLedger(accId) {
    var a = accById(accId);
    var rows = ledgerRows(accId);
    modal({
      title: 'دفتر أستاذ — ' + esc(a.name), wide: true,
      body: '<div class="tw"><table><thead><tr><th>التاريخ</th><th>القيد</th><th>البيان</th><th class="num">مدين</th><th class="num">دائن</th><th class="num">الرصيد</th></tr></thead><tbody>' +
        (rows.length ? rows.map(function (r) {
          return '<tr><td>' + fmtDate(r.date) + '</td><td>' + esc(r.no) + '</td><td>' + esc(r.memo) + '</td>' +
            '<td class="num">' + (r.d ? money(r.d) : '—') + '</td><td class="num">' + (r.c ? money(r.c) : '—') + '</td><td class="num"><b>' + money(r.bal) + '</b></td></tr>';
        }).join('') : '<tr><td colspan="6"><div class="empty">مفيش حركة</div></td></tr>') + '</tbody></table></div>',
      footer: '<button class="btn ghost" type="button" data-close>إغلاق</button>'
    });
  }

  /* ===================== ضريبة القيمة المضافة ===================== */
  var vatMonths = 3;
  function cashAccounts() {
    return db.accounts.filter(function (a) { return a.code === '1000' || a.code === '1010'; });
  }
  function vatBox(months) {
    var r = periodRange(months);
    var out = db.invoices.filter(function (i) { var k = dayKey(i.date); return k >= r.from && k <= r.to; });
    var inn = db.expenses.filter(function (x) { var k = dayKey(x.date); return k >= r.from && k <= r.to && (x.vat || 0) > 0; });
    var outVat = round2(sum(out, function (i) { return i.vat || 0; }));
    var inVat = round2(sum(inn, function (x) { return x.vat || 0; }));
    var acc = db.accounts.filter(function (a) { return a.code === '2100'; })[0];
    var mv = accMove(acc.id);
    var gl = round2(mv.cr - mv.dr);
    return { range: r, out: out, inn: inn, outVat: outVat, inVat: inVat, net: round2(outVat - inVat), gl: gl };
  }
  function vatHTML() {
    return pageHead('ضريبة القيمة المضافة', 'الضريبة اللي حصلتها من العملاء، واللي دفعتها على مشترياتك، والصافي المستحق للمصلحة.',
      '<select id="vatMonths" style="max-width:200px" aria-label="الفترة"><option value="1">آخر شهر</option><option value="3" selected>آخر 3 شهور</option><option value="6">آخر 6 شهور</option><option value="12">آخر سنة</option></select>') +
      '<div id="vatBody"></div>';
  }
  function drawVAT() {
    var b = vatBox(vatMonths);
    var diff = round2(b.net - b.gl);
    $('#vatBody').innerHTML =
      '<div class="kpis">' +
      kpi('ضريبة المخرجات (مبيعات)', money(b.outVat), b.out.length + ' فاتورة', true) +
      kpi('ضريبة المدخلات (مشتريات)', money(b.inVat), b.inn.length + ' فاتورة') +
      kpi('الصافي المستحق', money(b.net), 'للفترة ' + b.range.from + ' ← ' + b.range.to) +
      kpi('رصيد حساب الضريبة', money(b.gl), Math.abs(diff) < 0.01 ? 'مطابق للدفاتر' : 'فرق ' + money(diff)) +
      '</div>' +
      '<div class="two"><div class="card"><h3>ضريبة المخرجات — فواتير المبيعات</h3><div class="tw"><table><thead><tr><th>الفاتورة</th><th>العميل</th><th>التاريخ</th><th class="num">قبل الضريبة</th><th class="num">الضريبة</th></tr></thead><tbody>' +
      (b.out.length ? b.out.map(function (i) {
        return '<tr><td><b>' + esc(i.no) + '</b></td><td>' + esc(i.contactName) + '</td><td>' + fmtDate(i.date) + '</td>' +
          '<td class="num">' + money(i.sub) + '</td><td class="num"><b>' + money(i.vat) + '</b></td></tr>';
      }).join('') : '<tr><td colspan="5"><div class="empty">مفيش فواتير في الفترة</div></td></tr>') +
      '</tbody></table></div></div>' +
      '<div class="card"><h3>ضريبة المدخلات — المشتريات والمصروفات</h3><div class="tw"><table><thead><tr><th>المستند</th><th>المورد</th><th>التاريخ</th><th class="num">قبل الضريبة</th><th class="num">الضريبة</th></tr></thead><tbody>' +
      (b.inn.length ? b.inn.map(function (x) {
        return '<tr><td><b>' + esc(x.no) + '</b></td><td>' + esc(x.contactName) + '</td><td>' + fmtDate(x.date) + '</td>' +
          '<td class="num">' + money(x.sub) + '</td><td class="num"><b>' + money(x.vat) + '</b></td></tr>';
      }).join('') : '<tr><td colspan="5"><div class="empty">مفيش مصروفات عليها ضريبة في الفترة</div></td></tr>') +
      '</tbody></table></div></div></div>' +
      '<div class="card" style="margin-top:16px"><h3>الملخص اللي بيتبعت للمصلحة</h3><div class="tw"><table><tbody>' +
      '<tr><td>إجمالي المبيعات قبل الضريبة</td><td class="num"><b>' + money(sum(b.out, function (i) { return i.sub; })) + '</b></td></tr>' +
      '<tr><td>ضريبة المخرجات</td><td class="num"><b>' + money(b.outVat) + '</b></td></tr>' +
      '<tr><td>إجمالي المشتريات قبل الضريبة</td><td class="num"><b>' + money(sum(b.inn, function (x) { return x.sub; })) + '</b></td></tr>' +
      '<tr><td>ضريبة المدخلات</td><td class="num"><b>' + money(b.inVat) + '</b></td></tr>' +
      '<tr><td><b>صافي الضريبة المستحقة</b></td><td class="num"><b>' + money(b.net) + '</b></td></tr>' +
      '</tbody></table></div></div>';
  }
  function wireVAT() {
    drawVAT();
    $('#vatMonths').addEventListener('change', function (e) { vatMonths = Number(e.target.value); drawVAT(); });
  }

  /* ===================== أعمار الديون ===================== */
  function agingBuckets() {
    var now = new Date();
    var rows = {};
    var tot = [0, 0, 0, 0];
    db.invoices.filter(function (i) { return !i.paid; }).forEach(function (i) {
      var days = Math.floor((now - new Date(i.date)) / 86400000);
      var bi = days <= 30 ? 0 : (days <= 60 ? 1 : (days <= 90 ? 2 : 3));
      var r = rows[i.contactId] || (rows[i.contactId] = { name: i.contactName, b: [0, 0, 0, 0], n: 0, invs: [] });
      r.b[bi] = round2(r.b[bi] + i.total);
      r.n++;
      r.invs.push(i);
      tot[bi] = round2(tot[bi] + i.total);
    });
    var list = Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) {
      return sum(b.b, function (v) { return v; }) - sum(a.b, function (v) { return v; });
    });
    return { list: list, tot: tot, total: round2(sum(tot, function (v) { return v; })) };
  }
  function agingHTML() {
    return pageHead('أعمار الديون', 'مين عليه فلوس، ومن كام يوم، ومقسمة على 30 / 60 / 90 يوم — زي ما المحاسب بيطلبها.',
      '<span class="badge mute">' + dayKey(new Date()) + '</span>') +
      '<div id="agingBody"></div>';
  }
  function drawAging() {
    var g = agingBuckets();
    var gl = arBalance();
    var openCount = sum(g.list, function (r) { return r.n; });
    $('#agingBody').innerHTML =
      '<div class="kpis">' +
      kpi('إجمالي الذمم', money(g.total), openCount + ' فاتورة مفتوحة', true) +
      kpi('متأخر أكتر من 90 يوم', money(g.tot[3]), 'محصلها صعب') +
      kpi('30 - 60 يوم', money(g.tot[1]), 'محتاج متابعة') +
      kpi('رصيد العملاء في الدفاتر', money(gl), 'حساب 1100') +
      '</div>' +
      '<div class="card"><h3>الذمم حسب العميل</h3><div class="tw"><table><thead><tr><th>العميل</th><th class="num">0 - 30 يوم</th><th class="num">31 - 60</th><th class="num">61 - 90</th><th class="num">أكتر من 90</th><th class="num">الإجمالي</th></tr></thead><tbody>' +
      (g.list.length ? g.list.map(function (r) {
        return '<tr><td><b>' + esc(r.name) + '</b></td>' + r.b.map(function (v) {
          return '<td class="num">' + (v ? money(v) : '—') + '</td>';
        }).join('') + '<td class="num"><b>' + money(sum(r.b, function (v) { return v; })) + '</b></td></tr>';
      }).join('') : '<tr><td colspan="6"><div class="empty">مفيش ذمم مفتوحة — كل الفواتير محصلة</div></td></tr>') +
      '</tbody><tfoot><tr><td><b>الإجمالي</b></td>' + g.tot.map(function (v) { return '<td class="num"><b>' + money(v) + '</b></td>'; }).join('') +
      '<td class="num"><b>' + money(g.total) + '</b></td></tr></tfoot></table></div>' +
      (Math.abs(round2(g.total - gl)) > 0.5 ? '<div class="hint" style="margin-top:10px">رصيد العملاء في الدفاتر أقل بـ ' + money(round2(g.total - gl)) + ' من مجموع الفواتير المفتوحة، لأن فيه دفعة تحصيل مسجلة بقيد يومية على الحساب مش مربوطة بفاتورة معينة.</div>' : '') +
      '</div>' +
      '<div class="card" style="margin-top:16px"><h3>الفواتير المفتوحة</h3><div class="tw"><table><thead><tr><th>الفاتورة</th><th>العميل</th><th>التاريخ</th><th class="num">عدد الأيام</th><th class="num">المبلغ</th></tr></thead><tbody>' +
      (function () {
        var all = [];
        g.list.forEach(function (r) { r.invs.forEach(function (i) { all.push(i); }); });
        all.sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
        if (!all.length) return '<tr><td colspan="5"><div class="empty">—</div></td></tr>';
        return all.map(function (i) {
          var d = Math.floor((new Date() - new Date(i.date)) / 86400000);
          return '<tr><td><b>' + esc(i.no) + '</b></td><td>' + esc(i.contactName) + '</td><td>' + fmtDate(i.date) + '</td>' +
            '<td class="num">' + d + '</td><td class="num"><b>' + money(i.total) + '</b></td></tr>';
        }).join('');
      })() +
      '</tbody></table></div></div>';
  }
  function wireAging() { drawAging(); }

  /* ===================== التدفقات النقدية ===================== */
  var cashMonths = 3;
  function monthKey(iso) { var d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
  function cashFlow(months) {
    var cols = [];
    var d0 = new Date(); d0.setDate(1); d0.setMonth(d0.getMonth() - (months - 1));
    for (var i = 0; i < months; i++) {
      var m = new Date(d0.getFullYear(), d0.getMonth() + i, 1);
      cols.push({ key: m.getFullYear() + '-' + String(m.getMonth() + 1).padStart(2, '0'), label: ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][m.getMonth()] + ' ' + m.getFullYear(), start: m });
    }
    var cashes = cashAccounts();
    function isCash(id) { return cashes.some(function (c) { return c.id === id; }); }
    return cols.map(function (mo) {
      var inSum = 0, outSum = 0, bySrc = { invoice: 0, expense: 0, other: 0 };
      db.entries.forEach(function (e) {
        if (monthKey(e.date) !== mo.key) return;
        var moved = 0, hasCash = false;
        e.lines.forEach(function (l) {
          if (!isCash(l.accId)) return;
          hasCash = true;
          inSum += l.debit || 0; outSum += l.credit || 0;
          moved += (l.debit || 0) - (l.credit || 0);
        });
        if (hasCash) {
          var src = e.source === 'invoice' ? 'invoice' : (e.source === 'expense' ? 'expense' : 'other');
          bySrc[src] = round2(bySrc[src] + moved);
        }
      });
      var openBal = round2(sum(cashes, function (c) {
        var prev = new Date(mo.start.getFullYear(), mo.start.getMonth(), 0);
        return accBalance(c.id, dayKey(prev));
      }));
      return { label: mo.label, open: openBal, inSum: round2(inSum), outSum: round2(outSum), net: round2(inSum - outSum), close: round2(openBal + inSum - outSum), bySrc: bySrc };
    });
  }
  function cashHTML() {
    return pageHead('قائمة التدفقات النقدية', 'الفلوس اللي دخلت الخزينة والبنك واللي خرجت منهم، شهر بشهر، ومن أي مصدر.',
      '<select id="cashMonths" style="max-width:200px" aria-label="الفترة"><option value="3" selected>آخر 3 شهور</option><option value="6">آخر 6 شهور</option><option value="12">آخر سنة</option></select>') +
      '<div id="cashBody"></div>';
  }
  function drawCash() {
    var rows = cashFlow(cashMonths);
    var totIn = round2(sum(rows, function (r) { return r.inSum; }));
    var totOut = round2(sum(rows, function (r) { return r.outSum; }));
    var last = rows[rows.length - 1] || { close: 0 };
    var bySrc = { invoice: 0, expense: 0, other: 0 };
    rows.forEach(function (r) { Object.keys(bySrc).forEach(function (k) { bySrc[k] = round2(bySrc[k] + r.bySrc[k]); }); });
    $('#cashBody').innerHTML =
      '<div class="kpis">' +
      kpi('داخل خلال الفترة', money(totIn), 'تحصيل ومبيعات', true) +
      kpi('خارج خلال الفترة', money(totOut), 'مصروفات ومدفوعات') +
      kpi('صافي الحركة', money(round2(totIn - totOut)), 'داخل − خارج') +
      kpi('رصيد النقدية دلوقتي', money(last.close), 'خزينة + بنك') +
      '</div>' +
      '<div class="two"><div class="card"><h3>شهر بشهر</h3><div class="tw"><table><thead><tr><th>الشهر</th><th class="num">رصيد أول المدة</th><th class="num">داخل</th><th class="num">خارج</th><th class="num">الصافي</th><th class="num">رصيد آخر المدة</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td><b>' + r.label + '</b></td><td class="num">' + money(r.open) + '</td>' +
          '<td class="num" style="color:#1b7f4b">' + money(r.inSum) + '</td>' +
          '<td class="num" style="color:#b3261e">' + money(r.outSum) + '</td>' +
          '<td class="num"><b>' + money(r.net) + '</b></td><td class="num"><b>' + money(r.close) + '</b></td></tr>';
      }).join('') +
      '</tbody></table></div></div>' +
      '<div class="card"><h3>الحركة من فين</h3><div class="toplist">' +
      '<div class="toprow"><span>تحصيل فواتير مبيعات</span><b>' + money(bySrc.invoice) + '</b></div>' +
      '<div class="toprow"><span>مصروفات ومدفوعات</span><b>' + money(bySrc.expense) + '</b></div>' +
      '<div class="toprow"><span>قيود أخرى (تحصيلات ودفعات)</span><b>' + money(bySrc.other) + '</b></div>' +
      '</div><div class="hint" style="margin-top:12px">الأرقام دي من قيود اليومية على حسابي الخزينة والبنك، مش تقديرات.</div></div></div>';
  }
  function wireCash() {
    drawCash();
    $('#cashMonths').addEventListener('change', function (e) { cashMonths = Number(e.target.value); drawCash(); });
  }

  /* ===================== أعمار ديون الموردين ===================== */
  function creditorBuckets() {
    var now = new Date();
    var rows = {}, tot = [0, 0, 0, 0];
    db.expenses.filter(function (x) { return !x.paid; }).forEach(function (x) {
      var days = Math.floor((now - new Date(x.date)) / 86400000);
      var bi = days <= 30 ? 0 : (days <= 60 ? 1 : (days <= 90 ? 2 : 3));
      var r = rows[x.contactId] || (rows[x.contactId] = { name: x.contactName, b: [0, 0, 0, 0], n: 0, docs: [] });
      r.b[bi] = round2(r.b[bi] + (x.total || x.sub || 0));
      r.n++;
      r.docs.push(x);
      tot[bi] = round2(tot[bi] + (x.total || x.sub || 0));
    });
    var list = Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) {
      return sum(b.b, function (v) { return v; }) - sum(a.b, function (v) { return v; });
    });
    return { list: list, tot: tot, total: round2(sum(tot, function (v) { return v; })) };
  }
  function creditorsHTML() {
    return pageHead('أعمار ديون الموردين', 'إحنا مدينين لمين، ومن كام يوم — نفس تقسيم ديون العملاء بس على الناحية التانية.',
      '<span class="badge mute">' + dayKey(new Date()) + '</span>') +
      '<div id="credBody"></div>';
  }
  function drawCreditors() {
    var g = creditorBuckets();
    var acc = db.accounts.filter(function (a) { return a.code === '2000'; })[0];
    var gl = accBalance(acc.id);
    var diff = round2(g.total - gl);
    $('#credBody').innerHTML =
      '<div class="kpis">' +
      kpi('إجمالي المستحق للموردين', money(g.total), sum(g.list, function (r) { return r.n; }) + ' مستند مفتوح', true) +
      kpi('متأخر أكتر من 90 يوم', money(g.tot[3]), 'لازم يتدفع أول') +
      kpi('31 - 60 يوم', money(g.tot[1]), 'قرب ميعاده') +
      kpi('رصيد الموردين في الدفاتر', money(gl), 'حساب 2000') +
      '</div>' +
      '<div class="card"><h3>المستحق حسب المورد</h3><div class="tw"><table><thead><tr><th>المورد</th><th class="num">0 - 30 يوم</th><th class="num">31 - 60</th><th class="num">61 - 90</th><th class="num">أكتر من 90</th><th class="num">الإجمالي</th></tr></thead><tbody>' +
      (g.list.length ? g.list.map(function (r) {
        return '<tr><td><b>' + esc(r.name) + '</b></td>' + r.b.map(function (v) {
          return '<td class="num">' + (v ? money(v) : '—') + '</td>';
        }).join('') + '<td class="num"><b>' + money(sum(r.b, function (v) { return v; })) + '</b></td></tr>';
      }).join('') : '<tr><td colspan="6"><div class="empty">مفيش مستحقات للموردين — كل المصروفات مدفوعة</div></td></tr>') +
      '</tbody><tfoot><tr><td><b>الإجمالي</b></td>' + g.tot.map(function (v) { return '<td class="num"><b>' + money(v) + '</b></td>'; }).join('') +
      '<td class="num"><b>' + money(g.total) + '</b></td></tr></tfoot></table></div>' +
      (Math.abs(diff) > 0.5 ? '<div class="hint" style="margin-top:10px">في الدفاتر رصيد الموردين ' + money(gl) + ' والفرق ' + money(diff) + ' راجع لقيود يومية على الحساب مش مربوطة بمستند معين.</div>' : '') +
      '</div>' +
      '<div class="card" style="margin-top:16px"><h3>المستندات المفتوحة</h3><div class="tw"><table><thead><tr><th>المستند</th><th>المورد</th><th>البيان</th><th>التاريخ</th><th class="num">عدد الأيام</th><th class="num">المبلغ</th></tr></thead><tbody>' +
      (function () {
        var all = [];
        g.list.forEach(function (r) { r.docs.forEach(function (x) { all.push(x); }); });
        all.sort(function (a, b) { return new Date(a.date) - new Date(b.date); });
        if (!all.length) return '<tr><td colspan="6"><div class="empty">—</div></td></tr>';
        return all.map(function (x) {
          var d = Math.floor((new Date() - new Date(x.date)) / 86400000);
          return '<tr><td><b>' + esc(x.no) + '</b></td><td>' + esc(x.contactName) + '</td><td>' + esc(x.desc) + '</td>' +
            '<td>' + fmtDate(x.date) + '</td><td class="num">' + d + '</td><td class="num"><b>' + money(x.total || x.sub) + '</b></td></tr>';
        }).join('');
      })() +
      '</tbody></table></div></div>';
  }
  function wireCreditors() { drawCreditors(); }


  /* ===================== طباعة الفواتير والمستندات — كل المقاسات ===================== */
  function accInvoiceDoc(inv) {
    var e = inv.entryId ? db.entries.filter(function (x) { return x.id === inv.entryId; })[0] : null;
    return pfDoc({
      brand: db.company,
      sub: 'فاتورة مبيعات — ضريبة قيمة مضافة ' + db.vatRate + '%',
      no: inv.no,
      date: fmtDate(inv.date),
      meta: [['العميل', inv.contactName], ['الحالة', inv.paid ? 'محصلة' : 'آجل'], ['القيد', e ? e.no : '—']],
      cols: [['الوصف'], ['قبل الضريبة', 'num'], ['الكمية', 'num'], ['الإجمالي', 'num']],
      rows: [[[esc(inv.desc), 'k-nm'], [money(inv.sub), 'k-price num'], ['1', 'k-qty num'], [money(inv.sub), 'k-line num']]],
      totals: [['الإجمالي قبل الضريبة', money(inv.sub)], ['ضريبة ' + db.vatRate + '%', money(inv.vat)], ['الإجمالي', money(inv.total), true]],
      barcode: bcBlock(inv.no, 12),
      foot: 'فاتورة تجريبية من سيستم سهلي حساب — ' + esc(db.company)
    });
  }
  function printAccInvoice(inv) { pfOpen('فاتورة ' + inv.no, accInvoiceDoc(inv)); }

  function accExpenseDoc(x) {
    var a = accById(x.accId) || { name: '—' };
    var e = x.entryId ? db.entries.filter(function (y) { return y.id === x.entryId; })[0] : null;
    return pfDoc({
      brand: db.company,
      sub: 'مستند مصروف',
      no: x.no,
      date: fmtDate(x.date),
      meta: [['المورد', x.contactName], ['الحساب', a.name], ['الحالة', x.paid ? 'مدفوع' : 'آجل'], ['القيد', e ? e.no : '—']],
      cols: [['الوصف'], ['قبل الضريبة', 'num'], ['الكمية', 'num'], ['الإجمالي', 'num']],
      rows: [[[esc(x.desc), 'k-nm'], [money(x.sub), 'k-price num'], ['1', 'k-qty num'], [money(x.sub), 'k-line num']]],
      totals: [['الإجمالي قبل الضريبة', money(x.sub)], ['الضريبة', money(x.vat)], ['الإجمالي', money(x.total), true]],
      barcode: bcBlock(x.no, 12),
      foot: 'مستند تجريبي من سيستم سهلي حساب — ' + esc(db.company)
    });
  }
  function printAccExpense(x) { pfOpen('مستند ' + x.no, accExpenseDoc(x)); }

  /* ---------- تشغيل ---------- */
  var loaded = load();
  db = loaded || seed();
  if (!loaded) save();

  document.addEventListener('click', function (e) {
    var n = e.target.closest('.navitem');
    if (n && n.dataset.view) { view = n.dataset.view; render(); window.scrollTo(0, 0); }
  });
  $('#btnReset').addEventListener('click', function () {
    if (!confirm('هترجع البيانات التجريبية الأصلية وتمسح أي تعديل. تمام؟')) return;
    db = seed(); save(); render(); toast('رجعت البيانات التجريبية');
  });
  render();

  /* ==========================================================
     وحدة الباركود (Code 128) + الطباعة على كل مقاسات الورق
     A4 / A5 / حراري 80mm / حراري 58mm — بدون أي مكتبة خارجية
     ========================================================== */
  var BCTAB = [
    '11011001100',
    '11001101100',
    '11001100110',
    '10010011000',
    '10010001100',
    '10001001100',
    '10011001000',
    '10011000100',
    '10001100100',
    '11001001000',
    '11001000100',
    '11000100100',
    '10110011100',
    '10011011100',
    '10011001110',
    '10111001100',
    '10011101100',
    '10011100110',
    '11001110010',
    '11001011100',
    '11001001110',
    '11011100100',
    '11001110100',
    '11101101110',
    '11101001100',
    '11100101100',
    '11100100110',
    '11101100100',
    '11100110100',
    '11100110010',
    '11011011000',
    '11011000110',
    '11000110110',
    '10100011000',
    '10001011000',
    '10001000110',
    '10110001000',
    '10001101000',
    '10001100010',
    '11010001000',
    '11000101000',
    '11000100010',
    '10110111000',
    '10110001110',
    '10001101110',
    '10111011000',
    '10111000110',
    '10001110110',
    '11101110110',
    '11010001110',
    '11000101110',
    '11011101000',
    '11011100010',
    '11011101110',
    '11101011000',
    '11101000110',
    '11100010110',
    '11101101000',
    '11101100010',
    '11100011010',
    '11101111010',
    '11001000010',
    '11110001010',
    '10100110000',
    '10100001100',
    '10010110000',
    '10010000110',
    '10000101100',
    '10000100110',
    '10110010000',
    '10110000100',
    '10011010000',
    '10011000010',
    '10000110100',
    '10000110010',
    '11000010010',
    '11001010000',
    '11110111010',
    '11000010100',
    '10001111010',
    '10100111100',
    '10010111100',
    '10010011110',
    '10111100100',
    '10011110100',
    '10011110010',
    '11110100100',
    '11110010100',
    '11110010010',
    '11011011110',
    '11011110110',
    '11110110110',
    '10101111000',
    '10100011110',
    '10001011110',
    '10111101000',
    '10111100010',
    '11110101000',
    '11110100010',
    '10111011110',
    '10111101110',
    '11101011110',
    '11110101110',
    '11010000100',
    '11010010000',
    '11010011100',
    '1100011101011'
  ];

  function bcBits(v) {
    v = String(v == null ? '' : v).replace(/[^\x20-\x7E]/g, '');
    if (!v) return '';
    var codes = [104], i, chk;
    for (i = 0; i < v.length; i++) codes.push(v.charCodeAt(i) - 32);
    chk = codes[0];
    for (i = 1; i < codes.length; i++) chk += codes[i] * i;
    codes.push(chk % 103);
    codes.push(106);
    var bits = '0000000000';
    for (i = 0; i < codes.length; i++) bits += BCTAB[codes[i]];
    return bits + '0000000000';
  }

  function bcSVG(v, hMm, cls) {
    var bits = bcBits(v);
    if (!bits) return '';
    var n = bits.length, out = [], i, j;
    for (i = 0; i < n; i++) {
      if (bits.charAt(i) === '1') {
        j = i;
        while (j < n && bits.charAt(j) === '1') j++;
        out.push('<rect x="' + i + '" y="0" width="' + (j - i) + '" height="100"/>');
        i = j - 1;
      }
    }
    return '<svg class="bcsvg ' + (cls || '') + '" viewBox="0 0 ' + n + ' 100" preserveAspectRatio="none" role="img" ' +
      'aria-label="باركود ' + esc(v) + '" shape-rendering="crispEdges" style="height:' + (hMm || 12) + 'mm">' + out.join('') + '</svg>';
  }

  function bcBlock(v, hMm) {
    if (!v) return '';
    return '<div class="dbc">' + bcSVG(v, hMm || 12) + '<div class="cd">' + esc(v) + '</div></div>';
  }

  /* ---------- مستند طباعة عام ---------- */
  function pfDoc(o) {
    var head = '<div class="dhead"><div class="biz"><div class="nm">' + esc(o.brand) + '</div>' +
      (o.sub ? '<div class="sm">' + o.sub + '</div>' : '') + '</div>' +
      '<div class="dno"><b>' + esc(o.no) + '</b><div class="sm">' + esc(o.date) + '</div></div></div>';
    var meta = (o.meta && o.meta.length) ? '<div class="dmeta">' + o.meta.map(function (m) {
      return '<div><span>' + esc(m[0]) + ':</span> <b>' + esc(m[1]) + '</b></div>';
    }).join('') + '</div>' : '';
    var table = '<table class="dt"><thead><tr>' + o.cols.map(function (c) {
      return '<th class="' + (c[1] || '') + '">' + esc(c[0]) + '</th>';
    }).join('') + '</tr></thead><tbody>' + o.rows.map(function (r) {
      return '<tr>' + r.map(function (c) { return '<td class="' + (c[1] || '') + '">' + c[0] + '</td>'; }).join('') + '</tr>';
    }).join('') + '</tbody></table>';
    var tot = '<div class="dtot">' + o.totals.map(function (t) {
      return '<div class="r' + (t[2] ? ' big' : '') + '"><span>' + esc(t[0]) + '</span><b>' + esc(t[1]) + '</b></div>';
    }).join('') + '</div>';
    return head + meta + table + tot + (o.barcode || '') + (o.foot ? '<div class="dfoot">' + o.foot + '</div>' : '');
  }

  /* ---------- معاينة الطباعة ---------- */
  var PF_FMTS = [], PF_FMT = '', PF_TITLE = '';

  function pfStd() {
    return [
      { k: 'a4', label: 'A4 — فاتورة كاملة', w: 210, h: 297, m: 12, t: 'wide' },
      { k: 'a5', label: 'A5 — صغيرة', w: 148, h: 210, m: 8, t: 'wide' },
      { k: 't80', label: 'حراري 80mm', w: 80, h: 0, m: 3, t: 'thermal' },
      { k: 't58', label: 'حراري 58mm', w: 58, h: 0, m: 2, t: 'thermal' }
    ];
  }

  function pfKeys(e) {
    if (e.key === 'Escape') pfClose();
  }

  function pfOpen(title, docHTML, formats) {
    pfClose();
    PF_FMTS = formats || pfStd();
    PF_TITLE = title || 'طباعة';
    var root = document.createElement('div');
    root.id = 'printRoot';
    root.className = 'on';
    root.innerHTML = '<div id="printBar"><b>معاينة الطباعة</b>' +
      PF_FMTS.map(function (f) {
        return '<button type="button" class="fbtn" data-pf="' + f.k + '">' + esc(f.label) + '</button>';
      }).join('') +
      '<span class="sp"></span>' +
      '<button type="button" class="fbtn go" id="pfGo">طباعة</button>' +
      '<button type="button" class="x" id="pfX" aria-label="إغلاق">✕</button></div>' +
      '<div class="paper"><div class="doc">' + docHTML + '</div></div>';
    document.body.appendChild(root);
    root.addEventListener('click', function (e) {
      var f = e.target.closest('[data-pf]');
      if (f) { pfSet(f.dataset.pf); return; }
      if (e.target.closest('#pfGo')) { pfPrint(); return; }
      if (e.target.closest('#pfX')) { pfClose(); }
    });
    document.addEventListener('keydown', pfKeys);
    pfSet(PF_FMTS[0].k);
    return root;
  }

  function pfSet(k) {
    var f = null, i;
    for (i = 0; i < PF_FMTS.length; i++) { if (PF_FMTS[i].k === k) f = PF_FMTS[i]; }
    if (!f) f = PF_FMTS[0];
    PF_FMT = f.k;
    var root = $('#printRoot');
    if (!root) return;
    var paper = $('.paper', root);
    root.setAttribute('data-t', f.t || 'wide');
    $$('#printBar .fbtn[data-pf]').forEach(function (b) { b.classList.toggle('on', b.dataset.pf === f.k); });
    paper.style.width = f.w + 'mm';
    paper.style.padding = f.m + 'mm';
    paper.style.minHeight = f.h ? f.h + 'mm' : '0';
    var h = f.h;
    if (!h) {
      var padPx = f.m * 2 * 96 / 25.4;
      var inner = paper.scrollHeight - padPx;
      h = Math.max(40, Math.ceil(inner * 25.4 / 96) + f.m * 2 + 3);
      paper.style.minHeight = h + 'mm';
    }
    var st = $('#pfPage');
    if (!st) { st = document.createElement('style'); st.id = 'pfPage'; document.head.appendChild(st); }
    st.textContent = '@page{size:' + f.w + 'mm ' + h + 'mm;margin:' + f.m + 'mm}';
    return { w: f.w, h: h, m: f.m };
  }

  function pfPrint() {
    if (!PF_FMT) pfSet(PF_FMTS[0].k);
    var old = document.title;
    document.title = PF_TITLE;
    document.body.classList.add('pf-on');
    var back = function () {
      document.body.classList.remove('pf-on');
      document.title = old;
      window.removeEventListener('afterprint', back);
    };
    window.addEventListener('afterprint', back);
    window.print();
    setTimeout(back, 1200);
  }

  function pfClose() {
    var r = $('#printRoot');
    if (r && r.parentNode) r.parentNode.removeChild(r);
    var st = $('#pfPage');
    if (st && st.parentNode) st.parentNode.removeChild(st);
    document.body.classList.remove('pf-on');
    document.removeEventListener('keydown', pfKeys);
    document.documentElement.removeAttribute('data-pf');
    PF_FMT = '';
  }

})();
