/* 階段 12.3：作答暫存佇列（網路不穩時，學習紀錄不會掉）
   範圍：一般練習的 submit_answer（逐題紀錄）與 practice_log（錯題複習／相似題）。
   不在這裡：老師正式測驗（quiz_submit／quiz_save_draft）絕不進這個佇列；密碼、token、session 一律不存。

   運作方式
   * 先寫入這台裝置（localStorage，每位學生一個鍵，鍵名用不會變的 user_id，不用顯示名稱），再送出；送出成功才移除。
   * 送出逾時（15／20 秒）或網路失敗 → 依 2、5、10、20、40、60 秒（含一點隨機）自動重試，最多 6 輪；之後停下來等「網路恢復／回到畫面／重新登入／按重新同步」。
   * 同一筆一律用同一個 log_id 重送，後端以 log_id 去重（含快取被清除、換裝置的情況）；後端回覆成功才會移除。
   * 每筆帶 client_at（學生實際作答的時間）與 delivery（live／retry／queued）；後端用 client_at 判斷「當天作答」，不會把離線完成的題目當成隔天的額外練習。
   * 只送給目前登入的同一位學生：送出時才附上目前的 token，後端再驗證 token 與資料屬於同一人。換人登入後，上一位的資料不會被讀到、不會被送出，
     留在原本的鍵裡，等那位學生自己重新登入才會繼續同步。
   * 上限 500 筆：滿了就不覆蓋任何未同步的資料，新的作答改為「即時送出一次」並提醒。超過 14 天的未同步紀錄不會被默默刪除：會明確詢問「同步／保留／刪除」。
   * 共用平板的提醒：瀏覽器的本機儲存空間是「這個瀏覽器、這個網站」共用的，同一台裝置上的人技術上可以從瀏覽器開發工具看到裡面的內容。
     這裡只存題目、答案、時間與學生代號 user_id（沒有密碼、token、session，也不存帳號名稱與顯示名稱），而且已經同步的資料會立刻刪除；沒同步又不想留下時，請在登出提醒按「放棄這些紀錄並離開」。
   * 本機儲存空間無法使用或已滿時：明確提示「這一題只會即時送出，網路不穩時可能不會保存」，不會假裝已保存。 */
