/* =====================================================================
   階段 12：「再挑戰一題」（遷移題）與錯題補給站「相似題」共用
   - 同概念、難度相近、數字不同；每一題原題最多一次；沒有星星、燈塔、寶箱、獎勵
   - 不影響區域題數、完成條件、老師任務成績，也不經過 GameFlowController / AdaptiveEngine / WP2
   - 找不到可靠的相似題就回傳 null（略過，不硬出題）
   ===================================================================== */
const ScaffoldTransfer = (function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const ic = (n, s) => { try { return UIKit.icon(n, { size: s || 24 }); } catch (e) { return ''; } };
    let T = null, ovEl = null;

    function operandKey(q) { const p = q.params || {}; if (q.isTwoStep) return [p.a, p.b, p.c].slice().sort().join(','); if (q.island === '四則運算島') return (q.expression.match(/\d+/g) || []).sort().join(','); return [p.a, p.b].slice().sort().join(','); }
    /* 合格的相似題：同概念、同島、同難度、指紋不同、運算元組合不同；兩步驟要同一個模板 */
    function similar(q, c) {
        if (!c || c.fingerprint === q.fingerprint) return false;
        if (c.island !== q.island || c.level !== q.level || c.template_id !== q.template_id) return false;
        if (!ScaffoldPlan.sameConcept(q, c)) return false;
        if (operandKey(q) === operandKey(c)) return false;
        if (c.expression === q.expression) return false;
        if (!Number.isInteger(c.correctAnswer) || c.correctAnswer < 0) return false;
        return true;
    }
    function generate(q, opt) {
        opt = opt || {}; if (!q || !q.template_id) return null;
        try {
            for (let k = 0; k < 80; k++) {
                let c = null;
                if (q.isTwoStep) c = TwoStepEngine.generate(q.level, q.template_id, [q.fingerprint]);
                else c = MathEngineV2.generateQuestion(q.island, q.level, q.isWord ? q.params.op : undefined);
                if (!c) continue;
                if (opt.avoid && opt.avoid.indexOf(c.fingerprint) >= 0) continue;
                if (similar(q, c)) { c.isTransfer = true; return c; }
            }
        } catch (e) { /* 找不到就略過 */ }
        return null;
    }

    function ensureOv() {
        if (ovEl && document.body.contains(ovEl)) return ovEl;
        ovEl = document.createElement('div'); ovEl.id = 's12-transfer'; ovEl.className = 's12-tr'; ovEl.hidden = true; document.body.appendChild(ovEl);
        ovEl.addEventListener('click', function (e) { const b = e.target.closest && e.target.closest('[data-tr]'); if (!b || !T) return; const a = b.getAttribute('data-tr'); if (a === 'check') check(); else if (a === 'close' || a === 'done') finish(); });
        ovEl.addEventListener('keydown', function (e) { if (!T) return; if (e.key === 'Enter' && e.target && e.target.id === 's12-tr-in') { e.preventDefault(); check(); } if (e.key === 'Escape') { e.preventDefault(); finish(); } });
        return ovEl;
    }
    function qText(q) { return q.expression; }
    /* opt: { q, from, kind, onDone(result), title, intro } */
    function open(opt) {
        if (T) return false; const q = opt.q; ensureOv();
        T = { q: q, opt: opt, tries: 0, ok: false, first: false, ans: null, t0: Date.now(), closed: false, trigger: document.activeElement, finished: false };
        ovEl.hidden = false; ovEl.removeAttribute('hidden');
        ovEl.innerHTML = '<div class="s12-tr__card" role="dialog" aria-modal="true" aria-labelledby="s12-tr-h"><h3 id="s12-tr-h">' + esc(opt.title || '再挑戰一題') + '</h3><p class="s12-tr__note">' + esc(opt.intro || '自己想一想，不用提示。答對答錯都不會影響星星喔！') + '</p>' +
            '<p class="s12-tr__q" id="s12-tr-q">' + esc(qText(q)) + '</p>' + (q.isWord ? '<p class="s12-tr__note">請輸入答案的數字（不用寫單位）。</p>' : '') +
            '<input id="s12-tr-in" class="s12-tr__in" type="text" inputmode="numeric" autocomplete="off" aria-label="輸入答案">' +
            '<p class="s12-tr__msg" id="s12-tr-msg" aria-live="polite"></p><div class="s12-tr__row"><button type="button" class="ds-btn ds-btn--ghost" data-tr="close">先不做了</button><button type="button" class="ds-btn ds-btn--mint" data-tr="check" id="s12-tr-go">' + ic('check', 26) + '<span>檢查答案</span></button></div></div>';
        setTimeout(function () { const i = $('s12-tr-in'); if (i && T) i.focus({ preventScroll: true }); }, 0);
        return true;
    }
    function check() {
        if (!T || T.finished) return; const inp = $('s12-tr-in'), msg = $('s12-tr-msg'); const raw = (inp.value || '').trim();
        if (!/^\d+$/.test(raw)) { msg.textContent = '請輸入答案的數字喔！'; return; }       // 空白／格式錯誤：不算一次作答
        T.tries++; const v = parseInt(raw, 10); T.ans = v;
        if (v === T.q.correctAnswer) {
            T.ok = true; T.first = T.tries === 1; T.finished = true; inp.disabled = true;
            msg.textContent = T.first ? '答對了！你自己就想出來了，真棒！' : '答對了！多練習幾次，會越來越順手。';
            ovEl.querySelector('.s12-tr__row').innerHTML = '<button type="button" class="ds-btn ds-btn--mint" data-tr="done">完成</button>';
            return;
        }
        if (T.tries >= 3) { T.finished = true; inp.disabled = true; msg.textContent = '這題有點難，沒關係！把剛剛學到的方法記起來，下次再試試看。'; ovEl.querySelector('.s12-tr__row').innerHTML = '<button type="button" class="ds-btn ds-btn--mint" data-tr="done">完成</button>'; return; }
        msg.textContent = '再檢查一次喔，想想剛剛學到的方法。你可以再試試看！'; inp.select && inp.select();
    }
    function finish() {
        if (!T) return; const t = T; T = null; const cb = t.opt.onDone;
        try { ovEl.hidden = true; ovEl.innerHTML = ''; } catch (e) { }
        const result = { answer: t.ans, correct: t.ok, firstTry: t.ok && t.first, attempts: t.tries, ms: Date.now() - t.t0, helped: false, closedEarly: !t.finished };
        try { if (t.trigger && t.trigger.focus && document.contains(t.trigger)) t.trigger.focus({ preventScroll: true }); } catch (e) { }
        if (cb && (t.tries > 0 || t.opt.reportEmpty)) try { cb(result); } catch (e) { console.error(e); } else if (cb && t.opt.onSkip) try { t.opt.onSkip(result); } catch (e) { }
    }
    return { generate: generate, similar: similar, open: open, forceClose: function () { if (T) { const t = T; T = null; try { ovEl.hidden = true; ovEl.innerHTML = ''; } catch (e) { } } }, isOpen: () => !!T, operandKey: operandKey };
})();
