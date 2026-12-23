/* =====================================================================
   階段 13：個人能力模型的「連接層」（js/adaptive-store.js）
   * 模型存在學生既有的進度物件裡（currentUser.progress.adaptive），隨登入一起回來——登入不多一次請求。
   * 每題完成時只在記憶體更新；離開島嶼、結束航線、登出時才把模型存回去一次（只送 adaptive 這一小塊，不帶作答紀錄）。
   * 區域完成時，原本就會送出整份進度，模型順便一起保存。
   * 全部包在 try/catch：任何錯誤都只會讓個人化暫時不作用，不影響作答、星星與獎勵。
   * 不碰星星與獎勵規則；只提供「建議」，不限制學生自由選島。
   ===================================================================== */
const AdaptiveStore = (function () {
    'use strict';
    let dirty = false, flushing = false, flushAt = 0;
    const ON = function () { return typeof AdaptiveModel !== 'undefined' && !AdaptiveStore.disabled; };
    function realUser() { return !!(currentUser && currentUser.user_id && String(currentUser.user_id).indexOf('USR_') === 0 && currentUser.id_status !== 'temporary'); }
    function model() { if (!currentUser || !currentUser.progress) return AdaptiveModel.empty(); return AdaptiveModel.sanitize(currentUser.progress.adaptive); }
    function put(m) { if (!currentUser) return; if (!currentUser.progress || typeof currentUser.progress !== 'object') currentUser.progress = {}; currentUser.progress.adaptive = m; dirty = true; }
    function opOf(key) { return (String(key).indexOf('wp') === 0) ? 'wp' : key; }

    /* ---- 讀取 ---- */
    function startLevel(key) { if (!ON() || !currentUser) return 1; return AdaptiveModel.startLevel(model(), opOf(key), 4); }
    function focusFor(state, cap) { if (!ON() || !currentUser) return null; return AdaptiveModel.focusFor(model(), state.island, { levelCap: cap, qIndex: state.qIndex, now: Date.now() }); }
    function advice(q, errCode) { if (!ON() || !currentUser) return null; const sk = AdaptiveModel.skillOfQuestion(q); return sk ? AdaptiveModel.scaffoldAdvice(model(), sk, errCode, Date.now()) : null; }
    function summary() { return AdaptiveModel.summary(model(), Date.now()); }
    function route(due, seed) { return AdaptiveModel.planRoute(model(), { now: Date.now(), due: due || 0, seed: seed || (Math.floor(Date.now() / 86400000) + 17) }); }

    /* ---- 紀錄 ---- */
    function helpOf(layer, wrongs) { if (layer === undefined || layer === null) return wrongs > 0 ? 1 : 0; return layer >= 5 ? 3 : (layer >= 4 ? 2 : (layer >= 1 ? 1 : 0)); }
    /* 一般作答：一題「答對完成」時呼叫（由 buildAnswerPayload 呼叫）。p 是即將送出的作答紀錄 */
    function onAnswer(p, res, s, q) {
        if (!ON() || !currentUser || !res || !res.isCorrect || res.phaseDone || !q) return;
        const sk = AdaptiveModel.skillOfQuestion(q); if (!sk) return;
        const wrongs = Math.max(0, (s && s.wrongs) || 0);
        const r = AdaptiveModel.record(model(), { skill: sk, firstTry: !!p.first_try_correct, ok: true, help: helpOf(p.hint_layer_max, wrongs), err: (s && s.firstErr) || '', level: q.level, fingerprint: q.fingerprint, logId: p.log_id, src: 0, now: Date.now() });
        if (r.added) put(r.model);
    }
    /* 錯題複習／相似題／再挑戰／冒險航線：由 S12.logPractice 呼叫（p 是 practice_log 內容） */
    function onPractice(p, q, r, o) {
        if (!ON() || !currentUser || !q || !p) return;
        const sk = AdaptiveModel.skillOfQuestion(q); if (!sk) return;
        const route = !!(o && o.extra && o.extra.route);
        const src = route ? 3 : (p.kind === 'review_original' ? 1 : (p.kind === 'review_similar' ? 2 : 4));
        const x = AdaptiveModel.record(model(), { skill: sk, firstTry: !!(r && r.firstTry), ok: !!(r && r.correct), help: helpOf(r && r.hintLayer !== undefined ? r.hintLayer : (r && r.helped ? 1 : 0), 0), err: (o && o.extra && o.extra.err) || '', level: q.level, fingerprint: q.fingerprint, logId: p.log_id, src: src, now: Date.now() });
        if (x.added) put(x.model);
    }

    /* ---- 保存：只送 adaptive 這一小塊（後端只接受通過檢查的內容；沒有升級後端時會被忽略，下次登入就是空的，其他功能不受影響） ---- */
    async function flush(force) {
        if (!ON() || !dirty || flushing || !realUser()) return false;
        if (!force && Date.now() - flushAt < 3000) return false;
        flushing = true; flushAt = Date.now(); const uid = currentUser.user_id, m = model();
        try {
            const r = await apiCall({ action: 'submit_answer', username: currentUser.username, user_id: uid, update_progress: { adaptive: m } });
            if (r && r.status === 'success' && currentUser && currentUser.user_id === uid) dirty = false;
        } catch (e) { /* 下次再存 */ }
        flushing = false; return !dirty;
    }
    function markSaved() { dirty = false; }           /* 區域完成時整份進度已送出 */
    function reset() { dirty = false; flushing = false; flushAt = 0; }
    return { disabled: false, model: model, startLevel: startLevel, focusFor: focusFor, advice: advice, summary: summary, route: route, onAnswer: onAnswer, onPractice: onPractice, flush: flush, markSaved: markSaved, reset: reset, isDirty: function () { return dirty; } };
})();
