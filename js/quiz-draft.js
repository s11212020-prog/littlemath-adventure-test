/* 階段 12.3：老師正式測驗的「這個分頁」輔助草稿（sessionStorage，只當備援）
   * 後端暫存（quiz_save_draft）仍然是唯一正式的草稿；這裡只在「網路不穩、後端還沒存到」時，替同一個分頁保留最後輸入的答案。
   * 鍵名同時包含學生 user_id 與 attempt_id；只存作答中的答案（題目編號→使用者輸入）；不存正確答案、解析、別人的資料、密碼或 token。
   * 重新整理後重新登入、回到同一份作答時：只補上「後端草稿裡沒有」的答案，絕不覆蓋後端已有的內容。
   * 送出成功、這份作答已被送出（另一個畫面）、登出時一律清除。關掉分頁就消失（sessionStorage）。
   * 這裡不會也不能繞過截止時間、作答次數或老師的設定：真正的判斷都在後端。 */
const QuizDraft = (function () {
    const PREFIX = 'mrqd1:'; let timer = 0, pending = null;
    function ss() { try { return window.sessionStorage; } catch (e) { return null; } }
    function uid() { try { return (typeof currentUser !== 'undefined' && currentUser && currentUser.user_id) ? String(currentUser.user_id) : ''; } catch (e) { return ''; } }
    function key(attemptId) { const u = uid(); return (u && attemptId) ? PREFIX + u + ':' + attemptId : ''; }
    function write() {
        const p = pending; pending = null; timer = 0; if (!p) return;
        try { const s = ss(), k = key(p.attemptId); if (s && k) s.setItem(k, JSON.stringify({ v: 1, u: uid(), a: p.answers, t: Date.now() })); } catch (e) { /* 空間不足或被停用：略過，後端暫存仍然有效 */ }
    }
    function save(attemptId, answers) { pending = { attemptId: attemptId, answers: Object.assign({}, answers) }; if (!timer) timer = setTimeout(write, 500); }
    function load(attemptId, validIds) {
        try {
            const s = ss(), k = key(attemptId); if (!s || !k) return null; const raw = s.getItem(k); if (!raw) return null;
            const o = JSON.parse(raw); if (!o || o.v !== 1 || o.u !== uid() || !o.a || typeof o.a !== 'object') return null;
            const out = {}; Object.keys(o.a).forEach(function (id) { if (validIds.indexOf(id) >= 0 && typeof o.a[id] === 'string' && o.a[id] !== '') out[id] = o.a[id].slice(0, 300); });
            return out;
        } catch (e) { return null; }
    }
    function clear(attemptId) { try { if (timer) { clearTimeout(timer); timer = 0; } pending = null; const s = ss(), k = key(attemptId); if (s && k) s.removeItem(k); } catch (e) { /* 略過 */ } }
    function clearAll() {
        try { if (timer) { clearTimeout(timer); timer = 0; } pending = null; const s = ss(); if (!s) return; const ks = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.indexOf(PREFIX) === 0) ks.push(k); } ks.forEach(function (k) { s.removeItem(k); }); } catch (e) { /* 略過 */ }
    }
    return { save: save, load: load, clear: clear, clearAll: clearAll };
})();
