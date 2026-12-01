/* ZAP CALC — every calculation runs in the browser. */
(function () {
    'use strict';
    const L = window.ZC_L || {};
    const tool = document.body.dataset.tool;
    const $ = id => document.getElementById(id);
    const won = n => Math.round(n).toLocaleString('ko-KR');
    const num = el => +String(el.value).replace(/[^\d.]/g, '') || 0;
    function moneyInput(el) {
        el.addEventListener('input', () => {
            const pos = el.value.length - el.selectionStart; const v = String(el.value).replace(/[^\d]/g, '');
            el.value = v ? (+v).toLocaleString('ko-KR') : ''; const p = Math.max(0, el.value.length - pos); try { el.setSelectionRange(p, p); } catch (e) { }
        });
    }
    function setText(id, t) { const e = $(id); if (e) e.textContent = t; }
    function parseDate(v) { if (!v) return null; const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d); }
    function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function daysBetween(a, b) { return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5); }
    function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
    function fmtDate(d, noWk) { const o = { year: 'numeric', month: 'long', day: 'numeric' }; if (!noWk) o.weekday = 'short'; return d.toLocaleDateString(L.locale || 'ko-KR', o); }
    const today = () => { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };

    /* ---------- 2026 payroll (간이세액표 산식 기반 추정) ---------- */
    const R = { np: 0.0475, npMin: 410000, npMax: 6590000, hi: 0.03595, ltc: 0.9448 / 7.19, ei: 0.009 };
    const f10 = x => Math.floor(x / 10) * 10;
    function insurance(b) { const np = f10(Math.min(Math.max(b, R.npMin), R.npMax) * R.np), hi = f10(b * R.hi); return { np, hi, ltc: f10(hi * R.ltc), ei: f10(b * R.ei) }; }
    function earnedDed(t) { if (t <= 5e6) return t * .7; if (t <= 15e6) return 3.5e6 + (t - 5e6) * .4; if (t <= 45e6) return 7.5e6 + (t - 15e6) * .15; if (t <= 1e8) return 12e6 + (t - 45e6) * .05; return Math.min(2e7, 14.75e6 + (t - 1e8) * .02); }
    function special(t, f) {
        if (t > 1.2e8) return 0;
        if (f >= 3) { const a = 5e6; if (t <= 3e7) return a + t * .07; if (t <= 4.5e7) return a + t * .07 - (t - 3e7) * .05 + Math.max(0, t - 4e7) * .04; if (t <= 7e7) return a + t * .05; return a + t * .03; }
        const a = f === 1 ? 3.1e6 : 3.6e6;
        if (t <= 3e7) return a + t * .04; if (t <= 4.5e7) return a + t * .04 - (t - 3e7) * .05; if (t <= 7e7) return a + t * (f === 1 ? .015 : .02); return a + t * (f === 1 ? .005 : .01);
    }
    const BR = [[14e6, .06, 0], [5e7, .15, 1.26e6], [8.8e7, .24, 5.76e6], [1.5e8, .35, 15.44e6], [3e8, .38, 19.94e6], [5e8, .40, 25.94e6], [1e9, .42, 35.94e6], [Infinity, .45, 65.94e6]];
    function rateTax(x) { for (const [lim, r, d] of BR) if (x <= lim) return Math.max(0, x * r - d); }
    function credit(tax, t) {
        const c = tax <= 1.3e6 ? tax * .55 : 7.15e5 + (tax - 1.3e6) * .3;
        let lim; if (t <= 3.3e7) lim = 7.4e5; else if (t <= 7e7) lim = Math.max(6.6e5, 7.4e5 - (t - 3.3e7) * .008); else if (t <= 1.2e8) lim = Math.max(5e5, 6.6e5 - (t - 7e7) / 2); else lim = Math.max(2e5, 5e5 - (t - 1.2e8) / 2);
        return Math.min(c, lim);
    }
    function childDed(k) { if (k <= 0) return 0; if (k === 1) return 20830; return 45830 + (k - 2) * 33330; }
    function payroll(monthly, nontax, fam, kids) {
        const taxable = Math.max(0, monthly - nontax), ins = insurance(taxable), t = taxable * 12;
        const base = t - earnedDed(t) - 1.5e6 * fam - ins.np * 12 - special(t, fam);
        let tax = rateTax(Math.max(0, base)); tax -= credit(tax, t);
        const it = f10(Math.max(0, tax / 12 - childDed(kids))), lt = f10(it * .1);
        const ded = ins.np + ins.hi + ins.ltc + ins.ei + it + lt;
        return Object.assign(ins, { it, lt, ded, net: monthly - ded });
    }

    function salaryTool() {
        ['s-amount', 's-nontax'].forEach(i => moneyInput($(i)));
        const kidsSel = $('s-kids'), famSel = $('s-fam');
        function run() {
            const mode = document.querySelector('input[name=s-mode]:checked').value;
            let amt = num($('s-amount'));
            const sev = $('s-sev').checked;
            const monthly = mode === 'year' ? Math.floor(amt / (sev ? 13 : 12)) : amt;
            const fam = +famSel.value, kids = Math.min(+kidsSel.value, fam - 1);
            const nontax = Math.min(num($('s-nontax')), monthly);
            if (!monthly) { $('s-out').classList.add('empty'); return; }
            $('s-out').classList.remove('empty');
            const p = payroll(monthly, nontax, fam, kids);
            setText('r-net', won(p.net)); setText('r-net-y', won(p.net * 12)); setText('r-gross', won(monthly));
            setText('r-ded', won(p.ded)); setText('r-rate', (p.ded / monthly * 100).toFixed(1) + '%');
            ['np', 'hi', 'ltc', 'ei', 'it', 'lt'].forEach(k => setText('r-' + k, won(p[k])));
            const bar = $('r-bar'); bar.style.setProperty('--net', Math.max(0, p.net / monthly * 100) + '%');
        }
        document.querySelectorAll('#salary input, #salary select').forEach(e => e.addEventListener('input', run));
        document.querySelectorAll('input[name=s-mode]').forEach(r => r.addEventListener('change', () => {
            const y = document.querySelector('input[name=s-mode]:checked').value === 'year';
            $('s-amount-l').textContent = y ? L.yearLabel : L.monthLabel; $('sev-wrap').style.display = y ? '' : 'none';
            const v = num($('s-amount')); if (v) $('s-amount').value = (y ? v * 12 : Math.round(v / 12)).toLocaleString('ko-KR'); run();
        }));
        document.querySelectorAll('.chip[data-v]').forEach(c => c.addEventListener('click', () => {
            if (document.querySelector('input[name=s-mode]:checked').value !== 'year') { document.querySelector('input[name=s-mode][value=year]').click(); }
            $('s-amount').value = (+c.dataset.v).toLocaleString('ko-KR'); run();
        }));
        run();
    }

    function severanceTool() {
        ['v-pay', 'v-bonus', 'v-leave'].forEach(i => moneyInput($(i)));
        const s = $('v-start'), e = $('v-end');
        if (!e.value) e.value = ymd(today());
        if (!s.value) { const d = today(); d.setFullYear(d.getFullYear() - 3); s.value = ymd(d); }
        function run() {
            const a = parseDate(s.value), b = parseDate(e.value), pay = num($('v-pay')), bonus = num($('v-bonus')), leave = num($('v-leave'));
            const out = $('v-out'), warn = $('v-warn');
            if (!a || !b || b <= a || !pay) { out.classList.add('empty'); warn.textContent = (a && b && b <= a) ? L.dateErr : ''; return; }
            out.classList.remove('empty');
            const days = daysBetween(a, b); const p3 = new Date(b); p3.setMonth(p3.getMonth() - 3); const pdays = daysBetween(p3, b);
            const total3 = pay * 3 + bonus * 3 / 12 + leave * 3 / 12; const avg = total3 / pdays;
            const sev = avg * 30 * days / 365;
            setText('v-r-sev', won(Math.floor(sev))); setText('v-r-days', days.toLocaleString() + L.dayUnit);
            const y = Math.floor(days / 365); setText('v-r-years', L.yearsFmt.replace('{y}', y).replace('{d}', days - y * 365));
            setText('v-r-avg', won(Math.floor(avg))); setText('v-r-3m', won(Math.floor(total3))); setText('v-r-pdays', pdays + L.dayUnit);
            warn.textContent = days < 365 ? L.under1y : '';
        }
        document.querySelectorAll('#severance input').forEach(x => x.addEventListener('input', run)); run();
    }

    const ZOD = L.zodiac || [];
    function ageTool() {
        const b = $('a-birth'), ref = $('a-ref'); if (!ref.value) ref.value = ymd(today());
        if (!b.value) b.value = '1995-06-15';
        function run() {
            const bd = parseDate(b.value), rd = parseDate(ref.value); const out = $('a-out');
            if (!bd || !rd || rd < bd) { out.classList.add('empty'); return; }
            out.classList.remove('empty');
            let age = rd.getFullYear() - bd.getFullYear(); const had = (rd.getMonth() > bd.getMonth()) || (rd.getMonth() === bd.getMonth() && rd.getDate() >= bd.getDate()); if (!had) age--;
            setText('a-r-age', age); setText('a-r-year', rd.getFullYear() - bd.getFullYear()); setText('a-r-count', rd.getFullYear() - bd.getFullYear() + 1);
            setText('a-r-days', (daysBetween(bd, rd) + 1).toLocaleString());
            let nb = new Date(rd.getFullYear(), bd.getMonth(), bd.getDate()); if (nb < rd) nb = new Date(rd.getFullYear() + 1, bd.getMonth(), bd.getDate());
            const dn = daysBetween(rd, nb); setText('a-r-next', dn === 0 ? L.bdayToday : L.dPrefix + dn + (L.dSuffix || ''));
            setText('a-r-zodiac', ZOD[((bd.getFullYear() - 4) % 12 + 12) % 12] || '');
            setText('a-r-change', had || age < 0 ? '' : L.ageUp.replace('{d}', fmtDate(nb, true)).replace('{a}', age + 1));
        }
        [b, ref].forEach(x => x.addEventListener('input', run)); run();
    }

    function ddayTool() {
        const a = $('d-start'), b = $('d-end'), base = $('d-base'), n = $('d-n'), first = $('d-first');
        if (!a.value) a.value = ymd(today()); if (!b.value) { const t = today(); b.value = (t.getMonth() === 11 && t.getDate() > 24 ? t.getFullYear() + 1 : t.getFullYear()) + '-12-25'; }
        if (!base.value) base.value = ymd(today());
        function run1() {
            const x = parseDate(a.value), y = parseDate(b.value); const out = $('d-out1'); if (!x || !y) { out.classList.add('empty'); return; } out.classList.remove('empty');
            const d = daysBetween(x, y);
            setText('d-r-d', d === 0 ? 'D-DAY' : (d > 0 ? 'D-' + d : 'D+' + (-d)));
            setText('d-r-days', Math.abs(d).toLocaleString() + L.dayUnit);
            setText('d-r-weeks', L.weeksFmt.replace('{w}', Math.floor(Math.abs(d) / 7)).replace('{d}', Math.abs(d) % 7));
            setText('d-r-end', fmtDate(y));
        }
        function run2() {
            const s = parseDate(base.value); const list = $('d-list'); if (!s) { list.innerHTML = ''; return; }
            const off = first.checked ? 1 : 0, t = today(); const marks = [100, 200, 300, 365, 500, 730, 1000, 1095, 1500, 2000, 3000];
            const custom = +n.value; const rows = [];
            if (custom > 0) rows.push([custom, true]);
            marks.forEach(m => rows.push([m, false]));
            list.innerHTML = rows.map(([m, c]) => {
                const d = addDays(s, m - off), left = daysBetween(t, d), lbl = m === 365 ? L.anniv.replace('{n}', 1) : m === 730 ? L.anniv.replace('{n}', 2) : m === 1095 ? L.anniv.replace('{n}', 3) : L.dayN.replace('{n}', m.toLocaleString());
                const st = left === 0 ? '<b class="good">D-DAY</b>' : left > 0 ? '<b>D-' + left + '</b>' : '<span class="dim">' + L.passed + '</span>';
                return '<div class="drow' + (c ? ' hl' : '') + '"><span class="dl">' + lbl + '</span><span class="dd">' + fmtDate(d) + '</span><span class="ds">' + st + '</span></div>';
            }).join('');
        }
        [a, b].forEach(x => x.addEventListener('input', run1)); [base, n, first].forEach(x => x.addEventListener('input', run2));
        document.querySelectorAll('[data-quick]').forEach(btn => btn.addEventListener('click', () => { const t = today(); b.value = ymd(addDays(t, +btn.dataset.quick)); a.value = ymd(t); run1(); }));
        run1(); run2();
    }


    /* ---------- 물타기 평단가 ---------- */
    function decInput(el) {
        el.addEventListener('input', () => {
            let v = el.value.replace(/[^\d.]/g, ''); const i = v.indexOf('.');
            if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, '');
            const [a, b] = v.split('.');
            el.value = (a ? (+a).toLocaleString('en-US') : (b !== undefined ? '0' : '')) + (b !== undefined ? '.' + b.slice(0, 8) : '');
        });
    }
    const dnum = el => parseFloat(String(el && el.value || '').replace(/,/g, '')) || 0;
    function nf(n) { const a = Math.abs(n); const d = a >= 100 ? 2 : a >= 1 ? 4 : 8; return (+n.toFixed(d)).toLocaleString('en-US', { maximumFractionDigits: d }); }
    const pct = x => (x >= 0 ? '+' : '') + (x * 100).toFixed(2) + '%';
    function avgTool() {
        const rows = $('av-rows');
        function addRow(p, q) {
            const r = document.createElement('div'); r.className = 'av-row';
            r.innerHTML = '<label class="f">' + L.addPrice + '<span class="money"><input type="text" inputmode="decimal" class="p" autocomplete="off"></span></label><label class="f">' + L.addQty + '<span class="money"><input type="text" inputmode="decimal" class="q" autocomplete="off"></span></label><button type="button" class="av-del" aria-label="' + L.rm + '"><i class="fa-solid fa-xmark"></i></button>';
            r.querySelectorAll('input').forEach(i => { decInput(i); i.addEventListener('input', render); });
            if (p) r.querySelector('.p').value = p; if (q) r.querySelector('.q').value = q;
            r.querySelector('.av-del').onclick = () => { r.remove(); render(); };
            rows.appendChild(r);
        }
        ['av-price', 'av-qty', 'av-cur', 'av-goal', 'av-tavg'].forEach(id => { decInput($(id)); $(id).addEventListener('input', render); });
        $('av-add').addEventListener('click', () => { if (rows.children.length < 8) { addRow($('av-cur').value, ''); render(); } });
        function render() {
            const p0 = dnum($('av-price')), q0 = dnum($('av-qty')), cur = dnum($('av-cur'));
            let cost = p0 * q0, qty = q0, add = 0, addQ = 0;
            rows.querySelectorAll('.av-row').forEach(r => { const p = dnum(r.querySelector('.p')), q = dnum(r.querySelector('.q')); if (p > 0 && q > 0) { cost += p * q; qty += q; add += p * q; addQ += q; } });
            const avg = qty ? cost / qty : 0;
            $('av-out').classList.toggle('empty', !avg);
            setText('av-r-avg', avg ? nf(avg) : '0');
            setText('av-r-change', p0 && addQ ? L.avgChange.replace('{a}', nf(p0)).replace('{b}', nf(avg)).replace('{p}', pct(avg / p0 - 1)) : '');
            setText('av-r-qty', nf(qty)); setText('av-r-cost', nf(cost)); setText('av-r-add', addQ ? nf(add) + ' (' + nf(addQ) + L.qtyUnit + ')' : '-');
            if (cur && avg) {
                const val = cur * qty, pl = val - cost;
                setText('av-r-val', nf(val)); setText('av-r-pl', (pl >= 0 ? '+' : '') + nf(pl) + ' (' + pct(cur / avg - 1) + ')');
                $('av-r-pl').className = pl >= 0 ? 'good' : 'bad';
                setText('av-r-be', cur >= avg ? L.beDone : pct(avg / cur - 1));
                setText('av-r-be0', p0 && addQ && cur < p0 ? L.beBefore.replace('{p}', pct(p0 / cur - 1)) : '');
            } else { ['av-r-val', 'av-r-pl', 'av-r-be'].forEach(id => setText(id, '-')); setText('av-r-be0', ''); }
            const g = dnum($('av-goal'));
            setText('av-r-goalp', avg && g ? nf(avg * (1 + g / 100)) : '-');
            // 목표 평단 맞추기 (현재가로 추가 매수)
            const t = dnum($('av-tavg')), out = $('av-t-out');
            if (!t || !cur || !qty) { out.innerHTML = '<span class="dim">' + L.tHint + '</span>'; }
            else if (!(t > cur && t < avg)) { out.innerHTML = '<span class="bad">' + L.tBad.replace('{c}', nf(cur)).replace('{a}', nf(avg)) + '</span>'; }
            else { const n = qty * (avg - t) / (t - cur); out.innerHTML = L.tRes.replace('{c}', nf(cur)).replace('{n}', '<b>' + nf(n) + '</b>').replace('{m}', '<b>' + nf(n * cur) + '</b>').replace('{t}', nf(t)); }
        }
        addRow('', '');
        render();
    }

    /* ---------- 전기요금 (주택용 누진제, 한전 요금표) ---------- */
    const ELEC = { low: { base: [910, 1600, 7300], rate: [120.0, 214.6, 307.3], sup: 736.2 }, high: { base: [730, 1260, 6060], rate: [105.0, 174.0, 242.3], sup: 601.3 }, climate: 9, fuel: 5, fund: 0.027 };
    const fl = x => Math.floor(Math.round(x * 100) / 100);
    function elecBill(kwh, month, volt) {
        const t = ELEC[volt], summer = month === 7 || month === 8, winter = month === 12 || month <= 2;
        const lim = summer ? [300, 450] : [200, 400], tier = kwh <= lim[0] ? 0 : kwh <= lim[1] ? 1 : 2;
        const parts = [Math.min(kwh, lim[0]), Math.max(0, Math.min(kwh, lim[1]) - lim[0]), Math.max(0, kwh - lim[1])];
        let sup = 0; if ((summer || winter) && kwh > 1000) { sup = kwh - 1000; parts[2] -= sup; }
        const energy = fl(parts[0] * t.rate[0] + parts[1] * t.rate[1] + parts[2] * t.rate[2] + sup * t.sup);
        const base = t.base[tier], climate = fl(kwh * ELEC.climate), fuel = fl(kwh * ELEC.fuel);
        const sub = base + energy + climate + fuel, vat = Math.round(sub * 0.1), fund = Math.floor(sub * ELEC.fund / 10) * 10;
        return { tier, lim, parts, sup, base, energy, climate, fuel, sub, vat, fund, bill: Math.floor((sub + vat + fund) / 10) * 10, summer, winter, t };
    }
    function elecTool() {
        const k = $('el-kwh'); const m = $('el-month'); m.value = String(new Date().getMonth() + 1);
        document.querySelectorAll('#elec [data-kwh]').forEach(b => b.addEventListener('click', () => { k.value = b.dataset.kwh; render(); }));
        [k, m].forEach(x => x.addEventListener('input', render)); document.querySelectorAll('input[name=el-volt]').forEach(x => x.addEventListener('change', render));
        function render() {
            const kwh = Math.max(0, Math.min(100000, Math.round(+k.value || 0))), month = +m.value, volt = document.querySelector('input[name=el-volt]:checked').value;
            const r = elecBill(kwh, month, volt);
            setText('el-r-bill', won(r.bill)); setText('el-r-bill2', won(r.bill));
            ['base', 'energy', 'climate', 'fuel', 'sub', 'vat', 'fund'].forEach(x => setText('el-r-' + x, won(r[x])));
            setText('el-r-tier', L.elTier.replace('{t}', r.tier + 1).replace('{s}', r.summer ? L.elSummer : L.elOther));
            const rt = r.t.rate, d = [];
            r.parts.forEach((p, i) => { if (p > 0) d.push(L.elPart.replace('{k}', p.toLocaleString()).replace('{r}', rt[i].toFixed(1))); });
            if (r.sup) d.push(L.elPart.replace('{k}', r.sup.toLocaleString()).replace('{r}', r.t.sup.toFixed(1)) + ' (' + L.elSuper + ')');
            setText('el-r-detail', d.join(' + '));
            const w = $('el-r-next');
            if (r.tier < 2) { const left = r.lim[r.tier] - kwh + 1, nb = elecBill(r.lim[r.tier] + 1, month, volt).bill - elecBill(r.lim[r.tier], month, volt).bill; w.textContent = L.elNext.replace('{n}', left.toLocaleString()).replace('{t}', r.tier + 2).replace('{w}', won(nb)); w.className = left <= 30 ? 'warn' : 'note'; }
            else { w.textContent = r.sup ? L.elSuperOn : L.elTop; w.className = 'warn'; }
        }
        render();
    }

    if (tool === 'salary') salaryTool();
    if (tool === 'avg') avgTool();
    if (tool === 'elec') elecTool();
    if (tool === 'severance') severanceTool();
    if (tool === 'age') ageTool();
    if (tool === 'dday') ddayTool();
})();

function applyThemeIcon() { const i = document.getElementById('theme-icon'); if (i) i.className = document.documentElement.classList.contains('light') ? 'fa-solid fa-moon' : 'fa-solid fa-sun'; }
function toggleTheme() { const r = document.documentElement; const l = !r.classList.contains('light'); r.classList.toggle('light', l); r.classList.toggle('dark', !l); try { localStorage.setItem('zapip-theme', l ? 'light' : 'dark'); } catch (e) { } applyThemeIcon(); }
applyThemeIcon();
