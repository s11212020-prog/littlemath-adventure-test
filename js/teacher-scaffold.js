/* =====================================================================
   階段 12：教師「學習協助分析」（班級／個別學生）— 用到才載入
   - 資料來自後端 get_scaffold_analytics / export_scaffold_data（唯讀）；後端只回「自己班級中已完整分享的學生」
   - 每個比例都同時顯示分子、分母；題數不足 5 題只顯示題數，不下結論；沒用過、沒開功能、沒有資料分開說明
   - 全部用 textContent 組畫面（顯示名稱等後端文字不經過 HTML 解析）；CSV 匯出沿用 CsvExport（公式開頭防護）
   - 文字中性：不貼標籤、不排名、不說「學生不認真」
   ===================================================================== */
const TeacherScaffold = (function () {
    'use strict';
    const $ = id => document.getElementById(id);
    let ov = null, S = null, gen = 0;

    function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e; }
    function token() { try { return AuthSession.teacher && AuthSession.teacher.token ? AuthSession.teacher.token : ''; } catch (e) { return ''; } }
    async function call(payload) {
        if (typeof GAS_URL !== 'string' || GAS_URL.indexOf('http') !== 0) return { status: 'error', message: '目前是示範模式（沒有連到後端）。' };
        if (!token()) return { status: 'error', code: 'SESSION_INVALID', message: '請重新登入。' };
        try { return await apiCall(Object.assign({ token: token() }, payload)) || { status: 'error', message: '連線失敗，請稍後再試。' }; } catch (e) { return { status: 'error', message: '連線失敗，請稍後再試。' }; }
    }

    function ensure() {
        if (ov && document.body.contains(ov)) return ov;
        ov = el('div', 's12-mb s12-ta'); ov.id = 's12-ta'; ov.hidden = true;
        ov.innerHTML = '<div class="s12-mb__panel" role="dialog" aria-modal="true" aria-labelledby="s12-ta-h" tabindex="-1"><div class="s12-mb__bar"><h2 id="s12-ta-h">學習協助分析</h2><button type="button" class="ds-btn ds-btn--ghost s12-mb__x" id="s12-ta-x" aria-label="關閉學習協助分析"><span>關閉</span></button></div><div class="s12-mb__body" id="s12-ta-body"></div></div>';
        document.body.appendChild(ov);
        $('s12-ta-x').addEventListener('click', close);
        ov.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') { e.preventDefault(); close(); return; }
            if (e.key === 'Tab') { const f = Array.prototype.filter.call(ov.querySelectorAll('button,select,input,[tabindex]:not([tabindex="-1"])'), function (n) { return !n.disabled && n.offsetParent !== null; }); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
        });
        return ov;
    }
    /* cls：班級物件（需有 class_id、class_name）；students：名單中已完整分享、狀態為已加入的學生（member_id、nickname） */
    async function open(cls, students, trigger) {
        if (S) return; ensure(); gen++;
        S = { cls: cls, students: (students || []).filter(function (s) { return s && s.member_id; }), member: '', data: null, loading: true, error: '', trigger: trigger || document.activeElement };
        ov.hidden = false; ov.removeAttribute('hidden'); ov.classList.add('is-open'); document.documentElement.classList.add('s12-lock');
        render(); try { const h = $('s12-ta-h'); h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } catch (e) { }
        await load();
    }
    function close() {
        if (!S) return; const t = S.trigger; gen++; S = null;
        try { ov.hidden = true; ov.classList.remove('is-open'); $('s12-ta-body').textContent = ''; } catch (e) { }
        document.documentElement.classList.remove('s12-lock');
        try { if (t && t.focus && document.contains(t)) t.focus({ preventScroll: true }); } catch (e) { }
    }
    function reset() { gen++; S = null; try { if (ov) { ov.hidden = true; ov.classList.remove('is-open'); const b = $('s12-ta-body'); if (b) b.textContent = ''; } } catch (e) { } document.documentElement.classList.remove('s12-lock'); }
    async function load(refresh) {
        if (!S) return; const g = gen; S.loading = true; S.error = ''; render();
        const r = await call({ action: 'get_scaffold_analytics', class_id: S.cls.class_id, member_id: S.member, refresh: !!refresh });
        if (g !== gen || !S) return; S.loading = false;
        if (r && r.status === 'success') S.data = r; else { S.data = null; S.error = (r && r.code === 'SESSION_INVALID') ? '登入已逾時，請重新登入。' : '資料暫時讀不到，稍後再按「重新整理」試試看。'; }
        render();
    }

    function ratio(m) {
        if (!m) return ['—', '—', '—'];
        if (!m.denominator) return ['0', '0', '沒有資料'];
        return [String(m.numerator), String(m.denominator), m.enough ? (m.rate + '%') : ('題數不足 ' + 5 + ' 題（共 ' + m.denominator + ' 題），先不顯示比例')];
    }
    function table(cols, rows, cap) {
        const t = el('table', 'admin-table compact s12-ta__tbl'); if (cap) t.appendChild(el('caption', 's12-ta__cap', cap));
        const th = el('tr'); cols.forEach(function (c) { const h = el('th', '', c); h.setAttribute('scope', 'col'); th.appendChild(h); }); const hd = el('thead'); hd.appendChild(th); t.appendChild(hd);
        const tb = el('tbody'); rows.forEach(function (r) { const tr = el('tr'); r.forEach(function (c) { tr.appendChild(el('td', '', c)); }); tb.appendChild(tr); }); t.appendChild(tb);
        const w = el('div', 'td-scroll s12-ta__wrap'); w.setAttribute('role', 'region'); w.setAttribute('aria-label', cap || '資料表'); w.tabIndex = 0; w.appendChild(t); return w;
    }
    function section(title) { const s = el('section', 's12-ta__sec'); s.appendChild(el('h3', 's12-ta__h', title)); return s; }
    function render() {
        if (!S) return; const b = $('s12-ta-body'); if (!b) return; b.textContent = '';
        b.appendChild(el('p', 's12-mb__lead', (S.cls.class_name || '') + '　·　這些數字只描述學生使用協助的情形，不是診斷，也不拿來排名。'));
        const bar = el('div', 's12-ta__bar');
        const lab = el('label', '', '看誰的資料'); lab.setAttribute('for', 's12-ta-who'); bar.appendChild(lab);
        const sel = el('select', 's12-mb__sel'); sel.id = 's12-ta-who'; const o0 = el('option', '', '全班（已完整分享的學生）'); o0.value = ''; sel.appendChild(o0);
        S.students.forEach(function (s) { const o = el('option', '', s.nickname || '（未命名）'); o.value = s.member_id; if (s.member_id === S.member) o.selected = true; sel.appendChild(o); });
        sel.addEventListener('change', function () { S.member = sel.value; load(); }); bar.appendChild(sel);
        const rf = el('button', 'ds-btn ds-btn--ghost ds-btn--sm', '重新整理'); rf.type = 'button'; rf.addEventListener('click', function () { load(true); }); bar.appendChild(rf);
        const ex = el('button', 'ds-btn ds-btn--mint ds-btn--sm', '匯出 CSV'); ex.type = 'button'; ex.id = 's12-ta-export'; ex.addEventListener('click', doExport); bar.appendChild(ex);
        b.appendChild(bar); b.appendChild(el('p', 's12-mb__note s12-ta__msg', '')).id = 's12-ta-msg';
        if (S.loading) { b.appendChild(el('p', 's12-mb__empty', '正在整理資料…')); return; }
        if (S.error) { b.appendChild(el('p', 's12-mb__empty', S.error)); return; }
        const d = S.data; if (!d) return;
        b.appendChild(el('p', 's12-mb__note', '範圍：' + d.students_in_scope + ' 位學生（只含已完整分享的學生）。'));
        if (d.state === 'not_enabled') { b.appendChild(el('p', 's12-mb__empty', '學習協助紀錄目前沒有開啟，所以沒有資料可以分析。')); return; }
        if (d.state === 'no_history') b.appendChild(el('p', 's12-mb__notice', '還沒有新版紀錄：學生做過題目之後，這裡才會出現資料。'));
        if (d.state === 'legacy_only') b.appendChild(el('p', 's12-mb__notice', '目前只有舊版紀錄（沒有提示與協助的資料），所以不會把它們算成「獨立答對」。'));
        if (d.state === 'unused') b.appendChild(el('p', 's12-mb__notice', '有作答紀錄，但學生還沒有用過動畫或互動；這和「沒有資料」是不同的情況。'));
        if (d.legacy_rows > 0 && d.state !== 'legacy_only') b.appendChild(el('p', 's12-mb__note', '另有 ' + d.legacy_rows + ' 筆舊版紀錄沒有協助資料，不列入下面的比例。'));
        const s1 = section('整體使用情形（有效題數 ' + d.total_flows + ' 題）');
        const rows = [['獨立答對（沒用任何協助）', d.independent_correct], ['用過文字提示', d.text_hint_usage], ['看過解題動畫', d.animation_usage], ['用過互動操作', d.interactive_usage], ['用協助後答對（占用過協助的題目）', d.assisted_correct], ['用協助後仍答錯（占用過協助的題目）', d.assisted_still_wrong]].map(function (r) { const x = ratio(r[1]); return [r[0], x[0], x[1], x[2]]; });
        s1.appendChild(table(['項目', '題數（分子）', '總題數（分母）', '比例'], rows, '整體使用情形'));
        b.appendChild(s1);
        const s2 = section('各島嶼'); const ir = (d.by_island || []).map(function (i) { const a = ratio(i.independent_correct), n = ratio(i.animation_usage); const st = i.state === 'no_history' ? '沒有資料' : (i.state === 'animation_unused' ? '還沒用過動畫' : ''); return [i.island, a[0] + '／' + a[1], a[2], n[0] + '／' + n[1], st]; });
        s2.appendChild(table(['島嶼', '獨立答對', '比例', '看過動畫', '備註'], ir, '各島嶼使用情形')); b.appendChild(s2);
        const s3 = section('比較常需要協助的概念'); if ((d.concepts_needing_help || []).length) s3.appendChild(table(['概念', '題數', '用過協助', '仍答錯'], d.concepts_needing_help.map(function (c) { return [conceptName(c.concept), c.total, c.helped, c.still_wrong]; }), '需要協助的概念')); else s3.appendChild(el('p', 's12-mb__note', '目前沒有概念達到「題數足夠、且有一半以上用過協助」，所以先不列出。')); b.appendChild(s3);
        const t = d.transfer || {}, rv = d.review || {}; const s4 = section('再挑戰一題與錯題複習'); const tc = ratio(t.completed), ti = ratio(t.independent), ro = ratio(rv.original_independent), rs = ratio(rv.similar_independent);
        s4.appendChild(table(['項目', '題數（分子）', '總題數（分母）', '比例'], [['再挑戰一題：答對', tc[0], tc[1], tc[2]], ['再挑戰一題：第一次就答對', ti[0], ti[1], ti[2]], ['複習原題：獨立答對', ro[0], ro[1], ro[2]], ['複習相似題：獨立答對', rs[0], rs[1], rs[2]]], '再挑戰與複習')); b.appendChild(s4);
        const m = d.mistakes || {}; const s5 = section('錯題補給站');
        if (!m.enabled) s5.appendChild(el('p', 's12-mb__note', '錯題補給站目前沒有開啟。'));
        else {
            const tt = m.totals || {}; s5.appendChild(el('p', 's12-mb__note', '錯題卡：待複習 ' + (tt.pending || 0) + '、練習中 ' + (tt.practicing || 0) + '、初步掌握 ' + (tt.preliminary || 0) + '、已掌握 ' + (tt.mastered || 0) + '；答錯兩次以上的有 ' + (m.repeated || 0) + ' 張。'));
            if ((m.concepts || []).length) s5.appendChild(table(['概念', '錯題卡數', '涉及學生數'], m.concepts.map(function (c) { return [conceptName(c.concept), c.cards, c.students]; }), '錯題概念'));
            if ((m.students || []).length && !S.member) s5.appendChild(table(['學生', '錯題卡', '已複習', '待複習', '初步掌握', '已掌握', '最近複習'], m.students.map(function (x) { return [x.nickname, x.count, x.reviewed, x.pending, x.preliminary, x.mastered, String(x.last_review_at || '').replace('T', ' ').slice(0, 16) || '—']; }), '各學生錯題概況（依顯示名稱排序）'));
        }
        b.appendChild(s5);
        try { b.appendChild(adaptiveSection(d.adaptive)); } catch (e) { console.error(e); }
        if (d.note) b.appendChild(el('p', 's12-mb__note', d.note));
    }

    /* 階段 13：個人能力概況（基本摘要）。學生端的「能力航海圖」用同一份規則（adaptive-model.js）算出，所以老師看到的和學生看到的一致。
       只列「近期作答」的整理；題數不足 3 題不下結論；迷思只列「至少 2 道不同題目」重複出現的，而且用「可能」描述，不是診斷、不排名。 */
    function adaptiveSection(ad) {
        const sec = section('個人能力概況（近期作答的整理）');
        if (typeof AdaptiveModel === 'undefined') { sec.appendChild(el('p', 's12-mb__note', '這個版本沒有個人能力資料。')); return sec; }
        if (!ad || ad.error) { sec.appendChild(el('p', 's12-mb__note', ad && ad.error ? '個人能力資料暫時讀不到。' : '後端還沒有升級到階段 13，所以沒有個人能力資料。')); return sec; }
        sec.appendChild(el('p', 's12-mb__note', '依學生最近每個細項能力的作答（最多 10 筆）整理：首次答對、不用協助就答對、提示使用、重複錯誤。這是觀察參考，不是診斷，也不拿來排名。題數不足 3 題的能力不下結論。'));
        const list = (ad.students || []); if (!list.length) { sec.appendChild(el('p', 's12-mb__empty', '範圍內還沒有學生累積到個人能力資料（學生用新版練習後才會有）。這和「能力不好」是不同的情況。')); return sec; }
        const now = Date.now(); const sums = list.map(function (x) { return { s: x, sum: AdaptiveModel.summary(x.model, now) }; });
        sec.appendChild(el('p', 's12-mb__note', '有個人能力資料的學生：' + (ad.with_data || list.length) + ' ／ ' + (ad.total || list.length) + ' 位。'));
        const ids = Object.keys(AdaptiveModel.SKILLS).filter(function (k) { return k !== 'wp_two' || sums.some(function (x) { return x.sum.skills[k].n > 0; }); });
        if (S.member) {
            const one = sums[0]; if (!one) return sec;
            const rows = ids.map(function (k) { const v = one.sum.skills[k]; const n = v.n; if (!n) return [AdaptiveModel.SKILLS[k].island + '：' + AdaptiveModel.SKILLS[k].kid, '尚未探索', '0', '—', '—'];
                if (!v.enough) return [AdaptiveModel.SKILLS[k].island + '：' + AdaptiveModel.SKILLS[k].kid, '資料還不夠', String(n), '題數不足 3 題，先不下結論', '—'];
                return [AdaptiveModel.SKILLS[k].island + '：' + AdaptiveModel.SKILLS[k].kid, v.statusZh, String(n), Math.round(v.stats.first * n) + ' ／ ' + n, Math.round(v.stats.indep * n) + ' ／ ' + n]; });
            sec.appendChild(table(['細項能力', '狀態', '近期題數', '第一次就答對', '不用協助就答對'], rows, '這位學生的細項能力'));
            const ms = one.sum.misconceptions.filter(function (x) { return x.level !== 'clue'; });
            if (ms.length) sec.appendChild(table(['可能需要留意的地方', '依據'], ms.map(function (x) { return [x.teacher, '近期 ' + x.of + ' 題中，有 ' + x.count + ' 題出現（' + x.distinct + ' 道不同題目）']; }), '可能的迷思（至少 2 道不同題目重複出現才列出）'));
            else sec.appendChild(el('p', 's12-mb__note', '目前沒有「在多道不同題目重複出現」的錯誤型態；單一題的錯誤只當作觀察線索，不列出。'));
            return sec;
        }
        const rows = ids.map(function (k) { let enough = 0, strong = 0, learning = 0, review = 0, n = 0;
            sums.forEach(function (x) { const v = x.sum.skills[k]; n += v.n ? 1 : 0; if (!v.enough) return; enough++; if (v.status === 'stable' || v.status === 'independent') strong++; else if (v.status === 'review') review++; else if (v.status === 'learning') learning++; });
            return [AdaptiveModel.SKILLS[k].island + '：' + AdaptiveModel.SKILLS[k].kid, String(n), String(enough), String(strong), String(learning + review)]; });
        sec.appendChild(table(['細項能力', '有作答的學生', '資料足夠（≥3 題）', '獨立完成／穩定', '正在學習／建議複習'], rows, '全班細項能力分布（人數）'));
        const mc = {}; sums.forEach(function (x) { x.sum.misconceptions.forEach(function (m) { if (m.level === 'clue') return; (mc[m.id] || (mc[m.id] = { t: m.teacher, k: 0 })).k++; }); });
        const mr = Object.keys(mc).map(function (id) { return [mc[id].t, String(mc[id].k)]; });
        if (mr.length) sec.appendChild(table(['可能需要留意的地方', '出現的學生數'], mr, '可能的迷思（至少 2 道不同題目重複出現才算）'));
        else sec.appendChild(el('p', 's12-mb__note', '目前沒有學生在多道不同題目重複出現同一種錯誤型態。'));
        sec.appendChild(el('p', 's12-mb__note', '想看個別學生，請在上方「看誰的資料」選一位學生。'));
        return sec;
    }
    const CN = { 'add:merge': '加法：合起來', 'add:nocarry': '加法：不進位', 'add:carry': '加法：進位', 'sub:take': '減法：拿走', 'sub:noborrow': '減法：不借位', 'sub:borrow': '減法：借位', 'mul:groups': '乘法：每組幾個、共幾組', 'div:share': '除法：平均分', 'div:remainder': '除法：有餘數' };
    function conceptName(c) { c = String(c || ''); if (CN[c]) return CN[c]; if (/^wp2:/.test(c)) return '兩步驟應用題'; if (/^wp:/.test(c)) return '應用題：' + ({ '+': '加', '-': '減', '*': '乘', '/': '除' }[c.split(':')[1]] || ''); if (/^order:/.test(c)) return '四則運算'; return c || '（未分類）'; }
    async function doExport() {
        if (!S) return; const g = gen; const msg = $('s12-ta-msg'); if (msg) msg.textContent = '正在準備匯出…';
        const r = await call({ action: 'export_scaffold_data', class_id: S.cls.class_id }); if (g !== gen || !S) return;
        if (!r || r.status !== 'success') { if (msg) msg.textContent = (r && r.message) || '無法匯出。'; return; }
        try { const text = CsvExport.build({ class_name: r.class_name, note: r.note }, r.columns, r.rows); CsvExport.download(CsvExport.fname((typeof APP_FILE_PREFIX === 'string' ? APP_FILE_PREFIX : 'class') + '_learning-assist'), text); if (msg) msg.textContent = '已匯出。'; } catch (e) { if (msg) msg.textContent = '匯出失敗，請再試一次。'; }
    }
    return { open: open, close: close, reset: reset, isOpen: () => !!S, state: () => S, conceptName: conceptName, ratio: ratio };
})();
