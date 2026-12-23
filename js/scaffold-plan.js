/* =====================================================================
   階段 12：動態解題引導 —— 題目結構 → 步驟計畫（純邏輯，不碰畫面）
   ---------------------------------------------------------------------
   每一題都由「這一題自己的結構化資料」（params / steps / expression）即時生成計畫；
   不使用固定數字、不重播島嶼教學動畫、不用 eval、不呼叫外部服務。
   計畫是宣告式的步驟清單（scene + 一句短說明），由 scaffold-art / scaffold-player 畫出來；
   也由測試用「獨立的精確整數運算」逐步驗證。
   原則：
   1. 絕不顯示最後答案（畫面文字與標示的數字都不會等於答案；最後一步留給學生自己算）。
   2. 乘法依臺灣慣例：a×b＝「每組 a 個、共 b 組」（4×3 → 4＋4＋4）。
   3. 除法裸算式預設「等分除」（平均分一分），可切換「包含除」（每幾個分一組）；應用題依原題語意。
   4. 不支援的題型回傳 null（保留既有文字提示，不會出錯誤動畫）。
   ===================================================================== */
const ScaffoldPlan = (function () {
    'use strict';
    const VERSION = 1;
    const SYM = { '+': '＋', '-': '－', '*': '×', '/': '÷' };
    const MAX_DOTS = 90;          // 單一畫面可畫的物件上限（控制數量）
    const MAX_STEPS = 12;
    const ZH = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    const isInt = n => typeof n === 'number' && isFinite(n) && Math.floor(n) === n;

    // ---------- 工具 ----------
    function tensOnes(n) { return { t: Math.floor(n / 10), o: n % 10 }; }
    function step(cap, scene, facts) { return { cap: cap, scene: scene, facts: facts || [] }; }
    // 目前這一題的「答案」與「題目給的數字」：說明文字裡凡是「算出來的數字」若剛好等於答案，就改寫成不含數字的說法，
    // 避免畫面洩漏答案；題目本來就有的數字（例如 4－2＝2 的 2）不算洩漏。
    let CUR = null;
    let LAST_ERR = '';   // 最近一次 build 失敗的原因（測試與除錯用）
    function sn(n) { return (CUR && n === CUR.ans && CUR.ops.indexOf(n) < 0) ? '幾' : String(n); }

    // ---------- 單步驟概念簽章（遷移題 / 錯題相似題用：同概念、不同數字） ----------
    // 應用題語意表：依「模板編號」查結構，而不是比對關鍵字
    const WP_KIND = {
        '+': ['join', 'join', 'join', 'combine', 'join'],
        '-': ['take', 'take', 'take', 'compare', 'take'],
        '*': ['groups', 'groups', 'groups', 'groups', 'groups'],
        '/': ['share', 'pack', 'share', 'pack', 'pack']       // share＝等分除；pack＝包含除
    };
    // 備援用的固定四題（題庫產生器驗證失敗時才會出現，tpl = -1）：句型固定，語意也固定
    const FIXED_KIND = { '+': 'join', '-': 'take', '*': 'groups', '/': 'share' };
    function wpKind(op, idx) { return idx === -1 ? FIXED_KIND[op] : (WP_KIND[op] || [])[idx]; }
    const WP_ROLES = {
        join: ['原本有', '又增加'], combine: ['第一份有', '第二份有'], take: ['原本有', '拿走'], compare: ['比較多的有', '比較少的有'],
        groups: ['每組有', '有幾組'], share: ['全部有', '平分成幾份'], pack: ['全部有', '每組裝幾個']
    };

    function opOf(q) {
        const t = q.template_id || '';
        if (t === 'ADD_BASIC') return '+'; if (t === 'SUB_BASIC') return '-'; if (t === 'MUL_BASIC') return '*'; if (t === 'DIV_BASIC') return '/';
        return null;
    }

    function concept(q) {
        if (!q || !q.template_id) return null;
        const p = q.params || {}; const t = q.template_id;
        try {
            if (t === 'ADD_BASIC') { const a = p.a, b = p.b; if (a <= 10 && b <= 10 && a + b <= 10) return 'add:merge'; return (a % 10 + b % 10 >= 10) ? 'add:carry' : 'add:nocarry'; }
            if (t === 'SUB_BASIC') { const a = p.a, b = p.b; if (a <= 10) return 'sub:take'; return (a % 10 < b % 10) ? 'sub:borrow' : 'sub:noborrow'; }
            if (t === 'MUL_BASIC') return 'mul:groups';
            if (t === 'DIV_BASIC') return (p.a % p.b === 0) ? 'div:share' : 'div:remainder';
            if (/^WP_(ADD|SUB|MUL|DIV)$/.test(t) && q.isWord && !q.isTwoStep) {
                const op = p.op, idx = p.tpl;
                const kind = wpKind(op, idx); if (!kind) return null; return 'wp:' + op + ':' + kind;
            }
            if (/^WP2_/.test(t) && q.isTwoStep) return 'wp2:' + t;
            if (q.island === '四則運算島' || /^(LR_|MD_|PAREN|PR_|OR_)/.test(t) || (q.expression && /\d/.test(q.expression) && q.island === '四則運算島')) return 'order:' + t;
        } catch (e) { return null; }
        return null;
    }

    // ---------- 表達式逐步追蹤（獨立的安全解析，不用 eval） ----------
    function tokenize(expr) {
        const parts = String(expr).replace(/[（]/g, ' ( ').replace(/[）]/g, ' ) ').trim().split(/\s+/);
        const out = [];
        for (const s of parts) {
            if (/^\d+$/.test(s)) out.push({ k: 'n', v: parseInt(s, 10) });
            else if (s === '(' || s === ')') out.push({ k: s });
            else if (s === '+' || s === '＋') out.push({ k: 'o', v: '+' });
            else if (s === '-' || s === '－') out.push({ k: 'o', v: '-' });
            else if (s === '×' || s === '*') out.push({ k: 'o', v: '*' });
            else if (s === '÷' || s === '/') out.push({ k: 'o', v: '/' });
            else return null;
        }
        return out;
    }
    function applyOp(op, x, y) {
        if (op === '+') return x + y; if (op === '-') return (x - y >= 0) ? x - y : null; if (op === '*') return x * y;
        if (op === '/') return (y !== 0 && x % y === 0) ? x / y : null; return null;
    }
    // 回傳 { steps:[{i,x,op,y,r,why,paren}], tokensAt:[每一步開始時的 token 陣列] }；任何不合法（除以0、不整除、負數、小數、括號不成對）→ null
    function traceExpr(tokens) {
        let cur = tokens.map(t => Object.assign({}, t)); const steps = [], snaps = [];
        let guard = 0;
        while (guard++ < 40) {
            // 去掉「只包一個數字」的括號
            let changed = true; while (changed) { changed = false; for (let i = 0; i + 2 < cur.length; i++) { if (cur[i].k === '(' && cur[i + 1].k === 'n' && cur[i + 2].k === ')') { cur.splice(i + 2, 1); cur.splice(i, 1); changed = true; break; } } }
            if (cur.length === 1 && cur[0].k === 'n') return { steps: steps, snaps: snaps, value: cur[0].v };
            // 找最內層括號
            let lo = 0, hi = cur.length - 1, inParen = false;
            for (let i = 0; i < cur.length; i++) { if (cur[i].k === '(') { lo = i + 1; inParen = true; } if (cur[i].k === ')' && inParen && hi === cur.length - 1) { hi = i - 1; break; } }
            if (inParen && hi < lo) return null;
            let pick = -1, why = 'addsub';
            for (let i = lo; i <= hi; i++) if (cur[i].k === 'o' && (cur[i].v === '*' || cur[i].v === '/')) { pick = i; why = 'muldiv'; break; }
            if (pick < 0) for (let i = lo; i <= hi; i++) if (cur[i].k === 'o') { pick = i; break; }
            if (pick < 1 || pick + 1 > hi || cur[pick - 1].k !== 'n' || cur[pick + 1].k !== 'n') return null;
            const x = cur[pick - 1].v, y = cur[pick + 1].v, op = cur[pick].v, r = applyOp(op, x, y);
            if (r === null || !isInt(r)) return null;
            // 判斷這一步為什麼先算
            const sameLevelOps = []; for (let i = lo; i <= hi; i++) if (cur[i].k === 'o') sameLevelOps.push(cur[i].v);
            const hasMD = sameLevelOps.some(o => o === '*' || o === '/'), hasAS = sameLevelOps.some(o => o === '+' || o === '-');
            let reason = inParen ? 'paren' : (hasMD && hasAS ? 'muldiv' : (sameLevelOps.length > 1 ? 'ltr' : 'only'));
            if (inParen && sameLevelOps.length > 1) reason = (hasMD && hasAS) ? 'paren-muldiv' : 'paren-ltr';
            snaps.push(cur.map(t => Object.assign({}, t)));
            steps.push({ i: pick, x: x, op: op, y: y, r: r, why: reason, paren: inParen });
            cur.splice(pick - 1, 3, { k: 'n', v: r });
        }
        return null;
    }

    // ---------- 階段 12.1：具體物件（skin）----------
    // 依題目自己的文字與句型找出「物品、容器、角色」；找不到就是 null（改用中性代幣或原本的圓點圖）。
    // 不為任何一道題目單獨設計：同一張對照表，換題目就換結果。
    const ITEM_VOCAB = [['故事書', 'book', '本'], ['橡皮擦', 'eraser', '個'], ['糖果', 'candy', '顆'], ['貼紙', 'sticker', '張'], ['鉛筆', 'pencil', '枝'], ['蘋果', 'apple', '顆'], ['彈珠', 'marble', '顆'],
        ['氣球', 'balloon', '個'], ['餅乾', 'cookie', '塊'], ['卡片', 'card', '張'], ['積木', 'block', '塊'], ['貝殼', 'shell', '個'], ['座位', 'seat', '個'], ['本書', 'book', '本']];
    const NAME_VOCAB = ['小明', '小華', '小美', '阿傑', '小安', '小如', '大雄', '小芸', '阿宏', '小語', '老師'];
    // 單步驟應用題：每個句型的「容器／接收者」（依句型編號，不是比對文字）
    const WP_GROUP_CONT = ['box', 'plate', 'day', 'row', 'bag'];                // 乘法：一盒／每個盤子／每天／每排／每個袋子
    const WP_SHARE_RECV = ['people', null, 'box'];                               // 等分除：平分給人／（pack）／平均放進盒子
    const WP_PACK_TAG = [null, 'bag', null, 'car', 'person'];                    // 包含除：裝成一袋／每輛車坐／分給幾個人
    const BASIC_THEMES = { add: ['apple', 'shell', 'star', 'cookie'], sub: ['apple', 'shell', 'cookie', 'star'], div: ['candy', 'shell', 'cookie', 'star'] };
    const MUL_THEMES = [['pot', 'flower'], ['basket', 'apple'], ['chest', 'star'], ['plate', 'cookie'], ['bag', 'candy']];
    function pickBy(list, n) { return list[Math.abs(n) % list.length]; }
    function skinOf(q) {
        try {
            if (!q || !q.params) return null; const t = q.template_id || ''; const p = q.params;
            if (t === 'ADD_BASIC' || t === 'SUB_BASIC') return { item: pickBy(BASIC_THEMES[t === 'ADD_BASIC' ? 'add' : 'sub'], p.a * 3 + p.b), noun: null, unit: '個', names: [], basic: true };
            if (t === 'MUL_BASIC') { const m = pickBy(MUL_THEMES, p.a * 7 + p.b); return { item: m[1], noun: null, unit: '個', names: [], cont: m[0], basic: true }; }
            if (t === 'DIV_BASIC') return { item: pickBy(BASIC_THEMES.div, p.a * 5 + p.b), noun: null, unit: '個', names: [], recv: 'people', tag: 'bag', cont: 'plate', basic: true };
            if (/^WP_(ADD|SUB|MUL|DIV)$/.test(t) || /^WP2_/.test(t)) {
                const text = String(q.storyText || q.expression || ''); let item = null, noun = null, vu = q.unit || '個';
                for (let i = 0; i < ITEM_VOCAB.length; i++) if (text.indexOf(ITEM_VOCAB[i][0]) >= 0) { item = ITEM_VOCAB[i][1]; noun = ITEM_VOCAB[i][0] === '本書' ? '書' : ITEM_VOCAB[i][0]; break; }
                const found = []; NAME_VOCAB.forEach(function (nm) { const k = text.indexOf(nm); if (k >= 0) found.push([k, nm]); }); found.sort(function (x, y) { return x[0] - y[0]; });
                if (['袋', '輛', '人', '組', '盒'].indexOf(vu) >= 0) vu = '個';
                const sk = { item: item, noun: noun, unit: vu, names: found.map(function (x) { return x[1]; }).slice(0, 2), basic: false };
                if (!q.isTwoStep && /^WP_/.test(t)) {
                    const op = p.op, idx = p.tpl;
                    if (op === '*') sk.cont = idx === -1 ? 'box' : WP_GROUP_CONT[idx];
                    else if (op === '/') {
                        const kind = wpKind(op, idx);
                        if (kind === 'share') sk.recv = idx === -1 ? 'people' : WP_SHARE_RECV[idx];
                        else { sk.tag = idx === -1 ? 'bag' : WP_PACK_TAG[idx]; if (idx === 3) { sk.item = 'person'; sk.noun = '人'; } }
                    }
                }
                return sk;
            }
        } catch (e) { return null; }
        return null;
    }
    const OBJ_MAX = 24;   // 單一堆物件的上限（再多就改用十格板／位值模型，避免擠成一團難以點數）
    // 物件場景：k＝種類；fb＝找不到物件素材時退回的「原本的圓點圖」場景；nums＝這個畫面會印出來的數字（驗證「不洩漏答案」用）
    function ob(k, props, fb, nums) { return Object.assign({ type: 'o', k: k, fb: fb, nums: nums || [] }, props || {}); }

    // ---------- 各題型 ----------
    function dotsScene(piles, extra) { return Object.assign({ type: 'dots', piles: piles }, extra || {}); }

    function planAdd(q) {
        const a = q.params.a, b = q.params.b, ans = a + b; const A = tensOnes(a), B = tensOnes(b);
        const c = concept(q); const st = [];
        if (c === 'add:merge') {
            if (a > MAX_DOTS || b > MAX_DOTS) return null;
            const A1 = dotsScene([{ n: a, tone: 0 }]), A2 = dotsScene([{ n: a, tone: 0 }, { n: b, tone: 1 }]), A3 = dotsScene([{ n: a, tone: 0 }, { n: b, tone: 1 }], { merge: true });
            const oA = { n: a, label: a + ' 個' }, oB = { n: b, label: b + ' 個' };
            st.push(step('先看第一堆：有 ' + a + ' 個。', ob('piles', { piles: [oA], phase: 'show' }, A1, [a]), []));
            st.push(step('再看第二堆：有 ' + b + ' 個，它們飄過來了。', ob('piles', { piles: [oA, oB], phase: 'arrive' }, A2, [a, b]), []));
            st.push(step('把兩堆合在一起，就是「加法」。', ob('piles', { piles: [oA, oB], phase: 'merge' }, A3, [a, b]), []));
            st.push(step('合起來一共有幾個？數數看，再回去作答。', ob('piles', { piles: [oA, oB], phase: 'merge' }, A3, [a, b]), []));
            return { kind: 'add:merge', steps: st, interact: { type: 'merge', a: a, b: b } };
        }
        if (c === 'add:nocarry') {
            st.push(step(a + ' 是 ' + A.t + ' 個十和 ' + A.o + ' 個一。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }] }));
            st.push(step(b + ' 是 ' + B.t + ' 個十和 ' + B.o + ' 個一。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }, { t: B.t, o: B.o, tone: 1, tag: String(b) }] }));
            st.push(step('個位和個位合起來：' + A.o + '＋' + B.o + '，湊不到十，不用進位。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }, { t: B.t, o: B.o, tone: 1, tag: String(b) }], hiCol: 'o' }, [{ op: '+', x: A.o, y: B.o, r: A.o + B.o }]));
            st.push(step('十位和十位合起來：' + A.t + ' 個十和 ' + B.t + ' 個十。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }, { t: B.t, o: B.o, tone: 1, tag: String(b) }], hiCol: 't' }, [{ op: '+', x: A.t, y: B.t, r: A.t + B.t }]));
            st.push(step('十位、個位各合起來，再合成一個數，回去作答。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }, { t: B.t, o: B.o, tone: 1, tag: String(b) }], hiCol: 'both', merge: true }));
            return { kind: 'add:nocarry', steps: st, interact: { type: 'place-merge', A: A, B: B } };
        }
        // 進位：先看個位（湊十），再把 1 個十放到十位
        const uA = A.o, uB = B.o, need = 10 - uA, left = uB - need;
        st.push(step(a + ' 是 ' + A.t + ' 個十和 ' + A.o + ' 個一，' + b + ' 是 ' + B.t + ' 個十和 ' + B.o + ' 個一。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }, { t: B.t, o: B.o, tone: 1, tag: String(b) }] }));
        st.push(step('先看個位：' + uA + '＋' + uB + '。', { type: 'tenframe', a: uA, b: uB, moved: 0 }, [{ op: '+', x: uA, y: uB, r: uA + uB }]));
        st.push(step('從 ' + uB + ' 裡拿 ' + need + ' 個給 ' + uA + '，剛好湊成 10。', { type: 'tenframe', a: uA, b: uB, moved: need }, [{ op: '+', x: uA, y: need, r: 10 }]));
        st.push(step('湊成 10，滿十就換成 1 個十；個位還剩 ' + sn(left) + ' 個。', { type: 'tenframe', a: uA, b: uB, moved: need, bundle: true }, [{ op: '-', x: uB, y: need, r: left }]));
        if (a >= 10 || b >= 10) {
            st.push(step('把這 1 個十放到十位，這就是「進位」。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }, { t: B.t, o: B.o, tone: 1, tag: String(b) }], carry: true }));
            st.push(step('十位有哪些？ ' + A.t + ' 個十、' + B.t + ' 個十，還有進位的 1 個十。換你把十位算出來。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }, { t: B.t, o: B.o, tone: 1, tag: String(b) }], carry: true, hiCol: 't' }, [{ op: '+', x: A.t, y: B.t, r: A.t + B.t }]));
        } else {
            st.push(step('10 再加上剩下的 ' + sn(left) + ' 個，就是答案囉。換你算算看。', { type: 'tenframe', a: uA, b: uB, moved: need, bundle: true }));
        }
        return { kind: 'add:carry', steps: st, interact: { type: 'makeTen', a: uA, b: uB, need: need, left: left } };
    }

    function planSub(q) {
        const a = q.params.a, b = q.params.b; const A = tensOnes(a), B = tensOnes(b); const c = concept(q); const st = [];
        if (c === 'sub:take') {
            if (a > MAX_DOTS) return null;
            const T1 = dotsScene([{ n: a, tone: 0 }]), T2 = dotsScene([{ n: a, tone: 0, crossed: b }]), T3 = dotsScene([{ n: a, tone: 0, crossed: b, hideCrossed: true }]);
            st.push(step('一開始有 ' + a + ' 個。', ob('take', { n: a, take: b, phase: 'all', label: a + ' 個' }, T1, [a]), []));
            st.push(step('要拿走 ' + b + ' 個，看它們離開。', ob('take', { n: a, take: b, phase: 'mark', label: '拿走 ' + b + ' 個' }, T2, [a, b]), []));
            st.push(step('拿走的位置空出來了，留下來的就是還剩下的。', ob('take', { n: a, take: b, phase: 'rest', label: '' }, T3, [a, b]), []));
            st.push(step('還剩幾個？數數看，再回去作答。', ob('take', { n: a, take: b, phase: 'rest', label: '' }, T3, [a, b]), []));
            return { kind: 'sub:take', steps: st, interact: { type: 'cross', n: a, k: b } };
        }
        if (c === 'sub:noborrow') {
            st.push(step(a + ' 是 ' + A.t + ' 個十和 ' + A.o + ' 個一。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }] }));
            st.push(step('要減 ' + b + '：拿走 ' + B.t + ' 個十和 ' + B.o + ' 個一。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a), ct: B.t, co: B.o }] }));
            st.push(step('個位夠減：' + A.o + ' 個一拿走 ' + B.o + ' 個，不用借。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a), ct: 0, co: B.o }], hiCol: 'o' }, [{ op: '-', x: A.o, y: B.o, r: A.o - B.o }]));
            st.push(step('十位：' + A.t + ' 個十拿走 ' + B.t + ' 個。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a), ct: B.t, co: B.o }], hiCol: 't' }, [{ op: '-', x: A.t, y: B.t, r: A.t - B.t }]));
            st.push(step('剩下的十位和個位合起來，就是還剩下的數。回去作答。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a), ct: B.t, co: B.o, hideCrossed: true }], hiCol: 'both' }));
            return { kind: 'sub:noborrow', steps: st, interact: { type: 'place-cross', A: A, B: B } };
        }
        // 借位：個位不夠減，把 1 個十拆成 10 個一
        const ones2 = A.o + 10;
        st.push(step(a + ' 是 ' + A.t + ' 個十和 ' + A.o + ' 個一。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }] }));
        st.push(step('要減 ' + b + '，先看個位：' + A.o + ' 個一不夠拿走 ' + B.o + ' 個。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a) }], hiCol: 'o', need: B.o }));
        st.push(step('把 1 個十拆開，變成 10 個一。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a), brk: true }], hiCol: 't' }, [{ op: '+', x: A.o, y: 10, r: ones2 }]));
        st.push(step('現在個位有 ' + sn(ones2) + ' 個一，十位剩 ' + sn(A.t - 1) + ' 個十。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a), brk: true, settled: true }], hiCol: 'both' }, [{ op: '-', x: A.t, y: 1, r: A.t - 1 }]));
        st.push(step('接下來個位拿走 ' + B.o + ' 個，十位拿走 ' + B.t + ' 個。換你算算看。', { type: 'place', rows: [{ t: A.t, o: A.o, tone: 0, tag: String(a), brk: true, settled: true, ct: B.t, co: B.o }], hiCol: 'both' }, [{ op: '-', x: ones2, y: B.o, r: ones2 - B.o }, { op: '-', x: A.t - 1, y: B.t, r: A.t - 1 - B.t }]));
        return { kind: 'sub:borrow', steps: st, interact: { type: 'borrow', A: A, B: B } };
    }

    // 乘法：a×b＝每組 a 個、共 b 組（臺灣慣例）
    function planMul(q, a, b, ctx) {
        ctx = ctx || {};
        if (!isInt(a) || !isInt(b) || a < 1 || b < 1 || a * b > MAX_DOTS) return null;
        const st = []; const sums = []; for (let i = 0; i < b; i++) sums.push(a); const addExpr = sums.join('＋');
        const useArray = !(a <= 6 && b <= 6);
        const sk = skinOf(q); const useObj = !useArray && !!(sk && sk.cont);
        const G = function (count, extra) { const fb = Object.assign({ type: 'groups', each: a, count: count }, extra && extra.fb || {}); return useObj ? ob('groups', Object.assign({ each: a, count: count, cont: sk.cont }, extra && extra.o || {}), fb, [a, count].concat(extra && extra.nums || [])) : fb; };
        st.push(step('每 1 組有 ' + a + ' 個。', G(1)));
        st.push(step('一共有 ' + b + ' 組。', G(b)));
        if (!useArray) st.push(step('每組都是 ' + a + ' 個，' + b + ' 組一起想：' + addExpr + '。', G(b, { fb: { expr: addExpr, labels: [a] }, o: { expr: addExpr }, nums: [a] }), [{ op: '*', x: a, y: b, r: a * b }]));
        else st.push(step('排整齊：' + b + ' 列，每列 ' + a + ' 個，也可以想成 ' + b + ' 個 ' + a + ' 相加。', { type: 'array', rows: b, cols: a }, [{ op: '*', x: a, y: b, r: a * b }]));
        st.push(step('「' + a + ' × ' + b + '」就是「每組 ' + a + ' 個，共 ' + b + ' 組」。一共有幾個？回去作答。', useArray ? { type: 'array', rows: b, cols: a } : G(b)));
        return { kind: 'mul:groups', steps: st, interact: { type: 'buildGroups', each: a, count: b } };
    }

    // 除法：等分除（平均分一分）／包含除（每幾個分一組）
    function planDiv(q, a, b, mode, ctx) {
        ctx = ctx || {};
        if (!isInt(a) || !isInt(b) || b < 1 || a < 1 || a > MAX_DOTS) return null;
        const quo = Math.floor(a / b), rem = a % b; const st = [];
        if (quo < 1) return null;
        const sk = skinOf(q);
        if (mode === 'pack') {
            const useObj = !!sk && a <= 40 && b <= 8;
            const C = function (circled, extra) { const fb = Object.assign({ type: 'circle', items: a, size: b, circled: circled }, extra || {}); if (extra && extra.full) delete fb.full; const oc = (extra && extra.full && quo <= 6) ? quo : circled; return useObj ? ob('pack', Object.assign({ items: a, size: b, circled: oc, tag: sk.tag || 'bag' }, extra || {}, { more: quo > 6 }), fb, [a, b].concat(extra && extra.rem != null ? [extra.rem] : [])) : fb; };
            st.push(step('全部有 ' + a + ' 個。', C(0)));
            st.push(step('每 ' + b + ' 個分成一組，先圈出第一組。', C(1), []));
            if (quo >= 2) st.push(step('再圈第二組，一直圈到不夠一組為止。', C(2, { more: quo > 2 }), []));
            if (rem > 0) st.push(step('最後剩下 ' + sn(rem) + ' 個，不夠一組。', C(Math.min(2, quo), { more: quo > 2, rem: rem, full: true }), [{ op: '-', x: a, y: quo * b, r: rem }]));
            st.push(step('數一數，一共圈出幾組？回去作答。', C(Math.min(2, quo), { more: quo > 2, rem: rem, ask: true, full: true })));
            return { kind: 'div:pack', steps: st, interact: { type: 'circle', items: a, size: b }, alt: 'share', mode: 'pack' };
        }
        // 小數量：真的一輪一輪發給每個角色／盤子，最後可以數一份有幾個；數量大就只示範第一輪（原本的畫法）
        const useObj = !!sk && a <= 36 && b <= 8 && quo <= 6;
        const SH = function (round, extra) { const fb = Object.assign({ type: 'share', items: a, plates: b, round: Math.min(round, 1), showPlates: true }, extra && extra.fb || {}); return useObj ? ob('share', Object.assign({ items: a, plates: b, round: round, showPlates: true, recv: sk.recv || 'plate', cont: sk.cont || 'plate' }, extra && extra.o || {}), fb, [a, b].concat(extra && extra.nums || [])) : fb; };
        const fb0 = { type: 'share', items: a, plates: b, round: 0 };
        st.push(step('全部有 ' + a + ' 個。', useObj ? ob('share', { items: a, plates: b, round: 0, showPlates: false }, fb0, [a, b]) : fb0));
        st.push(step('要平均分給 ' + b + ' 份，每一份要一樣多。', SH(0)));
        st.push(step(quo > 1 ? '輪流發：每一份先拿一個。' : '輪流發：每一份拿一個。', SH(1)));
        if (rem > 0) st.push(step('一直發到不夠再發一輪為止，剩下 ' + sn(rem) + ' 個。', SH(quo, { fb: { more: true, rem: rem }, o: { rem: rem }, nums: [rem] }), [{ op: '-', x: a, y: quo * b, r: rem }]));
        else st.push(step('一直輪流發，直到全部發完。', SH(quo, { fb: { round: Math.min(1, quo - 1), more: true } })));
        st.push(step('每一份有幾個？回去作答。', SH(quo, { fb: { round: Math.min(1, quo - 1), more: true, rem: rem, ask: true }, o: { rem: rem }, nums: rem ? [rem] : [] })));
        return { kind: 'div:share', steps: st, interact: { type: 'deal', items: a, plates: b }, alt: 'pack', mode: 'share' };
    }

    // 四則運算：安全表達式追蹤
    function planExpr(q, tokens, labelMap) {
        const tr = traceExpr(tokens); if (!tr || tr.steps.length < 1 || tr.steps.length > 8) return null;
        const st = []; const tk = tokens.map(t => Object.assign({}, t));
        const total = tr.steps.length;
        st.push(step('先看整個算式，想想要先算哪裡。', { type: 'expr', tokens: tk, hi: [] }));
        const WHY = { paren: '括號裡面要先算。', muldiv: '先乘除，後加減。', ltr: '同一級的運算，由左往右算。', only: '只剩這一步。', 'paren-muldiv': '括號裡面也是先乘除後加減。', 'paren-ltr': '括號裡同一級的運算，由左往右。' };
        tr.steps.forEach(function (s, i) {
            const snap = tr.snaps[i]; const last = (i === total - 1);
            const cap = (last ? '最後一步：' : '第' + ZH[i + 1] + '步：') + s.x + SYM[s.op] + s.y + '。' + (WHY[s.why] || '') + (last ? '換你算算看。' : '');
            st.push(step(cap, { type: 'expr', tokens: snap, hi: [s.i - 1, s.i, s.i + 1], showResult: last ? null : s.r }, [{ op: s.op, x: s.x, y: s.y, r: s.r }]));
        });
        return { kind: 'order', steps: st, interact: { type: 'order', tokens: tk, trace: tr.steps } };
    }


    // 單步驟應用題的「具體物件」版：角色＋題目裡真正出現的物品；數量太大或做不出對應就回傳 null（沿用原本的條件卡＋模型）
    function planWordObjects(q, sk, kind, a, b, roles, chips) {
        if (!sk) return null; const op = q.params.op; const st = []; const n0 = sk.names[0] || null;
        const lab = function (n) { return n + ' ' + (sk.unit || '個'); };
        const who = n0 ? n0 : '你';
        const mk = function (kindName, props, fb, nums) { return ob(kindName, props, fb, nums); };
        let plan = null; const interact = { type: 'wpmodel', kind: kind, chips: chips, op: op };
        if (kind === 'join' || kind === 'combine') {
            if (a > 20 || b > 20 || a + b > 30) return null;
            const A1 = dotsScene([{ n: a, tone: 0 }]), A2 = dotsScene([{ n: a, tone: 0 }, { n: b, tone: 1 }]), A3 = dotsScene([{ n: a, tone: 0 }, { n: b, tone: 1 }], { merge: true });
            const two = kind === 'combine' && sk.names.length >= 2; const oA = { n: a, label: lab(a) }, oB = { n: b, label: lab(b) };
            const pp = function (arr, phase) { return { piles: arr, phase: phase, actors: two ? 2 : 1 }; };
            st.push(step(kind === 'join' ? '先看原本有的：' + roles[0] + ' ' + a + ' ' + (sk.unit || '個') + '。' : '先看第一個人的：' + a + ' ' + (sk.unit || '個') + '。', mk('piles', pp([oA], 'show'), A1, [a]), []));
            st.push(step(kind === 'join' ? '又增加了 ' + b + ' ' + (sk.unit || '個') + '，它們飄過來了。' : '再看第二個人的：' + b + ' ' + (sk.unit || '個') + '。', mk('piles', pp([oA, oB], 'arrive'), A2, [a, b]), []));
            st.push(step(kind === 'join' ? '「又增加」要把兩部分合起來，用加法。' : '兩個人的合起來，用加法。', mk('piles', pp([oA, oB], 'merge'), A3, [a, b]), []));
            st.push(step((kind === 'join' ? '合起來一共有幾' + (q.unit || '個') + '？' : '兩份合起來是多少？') + ' 想好了就回去作答。', mk('piles', pp([oA, oB], 'merge'), A3, [a, b]), []));
        } else if (kind === 'take') {
            if (a > 24) return null;
            const T1 = dotsScene([{ n: a, tone: 0 }]), T2 = dotsScene([{ n: a, tone: 0, crossed: b }]), T3 = dotsScene([{ n: a, tone: 0, crossed: b, hideCrossed: true }]);
            st.push(step('先看原本有的：' + a + ' ' + (sk.unit || '個') + '。', mk('take', { n: a, take: b, phase: 'all', label: lab(a) }, T1, [a]), []));
            st.push(step('要拿走 ' + b + ' ' + (sk.unit || '個') + '，看它們離開。', mk('take', { n: a, take: b, phase: 'mark', label: '拿走 ' + b + ' ' + (sk.unit || '個') }, T2, [a, b]), []));
            st.push(step('「拿走」要從原本的裡面去掉一部分，用減法。', mk('take', { n: a, take: b, phase: 'rest', label: '' }, T3, [a, b]), []));
            st.push(step('去掉之後還剩下多少？ 想好了就回去作答。', mk('take', { n: a, take: b, phase: 'rest', label: '' }, T3, [a, b]), []));
        } else if (kind === 'compare') {
            if (a > 14 || b > 14) return null;
            const bars = { type: 'bars', rows: [{ label: '較多', n: a }, { label: '較少', n: b }], diff: true };
            st.push(step('先看' + (sk.names[0] || '第一個人') + '有 ' + a + ' ' + (sk.unit || '個') + '。', mk('compare', { a: a, b: b, pair: false, showB: false }, { type: 'bars', rows: [{ label: '較多', n: a }], diff: false }, [a]), []));
            st.push(step('再看' + (sk.names[1] || '另一個人') + '有 ' + b + ' ' + (sk.unit || '個') + '，兩排上下對齊。', mk('compare', { a: a, b: b, pair: false, showB: true }, bars, [a, b]), []));
            st.push(step('一個對一個配好，多出來的部分就是「差」，用減法。', mk('compare', { a: a, b: b, pair: true, showB: true }, bars, [a, b]), []));
            st.push(step('多出來的部分是多少？ 想好了就回去作答。', mk('compare', { a: a, b: b, pair: true, showB: true }, bars, [a, b]), []));
        } else if (kind === 'groups') {
            if (a > 6 || b > 8 || !sk.cont) return null;
            const pl = planMul(q, a, b); if (!pl) return null;
            const G = function (count) { return mk('groups', { each: a, count: count, cont: sk.cont }, { type: 'groups', each: a, count: count }, [a, count]); };
            st.push(step('先看一組：每組有 ' + a + ' 個。', G(1), []));
            st.push(step('一共有 ' + b + ' 組，每一組都一樣多。', G(b), []));
            st.push(step('每組 ' + a + ' 個、共 ' + b + ' 組，要把每一組都算進去，用乘法。', G(b), [{ op: '*', x: a, y: b, r: a * b }]));
            st.push(step('全部合起來是多少？ 想好了就回去作答。', G(b), []));
        } else if (kind === 'share') {
            if (a > 36 || b > 8 || Math.floor(a / b) > 6 || a % b !== 0) return null;
            const quo = a / b;
            const useCrew = sk.recv === 'people';
            const SH = function (round, show) { return mk('share', { items: a, plates: b, round: round, showPlates: show, recv: sk.recv || 'plate', cont: sk.recv === 'box' ? 'box' : 'plate', recvNames: [] }, { type: 'share', items: a, plates: b, round: Math.min(round, 1), showPlates: show }, [a, b]); };
            st.push(step('先看全部：' + a + ' ' + (sk.unit || '個') + '。', SH(0, false), []));
            st.push(step('要「平均分」給 ' + b + (useCrew ? ' 個人' : ' 份') + '，每一份一樣多，用除法。', SH(0, true), [{ op: '/', x: a, y: b, r: a / b }]));
            st.push(step('輪流發：每一份先拿一個，一直發到全部發完。', SH(quo, true), []));
            st.push(step('每一份有多少？ 想好了就回去作答。', SH(quo, true), []));
        } else if (kind === 'pack') {
            if (a > 40 || b > 8) return null; const quo = Math.floor(a / b); if (quo < 1) return null;
            const tag = sk.tag || 'bag';
            const P = function (circled, extra) { const oc = (extra && extra.full && quo <= 6) ? quo : circled; return mk('pack', { items: a, size: b, circled: oc, tag: tag, more: quo > 6 }, { type: 'circle', items: a, size: b, circled: circled, more: quo > 2 }, [a, b]); };
            st.push(step('先看全部：' + a + ' ' + (sk.unit || '個') + '。', P(0), []));
            st.push(step('每 ' + b + ' 個分成一組，先圈出第一組。', P(1), []));
            st.push(step('每 ' + b + ' 個分成一組，看能分成幾組，用除法。', P(Math.min(2, quo), { full: true }), [{ op: '/', x: a, y: b, r: Math.floor(a / b) }]));
            st.push(step('可以分成幾組？ 想好了就回去作答。', P(Math.min(2, quo), { full: true }), []));
        } else return null;
        return { kind: 'wp:' + op + ':' + kind, steps: st, interact: interact };
    }


    // 數量大、排不下物件的應用題：角色＋物品圖示＋數量關係圖（線段／分成幾份）。不為了「可愛」硬塞幾十個物件。
    function planWordBars(q, sk, kind, a, b, roles, chips) {
        if (!sk) return null; const op = q.params.op; const un = sk.unit || '個'; const st = [];
        const sc = function (ph) { return ob('wpbar', { kind: kind, a: a, b: b, phase: ph }, { type: 'story', chips: chips.slice(0, ph >= 1 ? 2 : 1), kind: kind }, ph >= 1 ? [a, b] : [a]); };
        let c, f = [];
        if (kind === 'join') c = ['先看原本有的：' + a + ' ' + un + '，畫成一段線。', '又增加了 ' + b + ' ' + un + '，再接上一段。', '「又增加」要把兩部分合起來，用加法。', '合起來一共有幾' + (q.unit || '個') + '？ 想好了就回去作答。'];
        else if (kind === 'combine') c = ['先看第一個人的：' + a + ' ' + un + '。', '再看第二個人的：' + b + ' ' + un + '，接在後面。', '兩個人的合起來，用加法。', '兩份合起來是多少？ 想好了就回去作答。'];
        else if (kind === 'take') { if (a < b) return null; c = ['先看原本有的：' + a + ' ' + un + '，畫成一段線。', '要拿走 ' + b + ' ' + un + '，這一段拿掉。', '「拿走」要從原本的裡面去掉一部分，用減法。', '去掉之後還剩下多少？ 想好了就回去作答。']; }
        else if (kind === 'compare') { if (a < b) return null; c = ['先看第一個人有 ' + a + ' ' + un + '。', '再看另一個人有 ' + b + ' ' + un + '，兩條線對齊左邊。', '多出來的那一段就是「差」，用減法。', '多出來的部分是多少？ 想好了就回去作答。']; }
        else if (kind === 'groups') { c = ['先看一組：每組有 ' + a + ' ' + un + '。', '一共有 ' + b + ' 組，每一組都一樣多。', '每組 ' + a + '、共 ' + b + ' 組，要把每一組都算進去，用乘法。', '全部合起來是多少？ 想好了就回去作答。']; f = [null, null, { op: '*', x: a, y: b, r: a * b }, null]; }
        else if (kind === 'share') { c = ['先看全部：' + a + ' ' + un + '，畫成一段線。', '要「平均分」成 ' + b + ' 份，每一份一樣長。', '要平均分給 ' + b + ' 份，每一份一樣多，用除法。', '每一份有多少？ 想好了就回去作答。']; f = [null, null, a % b === 0 ? { op: '/', x: a, y: b, r: a / b } : null, null]; }
        else if (kind === 'pack') { if (a < b) return null; c = ['先看全部：' + a + ' ' + un + '，畫成一段線。', '每 ' + b + ' 個分成一組，一組一組切開。', '每 ' + b + ' 個分成一組，看能分成幾組，用除法。', '可以分成幾組？ 想好了就回去作答。']; f = [null, null, a % b === 0 ? { op: '/', x: a, y: b, r: a / b } : null, null]; }
        else return null;
        c.forEach(function (cap, i) { st.push(step(cap, sc(i), f[i] ? [f[i]] : [])); });
        return { kind: 'wp:' + op + ':' + kind, steps: st, interact: { type: 'wpmodel', kind: kind, chips: chips, op: op } };
    }

    // 單步驟應用題
    function planWord(q) {
        const p = q.params, op = p.op, idx = p.tpl; const kind = wpKind(op, idx); if (!kind) return null;
        const a = p.a, b = p.b; const roles = WP_ROLES[kind]; const u = (q.unit || '') && (op === '+' || op === '-') ? q.unit : '';
        const chips = [{ role: roles[0], n: a, u: u }, { role: roles[1], n: b, u: u }];
        const sk = skinOf(q); const objPlan = planWordObjects(q, sk, kind, a, b, roles, chips) || planWordBars(q, sk, kind, a, b, roles, chips);
        if (objPlan) return objPlan;
        const st = []; const storyScene = { type: 'story', chips: chips, kind: kind };
        st.push(step('先找出題目裡的重要條件。', { type: 'story', chips: [], kind: kind, hiNone: true }));
        st.push(step(roles[0] + ' ' + a + (u || ''), { type: 'story', chips: [chips[0]], kind: kind }));
        st.push(step(roles[1] + ' ' + b + (u || ''), storyScene));
        let model = null, tail = '';
        if (kind === 'join') { st.push(step('「又增加」要把兩部分合起來，用加法。', dotsScene([{ n: Math.min(a, 40), tone: 0 }, { n: Math.min(b, 40), tone: 1 }], { merge: true, compact: a + b > 40 }))); tail = '合起來一共有幾' + (q.unit || '個') + '？'; }
        else if (kind === 'combine') { st.push(step('兩個人的合起來，用加法。', dotsScene([{ n: Math.min(a, 40), tone: 0, label: '第一份' }, { n: Math.min(b, 40), tone: 1, label: '第二份' }], { merge: true, compact: a + b > 40 }))); tail = '兩份合起來是多少？'; }
        else if (kind === 'take') { st.push(step('「拿走」要從原本的裡面去掉一部分，用減法。', dotsScene([{ n: Math.min(a, 60), tone: 0, crossed: Math.min(b, 60) }], { compact: a > 60 }))); tail = '去掉之後還剩下多少？'; }
        else if (kind === 'compare') { st.push(step('比比看誰多：兩條一樣長的部分先對齊，多出來的就是差。', { type: 'bars', rows: [{ label: '較多', n: a }, { label: '較少', n: b }], diff: true })); tail = '多出來的部分是多少？'; }
        else if (kind === 'groups') { const pl = planMul(q, a, b); if (!pl) return null; st.push(step('每組 ' + a + ' 個、共 ' + b + ' 組，要把每一組都算進去，用乘法。', pl.steps[pl.steps.length - 1].scene, [{ op: '*', x: a, y: b, r: a * b }])); tail = '全部合起來是多少？'; }
        else if (kind === 'share') { const pl = planDiv(q, a, b, 'share'); if (!pl) return null; st.push(step('要「平均分」給 ' + b + ' 份，每一份一樣多，用除法。', pl.steps[Math.min(2, pl.steps.length - 1)].scene, [{ op: '/', x: a, y: b, r: a / b }])); tail = '每一份有多少？'; }
        else if (kind === 'pack') { const pl = planDiv(q, a, b, 'pack'); if (!pl) return null; st.push(step('每 ' + b + ' 個分成一組，看能分成幾組，用除法。', pl.steps[Math.min(2, pl.steps.length - 1)].scene, [{ op: '/', x: a, y: b, r: a / b }])); tail = '可以分成幾組？'; }
        st.push(step(tail + ' 想好了就回去作答。', { type: 'story', chips: chips, kind: kind, ask: true }));
        return { kind: 'wp:' + op + ':' + kind, steps: st, interact: { type: 'wpmodel', kind: kind, chips: chips, op: op } };
    }

    // 兩步驟應用題：依 steps 結構，先第一步、再第二步（最後一步留給學生）
    function planWord2(q) {
        const S = q.steps; if (!S || S.length !== 2) return null; const st = [];
        const u = q.unit || '';
        const s1 = S[0], s2 = S[1];
        if (![s1.x, s1.y, s1.result, s2.x, s2.y, s2.result].every(isInt)) return null;
        const sk = skinOf(q);
        const T = function (phase, arr, nums) { const sc = { type: 'two', phase: phase, s: arr }; return sk ? ob('qbar', { phase: phase, s: arr }, sc, nums) : sc; };
        st.push(step('這一題要分兩步想：先算第一步，再算第二步。', T(0, [{ x: s1.x, op: s1.op, y: s1.y }, { x: null, op: s2.op, y: s2.y }], [s1.x, s1.y, s2.y])));
        st.push(step('第一步：' + s1.x + SYM[s1.op] + s1.y + '。', T(1, [{ x: s1.x, op: s1.op, y: s1.y, r: null }, { x: null, op: s2.op, y: s2.y }], [s1.x, s1.y, s2.y]), [{ op: s1.op, x: s1.x, y: s1.y, r: s1.result }]));
        st.push(step('第一步算出來是 ' + s1.result + '。', T(2, [{ x: s1.x, op: s1.op, y: s1.y, r: s1.result }, { x: s1.result, op: s2.op, y: s2.y }], [s1.x, s1.y, s1.result, s2.y])));
        st.push(step('第二步：用第一步的結果 ' + s1.result + '，再' + (s2.op === '+' ? '加上 ' : s2.op === '-' ? '減去 ' : s2.op === '*' ? '乘 ' : '除以 ') + s2.y + '。換你算算看。', T(3, [{ x: s1.x, op: s1.op, y: s1.y, r: s1.result }, { x: s1.result, op: s2.op, y: s2.y, r: null }], [s1.x, s1.y, s1.result, s2.y]), [{ op: s2.op, x: s2.x, y: s2.y, r: s2.result }]));
        return { kind: 'wp2', steps: st, interact: { type: 'two', s1: s1, s2: s2 } };
    }

    // ---------- 入口 ----------
    function build(q, opt) {
        opt = opt || {};
        try {
            if (!q || !q.template_id || !q.params) return null;
            const t = q.template_id; const p = q.params; let plan = null; const c = concept(q); if (!c) return null;
            CUR = { ans: q.correctAnswer, ops: operandsOf(q) };
            if (t === 'ADD_BASIC') { if (!isInt(p.a) || !isInt(p.b)) return null; plan = planAdd(q); }
            else if (t === 'SUB_BASIC') { if (!isInt(p.a) || !isInt(p.b) || p.a < p.b) return null; plan = planSub(q); }
            else if (t === 'MUL_BASIC') plan = planMul(q, p.a, p.b);
            else if (t === 'DIV_BASIC') plan = planDiv(q, p.a, p.b, opt.divMode === 'pack' ? 'pack' : 'share');
            else if (/^WP_(ADD|SUB|MUL|DIV)$/.test(t) && !q.isTwoStep) {
                plan = planWord(q);
                if (plan && p.op === '/' && opt.divMode && opt.divMode !== (wpKind('/', p.tpl) === 'pack' ? 'pack' : 'share')) { /* 應用題依原題語意，不提供切換 */ }
            }
            else if (/^WP2_/.test(t) && q.isTwoStep) plan = planWord2(q);
            else if (q.island === '四則運算島' && q.expression) { const tk = tokenize(q.expression); if (!tk) return null; plan = planExpr(q, tk); }
            if (!plan || plan.steps.length > MAX_STEPS) return null;
            plan.v = VERSION; plan.concept = c; plan.template_id = t; plan.island = q.island || null; plan.isWord = !!q.isWord;
            plan.answer = q.correctAnswer;
            plan.skin = skinOf(q);
            if (!plan.alt) plan.alt = null;
            // 應用題的除法依原題語意；裸算式才可切換
            if (q.isWord) plan.alt = null;
            const v = verify(plan, q); if (!v.ok) { LAST_ERR = v.errors.join(';'); return null; }
            return plan;
        } catch (e) { LAST_ERR = 'exception:' + e.message; return null; }
    }

    // ---------- 驗證（執行時也會跑一遍；失敗就不出動畫，改用既有文字提示） ----------
    function operandsOf(q) { const g = []; ['a', 'b', 'c', 'd'].forEach(k => { if (q && q.params && isInt(q.params[k])) g.push(q.params[k]); }); if (q && q.steps) q.steps.forEach(s => { g.push(s.x, s.y); }); if (q && q.expression && q.island === '四則運算島') (String(q.expression).match(/\d+/g) || []).forEach(x => g.push(parseInt(x, 10))); return g; }
    function numeralsOf(plan, q) {
        const out = [];
        const grab = s => { (String(s).match(/\d+/g) || []).forEach(x => out.push(parseInt(x, 10))); };
        plan.steps.forEach(function (st) { grab(st.cap); const sc = st.scene || {}; if (sc.expr) grab(sc.expr); if (sc.showResult != null) out.push(sc.showResult); (sc.chips || []).forEach(c => out.push(c.n)); if (sc.type === 'o') (sc.nums || []).forEach(n => out.push(n)); if (sc.s) sc.s.forEach(o => { if (o.x != null) out.push(o.x); if (o.y != null) out.push(o.y); if (o.r != null) out.push(o.r); }); if (sc.tokens) sc.tokens.forEach(t => { if (t.k === 'n') out.push(t.v); }); if (sc.rem) out.push(sc.rem); });
        if (q) { const ops = operandsOf(q); return out.filter(n => ops.indexOf(n) < 0 || n !== q.correctAnswer); }
        return out;
    }
    function arith(op, x, y) { return applyOp(op, x, y); }
    function verify(plan, q) {
        const err = [];
        try {
            const ans = q.correctAnswer;
            // 1. 不顯示最後答案
            const nums = numeralsOf(plan, q); if (nums.indexOf(ans) >= 0) err.push('numeral-equals-answer:' + ans);
            // 2. 每個 fact 用精確整數運算重算
            plan.steps.forEach(function (st) { (st.facts || []).forEach(function (f) { const r = arith(f.op, f.x, f.y); if (r === null || r !== f.r) err.push('fact:' + f.x + f.op + f.y + '!=' + f.r); if (!isInt(f.x) || !isInt(f.y) || !isInt(f.r)) err.push('non-int'); }); });
            // 3. 場景物件數量上限
            plan.steps.forEach(function (st) { const sc = st.scene || {}; let n = 0; if (sc.type === 'dots') (sc.piles || []).forEach(p => { n += p.n; }); if (sc.type === 'groups') n = sc.each * sc.count; if (sc.type === 'array') n = sc.rows * sc.cols; if (sc.type === 'share' || sc.type === 'circle') n = sc.items; if (sc.type === 'o') { n = (sc.k === 'wpbar' || sc.k === 'qbar') ? 0 : Math.max(sc.n || 0, sc.items || 0, sc.a || 0, sc.b || 0, (sc.each || 0) * (sc.count || 0), (sc.piles || []).reduce((t, x) => t + x.n, 0)); if (!sc.fb) err.push('object-scene-without-fallback'); } if (n > MAX_DOTS) err.push('too-many-objects:' + n); });
            // 4. 步驟數與文字
            if (plan.steps.length < 3) err.push('too-few-steps');
            plan.steps.forEach(function (st) { if (!st.cap || /undefined|NaN|\{|\}/.test(st.cap)) err.push('bad-caption'); });
            // 5. 原題數字一致：計畫裡的運算元要出現在原題參數
            const given = []; ['a', 'b', 'c', 'd'].forEach(k => { if (isInt(q.params[k])) given.push(q.params[k]); }); if (q.steps) q.steps.forEach(s => { given.push(s.x, s.y); });
            if (plan.kind === 'mul:groups') { const f = plan.steps.find(s => s.facts && s.facts.length && s.facts[0].op === '*'); if (!f || f.facts[0].x !== q.params.a || f.facts[0].y !== q.params.b) err.push('mul-convention'); }
        } catch (e) { err.push('exception:' + e.message); }
        return { ok: err.length === 0, errors: err };
    }

    // ---------- 相似題判定（遷移題 / 錯題相似題共用）：同概念、難度相近、題目不同 ----------
    function sameConcept(q1, q2) { const c1 = concept(q1), c2 = concept(q2); return !!c1 && c1 === c2; }

    return { VERSION: VERSION, lastError: function () { return LAST_ERR; }, skinOf: skinOf, build: build, verify: verify, concept: concept, traceExpr: traceExpr, tokenize: tokenize, numeralsOf: numeralsOf, operandsOf: operandsOf, sameConcept: sameConcept, tensOnes: tensOnes, MAX_DOTS: MAX_DOTS, WP_KIND: WP_KIND };
})();