const AnswerQueue = (function () {
    const PREFIX = 'mrq1:', CAP = 500, MAX_AGE_MS = 14 * 24 * 3600 * 1000;
    const BACKOFF_S = [2, 5, 10, 20, 40, 60], AUTO_ROUNDS = 6;
    const ACTIONS = { submit_answer: 1, practice_log: 1 };
    const DROP_KEYS = { token: 1, pin: 1, password: 1, new_pin: 1, old_pin: 1, recovery_code: 1, session: 1, username: 1, nickname: 1, nickname_snapshot: 1 };   // 帳號名稱與顯示名稱也不存（送出時才由目前登入者補上）
    const PERMANENT = { BAD_REQUEST: 1, USER_NOT_FOUND: 1, DATA_ID_CONFLICT: 1, NOT_FOUND: 1, FEATURE_OFF: 1 };
    const AUTH_STOP = { SESSION_INVALID: 1, MUST_CHANGE_PIN: 1 };
    const cfg = { enabled: true };
    const st = { held: {}, running: false, round: 0, timer: 0, state: 'idle', hadTrouble: false, okTimer: 0, storeOk: null, storeFull: false, shown: '', sending: 0 };
    let ui = null;

    /* ---------- 本機儲存（全部包在 try/catch；無痕模式、被停用、已滿都不會讓畫面壞掉） ---------- */
    function store() { try { return window.localStorage; } catch (e) { return null; } }
    function storeUsable() {
        if (st.storeOk !== null) return st.storeOk;
        try { const s = store(); if (!s) { st.storeOk = false; return false; } s.setItem(PREFIX + 'probe', '1'); s.removeItem(PREFIX + 'probe'); st.storeOk = true; } catch (e) { st.storeOk = false; }
        return st.storeOk;
    }
    function uidNow() {
        try { if (typeof currentUser !== 'undefined' && currentUser && /^USR_/.test(String(currentUser.user_id || ''))) return String(currentUser.user_id); } catch (e) { /* 略過 */ }
        return '';
    }
    function loggedIn() { try { return !!(typeof AuthSession !== 'undefined' && AuthSession.student && AuthSession.student.token); } catch (e) { return false; } }
    function key(uid) { return PREFIX + uid; }
    function load(uid) {
        if (!uid || !storeUsable()) return [];
        try {
            const raw = store().getItem(key(uid)); if (!raw) return [];
            const o = JSON.parse(raw); if (!o || o.v !== 1 || !Array.isArray(o.items)) return [];
            return o.items.filter(function (it) { return it && typeof it === 'object' && it.id && ACTIONS[it.a] && it.p && typeof it.p === 'object' && it.u === uid; });
        } catch (e) { return []; }
    }
    function save(uid, items) {
        if (!uid || !storeUsable()) return false;
        try {
            if (!items.length) store().removeItem(key(uid)); else store().setItem(key(uid), JSON.stringify({ v: 1, items: items }));
            st.storeFull = false; return true;
        } catch (e) { st.storeFull = true; return false; }
    }
    function stripPayload(p) { const o = {}; Object.keys(p).forEach(function (k) { if (!DROP_KEYS[k] && p[k] !== undefined && typeof p[k] !== 'function') o[k] = p[k]; }); return o; }
    function indexOf(items, id) { for (let i = 0; i < items.length; i++) if (items[i].id === id) return i; return -1; }
    function count(uid) { return load(uid || uidNow()).filter(function (it) { return !it.dead; }).length; }

    /* ---------- 提示（畫面左下角小小一條；沒有事情要說時整條隱藏；不使用 emoji） ---------- */
    function ensureUi() {
        if (ui) return ui;
        const box = document.createElement('div'); box.id = 'aq-status'; box.className = 'aq-status'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); box.hidden = true;
        const t = document.createElement('span'); t.id = 'aq-text'; t.className = 'aq-status__text'; box.appendChild(t);
        const b = document.createElement('button'); b.type = 'button'; b.id = 'aq-sync'; b.className = 'ds-btn ds-btn--ghost ds-btn--sm aq-status__btn'; b.textContent = '重新同步'; b.hidden = true;
        b.addEventListener('click', function () { manualSync(); }); box.appendChild(b);
        document.body.appendChild(box); ui = { box: box, text: t, btn: b }; return ui;
    }
    function say(text, opt) {
        opt = opt || {};
        try {
            if (!text) { if (ui) ui.box.hidden = true; st.shown = ''; return; }
            const u = ensureUi(); u.text.textContent = text; u.btn.hidden = !opt.sync; u.box.hidden = false; u.box.setAttribute('data-kind', opt.kind || 'info'); st.shown = text;
        } catch (e) { /* 提示失敗不影響作答 */ }
    }
    function paint() {
        const uid = uidNow(); const n = uid ? count(uid) : 0; const dead = uid ? load(uid).filter(function (it) { return it.dead; }).length : 0;
        if (st.okTimer) return;                                                     // 「已成功同步」顯示中
        if (!uid) { say(''); return; }
        if (st.state === 'sending' && st.sending) { say('正在儲存學習紀錄', { kind: 'info' }); return; }
        if (st.state === 'needs_login') { say('登入已過期，這台裝置還有 ' + n + ' 題等待儲存。請重新登入，會自動繼續儲存。', { kind: 'warn' }); return; }
        if (st.state === 'retrying') { say('網路不穩定，這一題尚未同步（還有 ' + n + ' 題等待儲存），稍後會自動再試。', { kind: 'warn' }); return; }
        if (st.state === 'waiting' && n > 0) { say('網路不穩定，還有 ' + n + ' 題等待儲存。連上網路後按「重新同步」。', { kind: 'warn', sync: true }); return; }
        if (n > 0) { say('還有 ' + n + ' 題等待儲存', { kind: 'info', sync: true }); return; }
        if (st.storeFull) { say('這台裝置的暫存空間不足：網路不穩時，新的作答可能不會保存。', { kind: 'warn' }); return; }
        if (dead > 0) { say('有 ' + dead + ' 筆紀錄無法送出，請告訴老師。', { kind: 'warn' }); return; }
        say('');
    }
    function flashOk() {
        say('已成功同步', { kind: 'ok' }); if (st.okTimer) clearTimeout(st.okTimer);
        st.okTimer = setTimeout(function () { st.okTimer = 0; st.hadTrouble = false; paint(); }, 2500);
    }

    /* ---------- 送出與重試 ---------- */
    function deliveryFor(it) {
        if (it.n === 0 && it.s === SESSION_ID_SAFE()) return 'live';
        return (it.s === SESSION_ID_SAFE() && Date.now() - it.t < 5 * 60 * 1000) ? 'retry' : 'queued';
    }
    function SESSION_ID_SAFE() { try { return typeof SESSION_ID !== 'undefined' ? SESSION_ID : ''; } catch (e) { return ''; } }
    function jitter(ms) { return Math.round(ms * (0.8 + Math.random() * 0.4)); }
    function schedule() {
        if (st.timer) clearTimeout(st.timer);
        if (st.round > AUTO_ROUNDS) { st.timer = 0; st.state = 'waiting'; paint(); return; }                // 自動重試 6 輪（2、5、10、20、40、60 秒）；之後等手動或網路恢復
        const wait = jitter(BACKOFF_S[Math.min(Math.max(st.round - 1, 0), BACKOFF_S.length - 1)] * 1000); st.state = 'retrying';
        st.timer = setTimeout(function () { st.timer = 0; pump(); }, wait); paint();
    }
    function isTransient(r) {
        if (!r) return true; if (r.netError) return true; if (r.status === 'offline') return false;
        if (r.status === 'error') { if (PERMANENT[r.code] || AUTH_STOP[r.code]) return false; return true; }
        return false;
    }
    async function sendOne(uid, it) {
        const p = Object.assign({}, it.p, { client_at: it.p.client_at || new Date(it.t).toISOString(), delivery: deliveryFor(it) });
        try { if (typeof currentUser !== 'undefined' && currentUser && String(currentUser.user_id) === String(uid) && currentUser.username) p.username = currentUser.username; } catch (e) { /* 後端以 user_id 為主；沒有帳號名稱也能對上 */ }
        return await apiCallOnce(p);       // 逾時／失敗不自動重試；token 由 apiCall 在送出當下附上目前登入者的
    }
    async function pump() {
        if (st.running) return; const uid = uidNow(); if (!uid || !loggedIn()) return;
        if (!cfg.enabled) return;
        st.running = true; if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
        let failed = false, delivered = 0;
        try {
            for (let guard = 0; guard < 1000; guard++) {
                if (uidNow() !== uid || !loggedIn()) { break; }                                   // 換人或登出：停止（資料留在原本那位學生的鍵）
                const items = load(uid); const it = items.filter(function (x) { return !x.dead && !st.held[x.id]; })[0]; if (!it) break;
                st.state = 'sending'; st.sending++; paintSoon();
                let r; try { r = await sendOne(uid, it); } finally { st.sending = Math.max(0, st.sending - 1); }
                if (r && r.status === 'success') { remove(uid, it.id); delivered++; st.round = 0; continue; }
                if (r && r.status === 'error' && AUTH_STOP[r.code]) { st.state = 'needs_login'; failed = true; st.hadTrouble = true; break; }
                if (r && r.status === 'offline') { st.state = 'waiting'; failed = true; break; }
                const cur = load(uid); const k = indexOf(cur, it.id);
                if (!isTransient(r)) { if (k >= 0) { cur[k].n = (cur[k].n || 0) + 1; if (cur[k].n >= 2) cur[k].dead = true; save(uid, cur); } if (k >= 0 && cur[k].dead) continue; failed = true; break; }
                if (k >= 0) { cur[k].n = (cur[k].n || 0) + 1; save(uid, cur); }
                failed = true; st.hadTrouble = true; break;
            }
        } finally { st.running = false; }
        if (failed && st.state !== 'needs_login' && st.state !== 'waiting') { st.round++; schedule(); }
        else if (failed) { paint(); }
        else { st.state = 'idle'; st.round = 0; if (st.hadTrouble && delivered > 0 && count(uid) === 0) flashOk(); else paint(); }
    }
    let paintT = 0;
    function paintSoon() { if (paintT) return; paintT = setTimeout(function () { paintT = 0; paint(); }, 1200); }   // 很快送完就不顯示「正在儲存」，避免閃一下
    function remove(uid, id) { const items = load(uid); const k = indexOf(items, id); if (k >= 0) { items.splice(k, 1); save(uid, items); } }
    function manualSync() { st.round = 0; if (st.timer) { clearTimeout(st.timer); st.timer = 0; } st.state = 'idle'; pump(); }

    /* ---------- 對外 ---------- */
    /* 寫入並送出一筆；沒有可用的本機儲存或佇列已滿時，改成「即時送出一次」並明確提示（絕不假裝已保存） */
    function send(payload) {
        if (!payload || !ACTIONS[payload.action]) return apiCall(payload);
        const uid = uidNow();
        if (!uid || !cfg.enabled || String(payload.user_id || '') !== uid) return apiCall(payload);          // 示範／離線帳號、或不是目前這位學生：不進佇列
        if (!storeUsable()) { say('這台裝置無法暫存學習紀錄：網路不穩時，這一題可能不會保存。', { kind: 'warn' }); return apiCall(payload); }
        const items = load(uid);
        if (indexOf(items, payload.log_id) >= 0) { pump(); return { queued: true, duplicate: true }; }
        if (items.length >= CAP) { say('這台裝置暫存的紀錄已滿（' + CAP + ' 題）。請先連上網路按「重新同步」；新的作答只會即時送出一次。', { kind: 'warn', sync: true }); apiCall(payload); return { queued: false, full: true }; }
        const p = stripPayload(payload); if (!p.client_at) p.client_at = new Date().toISOString();
        items.push({ id: String(payload.log_id || ''), a: payload.action, p: p, u: uid, t: Date.now(), n: 0, s: SESSION_ID_SAFE() });
        if (!items[items.length - 1].id) { items.pop(); return apiCall(payload); }
        if (!save(uid, items)) { say('這台裝置的暫存空間不足：這一題只會即時送出一次，網路不穩時可能不會保存。', { kind: 'warn' }); return apiCall(payload); }
        pump(); return { queued: true };
    }
    /* 完成回報（TaskRun）送出沒成功時，把同一份資料交給佇列在背景續送；成功則由 ack 移除 */
    function hold(payload) {
        const uid = uidNow(); if (!uid || !cfg.enabled || !payload || !payload.log_id || String(payload.user_id || '') !== uid || !storeUsable()) return;
        const items = load(uid); if (indexOf(items, payload.log_id) >= 0 || items.length >= CAP) return;
        const p = stripPayload(payload); if (!p.client_at) p.client_at = new Date().toISOString();
        items.push({ id: String(payload.log_id), a: payload.action, p: p, u: uid, t: Date.now(), n: 1, s: SESSION_ID_SAFE() }); save(uid, items); st.hadTrouble = true; st.round = Math.max(st.round, 1); schedule();
    }
    function ack(logId) { const uid = uidNow(); if (!uid || !logId) return; remove(uid, String(logId)); paint(); }
    function configure(o) { if (o && typeof o.enabled === 'boolean') cfg.enabled = o.enabled; }
    function enabled() { return cfg.enabled !== false; }

    /* ---------- 登入、網路恢復、回到畫面 ---------- */
    function onLogin() {
        st.round = 0; st.state = 'idle'; const uid = uidNow(); if (!uid) return;
        const items = load(uid); if (!items.length) { paint(); return; }
        const old = items.filter(function (it) { return Date.now() - it.t > MAX_AGE_MS; });
        if (old.length) { askOld(uid, old); return; }
        pump();
    }
    /* 登出（或換人）：停掉計時、隱藏提示；資料留在原本那位學生的鍵裡，不會被下一位讀到 */
    function onLogout() { if (st.timer) { clearTimeout(st.timer); st.timer = 0; } if (st.okTimer) { clearTimeout(st.okTimer); st.okTimer = 0; } st.round = 0; st.state = 'idle'; st.hadTrouble = false; st.held = {}; say(''); }
    function resume() { if (uidNow() && loggedIn() && count() > 0) { st.round = 0; pump(); } }
    try {
        window.addEventListener('online', resume);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) resume(); });
    } catch (e) { /* 略過 */ }

    /* ---------- 對話框（不使用 alert；有焦點管理與 Esc） ---------- */
    function dialog(title, lines, buttons) {
        return new Promise(function (resolve) {
            const prev = document.activeElement;
            const ov = document.createElement('div'); ov.className = 'aq-modal'; ov.setAttribute('role', 'presentation');
            const box = document.createElement('div'); box.className = 'aq-modal__box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'aq-modal-h');
            const h = document.createElement('h2'); h.id = 'aq-modal-h'; h.className = 'aq-modal__h'; h.textContent = title; box.appendChild(h);
            lines.forEach(function (l) { const p = document.createElement('p'); p.className = 'aq-modal__p'; p.textContent = l; box.appendChild(p); });
            const row = document.createElement('div'); row.className = 'aq-modal__row'; const btns = [];
            const done = function (v) { document.removeEventListener('keydown', onKey, true); if (ov.parentNode) ov.parentNode.removeChild(ov); try { if (prev && prev.focus) prev.focus(); } catch (e) { /* 略過 */ } resolve(v); };
            buttons.forEach(function (b) { const el = document.createElement('button'); el.type = 'button'; el.className = 'ds-btn ' + (b.cls || 'ds-btn--ghost') + ' ds-btn--sm'; el.id = b.id; el.textContent = b.label; el.addEventListener('click', function () { done(b.value); }); row.appendChild(el); btns.push(el); });
            box.appendChild(row); ov.appendChild(box); document.body.appendChild(ov);
            function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(buttons[0].value); } else if (e.key === 'Tab') { const i = btns.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); btns[btns.length - 1].focus(); } else if (!e.shiftKey && i === btns.length - 1) { e.preventDefault(); btns[0].focus(); } } }
            document.addEventListener('keydown', onKey, true); btns[btns.length > 1 ? 1 : 0].focus();
        });
    }
    async function askOld(uid, old) {
        const v = await dialog('有超過 14 天還沒儲存的紀錄', ['這台裝置上有 ' + old.length + ' 筆你以前答的題目，超過 14 天都還沒有儲存成功。', '現在同步的話，系統會記成「今天送到的紀錄」，不一定能完整反映當時的作答時間。', '你想怎麼處理？'],
            [{ id: 'aq-old-keep', label: '先保留', value: 'keep' }, { id: 'aq-old-sync', label: '現在同步', value: 'sync', cls: 'ds-btn--gold' }, { id: 'aq-old-del', label: '刪除這些舊紀錄', value: 'del' }]);
        if (uidNow() !== uid) return;
        if (v === 'del') { save(uid, load(uid).filter(function (it) { return Date.now() - it.t <= MAX_AGE_MS; })); }
        else if (v === 'keep') { old.forEach(function (it) { st.held[it.id] = 1; }); }              // 只在這次開啟期間不送；沒有刪除，下次登入會再問
        paint(); pump();
    }

    /* 登出前：這位學生還有沒同步的作答 → 提醒。回傳 true 表示由這裡接手（對話框確認後才呼叫 proceed） */
    function guardLogout(proceed) {
        const uid = uidNow(); if (!uid || !loggedIn() || !cfg.enabled) return false;
        const n = count(uid); if (!n) return false;
        (async function () {
            for (let again = 0; again < 6; again++) {
                const n2 = count(uid); if (!n2) { proceed(); return; }
                const v = await dialog('還有 ' + n2 + ' 題還沒有儲存', ['這幾題的作答還在這台裝置上，網路好了才會儲存到老師看得到的地方。', '你可以現在再同步一次，或先離開（下次用同一個帳號登入時會自動繼續儲存）。', '共用的平板或電腦：如果不想把這些紀錄留在這台裝置上，可以選「放棄這些紀錄並離開」。'],
                    [{ id: 'aq-out-back', label: '先不要登出', value: 'back' }, { id: 'aq-out-sync', label: '現在同步', value: 'sync', cls: 'ds-btn--gold' }, { id: 'aq-out-leave', label: '先離開（保留）', value: 'leave' }, { id: 'aq-out-drop', label: '放棄這些紀錄並離開', value: 'drop' }]);
                if (v === 'back') return;
                if (v === 'leave') { proceed(); return; }
                if (v === 'drop') { save(uid, []); st.round = 0; proceed(); return; }
                st.round = 0; say('正在儲存學習紀錄', { kind: 'info' }); await pumpWait(uid, 25000);
            }
        })();
        return true;
    }
    function pumpWait(uid, ms) {
        return new Promise(function (resolve) {
            const t0 = Date.now(); pump();
            (function poll() { if (!count(uid) || Date.now() - t0 > ms) { paint(); resolve(); } else setTimeout(poll, 400); })();
        });
    }
    /* 這台裝置上所有學生的未同步筆數（只給「清除」功能用，不顯示內容） */
    function clearAllOnDevice() { try { const s = store(); if (!s) return 0; const ks = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.indexOf(PREFIX) === 0) ks.push(k); } ks.forEach(function (k) { s.removeItem(k); }); return ks.length; } catch (e) { return 0; } }

    return { send: send, hold: hold, ack: ack, configure: configure, enabled: enabled, onLogin: onLogin, onLogout: onLogout, guardLogout: guardLogout, manualSync: manualSync, count: count, clearAllOnDevice: clearAllOnDevice,
        _state: st, _load: load, _pump: pump };
})();
