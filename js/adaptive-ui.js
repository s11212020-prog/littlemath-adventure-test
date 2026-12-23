/* =====================================================================
   階段 13：今日冒險航線＋個人能力航海圖（學生端畫面）（js/adaptive-ui.js）
   - 今日冒險航線：依個人能力模型排出約 5～10 分鐘的練習（暖身、重點、相似題、挑戰）；每一題都有兒童看得懂的原因。
     新帳號資料不足時是「探索型航線」，不假裝已完成診斷。航線題目沒有星星、燈塔、寶箱、兌換券，不影響 54 星與獎勵規則。
   - 能力航海圖：六角雷達（六島）＋細項能力狀態＋近期變化＋建議下一步。資料不足顯示「還在探索」，不是 0 分；沒有排名、沒有負面標籤。
   - 錯題複習沿用原本的錯題補給站（1／3／7 天間隔），這裡只顯示「今天有 N 題可以複習」並帶過去，不另建第二套錯題本。
   - 沒有新增後端 action：航線作答走既有 practice_log（kind=transfer），模型存回既有進度欄位。
   ===================================================================== */
const AdaptiveUI = (function () {
    'use strict';
    const $ = function (id) { return document.getElementById(id); };
    const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
    const ic = function (n, s) { try { return UIKit.icon(n, { size: s || 24 }); } catch (e) { return ''; } };
    const OPS = ['+', '-', '*', '/']; const OPSYM = { '+': '＋', '-': '－', '*': '×', '/': '÷' }; const OPICON = { '+': 'plus', '-': 'minus', '*': 'times', '/': 'divide' };
    const ISL_CLS = { '加法島': 'add', '減法島': 'sub', '乘法島': 'mul', '除法島': 'div', '應用題島': 'wp', '四則運算島': 'mix' };
    const MAX_TRIES = 6;
    let ov = null, M = null, gen = 0, animBusy = false;

    function uid() { return currentUser && currentUser.user_id ? currentUser.user_id : ''; }
    function same(g, u) { return g === gen && u === uid() && !!M; }
    function body() { return $('ad-body'); }
    function playerOpen() { try { return typeof ScaffoldPlayer !== 'undefined' && ScaffoldPlayer.isOpen(); } catch (e) { return false; } }

    /* ---------- 外殼 ---------- */
    function ensureOv() {
        if (ov && document.body.contains(ov)) return ov;
        ov = document.createElement('div'); ov.id = 'ad-ov'; ov.className = 'ad-ov'; ov.hidden = true;
        ov.innerHTML = '<div class="ad-panel" role="dialog" aria-modal="true" aria-labelledby="ad-h" tabindex="-1"><div class="ad-bar"><h2 id="ad-h" tabindex="-1">今日冒險航線</h2><button type="button" class="ds-btn ds-btn--ghost ad-x" data-ad="close" aria-label="關閉">' + ic('close', 28) + '</button></div><div class="ad-body" id="ad-body"></div></div>';
        document.body.appendChild(ov);
        ov.addEventListener('click', onClick); ov.addEventListener('keydown', onKey);
        return ov;
    }
    function setTitle(t) { const h = $('ad-h'); if (h) h.textContent = t; }
    function openShell(view, trigger) {
        if (M) return false; if (!currentUser) return false; ensureOv(); gen++;
        M = { view: view, trigger: trigger || document.activeElement, user: uid(), run: null, plan: null };
        ov.hidden = false; ov.removeAttribute('hidden'); ov.classList.add('is-open'); document.documentElement.classList.add('s12-lock');
        return true;
    }
    function close() {
        if (!M) return; try { if (typeof ScaffoldPlayer !== 'undefined') ScaffoldPlayer.forceClose('force'); } catch (e) { }
        const t = M.trigger; M = null; gen++; if (ov) { ov.classList.remove('is-open'); ov.hidden = true; ov.setAttribute('hidden', ''); }
        document.documentElement.classList.remove('s12-lock'); try { AdaptiveStore.flush(false); } catch (e) { }
        try { if (t && t.focus && document.body.contains(t)) t.focus({ preventScroll: true }); } catch (e) { }
    }
    function reset() { gen++; M = null; animBusy = false; if (ov) { ov.classList.remove('is-open'); ov.hidden = true; ov.setAttribute('hidden', ''); const b = body(); if (b) b.innerHTML = ''; } document.documentElement.classList.remove('s12-lock'); }
    function onKey(e) {
        if (!M || playerOpen()) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (M.view === 'run') leaveRun(); else close(); return; }
        if (e.key === 'Enter' && e.target && e.target.id === 'ad-in') { e.preventDefault(); check(); return; }
        if (e.key === 'Tab') {
            const f = Array.prototype.filter.call(ov.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'), function (n) { return !n.disabled && n.offsetParent !== null; });
            if (!f.length) return; const a = f[0], z = f[f.length - 1];
            if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
        }
    }
    function onClick(e) {
        const b = e.target && e.target.closest ? e.target.closest('[data-ad]') : null; if (!b || b.disabled) return; const a = b.getAttribute('data-ad');
        if (a === 'close') { if (M && M.view === 'run') leaveRun(); else close(); }
        else if (a === 'go') startRun();
        else if (a === 'check') check();
        else if (a === 'next') advance();
        else if (a === 'anim') openAnim(b);
        else if (a === 'op') { if (M && M.run && !M.run.cur.over) { M.run.cur.op = b.getAttribute('data-op'); renderRun(true); } }
        else if (a === 'stay') { const d = $('ad-leave'); if (d) d.remove(); }
        else if (a === 'home') { M.run = null; showRoute(); }
        else if (a === 'map') { switchToMap(); }
        else if (a === 'route') { switchToRoute(); }
        else if (a === 'mistakes') { close(); try { S12.openMistakes(); } catch (er) { } }
        else if (a === 'skill') { const k = b.getAttribute('data-k'); const d = $('ad-sk-' + k); if (d) { d.hidden = !d.hidden; b.setAttribute('aria-expanded', d.hidden ? 'false' : 'true'); } }
    }
    function focusHead() { try { const h = $('ad-h'); if (h) h.focus({ preventScroll: true }); } catch (e) { } }

    /* ---------- 今日冒險航線：首頁 ---------- */
    function dueCount() { try { return (S12 && S12.status && S12.status.mistakes) ? (S12.status.due || 0) : 0; } catch (e) { return 0; } }
    function openRoute(trigger) { if (!openShell('route', trigger)) return; showRoute(); }
    function switchToRoute() { if (!M) return; M.view = 'route'; M.run = null; showRoute(); }
    function stepsHTML(plan) {
        return '<ol class="ad-steps">' + plan.steps.map(function (st, i) {
            return '<li class="ad-step ad-step--' + esc(st.type) + '"><span class="ad-step__n" aria-hidden="true">' + (i + 1) + '</span><span class="ad-step__t"><b class="ad-chip ad-chip--' + esc(st.type) + '">' + esc(st.label) + '</b> <span class="ad-isl ad-isl--' + ISL_CLS[st.island] + '">' + esc(st.island) + '</span><span class="ad-step__why">' + esc(st.reason) + '</span></span></li>';
        }).join('') + '</ol>';
    }
    function showRoute() {
        setTitle('今日冒險航線'); M.view = 'route';
        const plan = AdaptiveStore.route(dueCount()); M.plan = plan;
        const sum = AdaptiveStore.summary(); let h = '<div class="ad-route">';
        h += '<div class="ad-hero"><span class="ad-hero__ic" aria-hidden="true">' + ic('compass', 56) + '</span><div><p class="ad-hero__t">' + esc(plan.title) + (plan.kind === 'explore' ? '<span class="ad-tag">第一次出航</span>' : '') + '</p><p class="ad-hero__s">' + esc(plan.intro) + '　約 ' + plan.minutes + ' 分鐘，共 ' + plan.steps.length + ' 題。</p></div></div>';
        if (plan.kind === 'explore') h += '<p class="ad-note" role="note">我們還在認識你的數學實力，所以先帶你到各座島看看。多玩幾次之後，航線就會越來越貼近你喔！</p>';
        h += stepsHTML(plan);
        if (plan.due > 0) h += '<div class="ad-due"><span>另外，今天有 <b>' + plan.due + '</b> 題錯題可以複習。</span><button type="button" class="ds-btn ds-btn--sea ds-btn--sm" data-ad="mistakes">' + ic('bottle', 24) + '<span>去錯題補給站</span></button></div>';
        h += '<p class="ad-note ad-note--soft">航線題目沒有星星，也不會影響你的星星與獎勵，放心練習！你隨時可以自己選島挑戰。</p>';
        h += '<div class="ad-row"><button type="button" class="ds-btn ds-btn--ghost" data-ad="map">' + ic('chart', 26) + '<span>看我的能力航海圖</span></button><button type="button" class="ds-btn ds-btn--mint ad-go" data-ad="go" id="ad-go">' + ic('compass', 28) + '<span>出發！</span></button></div></div>';
        body().innerHTML = h; void sum; focusHead();
    }

    /* ---------- 航線練習 ---------- */
    function genQuestion(step, used, rnd) {
        let q = null;
        for (let k = 0; k < 14; k++) {
            if (step.island === '應用題島') { q = MathEngineV2.generateQuestion('應用題島', step.level, OPS[Math.floor(rnd() * 4)]); }
            else { q = MathEngineV2.generateFocused(step.island, step.level, step.skill, 4) || MathEngineV2.generateQuestion(step.island, step.level); }
            if (q && used.indexOf(q.fingerprint) < 0) break;
        }
        return q;
    }
    function startRun() {
        if (!M || !M.plan) return; let seed = 12345 + (uid().length * 7); const rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        const used = [], list = [];
        M.plan.steps.forEach(function (st) { try { const q = genQuestion(st, used, rnd); if (q) { used.push(q.fingerprint); list.push({ step: st, q: q }); } } catch (e) { console.error(e); } });
        if (!list.length) { body().innerHTML = '<p class="ad-note">航線暫時準備不好，等一下再試試看。</p><div class="ad-row"><button type="button" class="ds-btn ds-btn--ghost" data-ad="close">關閉</button></div>'; return; }
        M.view = 'run'; M.run = { list: list, idx: 0, results: [], cur: null, session: 'ROUTE_' + Date.now().toString(36) }; newCur(); renderRun(false);
    }
    function newCur() {
        const R = M.run, e = R.list[R.idx]; R.cur = { e: e, tries: 0, textMax: 0, anim: 0, replays: 0, interact: '', taps: 0, op: null, t0: Date.now(), msg: '', over: false, ok: false, first: false, ans: null, firstErr: '', adv: null, inst: 'QI_rt_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e6).toString(36) };
    }
    function renderRun(keep) {
        const R = M.run; if (!R) return showRoute(); const c = R.cur, st = c.e.step, q = c.e.q, n = R.list.length; const old = $('ad-in'), val = old ? old.value : '';
        setTitle(M.plan.title);
        let h = '<div class="ad-run">';
        h += '<div class="ad-rtop"><span class="ad-isl ad-isl--' + ISL_CLS[q.island] + '">' + esc(q.island) + '</span><b class="ad-chip ad-chip--' + esc(st.type) + '">' + esc(st.label) + '</b><span class="ad-prog" aria-live="polite">第 ' + (R.idx + 1) + ' / ' + n + ' 題</span></div>';
        h += '<div class="ad-bar2" aria-hidden="true"><i style="width:' + Math.round(R.idx / n * 100) + '%"></i></div>';
        h += '<p class="ad-why"><span aria-hidden="true">' + ic('hint', 22) + '</span>' + esc(st.reason) + '</p>';
        h += '<p class="ad-q" id="ad-q">' + esc(q.expression) + '</p>';
        if (q.isWord) {
            h += '<div class="ad-ops" role="group" aria-label="選擇方法">' + OPS.map(function (o) { return '<button type="button" class="ds-btn ds-btn--ghost ad-op' + (c.op === o ? ' is-sel' : '') + '" data-ad="op" data-op="' + o + '" aria-pressed="' + (c.op === o ? 'true' : 'false') + '"' + (c.over ? ' disabled' : '') + '>' + ic(OPICON[o], 26) + '<span>' + OPSYM[o] + '</span></button>'; }).join('') + '</div>';
            h += '<p class="ad-note">先選方法，再輸入答案的數字（不用寫單位）。</p>';
        }
        h += '<div class="ad-ans"><label for="ad-in" class="ad-lbl">你的答案</label><input id="ad-in" class="ad-in" type="text" inputmode="numeric" autocomplete="off"' + (c.over ? ' disabled' : '') + '></div>';
        h += '<div class="ad-hint" id="ad-hint" role="status" aria-live="polite">' + (c.msg ? esc(c.msg).replace(/\n/g, '<br>') : '') + '</div>';
        if (!c.over && c.tries >= 2) { const say = (c.adv && c.adv.say) || (c.tries >= 3 ? '還是不太懂嗎？我們一起來看看吧！' : ''); if (say) h += '<div class="ad-entry"><p>' + esc(say) + '</p><button type="button" class="ds-btn ds-btn--gold ad-btn" data-ad="anim">' + ic('compass', 26) + '<span>看動畫想一想</span></button></div>'; }
        if (c.over) h += '<div class="ad-after">' + afterHTML(c) + '</div><div class="ad-row"><button type="button" class="ds-btn ds-btn--mint" data-ad="next">' + (R.idx + 1 < n ? '下一題' : '看看今天的收穫') + '</button></div>';
        else h += '<div class="ad-row"><button type="button" class="ds-btn ds-btn--ghost" data-ad="close">先不做了</button><button type="button" class="ds-btn ds-btn--mint" data-ad="check" id="ad-go">' + ic('check', 26) + '<span>送出答案</span></button></div>';
        h += '</div>'; body().innerHTML = h;
        const inp = $('ad-in'); if (inp) { if (keep) inp.value = val; if (!c.over) { try { inp.focus({ preventScroll: true }); } catch (e) { } } }
    }
    function afterHTML(c) {
        if (c.ok) return '<p class="ad-good" role="status">' + esc(c.first && !c.textMax && !c.anim && !c.taps ? '答對了！你自己就想出來了，真棒！' : '答對了！有想出來就是進步。') + '</p>';
        return '<p class="ad-good" role="status">這一題有點難，沒關係！我們先放著，之後再來試試看。</p>';
    }
    function setMsg(t) { const el = $('ad-hint'); if (el) el.innerHTML = esc(t).replace(/\n/g, '<br>'); }
    function codeFor(q, v, op) { try { return MathEngineV2.diagnoseError(q, q.isWord ? op : null, String(v)).errorCode || 'ERR_UNKNOWN'; } catch (e) { return 'ERR_UNKNOWN'; } }
    function check() {
        if (!M || M.view !== 'run' || !M.run) return; const c = M.run.cur; if (c.over) return; const inp = $('ad-in'); if (!inp) return; const q = c.e.q;
        const raw = (inp.value || '').trim();
        if (q.isWord && !c.op) { setMsg('請先選一個方法，再輸入答案喔！'); return; }
        if (!/^\d+$/.test(raw)) { setMsg('請輸入答案的數字喔！'); return; }
        const v = parseInt(raw, 10); c.tries++; c.ans = v;
        const diag = MathEngineV2.diagnoseError(q, q.isWord ? c.op : null, String(v));
        if (diag.isCorrect) { c.ok = true; c.first = c.tries === 1; return finish(c); }
        if (!c.firstErr && diag.errorCode && diag.errorCode !== 'ERR_INPUT_EMPTY') c.firstErr = diag.errorCode;
        if (c.tries >= MAX_TRIES) { c.ok = false; return finish(c); }
        const lvl = Math.min(c.tries, 3); c.textMax = Math.max(c.textMax, lvl);
        let msg = ''; try { msg = HintEngine.build(q, diag.errorCode || 'ERR_UNKNOWN', lvl, 'PRACTICE'); } catch (e) { msg = '再檢查一次喔，想想題目在問什麼。'; }
        c.msg = String(msg || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').trim();
        try { const sk = AdaptiveModel.skillOfQuestion(q); c.adv = sk ? AdaptiveModel.scaffoldAdvice(AdaptiveStore.model(), sk, diag.errorCode, Date.now()) : null; if (c.adv && c.adv.mode !== 'animation' && c.adv.mode !== 'interactive') c.adv = null; } catch (e) { c.adv = null; }
        renderRun(true); const n = $('ad-in'); if (n) { n.select && n.select(); }
    }
    function finish(c) {
        c.over = true; const R = M.run, e = c.e, q = e.q;
        const layer = Math.max(c.textMax, c.anim > 0 ? 4 : 0, (c.taps > 0 || c.interact === 'done') ? 5 : 0);
        const result = { answer: c.ans, correct: c.ok, firstTry: c.ok && c.first, attempts: c.tries, ms: Date.now() - c.t0, helped: layer > 0, hintLayer: layer, animPlays: c.anim + c.replays, interact: c.interact };
        const logId = (typeof genLogId === 'function') ? genLogId() : 'LOG_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
        try { AdaptiveStore.onPractice({ kind: 'transfer', log_id: logId }, q, result, { extra: { route: 1, err: c.firstErr } }); } catch (er) { console.error(er); }
        try { if (typeof S12 !== 'undefined') S12.logPractice({ kind: 'transfer', q: q, from: null, result: result, inst: c.inst, review_session: R.session, extra: { log_id: logId, route: 1, err: c.firstErr } }); } catch (er) { /* 紀錄失敗不影響畫面；模型已在記憶體更新 */ }
        R.results.push({ skill: e.step.skill, island: q.island, kid: AdaptiveModel.SKILLS[e.step.skill].kid, ok: c.ok, indep: c.ok && c.first && layer === 0, help: layer });
        renderRun(true); const nb = body().querySelector('[data-ad="next"]'); if (nb) nb.focus({ preventScroll: true });
    }
    function advance() { const R = M.run; if (!R) return; if (R.idx + 1 < R.list.length) { R.idx++; newCur(); renderRun(false); } else summaryView(); }
    function leaveRun() {
        if (!M || !M.run) { close(); return; } const c = M.run.cur;
        if (c && c.tries === 0 && !c.anim) { M.run = null; showRoute(); return; }
        if ($('ad-leave')) return;
        const d = document.createElement('div'); d.id = 'ad-leave'; d.className = 'ad-leave'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', '要先離開嗎');
        d.innerHTML = '<p>要先離開嗎？已經完成的題目都會留著，沒做完的下次再來也可以。</p><div class="ad-row"><button type="button" class="ds-btn ds-btn--ghost" data-ad="stay">繼續做</button><button type="button" class="ds-btn ds-btn--mint" data-ad="close">先離開</button></div>';
        body().appendChild(d); const f = d.querySelector('button'); if (f) f.focus();
    }
    function summaryView() {
        const R = M.run; M.view = 'summary'; const done = R.results; const indep = done.filter(function (x) { return x.indep; }).length, helped = done.filter(function (x) { return x.ok && !x.indep; }).length, more = done.filter(function (x) { return !x.ok; }).length;
        setTitle('今天的收穫');
        let h = '<div class="ad-sum"><p class="ad-good">今天的航線完成了 ' + done.length + ' 題，謝謝你的努力！</p><ul class="ad-list"><li><b>' + indep + '</b> 題自己就想出來了</li>';
        if (helped) h += '<li><b>' + helped + '</b> 題看了提示之後答對</li>'; if (more) h += '<li><b>' + more + '</b> 題還需要再練習，明天的航線會再安排</li>';
        h += '</ul>';
        const best = done.filter(function (x) { return x.indep; })[0]; if (best) h += '<p class="ad-note">「' + esc(best.kid) + '」你做得很棒！</p>';
        h += '<div class="ad-row"><button type="button" class="ds-btn ds-btn--ghost" data-ad="close">回到海圖</button><button type="button" class="ds-btn ds-btn--mint" data-ad="map">' + ic('chart', 26) + '<span>看我的能力航海圖</span></button></div></div>';
        body().innerHTML = h; focusHead(); try { AdaptiveStore.flush(true); } catch (e) { }
    }

    /* ---------- 動畫（沿用同一個播放器；看動畫不算答錯，也不給獎勵） ---------- */
    function openAnim() {
        if (!M || !M.run || animBusy) return; const c = M.run.cur; if (c.over) return; animBusy = true; const g = gen;
        S12.load('scaffold').then(function (ok) {
            animBusy = false; if (g !== gen || !M || !M.run) return;
            if (!ok || typeof ScaffoldPlayer === 'undefined') { setMsg('動畫暫時打不開，先看看上面的提示，一樣可以作答喔！'); return; }
            const plan = ScaffoldPlan.build(c.e.q); if (!plan) { setMsg('這一題先用上面的提示想一想，一樣可以作答喔！'); return; }
            c.anim++;
            const opened = ScaffoldPlayer.open({ q: c.e.q, plan: plan, onClose: function (info) { const s = info.stats; c.replays += s.replays; c.taps += s.taps; if (s.interact === 'done') c.interact = 'done'; else if (s.interact && c.interact !== 'done') c.interact = s.interact; try { const i = $('ad-in'); if (i && !i.disabled) i.focus({ preventScroll: true }); } catch (e) { } } });
            if (!opened) c.anim = Math.max(0, c.anim - 1);
        }, function () { animBusy = false; });
    }

    /* ---------- 個人能力航海圖 ---------- */
    const ISL_ORDER = ['加法島', '減法島', '乘法島', '除法島', '應用題島', '四則運算島'];
    const ISL_COLOR = { '加法島': 'var(--island-add)', '減法島': 'var(--island-sub)', '乘法島': 'var(--island-mul)', '除法島': 'var(--island-div)', '應用題島': 'var(--island-wp)', '四則運算島': 'var(--island-mix)' };
    function openMap(trigger) { if (!openShell('map', trigger)) return; showMap(); }
    function switchToMap() { if (!M) return; M.view = 'map'; M.run = null; showMap(); }
    function radarSVG(isl) {
        const C = 160, R = 108, pt = function (i, r) { const a = (-90 + i * 60) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
        const poly = function (r) { return ISL_ORDER.map(function (_, i) { return pt(i, r).map(function (v) { return v.toFixed(1); }).join(','); }).join(' '); };
        let s = '<svg class="ad-radar" viewBox="0 0 320 320" role="img" aria-labelledby="ad-rt ad-rd" focusable="false"><title id="ad-rt">六島能力雷達圖</title><desc id="ad-rd">' + esc(isl.map(function (x) { return x.island + '：' + (x.score === null ? '還在探索' : x.statusZh); }).join('；')) + '</desc>';
        [0.25, 0.5, 0.75, 1].forEach(function (f) { s += '<polygon class="ad-grid" points="' + poly(R * f) + '"/>'; });
        ISL_ORDER.forEach(function (_, i) { const p = pt(i, R); s += '<line class="ad-axis" x1="' + C + '" y1="' + C + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '"/>'; });
        const verts = isl.map(function (x, i) { return pt(i, x.score === null ? R * 0.10 : R * (0.14 + 0.86 * x.score / 100)); });
        s += '<polygon class="ad-area" points="' + verts.map(function (v) { return v[0].toFixed(1) + ',' + v[1].toFixed(1); }).join(' ') + '"/>';
        isl.forEach(function (x, i) {
            const v = verts[i]; if (x.score === null) s += '<circle class="ad-dot ad-dot--empty" cx="' + v[0].toFixed(1) + '" cy="' + v[1].toFixed(1) + '" r="6"/>';
            else s += '<circle class="ad-dot" cx="' + v[0].toFixed(1) + '" cy="' + v[1].toFixed(1) + '" r="7" fill="' + ISL_COLOR[x.island] + '"/>';
            const l = pt(i, R + 26); s += '<text class="ad-lab" x="' + l[0].toFixed(1) + '" y="' + (l[1] + 5).toFixed(1) + '" text-anchor="middle">' + esc(x.island.replace('島', '')) + '</text>';
        });
        return s + '</svg>';
    }
    function changeText(sum) {
        const ch = AdaptiveModel.changes(AdaptiveStore.model(), Date.now()); const up = ch.filter(function (x) { return x.dir === 'up'; });
        if (up.length) return '最近進步了：' + up.slice(0, 2).map(function (x) { return '「' + x.kid + '」'; }).join('、') + '，繼續加油！';
        const stable = sum.islands.filter(function (i) { return i.status === 'stable' || i.status === 'independent'; });
        if (stable.length) return '最近很穩定，繼續保持！';
        return sum.total >= 6 ? '最近的表現持續累積中。' : '多玩幾次，這裡就會出現你的學習變化。';
    }
    function showMap() {
        setTitle('能力航海圖'); M.view = 'map'; const sum = AdaptiveStore.summary(); const plan = AdaptiveStore.route(dueCount());
        let h = '<div class="ad-map">';
        if (sum.total === 0) h += '<p class="ad-note" role="note">還沒有足夠的航行紀錄，所以每座島都還在探索。玩幾次之後，這張海圖就會慢慢亮起來！空心圓代表「還在探索」，不是 0 分。</p>';
        else h += '<p class="ad-note">這張海圖只屬於你，沒有排名。空心圓代表「還在探索」，不是 0 分。</p>';
        h += '<div class="ad-chartwrap">' + radarSVG(sum.islands) + '</div>';
        h += '<ul class="ad-islist">' + sum.islands.map(function (i) { return '<li class="ad-isitem"><span class="ad-isl ad-isl--' + ISL_CLS[i.island] + '">' + esc(i.island) + '</span><span class="ad-st ad-st--' + i.status + '">' + esc(i.score === null && i.tried ? '正在學習（資料還不夠）' : i.statusZh) + '</span></li>'; }).join('') + '</ul>';
        const strong = [], weak = [];
        sum.islands.forEach(function (i) { i.skills.forEach(function (v) { if (v.enough && (v.status === 'independent' || v.status === 'stable')) strong.push(v); else if (v.n > 0 && (v.status === 'review' || (v.enough && v.status === 'learning'))) weak.push(v); }); });
        h += '<div class="ad-cols"><section class="ad-card"><h3>已熟悉的概念</h3>' + (strong.length ? '<ul class="ad-list">' + strong.map(function (v) { return '<li>' + esc(v.kid) + ' <span class="ad-st ad-st--' + v.status + '">' + esc(v.statusZh) + '</span></li>'; }).join('') + '</ul>' : '<p class="ad-note">還在累積中，繼續練習就會出現。</p>') + '</section>';
        h += '<section class="ad-card"><h3>建議加強的概念</h3>' + (weak.length ? '<ul class="ad-list">' + weak.slice(0, 4).map(function (v) { return '<li>' + esc(v.kid) + ' <span class="ad-st ad-st--' + v.status + '">' + esc(v.statusZh) + '</span></li>'; }).join('') + '</ul>' : '<p class="ad-note">目前沒有特別需要加強的地方。</p>') + '</section></div>';
        h += '<section class="ad-card"><h3>近期學習變化</h3><p>' + esc(changeText(sum)) + '</p></section>';
        const tips = sum.misconceptions.filter(function (x) { return x.level !== 'clue'; }).slice(0, 2);
        if (tips.length) h += '<section class="ad-card"><h3>小秘訣</h3><ul class="ad-list">' + tips.map(function (x) { return '<li>' + esc(x.kid) + '</li>'; }).join('') + '</ul></section>';
        const first = plan.steps.filter(function (s) { return s.type === 'focus' || s.type === 'prereq' || s.type === 'challenge' || s.type === 'explore'; })[0];
        h += '<section class="ad-card ad-card--next"><h3>建議的下一步</h3><p>' + esc(first ? first.reason : '今天先到喜歡的島嶼玩玩看吧！') + '</p><div class="ad-row"><button type="button" class="ds-btn ds-btn--mint" data-ad="route">' + ic('compass', 26) + '<span>去今日冒險航線</span></button></div></section>';
        h += '<details class="ad-detail"><summary>看每個細項能力</summary>' + sum.islands.map(function (i) {
            return '<h4>' + esc(i.island) + '</h4><ul class="ad-skills">' + i.skills.map(function (v) { return '<li><button type="button" class="ad-skbtn" data-ad="skill" data-k="' + v.id + '" aria-expanded="false"><span>' + esc(v.name) + '</span><span class="ad-st ad-st--' + v.status + '">' + esc(v.statusZh) + '</span></button><div class="ad-skmore" id="ad-sk-' + v.id + '" hidden>' + (v.n === 0 ? '還沒有練習紀錄。' : '最近練習 ' + v.n + ' 題' + (v.score === null ? '，資料還不夠，先不評分。' : '，能力指數 ' + v.score + '。')) + '</div></li>'; }).join('') + '</ul>';
        }).join('') + '</details>';
        h += '</div>'; body().innerHTML = h; focusHead();
    }

    return { openRoute: openRoute, openMap: openMap, close: close, reset: reset, isOpen: function () { return !!M; }, state: function () { return M; }, radarSVG: radarSVG };
})();
