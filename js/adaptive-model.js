/* =====================================================================
   階段 13：個人化數學能力模型（js/adaptive-model.js）— 規則式、可解釋、沒有網路呼叫、沒有 DOM
   * 輸入：每一題「完成」時的一筆極小紀錄（對應現有題庫的概念標籤 ScaffoldPlan.concept）。
   * 輸出：細項能力狀態、迷思線索、建議難度、鷹架建議、今日冒險航線。全部是純函式，同樣的輸入一定得到同樣的結果。
   * 不得只看答對率：能力分數由「首次答對、獨立完成（沒用任何協助）、協助程度、相似題、跨日複習」共同決定。
   * 資料不足就說資料不足：不足時 score 是 null，畫面不會顯示 0 分；也不會產生迷思標籤。
   * 儲存：壓縮成一個小物件放在學生既有的進度欄位（current_progress.adaptive），不新增試算表、不掃描 Learning_Logs。
   * 防重複：每一筆用 log_id 的短雜湊記在 ids，同一題重送、離線補送不會重複計算。
   ===================================================================== */
const AdaptiveModel = (function () {
    'use strict';
    const V = 1;
    const EPOCH_MS = Date.UTC(2026, 0, 1);          // 紀錄時間以「2026-01-01 起算的分鐘數」存放（整數、很短）
    const KEEP = 10;                                // 每個細項能力只留最近 10 筆
    const KEEP_IDS = 60;                            // 最近 60 筆的 log_id 短雜湊（防重複）
    const DAY_MIN = 1440;

    /* ---------- 細項能力：只列「現有題庫真的會出」的概念；不虛構 ---------- */
    const SKILLS = {
        add_merge:   { island: '加法島',     op: 'add',   name: '十以內合併',       kid: '合在一起（十以內）',    prereq: [],             lv: [1] },
        add_nocarry: { island: '加法島',     op: 'add',   name: '不進位加法',       kid: '不進位的加法',          prereq: ['add_merge'],  lv: [2] },
        add_carry:   { island: '加法島',     op: 'add',   name: '進位加法',         kid: '進位的加法',            prereq: ['add_nocarry'], lv: [3, 4] },
        sub_take:    { island: '減法島',     op: 'sub',   name: '十以內拿走',       kid: '拿走（十以內）',        prereq: [],             lv: [1] },
        sub_noborrow:{ island: '減法島',     op: 'sub',   name: '不退位減法',       kid: '不退位的減法',          prereq: ['sub_take'],   lv: [2] },
        sub_borrow:  { island: '減法島',     op: 'sub',   name: '退位減法',         kid: '退位的減法',            prereq: ['sub_noborrow'], lv: [3, 4] },
        mul_groups:  { island: '乘法島',     op: 'mul',   name: '等量分組與乘法事實', kid: '一組一組的乘法',      prereq: [],             lv: [1, 2, 3] },
        div_share:   { island: '除法島',     op: 'div',   name: '平均分配與乘除關係', kid: '平分的除法',          prereq: ['mul_groups'], lv: [1, 2, 3] },
        wp_one:      { island: '應用題島',   op: 'wp',    name: '條件理解與運算選擇', kid: '看懂題目、選對方法',  prereq: [],             lv: [1, 2, 3] },
        wp_two:      { island: '應用題島',   op: 'wp',    name: '多步驟推理',       kid: '兩個步驟的應用題',      prereq: ['wp_one'],     lv: [1, 2, 3] },
        ord_same:    { island: '四則運算島', op: 'order', name: '同級運算（由左到右）', kid: '同一級由左往右算',  prereq: [],             lv: [1] },
        ord_muldiv:  { island: '四則運算島', op: 'order', name: '先乘除後加減',     kid: '先乘除、後加減',        prereq: ['ord_same', 'mul_groups'], lv: [2, 3, 4] },
        ord_paren:   { island: '四則運算島', op: 'order', name: '括號',             kid: '括號先算',              prereq: ['ord_muldiv'], lv: [3, 4] }
    };
    const SKILL_IDS = Object.keys(SKILLS);
    const ISLAND_LIST = ['加法島', '減法島', '乘法島', '除法島', '應用題島', '四則運算島'];
    const MAX_LV = { add: 4, sub: 4, mul: 3, div: 3, order: 4, wp: 3 };

    /* ScaffoldPlan.concept(q) 的字串 → 細項能力 */
    function skillOf(concept) {
        const c = String(concept || '');
        const M = { 'add:merge': 'add_merge', 'add:nocarry': 'add_nocarry', 'add:carry': 'add_carry', 'sub:take': 'sub_take', 'sub:noborrow': 'sub_noborrow', 'sub:borrow': 'sub_borrow', 'mul:groups': 'mul_groups', 'div:share': 'div_share', 'div:remainder': 'div_share' };
        if (M[c]) return M[c];
        if (c.indexOf('wp2:') === 0) return 'wp_two';
        if (c.indexOf('wp:') === 0) return 'wp_one';
        if (c.indexOf('order:') === 0) { const t = c.slice(6); if (/^LR_/.test(t)) return 'ord_same'; if (/PAREN/.test(t)) return 'ord_paren'; return 'ord_muldiv'; }
        return null;
    }

    /* 直接由題目物件判斷細項能力（和 ScaffoldPlan.concept 的規則一致；但不需要等「動畫模組」載入。tests/node/t13_bank.js 會用大量題目驗證兩者一致） */
    function skillOfQuestion(q) {
        if (!q || !q.template_id) return null; const p = q.params || {}, t = String(q.template_id);
        if (q.isTwoStep || /^WP2_/.test(t)) return 'wp_two';
        if (q.isWord || /^WP_(ADD|SUB|MUL|DIV)$/.test(t)) return 'wp_one';
        if (t === 'ADD_BASIC') { if (p.a <= 10 && p.b <= 10 && p.a + p.b <= 10) return 'add_merge'; return (p.a % 10 + p.b % 10 >= 10) ? 'add_carry' : 'add_nocarry'; }
        if (t === 'SUB_BASIC') { if (p.a <= 10) return 'sub_take'; return (p.a % 10 < p.b % 10) ? 'sub_borrow' : 'sub_noborrow'; }
        if (t === 'MUL_BASIC') return 'mul_groups';
        if (t === 'DIV_BASIC') return 'div_share';
        if (q.island === '四則運算島' || /^(LR_|MD_|PAREN|PR_|OR_)/.test(t) || /PAREN/.test(t)) { if (/^LR_/.test(t)) return 'ord_same'; if (/PAREN/.test(t)) return 'ord_paren'; return 'ord_muldiv'; }
        return null;
    }

    /* ---------- 錯誤代碼（紀錄裡只存編號） ---------- */
    const ERR_LIST = ['', 'ERR_ADD_CARRY_FORGOTTEN', 'ERR_SUB_REVERSE_DIGIT', 'ERR_ADD_SUB_CONFUSED', 'ERR_SUB_ADD_CONFUSED', 'ERR_MUL_ADD_CONFUSED', 'ERR_DIV_MUL_CONFUSED', 'ERR_ORDER_ADD_FIRST', 'ERR_ORDER_PAREN_IGNORED', 'ERR_ORDER_LEFT_TO_RIGHT', 'ERR_CONCEPT_COMBINE', 'ERR_CONCEPT_TAKEAWAY', 'ERR_OPERATION_MISMATCH', 'ERR_CALCULATION', 'ERR_WP_STEP1_OPERATION', 'ERR_WP_STEP1_CALC', 'ERR_WP_STEP2_OPERATION', 'ERR_WP_STEP2_CALC', 'ERR_WP_UNIT', 'ERR_WP_COMBINE_ORDER', 'ERR_UNKNOWN'];
    function errIdx(code) { const c = String(code || ''); if (c === '' || c === 'CORRECT' || c === 'ERR_INPUT_EMPTY' || c === 'ERR_WP_EXPR_FORMAT') return 0; const i = ERR_LIST.indexOf(c); return i > 0 ? i : ERR_LIST.length - 1; }

    /* ---------- 迷思概念規則（規則式；需要「多道不同題目」的重複證據） ----------
       每條規則：哪個錯誤代碼、屬於哪個細項能力、給學生看的溫和說法、給老師看的說明。 */
    const MISC = {
        ERR_SUB_REVERSE_DIGIT: { skill: 'sub_borrow', id: 'sub_reverse', kid: '個位不夠減的時候，可能還在用「大的減小的」', teacher: '個位數不夠減時，把較大的數減較小的（例如 32－17 算成 25），可能尚未理解退位。' },
        ERR_ADD_CARRY_FORGOTTEN: { skill: 'add_carry', id: 'add_nocarry_habit', kid: '個位加起來滿 10 的時候，進位可能還要再熟悉', teacher: '個位相加滿 10 時沒有進位，可能尚未理解進位。' },
        ERR_ADD_SUB_CONFUSED: { skill: 'add_merge', id: 'add_as_sub', kid: '加法和減法有時會搞混', teacher: '加法題用了減法（取差），可能混淆「合起來」與「拿走」。' },
        ERR_SUB_ADD_CONFUSED: { skill: 'sub_take', id: 'sub_as_add', kid: '減法和加法有時會搞混', teacher: '減法題用了加法，可能混淆「拿走」與「合起來」。' },
        ERR_MUL_ADD_CONFUSED: { skill: 'mul_groups', id: 'mul_as_add', kid: '乘法是「一組一組」，不是把兩個數字直接加起來', teacher: '乘法題把兩個數相加，可能尚未理解「每組幾個、共幾組」。' },
        ERR_DIV_MUL_CONFUSED: { skill: 'div_share', id: 'div_as_mul', kid: '除法是「平分」，答案會比原來的數小', teacher: '除法題把兩數相乘，可能混淆平分與乘法。' },
        ERR_ORDER_ADD_FIRST: { skill: 'ord_muldiv', id: 'order_left_first', kid: '有乘號或除號時，要先算它們', teacher: '3＋4×2 算成 14：忽略先乘除後加減。' },
        ERR_ORDER_PAREN_IGNORED: { skill: 'ord_paren', id: 'paren_ignored', kid: '看到括號，要最先算括號裡面', teacher: '沒有先算括號。' },
        ERR_ORDER_LEFT_TO_RIGHT: { skill: 'ord_same', id: 'same_level_order', kid: '同一級的運算要從左邊往右邊一個一個算', teacher: '同級運算沒有由左到右。' },
        ERR_CONCEPT_COMBINE: { skill: 'wp_one', id: 'wp_combine', kid: '想一想：題目是在「合起來」嗎？', teacher: '應該合併卻用了拿走。' },
        ERR_CONCEPT_TAKEAWAY: { skill: 'wp_one', id: 'wp_takeaway', kid: '想一想：題目是在「拿走」或「比較差多少」嗎？', teacher: '應該拿走／比較卻用了合併。' },
        ERR_OPERATION_MISMATCH: { skill: 'wp_one', id: 'wp_operation', kid: '先找出題目在問什麼：變多、變少、一組一組，還是平分？', teacher: '應用題選錯運算。' },
        ERR_WP_STEP1_OPERATION: { skill: 'wp_two', id: 'wp2_step1', kid: '兩步驟題：先想清楚第一步要做什麼', teacher: '兩步驟題第一步選錯方法。' },
        ERR_WP_STEP2_OPERATION: { skill: 'wp_two', id: 'wp2_step2', kid: '兩步驟題：第一步做完，還要再想第二步', teacher: '兩步驟題第二步選錯方法。' },
        ERR_WP_COMBINE_ORDER: { skill: 'wp_two', id: 'wp2_order', kid: '兩步驟題：先做的那一步要先算', teacher: '兩步驟題合併列式的順序錯誤。' }
    };

    const STATUS = {
        explore: { zh: '尚未探索', rank: 0 }, learning: { zh: '正在學習', rank: 1 }, familiar: { zh: '逐漸熟悉', rank: 2 },
        independent: { zh: '獨立完成', rank: 3 }, stable: { zh: '穩定掌握', rank: 4 }, review: { zh: '建議複習', rank: 1.5 }
    };

    /* ---------- 模型的建立、清理 ---------- */
    function empty() { return { v: V, s: {}, ids: [] }; }
    function hash(str) { let h = 5381; const t = String(str); for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
    function fpNum(fp) { return parseInt(hash(fp || ''), 36) % 1000003; }
    function minOf(now) { return Math.max(0, Math.round(((now || Date.now()) - EPOCH_MS) / 60000)); }
    function msOf(min) { return EPOCH_MS + min * 60000; }
    function int(v, lo, hi, d) { const n = Math.floor(Number(v)); return (isFinite(n) && n >= lo && n <= hi) ? n : d; }

    /* 把任何來源（網路回來的、被改過的）整理成合法的模型；不合格的紀錄直接丟掉。後端也有同樣的檢查。 */
    function sanitize(m) {
        const out = empty(); if (!m || typeof m !== 'object' || m.v !== V) return out;
        const s = m.s && typeof m.s === 'object' ? m.s : {};
        SKILL_IDS.forEach(function (k) {
            const a = s[k]; if (!Array.isArray(a)) return; const rs = [];
            a.forEach(function (r) {
                if (!Array.isArray(r) || r.length !== 8) return;
                const x = { m: int(r[0], 0, 10000000, -1), f: int(r[1], 0, 1, -1), o: int(r[2], 0, 1, -1), h: int(r[3], 0, 3, -1), e: int(r[4], 0, ERR_LIST.length - 1, -1), l: int(r[5], 1, 4, -1), x: int(r[6], 0, 1000003, -1), s: int(r[7], 0, 4, -1) };
                if (Object.keys(x).some(function (q) { return x[q] < 0; })) return; rs.push([x.m, x.f, x.o, x.h, x.e, x.l, x.x, x.s]);
            });
            if (rs.length) out.s[k] = rs.slice(-KEEP);
        });
        if (Array.isArray(m.ids)) out.ids = m.ids.filter(function (x) { return typeof x === 'string' && /^[0-9a-z]{1,8}$/.test(x); }).slice(-KEEP_IDS);
        return out;
    }

    /* 記一題。回傳 { model, added }：同一個 logId 第二次呼叫不會再加。 */
    function record(model, ev) {
        const m = sanitize(model); const out = { model: m, added: false, skill: null };
        const sk = (ev && ev.skill && SKILLS[ev.skill]) ? ev.skill : skillOf(ev && ev.concept); if (!sk) return out; out.skill = sk;
        const lid = ev.logId ? hash(ev.logId) : ''; if (lid && m.ids.indexOf(lid) >= 0) return out;
        const first = ev.firstTry ? 1 : 0, ok = ev.ok === false ? 0 : 1;
        const help = int(ev.help, 0, 3, 0);
        const row = [minOf(ev.now), first, ok, help, first ? 0 : errIdx(ev.err), int(ev.level, 1, 4, 1), fpNum(ev.fingerprint), int(ev.src, 0, 4, 0)];
        const a = (m.s[sk] || []).concat([row]); m.s[sk] = a.slice(-KEEP);
        if (lid) { m.ids.push(lid); m.ids = m.ids.slice(-KEEP_IDS); }
        out.added = true; return out;
    }

    /* 兩份模型合併（兩台裝置、或舊資料與新資料）：紀錄取聯集、依時間排序、各能力保留最近 10 筆；ids 取聯集 */
    function merge(x, y) {
        const A = sanitize(x), B = sanitize(y), out = empty();
        SKILL_IDS.forEach(function (k) {
            const seen = {}, rows = [];
            (A.s[k] || []).concat(B.s[k] || []).forEach(function (r) { const key = r.join(','); if (!seen[key]) { seen[key] = 1; rows.push(r); } });
            rows.sort(function (p, q) { return p[0] - q[0]; }); if (rows.length) out.s[k] = rows.slice(-KEEP);
        });
        const ids = {}; A.ids.concat(B.ids).forEach(function (i) { if (!ids[i]) { ids[i] = 1; out.ids.push(i); } }); out.ids = out.ids.slice(-KEEP_IDS);
        return out;
    }

    /* ---------- 單一細項能力的統計 ---------- */
    const mean = function (a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; };
    function stats(rs, nowMs) {
        const n = rs.length; const st = { n: n };
        if (!n) return st;
        const main = rs.filter(function (r) { return r[7] === 0 || r[7] === 3 || r[7] === 4 || r[7] === 1 || r[7] === 2; });
        st.first = mean(rs.map(function (r) { return r[1]; }));
        st.indep = mean(rs.map(function (r) { return (r[1] && r[3] === 0) ? 1 : 0; }));
        st.helpUse = mean(rs.map(function (r) { return r[3] > 0 ? 1 : 0; }));
        st.anim = mean(rs.map(function (r) { return r[3] === 2 ? 1 : 0; }));
        st.inter = mean(rs.map(function (r) { return r[3] === 3 ? 1 : 0; }));
        const sim = rs.filter(function (r) { return r[7] === 2 || r[7] === 4; }); st.similar = sim.length ? mean(sim.map(function (r) { return (r[2] && r[3] === 0) ? 1 : 0; })) : null; st.nSimilar = sim.length;
        const rev = rs.filter(function (r) { return r[7] === 1 || r[7] === 2; }); st.review = rev.length ? mean(rev.map(function (r) { return (r[2] && r[3] === 0) ? 1 : 0; })) : null; st.nReview = rev.length;
        const days = {}; rs.forEach(function (r) { days[Math.floor(r[0] / DAY_MIN)] = 1; }); st.days = Object.keys(days).length;
        st.last = rs[rs.length - 1][0]; st.sinceDays = nowMs ? Math.max(0, (minOf(nowMs) - st.last) / DAY_MIN) : 0;
        const l3 = rs.slice(-3); st.recentBad = l3.filter(function (r) { return r[1] === 0; }).length;
        st.last4Clean = rs.length >= 4 && rs.slice(-4).every(function (r) { return r[1] === 1; });
        const half = Math.max(0, n - 3); st.earlyFirst = half >= 3 ? mean(rs.slice(0, half).map(function (r) { return r[1]; })) : null;
        const prev = rs.slice(-8, -4), cur = rs.slice(-4);
        st.trend = (prev.length >= 3 && cur.length >= 3) ? +(mean(cur.map(function (r) { return r[1]; })) - mean(prev.map(function (r) { return r[1]; }))).toFixed(2) : null;
        st.level = rs[rs.length - 1][5];
        return st;
    }
    /* 能力分數 0～100：獨立完成 35、首次答對 25、不依賴協助 15、相似題 10、跨日複習 15（沒有的項目不算，其餘重新分配）。n<3 時是 null。 */
    function score(st) {
        if (!st || st.n < 3) return null;
        const parts = [[0.35, st.indep], [0.25, st.first], [0.15, 1 - st.helpUse]];
        if (st.similar !== null && st.nSimilar >= 1) parts.push([0.10, st.similar]);
        if (st.review !== null && st.nReview >= 1) parts.push([0.15, st.review]);
        const w = parts.reduce(function (a, p) { return a + p[0]; }, 0), v = parts.reduce(function (a, p) { return a + p[0] * p[1]; }, 0);
        return Math.round(100 * v / w);
    }
    function statusOf(st, sc) {
        if (!st || st.n === 0) return 'explore';
        if (st.n < 3 || sc === null) return 'learning';
        const wasGood = st.earlyFirst !== null && st.earlyFirst >= 0.7;
        if (st.recentBad >= 2 && wasGood) return 'review';
        let s = 'learning';
        if (st.n >= 8 && sc >= 85 && st.indep >= 0.75 && st.last4Clean && st.days >= 2) s = 'stable';
        else if (st.n >= 4 && st.indep >= 0.7 && st.first >= 0.75) s = 'independent';
        else if (st.first >= 0.6 && sc >= 55) s = 'familiar';
        if (STATUS[s].rank >= 3 && st.sinceDays >= 14) return 'review';           // 很久沒練了：建議再複習一次
        return s;
    }
    function skillView(model, id, nowMs) {
        const rs = (model.s[id] || []); const st = stats(rs, nowMs); const sc = score(st); const status = statusOf(st, sc);
        return { id: id, island: SKILLS[id].island, name: SKILLS[id].name, kid: SKILLS[id].kid, n: st.n, status: status, statusZh: STATUS[status].zh, score: sc, enough: st.n >= 3, stats: st, trend: st.trend };
    }

    /* ---------- 迷思線索（單次只是線索；多道不同題目的重複證據才提高信心） ---------- */
    function misconceptions(model, nowMs) {
        const m = sanitize(model); const out = [];
        Object.keys(MISC).forEach(function (code) {
            const rule = MISC[code]; const rs = m.s[rule.skill] || []; const idx = ERR_LIST.indexOf(code); if (idx < 1 || !rs.length) return;
            const hit = rs.filter(function (r) { return r[4] === idx; });
            if (!hit.length) return;
            const distinct = {}; hit.forEach(function (r) { distinct[r[6]] = 1; }); const dq = Object.keys(distinct).length;
            const ratio = hit.length / rs.length;
            let level = 'clue';                                              // 觀察線索：不下判定
            if (dq >= 2) level = 'possible';                                 // 可能：至少 2 道不同題目
            if (dq >= 3 && ratio >= 0.3) level = 'likely';                   // 很可能：至少 3 道不同題目，且佔近期該能力作答的三成以上
            if (dq >= 4 && ratio >= 0.4) level = 'strong';                   // 證據充分：至少 4 道不同題目，四成以上
            out.push({ code: code, id: rule.id, skill: rule.skill, level: level, count: hit.length, distinct: dq, of: rs.length, kid: rule.kid, teacher: rule.teacher, lastMin: hit[hit.length - 1][0] });
        });
        const rank = { clue: 0, possible: 1, likely: 2, strong: 3 };
        return out.sort(function (a, b) { return rank[b.level] - rank[a.level] || b.count - a.count; });
    }

    /* ---------- 整體摘要：六島、細項能力、迷思、建議 ---------- */
    function summary(model, nowMs) {
        const m = sanitize(model); const skills = {}; SKILL_IDS.forEach(function (k) { skills[k] = skillView(m, k, nowMs); });
        const islands = ISLAND_LIST.map(function (isl) {
            const ks = SKILL_IDS.filter(function (k) { return SKILLS[k].island === isl; }).map(function (k) { return skills[k]; });
            const withData = ks.filter(function (x) { return x.enough; }); const sc = withData.length ? Math.round(mean(withData.map(function (x) { return x.score; }))) : null;
            const tried = ks.filter(function (x) { return x.n > 0; }).length;
            let status = 'explore'; if (tried) status = 'learning';
            if (withData.length) {
                const best = Math.max.apply(null, withData.map(function (x) { return STATUS[x.status].rank; }));
                const needReview = ks.some(function (x) { return x.status === 'review'; });
                status = needReview ? 'review' : (best >= 4 && withData.every(function (x) { return STATUS[x.status].rank >= 3; }) ? 'stable' : (best >= 3 && sc >= 70 ? 'independent' : (sc >= 55 ? 'familiar' : 'learning')));
            }
            return { island: isl, score: sc, status: status, statusZh: STATUS[status].zh, skills: ks, nSkills: ks.length, tried: tried, enoughSkills: withData.length };
        });
        const total = SKILL_IDS.reduce(function (a, k) { return a + skills[k].n; }, 0);
        return { total: total, skills: skills, islands: islands, misconceptions: misconceptions(m, nowMs), exploring: total < 6 };
    }

    /* ---------- 動態難度 ---------- */
    function opSkills(op) { return SKILL_IDS.filter(function (k) { return SKILLS[k].op === op; }); }
    /* 進入新區域時的起始難度（取代「一律從最簡單開始」）。資料不足 → 1。單次答錯不會降低；要「近期多次」才調整。 */
    function startLevel(model, op, cap) {
        const m = sanitize(model); const all = [];
        opSkills(op).forEach(function (k) { (m.s[k] || []).forEach(function (r) { all.push(r); }); });
        all.sort(function (a, b) { return a[0] - b[0]; });
        const mx = Math.min(MAX_LV[op] || 3, cap || 4);
        if (all.length < 3) return 1;
        const last = all.slice(-6); const lv = last[last.length - 1][5]; const l3 = last.slice(-3);
        const clean3 = l3.every(function (r) { return r[1] === 1 && r[3] === 0; });
        const wrong3 = l3.filter(function (r) { return r[1] === 0; }).length;
        let L = lv;
        if (clean3) L = lv + 1;                                              // 連續 3 題獨立答對：往上挑戰一級
        else if (all.length < 4) return 1;                                   // 只有 3 筆而且不是三題都獨立答對：證據不足，不憑空調整
        else if (wrong3 >= 2) L = lv - 1;                                    // 近 3 題有 2 題沒能一次答對（且資料夠）：退一級，做較基礎的同概念練習
        return Math.max(1, Math.min(mx, L));
    }
    /* 區域內出題時，要不要針對某個細項能力加強（只用在基礎題與四則運算題；不碰應用題的原本策略） */
    function focusFor(model, island, ctx) {
        const m = sanitize(model); const cap = (ctx && ctx.levelCap) || 4; const nowMs = ctx && ctx.now;
        const ks = SKILL_IDS.filter(function (k) { return SKILLS[k].island === island && k !== 'wp_one' && k !== 'wp_two'; });
        const reach = function (k) { return SKILLS[k].lv.some(function (l) { return l <= cap; }); };
        const views = ks.map(function (k) { return skillView(m, k, nowMs); });
        // 1) 前置能力不足：目標能力吃力、而前置能力還沒探索或同樣吃力 → 先回到前置能力
        const weak = views.filter(function (v) { return v.enough && (v.status === 'learning') && v.stats.first < 0.6 && reach(v.id); }).sort(function (a, b) { return a.stats.first - b.stats.first; })[0];
        if (!weak) {
            const rv = views.filter(function (v) { return v.status === 'review' && reach(v.id); })[0];
            return rv ? { skill: rv.id, kind: 'review', reason: '「' + SKILLS[rv.id].kid + '」隔了一陣子，今天再確認一下！' } : null;
        }
        const pre = SKILLS[weak.id].prereq.filter(function (p) { return SKILLS[p].island === island && reach(p); }).map(function (p) { return skillView(m, p, nowMs); }).filter(function (v) { return v.n < 3 || (v.enough && v.stats.first < 0.6); })[0];
        if (pre && ctx && ctx.qIndex % 2 === 0) return { skill: pre.id, kind: 'prereq', reason: '先把「' + SKILLS[pre.id].kid + '」練穩，再回來挑戰「' + SKILLS[weak.id].kid + '」！' };
        if (ctx && ctx.qIndex % 2 === 1) return { skill: weak.id, kind: 'focus', reason: '最近「' + SKILLS[weak.id].kid + '」有點挑戰，這題一起再試一次！' };
        return null;
    }

    /* ---------- 自適應鷹架：依學習狀況調整「推薦」的協助方式（不提前公布答案；學生隨時可以自己要求協助） ---------- */
    function scaffoldAdvice(model, skillId, errCode, nowMs) {
        const m = sanitize(model); const sk = SKILLS[skillId]; if (!sk) return { mode: 'basic', say: '', why: 'no_skill' };
        const v = skillView(m, skillId, nowMs); const st = v.stats; const rs = m.s[skillId] || [];
        if (v.n < 3) return { mode: 'basic', say: '', why: 'first_contact' };                                   // 初次接觸：基礎引導（原本的分段提示）
        if (STATUS[v.status].rank >= 3 && v.status !== 'review') return { mode: 'quiet', say: '', why: 'familiar' };      // 已經熟悉：不主動推薦協助
        const idx = ERR_LIST.indexOf(String(errCode || ''));
        const rep = idx > 0 ? rs.slice(-5).filter(function (r) { return r[4] === idx; }).length : 0;
        const animTried = rs.slice(-6).filter(function (r) { return r[3] === 2; }).length;
        if (animTried >= 2 && st.first < 0.5) return { mode: 'interactive', say: '動手操作一下，會更容易懂喔！', why: 'needs_concrete' };    // 看過動畫還是吃力：需要具體操作
        if (rep >= 2) return { mode: 'animation', say: '這種題目看動畫想一想，會很有幫助！', why: 'repeated_error' };                  // 重複同一種錯：推薦對應動畫
        return { mode: 'basic', say: '', why: 'learning' };
    }

    /* ---------- 今日冒險航線：約 5～10 分鐘（約 8 題）。同樣的輸入、同樣的種子一定得到同樣的航線 ---------- */
    function prng(seed) { let s = (seed >>> 0) || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
    function pickLevel(v, sk) {
        const lvs = SKILLS[sk].lv; let L = (v.stats && v.stats.level) || lvs[0];
        return Math.max(lvs[0], Math.min(lvs[lvs.length - 1], L));
    }
    function planRoute(model, opts) {
        opts = opts || {}; const nowMs = opts.now || Date.now(); const m = sanitize(model); const rnd = prng(opts.seed || 1);
        const sum = summary(m, nowMs); const steps = []; const due = Math.max(0, parseInt(opts.due, 10) || 0);
        const add = function (type, skill, level, reason, label) { steps.push({ type: type, label: label, skill: skill, island: SKILLS[skill].island, level: level, reason: reason }); };
        if (sum.exploring) {                                                                    // 資料不足：探索型航線，不假裝已經診斷
            const pick = ['add_merge', 'sub_take', 'mul_groups', 'div_share', 'wp_one', 'ord_same'];
            pick.forEach(function (k) { add('explore', k, SKILLS[k].lv[0], '第一次出航，先到「' + SKILLS[k].island + '」看看風景！', '探索'); });
            return { kind: 'explore', title: '探索型航線', intro: '我們還在認識你，先隨意逛逛各座島嶼吧！', steps: steps, due: due, minutes: 5 };
        }
        const views = SKILL_IDS.map(function (k) { return sum.skills[k]; });
        const seen = views.filter(function (v) { return v.n > 0 && v.id !== 'wp_two'; });                  // 兩步驟應用題仍由島嶼練習提供；航線只用單題畫面能呈現的題型
        const strong = seen.filter(function (v) { return v.enough && STATUS[v.status].rank >= 2 && v.status !== 'review'; }).sort(function (a, b) { return b.score - a.score; });
        const needs = seen.filter(function (v) { return v.status === 'learning' || v.status === 'review'; }).sort(function (a, b) {
            const fa = a.enough ? a.stats.first : 0.5, fb = b.enough ? b.stats.first : 0.5; return fa - fb || b.n - a.n;
        });
        const used = {};
        // 1) 暖身（2 題）：最熟的能力，建立信心
        const warm = strong.length ? strong : seen.slice().sort(function (a, b) { return (b.score || 0) - (a.score || 0); });
        warm.slice(0, 2).forEach(function (v, i) { used['w' + v.id] = 1; add('warmup', v.id, Math.max(SKILLS[v.id].lv[0], pickLevel(v, v.id) - 1), '先用「' + SKILLS[v.id].kid + '」暖暖身，你最近很穩！', '暖身'); });
        if (steps.length === 1) steps.push(Object.assign({}, steps[0]));
        // 2) 重點（3 題）：最需要練習的能力；前置能力不足就先補前置
        const target = needs[0];
        if (target) {
            const pre = SKILLS[target.id].prereq.map(function (p) { return sum.skills[p]; }).filter(function (v) { return v.n < 3 || (v.enough && v.stats.first < 0.6); })[0];
            const tname = SKILLS[target.id].kid;
            if (pre) { add('prereq', pre.id, SKILLS[pre.id].lv[0], '先把「' + SKILLS[pre.id].kid + '」練穩，再回來挑戰「' + tname + '」！', '打好基礎'); }
            const fl = pickLevel(target, target.id);
            const reason = target.status === 'review' ? '「' + tname + '」隔了一陣子，今天再確認一下！' : '最近「' + tname + '」有點挑戰，今天一起再試一次！';
            add('focus', target.id, Math.max(SKILLS[target.id].lv[0], pre ? fl : Math.min(fl, SKILLS[target.id].lv[0] + (rnd() < 0.5 ? 0 : 1))), reason, '重點練習');
            add('focus', target.id, Math.max(SKILLS[target.id].lv[0], fl), reason, '重點練習');
            if (!pre) add('similar', target.id, Math.max(SKILLS[target.id].lv[0], fl), '再做一題數字不一樣的，看看有沒有進步！', '相似題');
            else add('focus', target.id, Math.max(SKILLS[target.id].lv[0], fl), reason, '重點練習');
            const second = needs[1]; if (second) add('similar', second.id, pickLevel(second, second.id), '「' + SKILLS[second.id].kid + '」也再練一題吧！', '相似題');
        }
        // 3) 挑戰（2 題）：已經獨立完成的能力往上一級；或下一個尚未探索的細項
        const rankIdx = function (v) { return SKILL_IDS.indexOf(v.id); };
        const chal = strong.filter(function (v) { return STATUS[v.status].rank >= 3; }).sort(function (a, b) {          // 還有往上空間的、比較進階的能力優先
            const ha = pickLevel(a, a.id) < SKILLS[a.id].lv[SKILLS[a.id].lv.length - 1] ? 1 : 0, hb = pickLevel(b, b.id) < SKILLS[b.id].lv[SKILLS[b.id].lv.length - 1] ? 1 : 0;
            return hb - ha || rankIdx(b) - rankIdx(a);
        });
        chal.slice(0, 2).forEach(function (c) { const hi = SKILLS[c.id].lv[SKILLS[c.id].lv.length - 1];
            add('challenge', c.id, Math.min(hi, pickLevel(c, c.id) + 1), SKILLS[c.id].kid + '越來越熟練了，要不要挑戰新的題目？', '適度挑戰'); });
        const fresh = SKILL_IDS.map(function (k) { return sum.skills[k]; }).filter(function (v) { return v.n === 0 && v.id !== 'wp_two' && SKILLS[v.id].prereq.every(function (p) { return sum.skills[p].n >= 3 && STATUS[sum.skills[p].status].rank >= 2; }); })[0];
        if (fresh) add('challenge', fresh.id, SKILLS[fresh.id].lv[0], '你已經準備好了，去看看新的「' + SKILLS[fresh.id].kid + '」！', '新的挑戰');
        const pool = seen.slice().sort(function (a, b) { return rankIdx(b) - rankIdx(a); }); let pi = 0;
        while (steps.length < 6 && pool.length) { const v = pool[pi++ % pool.length]; add('warmup', v.id, pickLevel(v, v.id), '再多練一點「' + SKILLS[v.id].kid + '」！', '練習'); }
        return { kind: 'personal', title: '今日冒險航線', intro: '依你最近的學習，幫你排好今天的航線。', steps: steps.slice(0, 10), due: due, minutes: Math.round(Math.min(10, Math.max(5, steps.length * 0.8))) };
    }

    /* ---------- 近期學習變化（給航海圖用） ---------- */
    function changes(model, nowMs) {
        const sum = summary(model, nowMs); const out = [];
        sum.islands.forEach(function (is) { is.skills.forEach(function (v) { if (v.trend !== null && v.trend >= 0.25) out.push({ skill: v.id, dir: 'up', kid: v.kid }); else if (v.trend !== null && v.trend <= -0.25) out.push({ skill: v.id, dir: 'down', kid: v.kid }); }); });
        return out;
    }

    return {
        VERSION: V, SKILLS: SKILLS, SKILL_IDS: SKILL_IDS, ISLAND_LIST: ISLAND_LIST, STATUS: STATUS, ERR_LIST: ERR_LIST, MISC: MISC, KEEP: KEEP, KEEP_IDS: KEEP_IDS,
        skillOf: skillOf, skillOfQuestion: skillOfQuestion, merge: merge, empty: empty, sanitize: sanitize, record: record, summary: summary, skillView: skillView, misconceptions: misconceptions,
        startLevel: startLevel, focusFor: focusFor, scaffoldAdvice: scaffoldAdvice, planRoute: planRoute, changes: changes, hash: hash, minOf: minOf, msOf: msOf
    };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = AdaptiveModel;
