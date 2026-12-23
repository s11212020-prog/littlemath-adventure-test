/* =====================================================================
   階段 12：動態解題動畫播放器（依步驟清單 render，不是一支寫死的影片）
   - 由 ScaffoldPlan 的步驟逐步畫出：上一步／下一步／暫停／繼續／再看一次／換我試試看／回去作答／關閉
   - 一次只會有一個播放器；快速連點不會疊出多個；重播不會累積事件監聽；計時器永遠只有一個且關閉時一定清掉
   - 背景分頁時自動暫停（回來不會跳到錯誤的步驟）；「減少動態」時不自動播放，只顯示靜態步驟圖
   - 回去作答：只關閉播放器，不會填答案、不會送出、不會重設題目、不會動輸入框與提示狀態
   ===================================================================== */
const ScaffoldPlayer = (function () {
    'use strict';
    const STEP_MS = 3400;
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ic = (n, s) => { try { return UIKit.icon(n, { size: s || 24 }); } catch (e) { return ''; } };
    let S = null;        // 目前開啟中的工作階段（沒開時為 null）
    let ov = null;       // 蓋板元素（建立一次，重複使用）
    let boundVis = false;

    function reduced() { try { return IslandUI.reduced(); } catch (e) { try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e2) { return false; } } }
    function ensureOverlay() {
        if (ov && document.body.contains(ov)) return ov;
        ov = document.createElement('div'); ov.id = 's12-player'; ov.className = 'ds-overlay s12-ov'; ov.hidden = true; ov.setAttribute('data-modal', 'strict');
        ov.innerHTML = '<div class="s12-panel" role="dialog" aria-modal="true" aria-labelledby="s12-title" tabindex="-1">' +
            '<div class="s12-head"><h2 id="s12-title">看動畫想一想</h2><button type="button" class="ds-btn ds-btn--ghost s12-x-btn" data-s12="close" aria-label="關閉動畫">' + ic('close', 28) + '</button></div>' +
            '<div class="s12-body" id="s12-body"></div>' +
            '<div class="s12-foot" id="s12-foot"></div></div>';
        document.body.appendChild(ov);
        ov.addEventListener('click', onClick);          // 只綁一次（事件代理），重播不會累積監聽
        document.addEventListener('keydown', onDocKey, true);   // 文件層（擷取階段）：按鈕被換掉、焦點掉到 body 時 Esc／Tab 仍有效，且不會連動到下層視窗
        if (!boundVis) { boundVis = true; document.addEventListener('visibilitychange', function () { if (document.hidden && S && S.playing) pause(); }); }
        return ov;
    }
    function clearTimer() { if (S && S.timer) { clearTimeout(S.timer); S.timer = null; } }
    function qText(q) { return q.isWord ? q.expression : String(q.expression).split(' ').join(' '); }

    function open(opts) {
        if (S) return false;                              // 已經開著：忽略（防連點）
        const q = opts.q; let plan = opts.plan || ScaffoldPlan.build(q);
        if (!plan) return false;
        ensureOverlay();
        S = { q: q, plan: plan, divMode: plan.mode || 'share', step: 0, playing: false, timer: null, mode: 'watch', ctl: null, opts: opts, trigger: document.activeElement, stats: { opens: 1, replays: 0, maxStep: 0, finishedWatch: false, interact: '', taps: 0, divSwitch: 0, startedAt: Date.now(), closedAt: 0 } };
        ov.hidden = false; ov.removeAttribute('hidden'); ov.classList.add('is-open');
        document.documentElement.classList.add('s12-lock');
        renderWatch();
        if (opts.onEvent) try { opts.onEvent({ type: 'open' }); } catch (e) { }
        if (!reduced()) play(); 
        try { const p = ov.querySelector('.s12-panel'); const first = ov.querySelector('[data-s12="next"]') || p; setTimeout(function () { if (S) first.focus({ preventScroll: true }); }, 0); } catch (e) { }
        return true;
    }

    function close(reason) {
        if (!S) return;
        clearTimer(); try { if (typeof Narrator !== 'undefined' && Narrator.cancelAll) Narrator.cancelAll(); } catch (e) { }
        const st = S.stats; st.closedAt = Date.now(); const cb = S.opts && S.opts.onClose; const trig = S.trigger; const info = { stats: st, reason: reason || 'user', q: S.q };
        S = null; ov.classList.remove('is-open'); ov.hidden = true;   // 下面會重設內容，不留殘影
        ov.innerHTML = '<div class="s12-panel" role="dialog" aria-modal="true" aria-labelledby="s12-title" tabindex="-1"><div class="s12-head"><h2 id="s12-title">看動畫想一想</h2><button type="button" class="ds-btn ds-btn--ghost s12-x-btn" data-s12="close" aria-label="關閉動畫">' + ic('close', 28) + '</button></div><div class="s12-body" id="s12-body"></div><div class="s12-foot" id="s12-foot"></div></div>';
        document.documentElement.classList.remove('s12-lock');
        if (cb) try { cb(info); } catch (e) { console.error(e); }
        try { if (reason !== 'force' && trig && trig.focus && document.contains(trig)) trig.focus({ preventScroll: true }); } catch (e) { }
    }

    const ZHN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五'];   // 步驟用國字：不會和答案的數字剛好相同
    function zh(n) { return ZHN[n] !== undefined ? ZHN[n] : String(n); }
    function stepDots() { const n = S.plan.steps.length; let h = '<span class="s12-dots" aria-hidden="true">'; for (let i = 0; i < n; i++) h += '<i class="' + (i < S.step ? 'is-on' : '') + (i === S.step ? ' is-now' : '') + '"></i>'; return h + '</span>'; }
    function divSwitchHTML() {
        if (!S.plan.alt) return '';
        const m = S.plan.mode;
        return '<div class="s12-mode" role="group" aria-label="換一種想法"><button type="button" class="ds-btn ds-btn--sm ds-btn--sea" data-s12="mode" data-mode="share" aria-pressed="' + (m === 'share') + '">平均分一分</button><button type="button" class="ds-btn ds-btn--sm ds-btn--sea" data-s12="mode" data-mode="pack" aria-pressed="' + (m === 'pack') + '">每幾個分一組</button></div>';
    }
    // 重新畫面時保留鍵盤焦點：自動換步驟時，原本的按鈕會被換掉，焦點不能掉到頁面外
    function focusKey() {
        try {
            const a = document.activeElement; if (!a || !ov || !ov.contains(a) || a === ov) return null;
            const cell = a.closest('[data-s12],[data-act]'); if (!cell) return null;
            return { s: cell.getAttribute('data-s12'), a: cell.getAttribute('data-act'), i: cell.getAttribute('data-i') || cell.getAttribute('data-idx') || cell.getAttribute('data-arg') || '' };
        } catch (e) { return null; }
    }
    function restoreFocus(k) {
        try {
            if (!k || !ov) return; const cur = document.activeElement; if (cur && ov.contains(cur) && cur !== ov.querySelector('.s12-panel')) return;
            let el = null; const all = ov.querySelectorAll('[data-s12],[data-act]');
            for (let i = 0; i < all.length; i++) { const x = all[i]; if (x.getAttribute('data-s12') === k.s && x.getAttribute('data-act') === k.a && (x.getAttribute('data-i') || x.getAttribute('data-idx') || x.getAttribute('data-arg') || '') === k.i && !x.disabled) { el = x; break; } }
            if (!el) el = ov.querySelector('[data-s12="toggle"]:not([disabled])') || ov.querySelector('[data-s12="next"]:not([disabled])') || ov.querySelector('.s12-panel');
            if (el) el.focus({ preventScroll: true });
        } catch (e) { }
    }
    function renderWatch() {
        const fk = focusKey(); renderWatch0(); restoreFocus(fk);
    }
    function renderWatch0() {
        if (!S) return; S.mode = 'watch'; const plan = S.plan, n = plan.steps.length, st = plan.steps[S.step];
        const body = $('s12-body'), foot = $('s12-foot'); if (!body) return;
        S.stats.maxStep = Math.max(S.stats.maxStep, S.step); if (S.step >= n - 1) S.stats.finishedWatch = true;
        body.innerHTML = '<p class="s12-q"><b>題目：</b>' + esc(qText(S.q)) + '</p>' +
            '<div class="s12-stage">' + ScaffoldArt.svg(st.scene, { label: st.cap, skin: S.plan.skin }) + '</div>' +
            '<p class="s12-say" id="s12-say" aria-live="polite">' + esc(st.cap) + '</p>' +
            '<div class="s12-stepline"><span>第' + zh(S.step + 1) + '步，共' + zh(n) + '步</span>' + stepDots() + '</div>' +
            '<div class="s12-ctl">' +
            '<button type="button" class="ds-btn ds-btn--ghost ds-btn--sm" data-s12="prev"' + (S.step === 0 ? ' disabled' : '') + '>' + ic('back', 24) + '<span class="s12-lbl">上一步</span></button>' +
            '<button type="button" class="ds-btn ds-btn--sea ds-btn--sm" data-s12="toggle" aria-label="' + (S.playing ? '暫停' : '繼續播放') + '">' + ic(S.playing ? 'pause' : 'play', 24) + '<span class="s12-lbl">' + (S.playing ? '暫停' : '播放') + '</span></button>' +
            '<button type="button" class="ds-btn ds-btn--ghost ds-btn--sm" data-s12="next"' + (S.step >= n - 1 ? ' disabled' : '') + '><span class="s12-lbl">下一步</span>' + ic('next', 24) + '</button>' +
            '<button type="button" class="ds-btn ds-btn--ghost ds-btn--sm" data-s12="replay">' + ic('replay', 24) + '<span class="s12-lbl">再看一次</span></button>' +
            (typeof Narrator !== 'undefined' && Narrator.supported && Narrator.supported() ? '<button type="button" class="ds-btn ds-btn--ghost ds-btn--sm" data-s12="speak" aria-label="朗讀這一步">' + ic('sound', 24) + '</button>' : '') +
            '</div>' + divSwitchHTML() +
            (reduced() ? '<p class="s12-note">已依照你的設定，不自動播放。按「下一步」一步一步看。</p>' : '');
        foot.innerHTML = (plan.interact ? '<button type="button" class="ds-btn ds-btn--gold" data-s12="try">' + ic('hand', 26) + '<span>換我試試看</span></button>' : '') + '<button type="button" class="ds-btn ds-btn--mint" data-s12="back">' + ic('back', 26) + '<span>回去作答</span></button>';
        const t = $('s12-title'); if (t) t.textContent = '看動畫想一想';
    }
    function renderTry() {
        const fk = focusKey(); renderTry0(); restoreFocus(fk);
    }
    function renderTry0() {
        if (!S) return; clearTimer(); S.playing = false; S.mode = 'try';
        if (!S.ctl) S.ctl = ScaffoldInteract.create(S.plan, S.q);
        if (!S.ctl) { S.mode = 'watch'; renderWatch(); return; }
        const body = $('s12-body'), foot = $('s12-foot');
        const lastFb = S.fb || { msg: '', kind: '' };
        body.innerHTML = '<p class="s12-q"><b>題目：</b>' + esc(qText(S.q)) + '</p><div class="s12-act"><p class="s12-act__tip">' + esc(S.ctl.tip) + '</p><div id="s12-actarea">' + S.ctl.html() + '</div><p class="s12-act__fb ' + (lastFb.kind === 'good' ? 'is-good' : (lastFb.kind === 'hint' ? 'is-hint' : '')) + '" id="s12-fb" aria-live="polite">' + esc(lastFb.msg || '動動看，沒有對錯，不會扣分喔！') + '</p></div>' + divSwitchHTML();
        foot.innerHTML = '<button type="button" class="ds-btn ds-btn--ghost" data-s12="rewatch">' + ic('replay', 26) + '<span>再看一次動畫</span></button>' + (S.ctl.isDone() ? '' : '<button type="button" class="ds-btn ds-btn--ghost s12-skip" data-s12="skip">先跳過</button>') + '<button type="button" class="ds-btn ds-btn--mint" data-s12="back">' + ic('back', 26) + '<span>回去作答</span></button>';
        const t = $('s12-title'); if (t) t.textContent = '換我試試看';
        if (!S.stats.interact) S.stats.interact = 'started';
        if (S.ctl.isDone()) S.stats.interact = 'done';
    }

    function goto(i) { if (!S) return; clearTimer(); S.step = Math.max(0, Math.min(S.plan.steps.length - 1, i)); renderWatch(); if (S.playing) schedule(); }
    function schedule() { clearTimer(); if (!S || !S.playing) return; S.timer = setTimeout(function () { if (!S || !S.playing) return; if (S.step >= S.plan.steps.length - 1) { S.playing = false; renderWatch(); return; } S.step++; renderWatch(); schedule(); }, STEP_MS); }
    function play() { if (!S) return; if (S.step >= S.plan.steps.length - 1) S.step = 0; S.playing = true; renderWatch(); schedule(); }
    function pause() { if (!S) return; S.playing = false; clearTimer(); if (S.mode === 'watch') renderWatch(); }
    function replay() { if (!S) return; S.stats.replays++; S.step = 0; S.mode = 'watch'; clearTimer(); S.playing = !reduced(); renderWatch(); if (S.playing) schedule(); }
    function switchMode(m) {
        if (!S || !S.plan.alt || m === S.plan.mode) return;
        const p = ScaffoldPlan.build(S.q, { divMode: m }); if (!p) return; S.plan = p; S.ctl = null; S.fb = null; S.stats.divSwitch++; S.step = 0; clearTimer();
        S.playing = !reduced() && S.mode === 'watch'; if (S.mode === 'try') renderTry(); else { renderWatch(); if (S.playing) schedule(); }
    }

    function onClick(e) {
        const t = e.target && e.target.closest ? e.target.closest('[data-s12],[data-act]') : null; if (!t || !S) return;
        const fk0 = { s: t.getAttribute('data-s12'), a: t.getAttribute('data-act'), i: t.getAttribute('data-i') || t.getAttribute('data-idx') || t.getAttribute('data-arg') || '' };
        setTimeout(function () { try { if (S && ov && !ov.contains(document.activeElement)) { restoreFocus(fk0); if (!ov.contains(document.activeElement)) ov.querySelector('.s12-panel').focus({ preventScroll: true }); } } catch (e2) { } }, 0);   // 按鈕被換掉時把焦點留在視窗內（盡量回到同一個按鈕）
        if (t.hasAttribute('disabled')) return;
        const a = t.getAttribute('data-s12');
        if (a) {
            if (a === 'close' || a === 'back') return close(a === 'back' ? 'back' : 'close');
            if (a === 'next') { S.playing = false; return goto(S.step + 1); }
            if (a === 'prev') { S.playing = false; return goto(S.step - 1); }
            if (a === 'toggle') return S.playing ? pause() : play();
            if (a === 'replay') return replay();
            if (a === 'rewatch') { S.stats.replays++; S.step = 0; S.playing = !reduced(); renderWatch(); if (S.playing) schedule(); return; }
            if (a === 'try') { return renderTry(); }
            if (a === 'skip') { S.stats.interact = S.ctl && S.ctl.isDone() ? 'done' : 'skipped'; return close('back'); }
            if (a === 'mode') return switchMode(t.getAttribute('data-mode'));
            if (a === 'speak') { try { Narrator.speakNow(S.plan.steps[S.step].cap); } catch (e2) { } return; }
            return;
        }
        // 互動區的點擊
        if (S.mode === 'try' && S.ctl) {
            const act = t.getAttribute('data-act'), arg = t.getAttribute('data-arg');
            const r = S.ctl.act(act, arg) || { msg: '', kind: '' }; S.stats.taps++; S.fb = r;
            const area = $('s12-actarea'), fb = $('s12-fb');
            if (area) area.innerHTML = S.ctl.html();
            if (fb) { fb.textContent = r.msg; fb.className = 's12-act__fb ' + (r.kind === 'good' ? 'is-good' : 'is-hint'); }
            if (S.ctl.isDone()) { S.stats.interact = 'done'; const sk = ov.querySelector('[data-s12="skip"]'); if (sk) sk.remove(); }
            try { const again = area && area.querySelector('[data-act]:not([disabled])'); void again; } catch (e3) { }
            if (S.opts.onEvent) try { S.opts.onEvent({ type: 'tap', done: !!r.done }); } catch (e4) { }
        }
    }
    function onDocKey(e) { if (!S) return; if (e.key === 'Escape' || e.key === 'Tab' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const t = e.target; if (t && t.matches && t.matches('input,textarea,select')) return; } e.stopImmediatePropagation(); onKey(e); } }
    function onKey(e) {
        if (!S) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close('close'); }
        if (e.key === 'Tab') {                           // 焦點陷阱
            const p = ov.querySelector('.s12-panel'); const f = Array.prototype.filter.call(p.querySelectorAll('button:not([disabled]),[tabindex]:not([tabindex="-1"])'), n => n.offsetParent !== null || n === p); if (!f.length) { e.preventDefault(); return; }
            const a = f[0], z = f[f.length - 1];
            if (!p.contains(document.activeElement)) { e.preventDefault(); a.focus(); return; }
            if (e.shiftKey && (document.activeElement === a || document.activeElement === p)) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
            return;
        }
        if (e.key === 'ArrowRight' && S.mode === 'watch') { S.playing = false; goto(S.step + 1); }
        if (e.key === 'ArrowLeft' && S.mode === 'watch') { S.playing = false; goto(S.step - 1); }
    }

    return { open: open, close: close, isOpen: () => !!S, forceClose: function (why) { if (S) close(why || 'force'); }, state: () => S, _renderTry: renderTry };
})();
