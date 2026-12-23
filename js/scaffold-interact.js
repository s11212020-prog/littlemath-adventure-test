/* =====================================================================
   階段 12：互動「換我試試看」
   每種互動都對應一個數學概念，以「點一點」為主（不需要拖曳）。
   互動中的任何操作都不是正式作答：不計對錯、不扣分、不會自動填答案或送出；學生仍然自己輸入答案。
   介面無關：每個控制器只回傳 HTML 字串與訊息；實際的事件由播放器用 data-act 統一處理。
   ===================================================================== */
const ScaffoldInteract = (function () {
    'use strict';
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const SYM = { '+': '＋', '-': '－', '*': '×', '/': '÷' };
    const good = (msg, extra) => Object.assign({ msg: msg, kind: 'good' }, extra || {});
    const hint = (msg, extra) => Object.assign({ msg: msg, kind: 'hint' }, extra || {});
    const btn = (act, arg, label, cls, extra) => '<button type="button" class="ds-btn ds-btn--sm ' + (cls || 'ds-btn--sea') + '" data-act="' + act + '"' + (arg !== undefined ? ' data-arg="' + esc(arg) + '"' : '') + (extra || '') + '>' + label + '</button>';
    const cell = (act, arg, cls, label) => '<button type="button" class="s12-cellbtn ' + (cls || '') + '" data-act="' + act + '" data-arg="' + arg + '" aria-label="' + esc(label) + '"></button>';
    // 階段 12.1：互動也用和動畫一樣的物件（素材模組沒載入或數量太大時，沿用原本的圓點）
    let SKIN = null;
    const objOK = () => !!(SKIN && typeof ScaffoldObjects !== 'undefined' && ScaffoldObjects.glyphHTML);
    const ocell = (act, arg, cls, label) => objOK() ? '<button type="button" class="s12-objbtn ' + (cls || '') + '" data-act="' + act + '" data-arg="' + arg + '" aria-label="' + esc(label) + '">' + ScaffoldObjects.glyphHTML(SKIN.item, 40, SKIN.unit) + '</button>' : cell(act, arg, cls, label);
    const pitem = (fallback) => objOK() ? '<span class="s12-pi">' + ScaffoldObjects.glyphHTML(SKIN.item, 26, SKIN.unit) + '</span>' : (fallback || '<i></i>');
    // 避免訊息裡「算出來的數字」剛好等於答案（題目本來就有的數字不算）
    let CTX = { ans: null, ops: [] };
    const N = n => (n === CTX.ans && CTX.ops.indexOf(n) < 0) ? '幾' : String(n);

    // ---- 1. 加法（不進位、小數字）：把第二堆一個一個移到第一堆 ----
    function merge(spec) {
        const st = { moved: 0 };
        return {
            type: 'merge', tip: objOK() ? '點一點右邊那一堆，把它們一個一個放到左邊，兩堆就會合在一起。' : '點一點右邊那一堆，把它們一個一個放到左邊，兩堆就會合在一起。',
            html: function () {
                let h = '<div class="s12-pool" aria-label="第一堆">';
                for (let i = 0; i < spec.a + st.moved; i++) h += pitem();
                h += '</div><div class="s12-tapgrid" style="grid-template-columns:repeat(' + Math.min(5, Math.max(1, spec.b - st.moved)) + ',44px)">';
                for (let i = 0; i < spec.b - st.moved; i++) h += ocell('move', i, 'is-b', '把這個放到左邊');
                return h + '</div>';
            },
            act: function (a) {
                if (a === 'move') { if (st.moved >= spec.b) return hint('已經全部合在一起囉！'); st.moved++; return st.moved >= spec.b ? good('兩堆合在一起了！這就是「加法」。數數看一共有幾個，再回去作答。', { done: true }) : good('很好，繼續把右邊的放過去。'); }
                return hint('點右邊黃色的圓點，把它們放到左邊。');
            },
            isDone: () => st.moved >= spec.b
        };
    }
    // ---- 2. 加法（兩位數、不進位）：個位和個位合起來、十位和十位合起來 ----
    function placeMerge(spec) {
        const st = { o: false, t: false };
        return {
            type: 'place-merge', tip: '兩個數字的個位要和個位合起來，十位要和十位合起來。',
            html: function () { return '<div class="s12-opts">' + btn('mo', undefined, '把兩個個位合起來', st.o ? 'ds-btn--mint' : 'ds-btn--sea') + btn('mt', undefined, '把兩個十位合起來', st.t ? 'ds-btn--mint' : 'ds-btn--sea') + '</div><p class="s12-count">' + (st.o ? '個位：已合起來。' : '個位：還沒合。') + ' ' + (st.t ? '十位：已合起來。' : '十位：還沒合。') + '</p>'; },
            act: function (a) {
                if (a === 'mo') st.o = true; else if (a === 'mt') st.t = true; else return hint('按下面的按鈕試試看。');
                if (st.o && st.t) return good('個位、十位都合起來了！把兩邊合成一個數字，回去作答。', { done: true });
                return good(a === 'mo' ? '個位合好了，再把十位合起來。' : '十位合好了，再把個位合起來。');
            },
            isDone: () => st.o && st.t
        };
    }
    // ---- 3. 進位：把右邊的圓點移到左邊，湊成 10 ----
    function makeTen(spec) {
        const st = { A: spec.a, B: spec.b, bundled: false };
        return {
            type: 'makeTen', tip: '點右邊的圓點，一個一個放進左邊的格子，把左邊湊成 10 個。',
            html: function () {
                const fr = (n, act, cls) => '<div class="s12-tapgrid" style="grid-template-columns:repeat(5,44px)">' + Array.from({ length: 10 }, (_, i) => i < n ? cell(act, i, cls, act === 'fromB' ? '放到左邊' : '左邊的點') : '<span class="s12-cellbtn" style="opacity:.25;cursor:default"></span>').join('') + '</div>';
                return '<div class="s12-opts" style="align-items:flex-start;gap:22px"><div>' + fr(st.A, 'inA', '') + '</div><div>' + fr(st.B, 'fromB', 'is-b') + '</div></div>' + (st.A >= 10 && !st.bundled ? '<div class="s12-opts">' + btn('bundle', undefined, '把 10 個換成 1 個十', 'ds-btn--gold') + '</div>' : '');
            },
            act: function (a) {
                if (a === 'fromB') { if (st.A >= 10) return hint('左邊的格子滿 10 個了！滿 10 就可以換成 1 個十。'); if (st.B <= 0) return hint('右邊沒有了。'); st.A++; st.B--; return st.A >= 10 ? good('湊成 10 了！按下面的按鈕，把 10 個換成 1 個十。') : good('很好，再放一個。'); }
                if (a === 'inA') return hint('要從右邊移過來，補滿左邊的格子喔。');
                if (a === 'bundle') { if (st.A < 10) return hint('還沒滿 10 個，先把右邊的移過來。'); st.bundled = true; return good('換成 1 個十了！這個十要放到十位，這就是「進位」。右邊剩下的就是個位。回去作答。', { done: true }); }
                return hint('點右邊的圓點試試看。');
            },
            isDone: () => st.bundled
        };
    }
    // ---- 4. 減法（拿走）：點一點，把要拿走的劃掉 ----
    function cross(spec) {
        const st = { x: {} }; const cnt = () => Object.keys(st.x).filter(k => st.x[k]).length;
        return {
            type: 'cross', tip: '題目要拿走 ' + spec.k + ' 個。點一點圓點，把要拿走的劃掉。',
            html: function () {
                let h = '<div class="s12-tapgrid" style="grid-template-columns:repeat(' + Math.min(10, spec.n) + ',44px)">';
                for (let i = 0; i < spec.n; i++) h += ocell('x', i, st.x[i] ? 'is-cross' : '', st.x[i] ? '取消劃掉' : '劃掉這個');
                return h + '</div><p class="s12-count">已劃掉 ' + N(cnt()) + '／' + spec.k + ' 個</p>';
            },
            act: function (a, arg) {
                if (a !== 'x') return hint('點圓點試試看。'); const i = Number(arg);
                if (st.x[i]) { delete st.x[i]; return good('取消了。'); }
                if (cnt() >= spec.k) return hint('題目只要拿走 ' + spec.k + ' 個，已經劃夠了。想改的話，點一下已劃掉的可以取消。');
                st.x[i] = true;
                return cnt() === spec.k ? good('劃好了！沒有劃掉的就是還剩下的，數數看，再回去作答。', { done: true }) : good('很好，繼續劃。');
            },
            isDone: () => cnt() === spec.k
        };
    }
    // ---- 5. 減法（兩位數、不借位）：十位劃十位、個位劃個位 ----
    function placeCross(spec, wantBorrow) {
        const A = spec.A, B = spec.B; const st = { t: 0, o: 0, broken: false };
        const onesAvail = () => A.o + (st.broken ? 10 : 0);
        const done = () => st.t === B.t && st.o === B.o && (!wantBorrow || st.broken);
        return {
            type: wantBorrow ? 'borrow' : 'place-cross', tip: wantBorrow ? '個位不夠減時，先把 1 個十拆開。拆完再劃掉要減的十位和個位。' : '要減 ' + (B.t * 10 + B.o) + '：要劃掉 ' + B.t + ' 個十和 ' + B.o + ' 個一。',
            html: function () {
                let h = '<div class="s12-opts" style="align-items:flex-start;gap:20px"><div><p class="s12-count">十位（劃掉 ' + st.t + '／' + B.t + '）</p><div class="s12-tapgrid" style="grid-template-columns:repeat(' + Math.min(5, A.t - (st.broken ? 1 : 0) || 1) + ',44px)">';
                for (let i = 0; i < A.t - (st.broken ? 1 : 0); i++) h += '<button type="button" class="s12-cellbtn' + (i < st.t ? ' is-cross' : '') + '" style="border-radius:10px" data-act="t" data-arg="' + i + '" aria-label="十位的一個十"></button>';
                h += '</div>' + (wantBorrow && !st.broken ? btn('break', undefined, '拆開 1 個十', 'ds-btn--gold') : '') + '</div><div><p class="s12-count">個位（劃掉 ' + st.o + '／' + B.o + '）</p><div class="s12-tapgrid" style="grid-template-columns:repeat(5,44px)">';
                for (let i = 0; i < onesAvail(); i++) h += '<button type="button" class="s12-cellbtn is-b' + (i < st.o ? ' is-cross' : '') + (i >= A.o ? ' is-ring' : '') + '" style="border-radius:10px" data-act="o" data-arg="' + i + '" aria-label="個位的一個一"></button>';
                return h + '</div></div></div>';
            },
            act: function (a, arg) {
                if (a === 'break') { if (st.broken) return hint('已經拆開了。'); st.broken = true; return good('1 個十變成 10 個一了！個位現在有 ' + N(A.o + 10) + ' 個，夠減了。再劃掉要減的。'); }
                if (a === 't') { const i = Number(arg); const cap = A.t - (st.broken ? 1 : 0); if (i < st.t) { st.t = i; return good('取消了。'); } if (st.t >= B.t) return hint('十位要劃掉的已經夠了。'); st.t = Math.min(cap, st.t + 1); }
                else if (a === 'o') {
                    const i = Number(arg); if (i < st.o) { st.o = i; return good('取消了。'); }
                    if (st.o >= B.o) return hint('個位要劃掉的已經夠了。');
                    if (wantBorrow && !st.broken && st.o >= A.o) return hint('個位只有 ' + A.o + ' 個，不夠劃 ' + B.o + ' 個。先「拆開 1 個十」就夠了！');
                    st.o++;
                } else return hint('點一點試試看。');
                if (done()) return good('劃好了！沒有劃掉的十位和個位合起來，就是還剩下的。回去作答。', { done: true });
                if (wantBorrow && !st.broken && st.o >= A.o && st.o < B.o) return hint('個位只有 ' + A.o + ' 個，不夠減，先「拆開 1 個十」。');
                return good('很好，繼續。');
            },
            isDone: done
        };
    }
    // ---- 6. 乘法：一組一組放，共 b 組、每組 a 個 ----
    function buildGroups(spec) {
        const st = { n: 0 };
        return {
            type: 'buildGroups', tip: '每 1 組有 ' + spec.each + ' 個，一共要 ' + spec.count + ' 組。按「放一組」，把每一組放上去。',
            html: function () {
                let h = '<div class="s12-opts">' + btn('add', undefined, '放一組（每組 ' + spec.each + ' 個）', 'ds-btn--sea', st.n >= spec.count ? ' disabled' : '') + btn('del', undefined, '拿走一組', 'ds-btn--ghost', st.n <= 0 ? ' disabled' : '') + '</div><div class="s12-pool" style="gap:10px">';
                for (let g = 0; g < st.n; g++) { h += '<span style="display:inline-flex;flex-wrap:wrap;gap:3px;max-width:' + (Math.min(spec.each, 5) * (objOK() ? 33 : 21) + 14) + 'px;padding:5px;border:3px solid var(--ink);border-radius:12px;background:#fff">'; for (let i = 0; i < spec.each; i++) h += pitem('<i style="background:' + (g % 2 ? 'var(--sun-gold)' : 'var(--ocean-bright)') + '"></i>'); h += '</span>'; }
                return h + '</div><p class="s12-count">已放 ' + st.n + '／' + spec.count + ' 組</p>';
            },
            act: function (a) {
                if (a === 'add') { if (st.n >= spec.count) return hint('題目說一共 ' + spec.count + ' 組，已經夠了。'); st.n++; return st.n >= spec.count ? good('放好 ' + spec.count + ' 組了！「' + spec.each + ' × ' + spec.count + '」就是每組 ' + spec.each + ' 個，共 ' + spec.count + ' 組。數數看一共有幾個，再回去作答。', { done: true }) : good('很好，再放一組。'); }
                if (a === 'del') { if (st.n > 0) st.n--; return good('拿走了一組。'); }
                return hint('按「放一組」試試看。');
            },
            isDone: () => st.n >= spec.count
        };
    }
    // ---- 7. 除法（等分除）：輪流發給每一份 ----
    function deal(spec) {
        const st = { give: new Array(spec.plates).fill(0) }; const used = () => st.give.reduce((a, b) => a + b, 0);
        const done = () => { const left = spec.items - used(); return left < spec.plates && st.give.every(g => g === st.give[0]) && used() > 0; };
        return {
            type: 'deal', tip: '要平均分給 ' + spec.plates + ' 份，每份一樣多。點一份，就發 1 個給它。也可以按「發一輪」。',
            html: function () {
                const left = spec.items - used();
                let h = '<div class="s12-pool" aria-label="還沒發的">'; for (let i = 0; i < Math.min(left, 90); i++) h += pitem(); h += '</div><div class="s12-plates">';
                for (let k = 0; k < spec.plates; k++) { h += '<button type="button" class="s12-platebtn" data-act="give" data-arg="' + k + '" aria-label="發 1 個給第 ' + (k + 1) + ' 份">'; for (let i = 0; i < st.give[k]; i++) h += pitem(); h += '</button>'; }
                return h + '</div><div class="s12-opts">' + btn('round', undefined, '發一輪', 'ds-btn--gold', left < spec.plates ? ' disabled' : '') + '</div>';
            },
            act: function (a, arg) {
                const left = spec.items - used();
                if (a === 'round') { if (left < spec.plates) return hint('剩下的不夠每一份再發 1 個了。'); st.give = st.give.map(g => g + 1); }
                else if (a === 'give') { const k = Number(arg); if (left <= 0) return hint('已經全部發完了。'); if (st.give[k] > Math.min.apply(null, st.give)) return hint('這一份已經比別份多了！輪流發，每一份才會一樣多。'); st.give[k]++; }
                else return hint('點一份試試看。');
                if (done()) return good(left - (a === 'round' ? spec.plates : 1) > 0 ? '平均分好了！每一份一樣多，剩下的不夠再發一輪。數數看一份有幾個，再回去作答。' : '全部發完了！每一份一樣多。數數看一份有幾個，再回去作答。', { done: true });
                return good('很好，繼續輪流發。');
            },
            isDone: done
        };
    }
    // ---- 8. 除法（包含除）：每 b 個圈成一組 ----
    function circle(spec) {
        const st = { grouped: 0, sel: {} }; const sel = () => Object.keys(st.sel).length; const done = () => spec.items - st.grouped * spec.size < spec.size;
        return {
            type: 'circle', tip: '每 ' + spec.size + ' 個圈成一組。先點 ' + spec.size + ' 個圓點，再按「圈起來」。',
            html: function () {
                let h = '<div class="s12-tapgrid" style="grid-template-columns:repeat(' + Math.min(spec.size, 10) + ',44px)">';
                for (let i = 0; i < spec.items; i++) { const g = i < st.grouped * spec.size; h += g ? (objOK() ? '<span class="s12-objbtn is-ring is-grouped" style="cursor:default;border-color:var(--mint-strong)">' + ScaffoldObjects.glyphHTML(SKIN.item, 40, SKIN.unit) + '</span>' : '<span class="s12-cellbtn ' + (Math.floor(i / spec.size) % 2 ? 'is-b' : '') + '" style="cursor:default;box-shadow:0 0 0 3px var(--mint-strong)"></span>') : ocell('pick', i, (st.sel[i] ? 'is-ring ' : '') + 'is-b', st.sel[i] ? '取消選取' : '選這個'); }
                return h + '</div><div class="s12-opts">' + btn('ring', undefined, '圈起來', 'ds-btn--gold') + btn('auto', undefined, '幫我選 ' + spec.size + ' 個', 'ds-btn--ghost') + '</div><p class="s12-count">已圈 ' + st.grouped + ' 組；現在選了 ' + sel() + ' 個</p>';
            },
            act: function (a, arg) {
                if (a === 'pick') { const i = Number(arg); if (st.sel[i]) { delete st.sel[i]; return good('取消了。'); } if (sel() >= spec.size) return hint('一組只要 ' + spec.size + ' 個，已經選夠了，按「圈起來」。'); st.sel[i] = true; return good(sel() === spec.size ? '選夠 ' + spec.size + ' 個了，按「圈起來」。' : '很好，繼續選。'); }
                if (a === 'auto') { st.sel = {}; for (let i = st.grouped * spec.size, c = 0; c < spec.size && i < spec.items; i++, c++) st.sel[i] = true; return good('選好了，按「圈起來」。'); }
                if (a === 'ring') {
                    if (done()) return hint('剩下的不夠一組了。');
                    if (sel() !== spec.size) return hint('每一組要 ' + spec.size + ' 個，現在選了 ' + sel() + ' 個，再選一選。');
                    st.grouped++; st.sel = {};
                    return done() ? good('圈完了！剩下的不夠一組。數數看圈了幾組，再回去作答。', { done: true }) : good('圈好一組！再圈下一組。');
                }
                return hint('點圓點試試看。');
            },
            isDone: done
        };
    }
    // ---- 9. 四則運算：點一點「先算哪一個」 ----
    function order(spec) {
        const tk = spec.tokens.map(t => Object.assign({}, t)); const tr = spec.trace; const st = { i: 0, cur: tk.map(t => Object.assign({}, t)), done: false };
        const WHY = { paren: '括號裡面要先算。', muldiv: '乘法、除法比加法、減法先算。', ltr: '同一級的運算，由左往右算。', only: '只剩這一個運算了。', 'paren-muldiv': '括號裡面也是先乘除、後加減。', 'paren-ltr': '括號裡同一級的運算，由左往右。' };
        function expect() { return tr[st.i]; }
        // 目前這一步，運算符號在 cur 的位置（每步開始時都重新找：依 trace 的 snapshot 位置）
        function expIndex() { return expect().i; }
        function wrongMsg(j) {
            const e = expect(), o = st.cur[j]; const inParen = (idx) => { let d = 0; for (let k = 0; k < idx; k++) { if (st.cur[k].k === '(') d++; if (st.cur[k].k === ')') d--; } return d > 0; };
            if (e.paren && !inParen(j)) return '括號裡面的要先算喔！';
            if (!e.paren && inParen(j)) return '這個在括號裡面沒錯，但這一題要先看看有沒有乘法、除法。';
            if ((e.why === 'muldiv' || e.why === 'paren-muldiv') && (o.v === '+' || o.v === '-')) return '乘法、除法要比加法、減法先算喔！';
            if ((e.why === 'ltr' || e.why === 'paren-ltr') && j > expIndex()) return '同一級的運算，要由左往右算，先算最左邊的。';
            if ((e.why === 'ltr' || e.why === 'paren-ltr' || e.why === 'muldiv') && j < expIndex()) return '再看看左邊那個運算，它是不是要先算？';
            return '再想一想，運算順序是：括號 → 乘除 → 加減，同一級由左往右。';
        }
        return {
            type: 'order', tip: '想一想：這個算式要先算哪一個？點一下那個運算符號（＋－×÷）。',
            html: function () {
                const n = st.cur.length; return '<div class="s12-toks">' + st.cur.map((t, j) => t.k === 'o' ? '<button type="button" class="s12-tokbtn is-op" data-act="op" data-arg="' + j + '" aria-label="運算符號 ' + SYM[t.v] + '">' + SYM[t.v] + '</button>' : '<button type="button" class="s12-tokbtn is-num ' + (t.k !== 'n' ? 'is-par' : '') + '" data-act="no" data-arg="' + j + '" tabindex="-1">' + (t.k === 'n' ? t.v : t.k) + '</button>').join('') + '</div>' + (st.done ? '' : '<p class="s12-count">第' + ZHN[st.i + 1] + '步（共' + ZHN[tr.length] + '步）</p>');
            },
            act: function (a, arg) {
                if (st.done) return hint('已經完成囉！回去自己算出答案。');
                if (a === 'no') return hint('點一點運算符號（＋－×÷）喔。');
                if (a !== 'op') return hint('點運算符號試試看。');
                const j = Number(arg), e = expect();
                if (j !== expIndex()) return hint(wrongMsg(j));
                const last = st.i === tr.length - 1;
                if (last) { st.done = true; return good('對！' + (WHY[e.why] || '') + ' 這是最後一步：' + e.x + ' ' + SYM[e.op] + ' ' + e.y + '。換你自己算出答案，再回去作答。', { done: true }); }
                // 收合：把 x op y 換成結果（中間結果可以顯示；最後一步的結果不顯示）
                st.cur.splice(j - 1, 3, { k: 'n', v: e.r }); st.i++;
                // 去掉只包一個數字的括號
                for (let k = 0; k + 2 < st.cur.length; k++) if (st.cur[k].k === '(' && st.cur[k + 1].k === 'n' && st.cur[k + 2].k === ')') { st.cur.splice(k + 2, 1); st.cur.splice(k, 1); break; }
                // 追蹤中的下一步位置以目前 tokens 重新計算（trace 的 i 是對應該步 snapshot 的位置，這裡 snapshot 就等於 cur）
                return good('對！' + (WHY[e.why] || '') + e.x + ' ' + SYM[e.op] + ' ' + e.y + ' 先算好了。接下來呢？');
            },
            isDone: () => st.done
        };
    }
    // ---- 10. 應用題：找條件、想「要怎麼做」 ----
    const KIND_OPT = { join: 'add', combine: 'add', take: 'sub', compare: 'sub', groups: 'mul', share: 'div', pack: 'div' };
    const OPT_LABEL = { add: '合起來', sub: '拿走（比一比）', mul: '每組一樣多，算全部', div: '平分／分成幾組' };
    const KIND_WHY = { join: '又增加了，數量變多，要把兩部分合起來。', combine: '兩份合在一起，要合起來。', take: '拿走了一部分，要從原來的裡面去掉。', compare: '比一比誰多，要看多出來的部分。', groups: '每一組都一樣多，要把每一組都算進去。', share: '要平均分給幾份，每一份一樣多。', pack: '每幾個分成一組，看能分成幾組。' };
    const KIND_HINT = { join: '題目說「增加」，想想看，數量是變多還是變少？', combine: '兩份加在一起，想想看是要合起來，還是拿走？', take: '題目說「拿走」，想想看，數量是變多還是變少？', compare: '題目在比誰多，想想看要看哪一部分？', groups: '題目說「每組」有幾個、有幾組，想想看是不是每一組都一樣多？', share: '題目說「平分／平均」，想想看是要分給幾份？', pack: '題目說「每幾個」一組，想想看要分成幾組？' };
    function wpmodel(spec) {
        const st = { got: {}, pick: null, done: false };
        const need = spec.chips.length;
        return {
            type: 'wpmodel', tip: '先找出題目裡的重要條件（點一點），再想想「這一題要怎麼做」。',
            html: function () {
                const got = Object.keys(st.got).length;
                let h = '<div class="s12-opts">' + spec.chips.map((c, i) => '<button type="button" class="ds-btn ds-btn--sm ' + (st.got[i] ? 'ds-btn--mint' : 'ds-btn--sea') + '" data-act="chip" data-arg="' + i + '">' + (objOK() ? ScaffoldObjects.glyphHTML(SKIN.item, 26, SKIN.unit) + ' ' : '') + esc(c.role) + ' ' + esc(c.n) + esc(c.u || '') + (st.got[i] ? '　已找到' : '') + '</button>').join('') + '</div>';
                if (got >= need) h += '<p class="s12-count">這一題要怎麼做？</p><div class="s12-opts">' + ['add', 'sub', 'mul', 'div'].map(k => '<button type="button" class="ds-btn ds-btn--sm ' + (st.pick === k ? (KIND_OPT[spec.kind] === k ? 'ds-btn--mint' : 'ds-btn--ghost') : 'ds-btn--gold') + '" data-act="how" data-arg="' + k + '" aria-pressed="' + (st.pick === k) + '">' + OPT_LABEL[k] + '</button>').join('') + '</div>';
                return h;
            },
            act: function (a, arg) {
                if (a === 'chip') { st.got[Number(arg)] = true; const got = Object.keys(st.got).length; return got >= need ? good('兩個重要條件都找到了！接下來想想：這一題要怎麼做？') : good('找到一個了，再找另一個。'); }
                if (a === 'how') {
                    if (Object.keys(st.got).length < need) return hint('先把重要的條件找出來。');
                    st.pick = arg; if (KIND_OPT[spec.kind] === arg) { st.done = true; return good('沒錯！' + KIND_WHY[spec.kind] + ' 回去作答，記得選對方法、算出答案。', { done: true }); }
                    return hint('再想一想～' + KIND_HINT[spec.kind]);
                }
                return hint('點一點試試看。');
            },
            isDone: () => st.done
        };
    }
    // ---- 11. 兩步驟應用題：先做哪一步？ ----
    function two(spec) {
        const st = { done: false, pick: null };
        const s1 = spec.s1, s2 = spec.s2;
        return {
            type: 'two', tip: '這題有兩個步驟。想一想：要先做哪一步？',
            html: function () { return '<div class="s12-opts"><button type="button" class="ds-btn ds-btn--sm ' + (st.pick === 'a' ? 'ds-btn--ghost' : 'ds-btn--gold') + '" data-act="first" data-arg="a">先做：' + s2.op_zh + '（第二步）</button><button type="button" class="ds-btn ds-btn--sm ' + (st.done ? 'ds-btn--mint' : 'ds-btn--gold') + '" data-act="first" data-arg="b">先做：' + s1.op_zh + '（第一步）</button></div>'; },
            act: function (a, arg) {
                if (a !== 'first') return hint('點一個試試看。');
                if (arg === 'b') { st.done = true; return good('對！先做第一步，算出來的結果，再拿去做第二步。回去一步一步作答。', { done: true }); }
                st.pick = 'a'; return hint('第二步要用到第一步算出來的結果，所以要等第一步做完喔。再想一想！');
            },
            isDone: () => st.done
        };
    }

    const ZHN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];   // 步驟標示用國字：避免剛好和答案數字相同
    const OPZH = { '+': '加法', '-': '減法', '*': '乘法', '/': '除法' };
    function create(plan, q) {
        if (!plan || !plan.interact) return null; CTX = { ans: q ? q.correctAnswer : null, ops: (typeof ScaffoldPlan !== 'undefined' && q) ? ScaffoldPlan.operandsOf(q) : [] };
        const s = plan.interact;
        // 具體物件：只有在數量夠小（點得清楚、排得下）才用，否則維持圓點
        SKIN = null;
        try {
            const sk = plan.skin; let small = false;
            if (sk && s) small = s.type === 'merge' ? (s.a + s.b <= 20) : s.type === 'cross' ? (s.n <= 24) : s.type === 'buildGroups' ? (s.each <= 6 && s.count <= 6) : s.type === 'deal' ? (s.items <= 36) : s.type === 'circle' ? (s.items <= 40) : s.type === 'wpmodel';
            if (small) SKIN = sk;
        } catch (e) { SKIN = null; }
        try {
            switch (s.type) {
                case 'merge': return merge(s); case 'place-merge': return placeMerge(s); case 'makeTen': return makeTen(s); case 'cross': return cross(s);
                case 'place-cross': return placeCross(s, false); case 'borrow': return placeCross(s, true); case 'buildGroups': return buildGroups(s);
                case 'deal': return deal(s); case 'circle': return circle(s); case 'order': return order(s); case 'wpmodel': return wpmodel(s);
                case 'two': return two({ s1: { op_zh: OPZH[s.s1.op] }, s2: { op_zh: OPZH[s.s2.op] } });
            }
        } catch (e) { /* 失敗就不提供互動 */ }
        return null;
    }
    return { create: create, KIND_OPT: KIND_OPT, setCtx: function (c) { CTX = c; } };
})();
