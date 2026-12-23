/* =====================================================================
   階段 12：錯題補給站（學生端）— 用到才載入
   - 一個畫面（#s12-mb）：今日複習、篩選（島嶼／狀態）、排序、後端分頁（每頁 10 題）、錯題卡
   - 三種練習：A 原題再挑戰（完整還原，文字提示→動畫→互動都可用）／B 相似題／C 今日複習（3／5／10 題）
   - 複習沒有任何星星、燈塔、寶箱、兌換券；不影響區域題數、完成條件、老師任務成績；結果只送 practice_log 一次（同一個 log_id，重送不會重複）
   - 不在題目旁顯示正確答案；空白／格式錯誤／看動畫／互動操作都不算「答錯」
   - 換帳號、登出：reset() 會清掉所有畫面與計時，不會看到上一位同學的資料
   ===================================================================== */
const MistakesUI = (function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ic = (n, s) => { try { return UIKit.icon(n, { size: s || 24 }); } catch (e) { return ''; } };
    const ISLANDS = ['加法島', '減法島', '乘法島', '除法島', '應用題島', '四則運算島'];
    const STATUS = [['pending', '待複習'], ['practicing', '練習中'], ['preliminary', '初步掌握'], ['mastered', '已掌握']];
    const SORTS = [['priority', '建議優先複習'], ['recent', '最近答錯'], ['most', '最常答錯'], ['oldest', '最久未複習']];
    const MAX_TRIES = 6;
    let M = null;       // 畫面狀態；null＝沒開
    let ov = null;
    let gen = 0;        // 每次開／關／換帳號 +1；舊的非同步結果看到 gen 不同就丟掉

    function uid() { return currentUser && currentUser.user_id ? currentUser.user_id : ''; }
    function same(g, u) { return g === gen && u === uid() && !!M; }
    async function call(action, extra) {
        const p = Object.assign({ action: action, username: currentUser.username, user_id: currentUser.user_id }, extra || {});
        try { return await apiCall(p); } catch (e) { return { status: 'error', message: '網路不穩，等一下再試試看。' }; }
    }

    /* ---------- 外殼 ---------- */
    function ensureOv() {
        if (ov && document.body.contains(ov)) return ov;
        ov = document.createElement('div'); ov.id = 's12-mb'; ov.className = 's12-mb'; ov.hidden = true;
        ov.innerHTML = '<div class="s12-mb__panel" role="dialog" aria-modal="true" aria-labelledby="s12-mb-h" tabindex="-1"><div class="s12-mb__bar"><h2 id="s12-mb-h">錯題補給站</h2><button type="button" class="ds-btn ds-btn--ghost s12-mb__x" data-mb="close" aria-label="關閉錯題補給站">' + ic('close', 28) + '<span>關閉</span></button></div><div class="s12-mb__body" id="s12-mb-body"></div></div>';
        document.body.appendChild(ov);
        ov.addEventListener('click', onClick);
        ov.addEventListener('change', onChange);
        ov.addEventListener('keydown', onKey);
        return ov;
    }
    function playerOpen() { try { return typeof ScaffoldPlayer !== 'undefined' && ScaffoldPlayer.isOpen(); } catch (e) { return false; } }
    function onKey(e) {
        if (!M || playerOpen()) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (M.view === 'run') leaveRun(); else close(); return; }
        if (e.key === 'Enter' && e.target && e.target.id === 's12-mb-in') { e.preventDefault(); check(); return; }
        if (e.key === 'Tab') {   // 簡單的焦點圈住
            const f = Array.prototype.filter.call(ov.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'), function (n) { return !n.disabled && n.offsetParent !== null; });
            if (!f.length) return; const a = f[0], z = f[f.length - 1];
            if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
        }
    }
    function body() { return $('s12-mb-body'); }
    function focusHead() { try { const h = $('s12-mb-h'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } } catch (e) { } }

    /* ---------- 開啟／關閉 ---------- */
    function open(trigger) {
        if (!currentUser || String(currentUser.user_id || '').indexOf('USR_') !== 0) return;
        if (M) return; ensureOv(); gen++;
        M = { view: 'home', trigger: trigger || document.activeElement, user: uid(), filters: { island: '', status: '' }, sort: 'priority', page: 1, data: null, loading: true, error: '', count: 5, run: null, backfilling: false, notice: '' };
        ov.hidden = false; ov.removeAttribute('hidden'); ov.classList.add('is-open'); document.documentElement.classList.add('s12-lock');
        render(); focusHead();
        const g = gen; load().then(function () { if (same(g, M && M.user)) maybeBackfill(g); });
    }
    function close() {
        if (!M) return; const t = M.trigger; gen++; stopRun(); M = null;
        try { ov.hidden = true; ov.classList.remove('is-open'); ov.querySelector('#s12-mb-body').innerHTML = ''; } catch (e) { }
        document.documentElement.classList.remove('s12-lock');
        try { if (typeof S12 !== 'undefined') S12.loadStatus(true); } catch (e) { }
        try { if (t && t.focus && document.contains(t) && !t.hidden) t.focus({ preventScroll: true }); } catch (e) { }
    }
    function reset() { gen++; try { stopRun(); } catch (e) { } M = null; try { if (ov) { ov.hidden = true; ov.classList.remove('is-open'); const b = ov.querySelector('#s12-mb-body'); if (b) b.innerHTML = ''; } } catch (e) { } document.documentElement.classList.remove('s12-lock'); }

    /* ---------- 資料 ---------- */
    async function load() {
        if (!M) return; const g = gen, u = M.user; M.loading = true; M.error = ''; if (M.view === 'home') render();
        const r = await call('mistake_list', { island: M.filters.island, status: M.filters.status, sort: M.sort, page: M.page, page_size: 10 });
        if (!same(g, u)) return;
        M.loading = false;
        if (r && r.status === 'success') { M.data = r; M.page = r.page; M.error = ''; } else { M.error = (r && r.code === 'FEATURE_OFF') ? '錯題補給站還沒有開放。' : '資料暫時讀不到，等一下再按「重新整理」試試看。'; }
        if (M.view === 'home') render();
    }
    async function maybeBackfill(g) {
        if (!M || M.backfilling) return; const st = (typeof S12 !== 'undefined') ? S12.status : null;
        if (st && st.backfillDone === true) return;
        M.backfilling = true; const u = M.user;
        /* 階段 12.3：分段回補。每次只處理一小批（後端 chunked:true），這裡一批一批呼叫直到完成；每批之間沒有進展就停止，下次進入再續跑。
           後端旗標 FLAG_MB_CHUNKED 關閉時，後端會一次做完並回 done:true，這個迴圈只會跑一次。 */
        let r = null, rounds = 0, stuck = 0;
        do {
            r = await call('mistake_backfill', { chunked: true }); rounds++;
            if (!same(g, u)) return;
            if (!r || r.status !== 'success' || r.done !== false) break;
            if (!(r.written > 0)) stuck++; else stuck = 0;
        } while (rounds < 12 && stuck < 2);
        M.backfilling = false;
        if (r && r.status === 'success') { if (r.done !== false && st) st.backfillDone = true; if (r.restored > 0) { M.notice = '已經把以前答錯、可以重新出現的題目整理好了。'; await load(); } }
    }

    /* ---------- 畫面：首頁 ---------- */
    function counts() { const s = M.data && M.data.summary; return s ? s : { counts: { pending: 0, practicing: 0, preliminary: 0, mastered: 0 }, due: 0, suggested: 0, total: 0 }; }
    function dateLabel(it) {
        if (it.status === 'mastered' && !it.due) return '持續確認：' + (it.next_review_date || '').slice(5).replace('-', '/');
        return it.due ? '今天可以複習' : '下次複習：' + (it.next_review_date || '').slice(5).replace('-', '/');
    }
    function render() {
        if (!M) return; const b = body(); if (!b) return;
        if (M.view === 'run') return renderRun();
        if (M.view === 'summary') return renderSummary();
        const sum = counts(); const c = sum.counts || {};
        let h = '<p class="s12-mb__lead">把還不太熟的題目補給一下，慢慢就會越來越順手！複習不會影響星星，也不會扣分。</p>';
        if (M.notice) h += '<p class="s12-mb__notice" role="status">' + esc(M.notice) + '</p>';
        h += '<section class="s12-mb__today" aria-label="今日複習"><div class="s12-mb__stat"><b>' + (sum.suggested || 0) + '</b><span>今日建議複習（題）</span></div>' +
            '<div class="s12-mb__counts"><span><b>' + (c.pending || 0) + '</b>待複習</span><span><b>' + (c.practicing || 0) + '</b>練習中</span><span><b>' + (c.preliminary || 0) + '</b>初步掌握</span><span><b>' + (c.mastered || 0) + '</b>已掌握</span></div>';
        if ((sum.due || 0) > 0) {
            h += '<div class="s12-mb__start"><label for="s12-mb-count">一次複習</label><select id="s12-mb-count" class="s12-mb__sel" data-mb-sel="count">' + [3, 5, 10].map(function (n) { return '<option value="' + n + '"' + (n === M.count ? ' selected' : '') + '>' + n + ' 題</option>'; }).join('') + '</select>' +
                '<button type="button" class="ds-btn ds-btn--gold s12-mb__go" data-mb="today">' + ic('play', 28) + '<span>開始今日複習</span></button></div>';
        } else h += '<p class="s12-mb__rest">' + (sum.total > 0 ? '今天沒有要複習的題目，休息一下也很好！' : '') + '</p>';
        h += '</section>';
        h += '<section class="s12-mb__filters" aria-label="篩選與排序"><div class="s12-mb__chips" role="group" aria-label="島嶼">' + chip('island', '', '全部島嶼') + ISLANDS.map(function (n) { return chip('island', n, n); }).join('') + '</div>' +
            '<div class="s12-mb__chips" role="group" aria-label="學習狀態">' + chip('status', '', '全部狀態') + STATUS.map(function (s) { return chip('status', s[0], s[1]); }).join('') + '</div>' +
            '<div class="s12-mb__sort"><label for="s12-mb-sort">排序</label><select id="s12-mb-sort" class="s12-mb__sel" data-mb-sel="sort">' + SORTS.map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === M.sort ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select>' +
            '<button type="button" class="ds-btn ds-btn--ghost ds-btn--sm" data-mb="refresh">' + ic('refresh', 22) + '<span>重新整理</span></button></div></section>';
        h += '<section class="s12-mb__list" aria-live="polite" aria-label="錯題卡">';
        if (M.error) h += '<p class="s12-mb__empty">' + esc(M.error) + '</p>';
        else if (M.loading && !M.data) h += '<p class="s12-mb__empty">正在整理你的錯題…</p>';
        else if (M.data && M.data.total === 0) h += '<p class="s12-mb__empty">' + ((M.filters.island || M.filters.status) ? '這個條件下沒有題目，換一個條件看看吧！' : '目前沒有需要整理的題目。繼續去冒險，遇到不熟的題目再回來補給！') + '</p>';
        else if (M.data) {
            h += '<ul class="s12-mb__cards">' + M.data.items.map(card).join('') + '</ul>';
            h += '<nav class="s12-mb__pager" aria-label="分頁"><button type="button" class="ds-btn ds-btn--ghost ds-btn--sm" data-mb="prev"' + (M.data.page <= 1 ? ' disabled' : '') + '>' + ic('back', 22) + '<span>上一頁</span></button><span class="s12-mb__pg">第 ' + M.data.page + ' / ' + M.data.pages + ' 頁（共 ' + M.data.total + ' 題）</span><button type="button" class="ds-btn ds-btn--ghost ds-btn--sm" data-mb="next"' + (M.data.page >= M.data.pages ? ' disabled' : '') + '><span>下一頁</span>' + ic('next', 22) + '</button></nav>';
        }
        h += '</section>';
        const keep = document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('data-keep') : null;
        b.innerHTML = h;
        if (keep) { try { const n = b.querySelector('[data-keep="' + keep + '"]'); if (n) n.focus({ preventScroll: true }); } catch (e) { } }
    }
    function chip(kind, val, label) { const on = M.filters[kind] === val; return '<button type="button" class="s12-mb__chip' + (on ? ' is-on' : '') + '" data-mb="f-' + kind + '" data-val="' + esc(val) + '" data-keep="' + kind + '-' + esc(val || 'all') + '" aria-pressed="' + on + '">' + esc(label) + '</button>'; }
    function card(it) {
        return '<li class="s12-mb__card" data-key="' + esc(it.mistake_key) + '"><div class="s12-mb__ctop"><span class="s12-mb__isl">' + esc(it.island) + '</span><span class="s12-mb__st s12-mb__st--' + esc(it.status) + '">' + esc(it.status_zh) + '</span></div>' +
            '<p class="s12-mb__q">' + esc(it.question_text) + '</p><p class="s12-mb__meta">答錯 ' + it.miss_count + ' 次　·　已複習 ' + it.review_count + ' 次　·　' + esc(dateLabel(it)) + '</p>' +
            '<div class="s12-mb__cbtn"><button type="button" class="ds-btn ds-btn--mint ds-btn--sm" data-mb="redo" data-key="' + esc(it.mistake_key) + '">' + ic('retry', 24) + '<span>再做一次</span></button><button type="button" class="ds-btn ds-btn--sea ds-btn--sm" data-mb="similar" data-key="' + esc(it.mistake_key) + '">' + ic('spark', 24) + '<span>做相似題</span></button></div></li>';
    }

    /* ---------- 事件 ---------- */
    function onChange(e) {
        if (!M) return; const t = e.target; const k = t && t.getAttribute && t.getAttribute('data-mb-sel'); if (!k) return;
        if (k === 'sort') { M.sort = t.value; M.page = 1; M.notice = ''; load(); } else if (k === 'count') { M.count = parseInt(t.value, 10) || 5; }
    }
    function onClick(e) {
        if (!M) return; const b = e.target.closest && e.target.closest('[data-mb]'); if (!b) return; const a = b.getAttribute('data-mb');
        if (a === 'close') { if (M.view === 'run') leaveRun(); else close(); }
        else if (a === 'f-island' || a === 'f-status') { M.filters[a === 'f-island' ? 'island' : 'status'] = b.getAttribute('data-val') || ''; M.page = 1; M.notice = ''; load(); }
        else if (a === 'prev') { M.page = Math.max(1, M.page - 1); load(); }
        else if (a === 'next') { M.page += 1; load(); }
        else if (a === 'refresh') { M.notice = ''; load(); try { S12.loadStatus(true); } catch (er) { } }
        else if (a === 'redo') startSingle(b.getAttribute('data-key'), 'original');
        else if (a === 'similar') startSingle(b.getAttribute('data-key'), 'similar');
        else if (a === 'today') startToday();
        else if (a === 'check') check();
        else if (a === 'anim') openAnim(b);
        else if (a === 'skip') skipQuestion();
        else if (a === 'nextq') nextQuestion();
        else if (a === 'leave') leaveRun();
        else if (a === 'home') { M.view = 'home'; M.run = null; M.notice = ''; render(); load(); focusHead(); try { S12.loadStatus(true); } catch (er) { } }
        else if (a === 'stay') { /* 離開確認的「繼續」 */ const d = $('s12-mb-leave'); if (d) d.remove(); }
    }

    /* ---------- 練習：題目還原 ---------- */
    function restore(snap, fp) {
        if (!snap || typeof snap !== 'object') return null;
        const q = Object.assign({ misconceptions: {} }, snap); q.fingerprint = q.fingerprint || fp;
        if (!q.template_id || !q.params || !Number.isInteger(q.correctAnswer) || !q.expression) return null;
        if (q.isTwoStep && (!Array.isArray(q.steps) || q.steps.length !== 2)) return null;
        return q;
    }
    function simQuestion(orig) { try { return typeof ScaffoldTransfer !== 'undefined' ? ScaffoldTransfer.generate(orig) : null; } catch (e) { return null; } }
    function makeEntry(p, mode, forceMode) {
        const orig = restore(p.question, p.item.mistake_key); if (!orig) return null;
        let want = forceMode || mode;                              // 'original' | 'similar'
        if (mode === 'auto') want = p.item.status === 'preliminary' ? 'similar' : 'original';   // 今日複習：初步掌握的題目用相似題確認
        let q = orig, kind = 'review_original', noSimilar = false;
        if (want === 'similar') { const s = simQuestion(orig); if (s) { q = s; kind = 'review_similar'; } else noSimilar = true; }
        return { item: p.item, orig: orig, q: q, kind: kind, noSimilar: noSimilar, done: false };
    }
    async function startSingle(key, mode) {
        if (!M || M.view !== 'home' || M.starting) return; M.starting = true; const g = gen, u = M.user;
        const r = await call('mistake_get', { mistake_key: key }); if (!same(g, u)) return; M.starting = false;
        if (!r || r.status !== 'success') { M.notice = '這一題暫時打不開，等一下再試試看。'; render(); return; }
        const e = makeEntry({ item: r.item, question: r.question }, mode);
        if (!e) { M.notice = '這一題沒辦法重新出現，先跳過它吧。'; render(); return; }
        if (mode === 'similar' && e.kind === 'review_original') M.notice = '這一題找不到合適的相似題，先用原題練習。';
        beginRun([e], 'single', '');
    }
    async function startToday() {
        if (!M || M.view !== 'home' || M.starting) return; M.starting = true; const g = gen, u = M.user;
        const r = await call('review_plan', { count: M.count }); if (!same(g, u)) return; M.starting = false;
        if (!r || r.status !== 'success') { M.notice = '今日複習暫時準備不好，等一下再試試看。'; render(); return; }
        const list = (r.items || []).map(function (p) { return makeEntry(p, 'auto'); }).filter(function (x) { return x; });
        if (!list.length) { M.notice = '今天沒有要複習的題目，休息一下也很好！'; render(); return; }
        beginRun(list, 'today', r.review_session || '');
    }
    function beginRun(list, mode, session) {
        M.view = 'run'; M.run = { list: list, idx: 0, mode: mode, session: session, results: [], cur: null, notice: M.notice || '' }; M.notice = '';
        newCur(); render(); setTimeout(function () { const i = $('s12-mb-in'); if (i) i.focus({ preventScroll: true }); }, 0);
    }
    function newCur() { const R = M.run; const e = R.list[R.idx]; R.cur = { e: e, tries: 0, textMax: 0, anim: 0, replays: 0, interact: '', taps: 0, t0: Date.now(), msg: '', over: false, saved: false, ok: false, first: false, ans: null, inst: 'QI_rv_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e6).toString(36), after: null, saving: false }; }
    function stopRun() { try { if (typeof ScaffoldPlayer !== 'undefined') ScaffoldPlayer.forceClose('force'); } catch (e) { } if (M) M.run = null; }

    /* ---------- 練習畫面 ---------- */
    function renderRun() {
        const R = M.run; if (!R) { M.view = 'home'; return render(); } const c = R.cur, q = c.e.q; const n = R.list.length;
        let h = '<div class="s12-mb__run">';
        h += '<div class="s12-mb__rtop"><span class="s12-mb__isl">' + esc(q.island) + '</span><span class="s12-mb__prog" aria-live="polite">' + (n > 1 ? '第 ' + (R.idx + 1) + ' / ' + n + ' 題' : (c.e.kind === 'review_similar' ? '相似題' : '原題再挑戰')) + '</span></div>';
        if (R.notice) h += '<p class="s12-mb__notice" role="status">' + esc(R.notice) + '</p>';
        if (c.e.kind === 'review_similar') h += '<p class="s12-mb__note">這是和原本那題很像的新題目，數字不一樣喔。</p>';
        h += '<p class="s12-mb__q s12-mb__q--big" id="s12-mb-q">' + esc(q.expression) + '</p>' + (q.isWord ? '<p class="s12-mb__note">請輸入答案的數字（不用寫單位）。</p>' : '');
        h += '<div class="s12-mb__ans"><label for="s12-mb-in" class="s12-mb__lbl">你的答案</label><input id="s12-mb-in" class="s12-tr__in" type="text" inputmode="numeric" autocomplete="off"' + (c.over ? ' disabled' : '') + '></div>';
        h += '<div class="s12-mb__hint" id="s12-mb-hint" role="status" aria-live="polite">' + hintHTML(c) + '</div>';
        if (c.textMax >= 3 && !c.over) h += '<div class="s12-entry s12-mb__entry"><p class="s12-entry__say">還是不太懂嗎？我們一起來看看吧！</p><button type="button" class="ds-btn ds-btn--gold s12-btn" data-mb="anim">' + ic('motion', 28) + '<span>看動畫想一想</span></button></div>';
        if (c.over) h += '<div class="s12-mb__after">' + afterHTML(c) + '</div><div class="s12-mb__row"><button type="button" class="ds-btn ds-btn--mint" data-mb="nextq">' + (R.idx + 1 < n ? '下一題' : (R.mode === 'single' ? '回到錯題補給站' : '看看今天的收穫')) + '</button></div>';
        else h += '<div class="s12-mb__row"><button type="button" class="ds-btn ds-btn--ghost" data-mb="' + (R.mode === 'today' ? 'skip' : 'leave') + '">' + (R.mode === 'today' ? '先跳過這題' : '先不做了') + '</button><button type="button" class="ds-btn ds-btn--mint" data-mb="check" id="s12-mb-go">' + ic('check', 26) + '<span>檢查答案</span></button></div>';
        h += '</div>';
        body().innerHTML = h;
    }
    function hintHTML(c) { return c.msg ? esc(c.msg).replace(/\n/g, '<br>') : ''; }
    function afterHTML(c) {
        if (c.ok) { let t = c.first && !c.textMax && !c.anim && !c.taps ? '答對了！你自己就想出來了，真棒！' : '答對了！有想出來就是進步。'; if (c.after && c.after.changed) t += ' ' + c.after.changed; return '<p class="s12-mb__good" role="status">' + esc(t) + '</p>'; }
        return '<p class="s12-mb__good" role="status">這一題有點難，沒關係！我們先把它留在補給站，之後再來試試看。</p>';
    }
    function setMsg(t) { const el = $('s12-mb-hint'); if (el) el.innerHTML = esc(t).replace(/\n/g, '<br>'); }
    function leaveRun() {
        if (!M || !M.run) { close(); return; } const c = M.run.cur;
        if (c && c.tries === 0 && !c.taps && !c.anim) { M.view = 'home'; M.run = null; render(); load(); focusHead(); return; }
        if ($('s12-mb-leave')) return;
        const d = document.createElement('div'); d.id = 's12-mb-leave'; d.className = 's12-mb__leave'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', '要先離開嗎');
        d.innerHTML = '<p>要先離開嗎？已經完成的題目都會留著，沒做完的下次再來也可以。</p><div class="s12-mb__row"><button type="button" class="ds-btn ds-btn--ghost" data-mb="stay">繼續做</button><button type="button" class="ds-btn ds-btn--mint" data-mb="home">先離開</button></div>';
        body().appendChild(d); const f = d.querySelector('button'); if (f) f.focus();
    }
    function skipQuestion() { const R = M.run; if (!R || R.cur.over) return; R.results.push({ item: R.cur.e.item, skipped: true }); advance(); }   // 跳過：不算作答，也不記錄
    function nextQuestion() { if (!M || !M.run) return; advance(); }
    function advance() {
        const R = M.run; if (R.idx + 1 < R.list.length) { R.idx++; R.notice = ''; newCur(); render(); setTimeout(function () { const i = $('s12-mb-in'); if (i) i.focus({ preventScroll: true }); }, 0); }
        else if (R.mode === 'single') { M.view = 'home'; M.run = null; M.notice = ''; render(); load(); focusHead(); try { S12.loadStatus(true); } catch (e) { } }
        else { M.view = 'summary'; render(); focusHead(); }
    }

    /* ---------- 檢查答案 ---------- */
    function codeFor(q, v) {
        try { if (q.isTwoStep) return 'ERR_UNKNOWN'; return MathEngineV2.diagnoseError(q, q.isWord ? q.params.op : null, String(v)).errorCode || 'ERR_UNKNOWN'; } catch (e) { return 'ERR_UNKNOWN'; }
    }
    function check() {
        if (!M || M.view !== 'run' || !M.run) return; const c = M.run.cur; if (c.over || c.saving) return; const inp = $('s12-mb-in'); if (!inp) return;
        const raw = (inp.value || '').trim();
        if (!/^\d+$/.test(raw)) { setMsg('請輸入答案的數字喔！'); return; }          // 空白／格式錯誤：不算一次作答，不記錄
        const q = c.e.q; const v = parseInt(raw, 10); c.tries++; c.ans = v;
        if (v === q.correctAnswer) { c.ok = true; c.first = c.tries === 1; return finish(c); }
        if (c.tries >= MAX_TRIES) { c.ok = false; return finish(c); }
        const lvl = Math.min(c.tries, 3); c.textMax = Math.max(c.textMax, lvl);
        let msg = ''; try { msg = HintEngine.build(q, codeFor(q, v), lvl, 'PRACTICE'); } catch (e) { msg = '再檢查一次喔，想想題目在問什麼。'; }
        c.msg = msg; renderRunKeepInput(inp);
    }
    function renderRunKeepInput(inp) { const val = inp.value; renderRun(); const n = $('s12-mb-in'); if (n) { n.value = val; n.focus({ preventScroll: true }); n.select && n.select(); } }
    async function finish(c) {
        c.over = true; c.saving = true; const R = M.run, g = gen, u = M.user; const e = c.e;
        renderRun();
        const layer = Math.max(c.textMax, c.anim > 0 ? 4 : 0, (c.taps > 0 || c.interact === 'done') ? 5 : 0);
        const result = { answer: c.ans, correct: c.ok, firstTry: c.ok && c.first, attempts: c.tries, ms: Date.now() - c.t0, helped: layer > 0, hintLayer: layer, animPlays: c.anim + c.replays, interact: c.interact };
        const extra = { log_id: genLogId(), no_similar: !!e.noSimilar };
        const r = await sendLog(e, result, extra, c.inst, R.session);
        if (!same(g, u) || !M.run) return;
        c.saving = false; c.saved = true;
        if (r && r.status === 'success' && r.updated) { c.after = { changed: statusNote(e.item.status, r.updated.status) }; e.item = Object.assign({}, e.item, { status: r.updated.status }); }
        R.results.push({ item: e.item, ok: c.ok, indep: c.ok && c.first && layer === 0, before: c.beforeStatus, help: layer, kind: e.kind, status: r && r.updated ? r.updated.status : e.item.status, saved: !!(r && r.status === 'success') });
        renderRun(); const nb = body().querySelector('[data-mb="nextq"]'); if (nb) nb.focus({ preventScroll: true });
    }
    function statusNote(before, after) { if (!after || before === after) return ''; const z = { pending: '待複習', practicing: '練習中', preliminary: '初步掌握', mastered: '已掌握' }; const order = ['pending', 'practicing', 'preliminary', 'mastered']; return order.indexOf(after) > order.indexOf(before) ? '這一題進步到「' + z[after] + '」了！' : '這一題先放到「' + z[after] + '」，之後再練習幾次就會更熟。'; }
    // 同一個 log_id：網路失敗時自動再送一次；兩次都失敗也不影響畫面（紀錄留在本機這一次的結果裡）
    async function sendLog(e, result, extra, inst, session) {
        let r = null;
        for (let t = 0; t < 2; t++) {
            try {
                r = await S12.logPractice({ kind: e.kind, q: e.q, from: e.kind === 'review_similar' ? e.orig : null, result: result, inst: inst, mistake_key: e.item.mistake_key, review_session: session, extra: extra });
                if (r && r.status === 'success') return r;
            } catch (er) { r = null; }
            await new Promise(function (res) { setTimeout(res, 800); });
        }
        return r;
    }

    /* ---------- 動畫（沿用同一個播放器；看動畫不算答錯，也不給獎勵） ---------- */
    let animBusy = false;
    function openAnim(trigger) {
        if (!M || !M.run || animBusy) return; const c = M.run.cur; if (c.over) return; animBusy = true; const g = gen;
        S12.load('scaffold').then(function (ok) {
            animBusy = false; if (g !== gen || !M || !M.run) return;
            if (!ok || typeof ScaffoldPlayer === 'undefined') { setMsg('動畫暫時打不開，先看看上面的提示，一樣可以作答喔！'); return; }
            const plan = ScaffoldPlan.build(c.e.q); if (!plan) { setMsg('這一題先用上面的提示想一想，一樣可以作答喔！'); return; }
            c.anim++;
            const opened = ScaffoldPlayer.open({ q: c.e.q, plan: plan, onClose: function (info) {
                const s = info.stats; c.replays += s.replays; c.taps += s.taps; if (s.interact === 'done') c.interact = 'done'; else if (s.interact && c.interact !== 'done') c.interact = s.interact;
                try { const i = $('s12-mb-in'); if (i && !i.disabled) i.focus({ preventScroll: true }); } catch (e) { }
            } });
            if (!opened) c.anim = Math.max(0, c.anim - 1);
        }, function () { animBusy = false; });
    }

    /* ---------- 收穫 ---------- */
    function renderSummary() {
        const R = M.run; const rs = R ? R.results : []; const done = rs.filter(function (x) { return !x.skipped; });
        const indep = done.filter(function (x) { return x.indep; }).length, helpedOk = done.filter(function (x) { return x.ok && !x.indep; }).length, notYet = done.filter(function (x) { return !x.ok; }).length;
        let h = '<div class="s12-mb__sum"><h3>今天的收穫</h3>';
        if (!done.length) h += '<p class="s12-mb__good">這一次沒有做題目，想複習時再回來就好。</p>';
        else {
            h += '<p class="s12-mb__good">今天複習了 ' + done.length + ' 題，謝謝你的努力！</p><ul class="s12-mb__sumlist">';
            h += '<li><b>' + indep + '</b> 題自己就想出來了</li>';
            if (helpedOk) h += '<li><b>' + helpedOk + '</b> 題看了提示之後答對</li>';
            if (notYet) h += '<li><b>' + notYet + '</b> 題還需要再練習，我們會幫你留著</li>';
            h += '</ul>';
            const moved = done.filter(function (x) { return x.item && x.status && x.status !== undefined; }); const up = moved.filter(function (x) { return x.status === 'preliminary' || x.status === 'mastered'; }).length;
            if (up) h += '<p class="s12-mb__note">有 ' + up + ' 題已經比較熟了，之後會隔幾天再輕鬆確認一次。</p>';
        }
        if (rs.some(function (x) { return x.skipped; })) h += '<p class="s12-mb__note">跳過的題目還在補給站裡，隨時可以回來。</p>';
        h += '<div class="s12-mb__row"><button type="button" class="ds-btn ds-btn--mint" data-mb="home">回到錯題補給站</button><button type="button" class="ds-btn ds-btn--ghost" data-mb="close">關閉</button></div></div>';
        body().innerHTML = h;
    }

    return { open: open, close: close, reset: reset, isOpen: function () { return !!M; }, state: function () { return M; }, restore: restore, _ISLANDS: ISLANDS };
})();
