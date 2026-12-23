/* =====================================================================
   階段 12：多層次學習鷹架（輕量核心，隨主程式載入；動畫、互動、遷移題、錯題補給站等大模組「用到才載入」）
   - 追蹤「這一題」的協助狀態（只在前端記憶體；作答時隨 submit_answer 一次送出，不會每點一下就寫資料）
   - 文字提示用完（第 3 級提示出現）之後，才顯示「看動畫想一想」；從來不會自動播放
   - 協助等級：A 獨立答對／B 文字提示後答對／C 動畫後答對／D 互動後答對／E 有協助但仍答錯（另有 N＝沒有協助的答錯）
   - 只記錄與建議，不改變既有的星星、提示比例、自適應；新模組出錯一律退回既有的文字提示與作答流程
   - 老師的正式小考（student-quiz.js）不經過這裡：沒有動畫、沒有提示、也不會自動收進錯題補給站
   ===================================================================== */
const S12 = (function () {
    'use strict';
    const VERSION = '2026.12.22-stage12.3';
    const LAZY = {
        scaffold: ['js/scaffold-plan.js', 'js/scaffold-art.js', 'js/scaffold-interact.js', 'js/scaffold-player.js'],
        transfer: ['js/scaffold-plan.js', 'js/scaffold-transfer.js'],
        mistakes: ['js/scaffold-plan.js', 'js/scaffold-transfer.js', 'js/scaffold-art.js', 'js/scaffold-interact.js', 'js/scaffold-player.js', 'js/mistakes-ui.js'],
        teacher: ['js/teacher-scaffold.js']
    };
    // 階段 12.1：選用素材（具體物件）。載入失敗不影響動畫，畫面會自動退回原本的圓點圖與模型
    const OPTIONAL = { scaffold: ['js/scaffold-objects.js'], mistakes: ['js/scaffold-objects.js'] };
    const $ = id => document.getElementById(id);
    // 補充圖示（不改既有圖示；只在尚未存在時加入）
    (function addIcons() {
        try {
            const I = UIKit.ICONS; const add = (k, v) => { if (!I[k]) I[k] = v; };
            add('play', '<circle class="c-sea" cx="24" cy="24" r="19"/><path class="c-surface" d="m19 14 16 10-16 10z"/>');
            add('pause', '<circle class="c-sea" cx="24" cy="24" r="19"/><rect class="c-surface" x="15" y="14" width="6" height="20" rx="2"/><rect class="c-surface" x="27" y="14" width="6" height="20" rx="2"/>');
            add('motion', '<rect class="c-surface" x="4" y="9" width="40" height="28" rx="7"/><circle class="c-sun" cx="15" cy="23" r="4.5"/><circle class="c-coral" cx="26" cy="23" r="4.5"/><path class="ns" d="M32 23h8m-3-3 3 3-3 3"/><path class="ns" d="M12 42h24"/>');
            add('hand', '<path class="c-surface" d="M18 24V10a3 3 0 0 1 6 0v12l12 3a4 4 0 0 1 3 5l-2 9a6 6 0 0 1-6 5H22a6 6 0 0 1-5-3l-8-11a3 3 0 0 1 5-3z"/><path class="ns" d="M24 22v-4"/>');
            add('crate', '<path class="c-wood" d="M5 15 24 7l19 8v22l-19 8-19-8z"/><path class="ns" d="M5 15l19 8 19-8M24 23v22"/><path class="c-sun" d="m24 2 2.2 4.6 5 .7-3.6 3.5.9 5L24 13.4 19.5 15.8l.9-5L16.8 7.3l5-.7z"/>');
            add('calendar', '<rect class="c-surface" x="6" y="9" width="36" height="32" rx="6"/><path class="c-coral" d="M6 15a6 6 0 0 1 6-6h24a6 6 0 0 1 6 6v3H6z"/><path class="ns" d="M15 5v8M33 5v8"/><circle class="c-sea" cx="17" cy="28" r="2.6"/><circle class="c-sea" cx="25" cy="28" r="2.6"/><circle class="c-sun" cx="33" cy="28" r="2.6"/><circle class="c-sea" cx="17" cy="35" r="2.6"/>');
            add('spark', '<path class="c-sun" d="m24 3 5.2 12.3L42 17l-9.6 8.4L35.4 39 24 32l-11.4 7 3-13.6L6 17l12.8-1.7z"/>');
            add('swap', '<path class="ns" stroke-width="4.5" d="M8 17h28m-6-6 6 6-6 6M40 31H12m6-6-6 6 6 6"/>');
        } catch (e) { /* 測試環境沒有 UIKit */ }
    })();
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ic = (n, s) => { try { return UIKit.icon(n, { size: s || 24 }); } catch (e) { return ''; } };
    let seq = 0;
    const st = { q: null, inst: '', textMax: 0, anim: 0, animDone: false, interact: '', taps: 0, entryShown: false, transferUsed: false, transferDone: false, plays: 0, replays: 0, divSwitch: 0, firstWrongDone: false };
    const status = { loaded: false, loading: false, scaffold: true, mistakes: false, due: 0, counts: null, error: false, at: 0 };
    let loaded = {};
    let uidSeq = 0;

    /* ---------- 載入（用到才載入；失敗會回傳 false，呼叫端要退回既有流程） ---------- */
    function loadScripts(list) {
        return list.reduce(function (p, src) {
            return p.then(function () {
                const key = src.split('/').pop();
                if (loaded[key] === true) return true;
                if (loaded[key]) return loaded[key];
                loaded[key] = new Promise(function (res, rej) {
                    const el = document.createElement('script'); el.src = src + '?v=' + VERSION; el.async = false;
                    el.onload = function () { loaded[key] = true; res(true); }; el.onerror = function () { delete loaded[key]; try { el.remove(); } catch (e) { } rej(new Error('load-failed:' + src)); };
                    document.head.appendChild(el);
                }); return loaded[key];
            });
        }, Promise.resolve(true));
    }
    function load(group) {
        return loadScripts(LAZY[group] || []).then(function () {
            return loadScripts(OPTIONAL[group] || []).then(function () { return true; }, function () { return true; });
        }, function () { return false; });
    }
    function markLoaded(files) { (files || []).forEach(function (f) { loaded[f.split('/').pop()] = true; }); }   // 測試用：已經用 <script> 載入的檔案

    /* ---------- 這一題的狀態 ---------- */
    function sync(q) {
        if (q && q !== st.q) { st.q = q; st.inst = 'QI_' + Date.now().toString(36) + '_' + (++seq) + '_' + Math.floor(Math.random() * 1e6).toString(36); st.textMax = 0; st.anim = 0; st.animDone = false; st.interact = ''; st.taps = 0; st.entryShown = false; st.transferUsed = false; st.transferDone = false; st.plays = 0; st.replays = 0; st.divSwitch = 0; st.firstWrongDone = false; removeEntry(); }
        return st.inst;
    }
    function resetAll() { st.q = null; st.inst = ''; removeEntry(); try { if (typeof ScaffoldPlayer !== 'undefined') ScaffoldPlayer.forceClose('force'); } catch (e) { } try { if (typeof ScaffoldTransfer !== 'undefined') ScaffoldTransfer.forceClose(); } catch (e) { } status.loaded = false; status.loading = false; status.mistakes = false; status.scaffold = true; status.due = 0; status.counts = null; status.error = false; hintAsked = false; try { if (typeof MistakesUI !== 'undefined') MistakesUI.reset(); } catch (e) { } try { if (typeof AdaptiveUI !== 'undefined') AdaptiveUI.reset(); } catch (e) { } syncEntries(); }

    function tierBefore() {   // 這一次送出「之前」，這一題用過什麼協助
        if (st.taps > 0 || st.interact === 'done') return 'D';
        if (st.anim > 0) return 'C';
        if (st.textMax > 0) return 'B';
        return 'A';
    }
    function helpUsed() { return st.textMax > 0 || st.anim > 0 || st.taps > 0 || st.interact === 'done'; }

    /* 作答時一次送出的欄位（欄位名稱對應後端 Learning_Logs 最右側的新欄位；舊版後端會直接忽略） */
    function payloadFields(res) {
        const q = GameFlowController.state.currentQ; sync(q);
        const t = tierBefore();
        const tier = res && res.isCorrect ? t : (helpUsed() ? 'E' : 'N');
        const layer = Math.max(st.textMax, st.anim > 0 ? 4 : 0, (st.taps > 0 || st.interact === 'done') ? 5 : 0);
        const empty = res && res.errCode === 'ERR_INPUT_EMPTY';
        return {
            q_instance: st.inst, scaffold_v: 1, hint_layer_max: layer, anim_plays: st.plays + st.replays, anim_done: st.animDone ? 1 : 0, interact_state: st.interact || '',
            help_tier: tier, formal: empty ? 0 : 1, concept: conceptOf(q), q_snapshot: (res && !res.isCorrect && !empty) ? snapshotOf(q) : undefined
        };
    }
    /* 錯題快照：只放「重現這一題」需要的欄位；太大或不合格就不送（後端也會再檢查，不合格就不收，不編造） */
    function snapshotOf(q) {
        try {
            if (!q || !q.template_id || !q.params || !Number.isInteger(q.correctAnswer)) return undefined;
            const o = { template_id: q.template_id, params: q.params, expression: q.expression, level: q.level, island: q.island, isWord: !!q.isWord, correctAnswer: q.correctAnswer, operation: q.operation, fingerprint: q.fingerprint };
            if (q.storyText) o.storyText = q.storyText; if (q.unit) o.unit = q.unit; if (q.isTwoStep) { o.isTwoStep = true; o.stepCount = q.stepCount; o.steps = q.steps; o.combined = q.combined; if (q.unitOptions) o.unitOptions = q.unitOptions; }
            const s = JSON.stringify(o); return s.length <= 3900 ? s : undefined;
        } catch (e) { return undefined; }
    }
    function conceptOf(q) { try { return typeof ScaffoldPlan !== 'undefined' ? ScaffoldPlan.concept(q) : (q && q.template_id) || ''; } catch (e) { return ''; } }

    /* ---------- 答題後：決定要不要顯示入口 ---------- */
    function feedbackEl() { const s = GameFlowController.state; return $(s.island === '應用題島' ? 'wp-feedback' : 'ui-feedback'); }
    function removeEntry() { try { const e = $('s12-entry'); if (e && e.remove) e.remove(); } catch (e) { } }
    function crewHTML() { try { const av = currentUser && currentUser.progress ? currentUser.progress.avatar : null; return (typeof RewardLook !== 'undefined' ? RewardLook.ownBust(av, 52) : AvatarKit.bustHTML(av, 52)); } catch (e) { return ''; } }
    function ensureEntry() {
        const fb = feedbackEl(); if (!fb || !fb.insertAdjacentElement) return null;
        let e = $('s12-entry'); if (e && e.previousElementSibling === fb) return e; if (e) e.remove();
        e = document.createElement('div'); e.id = 's12-entry'; e.className = 's12-entry'; fb.insertAdjacentElement('afterend', e); return e;
    }
    function showAnimEntry(say) {
        if (!status.scaffold) return;
        const e = ensureEntry(); if (!e) return; st.entryShown = true;
        e.innerHTML = '<span class="s12-entry__crew" aria-hidden="true">' + crewHTML() + '</span><p class="s12-entry__say">' + (say ? String(say).replace(/[<>&]/g, '') : '還是不太懂嗎？我們一起來看看吧！') + '</p><button type="button" class="ds-btn ds-btn--gold s12-btn" id="s12-btn-anim">' + ic('motion', 28) + '<span>看動畫想一想</span></button>';
        const b = $('s12-btn-anim'); if (b) b.onclick = function () { openAnimation(b); };
    }
    function showTransferEntry() {
        if (!status.scaffold || st.transferUsed) return;
        const e = ensureEntry(); if (!e) return;
        e.innerHTML = '<span class="s12-entry__crew" aria-hidden="true">' + crewHTML() + '</span><p class="s12-entry__say">想再練習一題類似的嗎？不用也沒關係。</p><button type="button" class="ds-btn ds-btn--sea s12-btn" id="s12-btn-transfer">' + ic('spark', 28) + '<span>再挑戰一題</span></button>';
        const b = $('s12-btn-transfer'); if (b) b.onclick = function () { openTransfer(b); };
    }
    /* 由三種作答介面（基礎題、單步驟應用題、兩步驟應用題）在顯示回饋後呼叫；任何錯誤都不影響作答 */
    function afterAnswer(res) {
        try {
            if (!res) return; const q = GameFlowController.state.currentQ; sync(q);
            if (res.phaseDone) return;
            if (res.isCorrect) {
                const wasHelped = st.anim > 0 || st.taps > 0;
                removeEntry();
                if (wasHelped && res.nextAct !== 'FINISH' && !st.transferUsed) showTransferEntry();
                return;
            }
            if (res.errCode !== 'ERR_INPUT_EMPTY') st.firstWrongDone = true;
            if (res.hintLvl > st.textMax) st.textMax = Math.min(3, res.hintLvl);
            /* 階段 13：依學習狀況調整推薦——重複同一種錯、或看過動畫仍吃力時，第 2 次答錯就推薦動畫／互動；已經熟悉的概念維持原本（第 3 次才出現）。學生隨時可以自己要求協助。 */
            let adv = null; try { if (res.hintLvl >= 2 && typeof AdaptiveStore !== 'undefined') adv = AdaptiveStore.advice(q, res.errCode); } catch (e) { adv = null; }
            if (adv && (adv.mode === 'animation' || adv.mode === 'interactive')) showAnimEntry(adv.say);
            else if (res.hintLvl >= 3) showAnimEntry();
        } catch (e) { try { console.error(e); } catch (e2) { } }
    }

    /* ---------- 開啟動畫 ---------- */
    let opening = false;
    function openAnimation(trigger) {
        if (opening) return; opening = true;
        const q = GameFlowController.state.currentQ; sync(q);
        const done = function () { opening = false; };
        load('scaffold').then(function (ok) {
            if (!ok || typeof ScaffoldPlayer === 'undefined') { done(); fail('動畫暫時打不開，先看看上面的提示，一樣可以作答喔！'); return; }
            const plan = ScaffoldPlan.build(q);
            if (!plan) { done(); fail('這一題先用上面的提示想一想，一樣可以作答喔！'); return; }
            st.anim++; if (st.anim === 1) st.plays++;
            const opened = ScaffoldPlayer.open({
                q: q, plan: plan, onClose: function (info) {
                    const s = info.stats; st.replays += s.replays; if (s.finishedWatch) st.animDone = true; st.taps += s.taps; if (s.interact === 'done') st.interact = 'done'; else if (s.interact && st.interact !== 'done') st.interact = s.interact;
                    st.divSwitch += s.divSwitch;
                    try { const inp = (GameFlowController.state.island === '應用題島') ? ($('wp-answer-input')) : $('ui-input'); if (inp && inp.focus && !inp.disabled) inp.focus({ preventScroll: true }); } catch (e) { }
                }
            });
            if (!opened) st.anim = Math.max(0, st.anim - 1);
            done();
        }, function () { done(); fail('動畫暫時打不開，先看看上面的提示，一樣可以作答喔！'); });
    }
    function fail(msg) { try { const s = GameFlowController.state; FB.set(s.island === '應用題島' ? 'wp-feedback' : 'ui-feedback', msg, 'info'); } catch (e) { } }

    /* ---------- 再挑戰一題（每題最多一次；沒有獎勵、不影響進度） ---------- */
    function openTransfer(trigger) {
        if (st.transferUsed) return; st.transferUsed = true;
        const q = GameFlowController.state.currentQ; sync(q); const inst = st.inst;
        load('transfer').then(function (ok) {
            if (!ok || typeof ScaffoldTransfer === 'undefined') { removeEntry(); return; }
            const t = ScaffoldTransfer.generate(q);
            if (!t) { removeEntry(); return; }             // 找不到合適的題目就略過，不要硬出題
            ScaffoldTransfer.open({ q: t, from: q, kind: 'transfer', onDone: function (r) { st.transferDone = true; logPractice({ kind: 'transfer', q: t, from: q, result: r, inst: inst }); removeEntry(); } });
        });
    }
    function logPractice(o) {
        try {
            if (!currentUser || !currentUser.user_id || String(currentUser.user_id).indexOf('USR_') !== 0) return null;   // 示範／離線帳號不寫入
            const r = o.result || {}; const q = o.q;
            const p = Object.assign({
                action: 'practice_log', username: currentUser.username, user_id: currentUser.user_id, log_id: genLogId(),
                kind: o.kind, island: q.island, template_id: q.template_id, question_fingerprint: q.fingerprint, concept: conceptOf(q), difficulty: q.level,
                question_text: q.expression, correct_answer: q.correctAnswer, student_answer: r.answer == null ? '' : r.answer,
                is_correct: !!r.correct, first_try_correct: !!r.firstTry, attempts: r.attempts || 0, response_time_ms: r.ms || 0,
                help_tier: r.correct ? (r.firstTry && !r.helped ? 'F' : 'E') : 'E', hint_layer_max: r.hintLayer || 0, anim_plays: r.animPlays || 0, interact_state: r.interact || '',
                origin_fingerprint: o.from ? o.from.fingerprint : '', q_instance: o.inst || '', mistake_key: o.mistake_key || '', review_session: o.review_session || ''
            }, o.extra || {});
            try { if (typeof AdaptiveStore !== 'undefined') AdaptiveStore.onPractice(p, q, r, o); } catch (e) { /* 自適應紀錄失敗不影響練習 */ }
            if (typeof AnswerQueue !== 'undefined' && AnswerQueue.enabled()) return AnswerQueue.send(p);      /* 12.3：複習紀錄也走暫存佇列（網路不穩時不會掉） */
            return apiCall(p);
        } catch (e) { return null; }
    }

    /* ---------- 狀態（旗標與錯題數）：登入後呼叫一次，失敗就當作只有前端動畫可用 ---------- */
    async function loadStatus(force) {
        if (!currentUser || String(currentUser.user_id || '').indexOf('USR_') !== 0) return status;
        if (status.loading) return status; if (status.loaded && !force && Date.now() - status.at < 5 * 60 * 1000) return status;
        status.loading = true; const uid = currentUser.user_id;
        try {
            const r = await apiCall({ action: 'scaffold_status', username: currentUser.username, user_id: uid });
            if (!currentUser || currentUser.user_id !== uid) return status;          // 期間換帳號：丟棄
            if (r && r.status === 'success') { status.scaffold = r.scaffold !== false; status.mistakes = !!r.mistakes; status.due = r.due || 0; status.counts = r.counts || null; status.backfillDone = !!r.backfill_done; status.error = false; try { if (typeof AnswerQueue !== 'undefined') AnswerQueue.configure({ enabled: r.queue !== false }); } catch (e) { /* 暫存佇列設定失敗：維持預設 */ }; }
            else { status.error = true; status.mistakes = false; }
            status.loaded = true; status.at = Date.now();
        } catch (e) { status.error = true; status.mistakes = false; }
        status.loading = false;
        syncEntries();
        try { if (typeof Tutorial !== 'undefined' && Tutorial.maybeHint && !hintAsked) { hintAsked = true; setTimeout(function () { try { Tutorial.maybeHint(); } catch (e) { } }, 2500); } } catch (e) { }   /* 舊帳號：新功能提示（合併成一次；這台裝置只提示一次） */
        return status;
    }
    let hintAsked = false;
    /* 錯題補給站入口：地圖上的按鈕與冒險日誌裡的按鈕；功能沒開或載入失敗就藏起來（不影響其他功能） */
    function syncEntries() {
        try {
            const on = !!(status.mistakes && status.loaded && currentUser && String(currentUser.user_id || '').indexOf('USR_') === 0);
            ['btn-mistakes', 'hj-mistakes'].forEach(function (id) { const b = $(id); if (b) b.hidden = !on; });
            const bd = $('btn-mistakes-badge'); if (bd) { const n = on ? (status.due || 0) : 0; bd.hidden = n <= 0; bd.textContent = n > 99 ? '99+' : String(n); bd.setAttribute('aria-label', '今天可以複習 ' + n + ' 題'); }
            if (typeof MapMenu !== 'undefined' && MapMenu.refresh) MapMenu.refresh();
        } catch (e) { }
    }
    let openingMb = false;
    function openMistakes(trigger) {
        if (openingMb) return; openingMb = true;
        load('mistakes').then(function (ok) {
            openingMb = false;
            if (!ok || typeof MistakesUI === 'undefined') { try { alert('錯題補給站暫時打不開，等一下再試試看。'); } catch (e) { } return; }
            MistakesUI.open(trigger);
        }, function () { openingMb = false; });
    }
    return { VERSION: VERSION, st: st, status: status, sync: sync, resetAll: resetAll, payloadFields: payloadFields, afterAnswer: afterAnswer, openAnimation: openAnimation, openTransfer: openTransfer, logPractice: logPractice, loadStatus: loadStatus, syncEntries: syncEntries, openMistakes: openMistakes, snapshotOf: snapshotOf, load: load, markLoaded: markLoaded, conceptOf: conceptOf, removeEntry: removeEntry, tierBefore: tierBefore };
})();
