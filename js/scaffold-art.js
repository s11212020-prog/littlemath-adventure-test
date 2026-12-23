/* =====================================================================
   階段 12：動態解題引導 —— 畫面素材（原創 SVG，沒有外部圖片、沒有 emoji、沒有影片）
   把 ScaffoldPlan 產生的 scene 畫成 SVG；顏色、動畫都由 css/stage12.css 控制（含「減少動態」靜態版）。
   同一個函式也用來畫互動畫面的底圖。
   ===================================================================== */
const ScaffoldArt = (function () {
    'use strict';
    const W = 640, H = 340;
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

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

    let uid = 0;
    const dot = (x, y, r, tone, d, cls) => '<circle class="s12-dot s12-t' + tone + ' s12-in' + (cls ? ' ' + cls : '') + '" cx="' + x + '" cy="' + y + '" r="' + r + '" style="--d:' + d + 'ms"/>';
    const cross = (x, y, r, d) => '<path class="s12-x s12-in" d="M' + (x - r) + ' ' + (y - r) + 'L' + (x + r) + ' ' + (y + r) + 'M' + (x + r) + ' ' + (y - r) + 'L' + (x - r) + ' ' + (y + r) + '" style="--d:' + d + 'ms"/>';
    const text = (x, y, s, cls, anchor) => '<text class="s12-tx ' + (cls || '') + '" x="' + x + '" y="' + y + '" text-anchor="' + (anchor || 'middle') + '">' + esc(s) + '</text>';

    // 在 (x0,y0,w,h) 的區塊裡排 n 個圓點，回傳 { pts:[[x,y]...], r }
    function grid(n, x0, y0, w, h, maxCols, rMax) {
        if (n <= 0) return { pts: [], r: 8 };
        let best = null;
        for (let cols = 1; cols <= Math.min(maxCols || 10, n); cols++) { const rows = Math.ceil(n / cols); const r = Math.min(rMax || 15, w / (cols * 2.5), h / (rows * 2.5)); if (!best || r >= best.r - 0.01) best = { cols: cols, rows: rows, r: r }; }
        const cw = best.r * 2.5, pts = []; const tw = best.cols * cw, th = best.rows * cw;
        for (let i = 0; i < n; i++) { const c = i % best.cols, rr = Math.floor(i / best.cols); pts.push([x0 + (w - tw) / 2 + cw / 2 + c * cw, y0 + (h - th) / 2 + cw / 2 + rr * cw]); }
        return { pts: pts, r: Math.max(4, best.r) };
    }

    // ---- 各種場景 ----
    function sDots(sc) {
        const piles = sc.piles || []; let out = ''; const n = piles.length || 1;
        if (sc.merge) {
            const tot = piles.reduce((s, p) => s + p.n, 0); const g = grid(tot, 20, 20, W - 40, H - 80, 10, 16); let i = 0;
            piles.forEach(p => { for (let k = 0; k < p.n; k++) { out += dot(g.pts[i][0], g.pts[i][1], g.r, p.tone, 20 + i * 12); i++; } });
            out += '<rect class="s12-ring s12-in" x="14" y="14" width="' + (W - 28) + '" height="' + (H - 68) + '" rx="22" style="--d:' + (80 + tot * 8) + 'ms"/>';
            out += text(W / 2, H - 16, '合在一起', 's12-cap');
            return out;
        }
        piles.forEach((p, k) => {
            const w = (W - 40) / n; const x0 = 20 + k * w; const g = grid(p.n, x0 + 6, 20, w - 12, H - 90, 10, 16); let di = 0;
            for (let i = 0; i < p.n; i++) {
                const isCr = p.crossed && i >= p.n - p.crossed;
                if (isCr && p.hideCrossed) { out += '<circle class="s12-ghost" cx="' + g.pts[i][0] + '" cy="' + g.pts[i][1] + '" r="' + g.r + '"/>'; continue; }
                out += dot(g.pts[i][0], g.pts[i][1], g.r, isCr ? 2 : p.tone, 20 + (di++) * 10);
                if (isCr) out += cross(g.pts[i][0], g.pts[i][1], g.r * 0.9, 300 + i * 20);
            }
            out += text(x0 + w / 2, H - 22, p.label || (p.crossed && !p.hideCrossed ? '劃掉的要拿走' : ''), 's12-lab');
        });
        return out;
    }

    function rod(x, y, h, w, d, faded, crossed) {
        let s = '<g class="s12-in' + (faded ? ' s12-faded' : '') + '" style="--d:' + d + 'ms"><rect class="s12-rod" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="4"/>';
        for (let i = 1; i < 10; i++) s += '<path class="s12-rodl" d="M' + x + ' ' + (y + i * h / 10) + 'h' + w + '"/>';
        if (crossed) s += '<path class="s12-x" d="M' + (x - 2) + ' ' + y + 'L' + (x + w + 2) + ' ' + (y + h) + 'M' + (x + w + 2) + ' ' + y + 'L' + (x - 2) + ' ' + (y + h) + '"/>';
        return s + '</g>';
    }
    function sPlace(sc) {
        const rows = sc.rows || []; let out = ''; const rh = rows.length > 1 ? 118 : 150; const top = 52;
        const tx0 = 104, ox0 = 352;
        out += text(tx0 + 100, 34, '十位', 's12-colh') + text(ox0 + 130, 34, '個位', 's12-colh');
        if (sc.hiCol === 't' || sc.hiCol === 'both') out += '<rect class="s12-hi s12-in" x="' + (tx0 - 12) + '" y="42" width="236" height="' + (H - 54) + '" rx="16"/>';
        if (sc.hiCol === 'o' || sc.hiCol === 'both') out += '<rect class="s12-hi s12-in" x="' + (ox0 - 12) + '" y="42" width="288" height="' + (H - 54) + '" rx="16"/>';
        rows.forEach((r, k) => {
            const y = top + k * (rh + 6); const tone = r.tone || 0; const rodH = rh - 22;
            out += text(52, y + rh / 2, r.tag, 's12-num s12-t' + tone + 'tx');
            const nonBroken = r.brk ? r.t - 1 : r.t;
            for (let i = 0; i < r.t; i++) {
                const isBroken = r.brk && i === r.t - 1; const x = tx0 + i * 24;
                const crossed = !isBroken && r.ct && i >= nonBroken - r.ct && i < nonBroken;
                if (crossed && r.hideCrossed) { out += '<rect class="s12-ghost" x="' + x + '" y="' + y + '" width="18" height="' + rodH + '" rx="4"/>'; continue; }
                out += rod(x, y, rodH, 18, 30 + i * 60, isBroken && r.settled, false);
                if (crossed) out += '<path class="s12-x s12-in" d="M' + (x - 2) + ' ' + y + 'L' + (x + 20) + ' ' + (y + rodH) + 'M' + (x + 20) + ' ' + y + 'L' + (x - 2) + ' ' + (y + rodH) + '" style="--d:400ms"/>';
            }
            const cubes = [];
            for (let i = 0; i < r.o; i++) cubes.push({ x: ox0 + (i % 5) * 30, y: y + Math.floor(i / 5) * 30, n: 0 });
            if (r.brk && r.settled) for (let i = 0; i < 10; i++) cubes.push({ x: ox0 + 5 * 30 + 10 + (i % 5) * 25, y: y + Math.floor(i / 5) * 25, n: 1, sz: 20 });
            cubes.forEach((c, i) => {
                const crossed = r.co && i >= cubes.length - r.co; const sz = c.sz || 24;
                if (crossed && r.hideCrossed) { out += '<rect class="s12-ghost" x="' + c.x + '" y="' + c.y + '" width="' + sz + '" height="' + sz + '" rx="6"/>'; return; }
                out += '<rect class="s12-cube s12-in' + (c.n ? ' s12-new' : '') + '" x="' + c.x + '" y="' + c.y + '" width="' + sz + '" height="' + sz + '" rx="6" style="--d:' + (60 + i * 40) + 'ms"/>';
                if (crossed) out += '<path class="s12-x s12-in" d="M' + c.x + ' ' + c.y + 'l' + sz + ' ' + sz + 'M' + (c.x + sz) + ' ' + c.y + 'l-' + sz + ' ' + sz + '" style="--d:400ms"/>';
            });
            if (r.brk && !r.settled) out += '<path class="s12-arrow s12-in" d="M' + (tx0 + (r.t - 1) * 24 + 9) + ' ' + (y + rodH + 8) + 'q120 40 ' + (ox0 + 60 - tx0 - (r.t - 1) * 24) + ' -24" style="--d:600ms"/>' + text(ox0 + 120, y + 92, '1 個十 → 10 個一', 's12-lab s12-warn');
            if (sc.carry && k === rows.length - 1) { const cx = tx0 + (rows[0].t + rows[1].t) * 24 + 8; out += '<path class="s12-arrow s12-in" d="M' + (ox0 + 20) + ' ' + (y + rh - 6) + 'q-100 38 -' + Math.max(60, ox0 - cx - 40) + ' 0" style="--d:500ms"/>' + rod(cx, y + 6, 70, 18, 700, false) + text(cx + 9, y + 100, '進位', 's12-lab'); }
        });
        if (sc.need) out += text(ox0 + 130, H - 12, '個位不夠減 ' + sc.need + ' 個', 's12-lab s12-warn');
        return out;
    }

    function frame(x, y, filled, tone, movedFrom, d) {
        let s = '<rect class="s12-frame s12-in" x="' + (x - 8) + '" y="' + (y - 8) + '" width="' + (5 * 52 + 12) + '" height="' + (2 * 52 + 12) + '" rx="12" style="--d:' + d + 'ms"/>';
        for (let i = 0; i < 10; i++) { const cx = x + (i % 5) * 52 + 22, cy = y + Math.floor(i / 5) * 52 + 22; s += '<circle class="s12-cell" cx="' + cx + '" cy="' + cy + '" r="21"/>'; }
        for (let i = 0; i < filled.length; i++) { const k = filled[i]; const cx = x + (k.i % 5) * 52 + 22, cy = y + Math.floor(k.i / 5) * 52 + 22; s += dot(cx, cy, 18, k.tone, d + 60 + i * 50, k.mv ? 's12-move' : ''); }
        return s;
    }
    function sTenframe(sc) {
        const a = sc.a, b = sc.b, mv = sc.moved || 0; let out = '';
        const A = [], B = [];
        for (let i = 0; i < a; i++) A.push({ i: i, tone: 0 }); for (let i = 0; i < mv; i++) A.push({ i: a + i, tone: 1, mv: 1 });
        for (let i = 0; i < b - mv; i++) B.push({ i: i, tone: 1 });
        out += frame(30, 30, A, 0, 0, 0) + frame(350, 30, B, 1, 0, 120);
        out += text(30 + 138, 30 + 2 * 52 + 40, mv ? '湊成 10' : String(a) + ' 個', 's12-lab', 'middle') + text(350 + 138, 30 + 2 * 52 + 40, (b - mv) + ' 個', 's12-lab', 'middle');
        if (mv) out += '<path class="s12-arrow s12-in" d="M345 72q-40-40-70-6" style="--d:300ms"/>';
        if (sc.bundle) out += '<g class="s12-in" style="--d:500ms"><rect class="s12-bundle" x="22" y="22" width="276" height="124" rx="18"/>' + text(160, 208, '10 個 → 1 個十', 's12-lab s12-big') + '</g>';
        return out;
    }

    function sGroups(sc) {
        const n = sc.count, e = sc.each; let out = ''; const perRow = n <= 3 ? n : (n <= 4 ? 4 : 3); const rowsN = Math.ceil(n / perRow);
        const gw = (W - 40) / perRow, gh = (H - 60 - (sc.expr ? 36 : 0)) / rowsN;
        for (let k = 0; k < n; k++) {
            const x0 = 20 + (k % perRow) * gw, y0 = 14 + Math.floor(k / perRow) * gh;
            out += '<rect class="s12-box s12-in" x="' + (x0 + 6) + '" y="' + (y0 + 4) + '" width="' + (gw - 12) + '" height="' + (gh - 10) + '" rx="16" style="--d:' + (k * 140) + 'ms"/>';
            const g = grid(e, x0 + 14, y0 + 10, gw - 28, gh - 22, 5, 14);
            for (let i = 0; i < e; i++) out += dot(g.pts[i][0], g.pts[i][1], g.r, k % 2, k * 140 + 60 + i * 20);
        }
        if (sc.expr) out += text(W / 2, H - 22, sc.expr, 's12-expr s12-in');
        else out += text(W / 2, H - 22, n > 1 ? '共 ' + n + ' 組，每組 ' + e + ' 個' : '1 組有 ' + e + ' 個', 's12-lab');
        return out;
    }
    function sArray(sc) {
        const R = sc.rows, C = sc.cols; const g = grid(R * C, 70, 14, W - 90, H - 56, C, 15); let out = '';
        const cw = Math.min((W - 90) / C, (H - 56) / R); const r = Math.min(15, cw / 2.5); const x0 = 70 + (W - 90 - C * cw) / 2, y0 = 14 + (H - 56 - R * cw) / 2;
        for (let i = 0; i < R; i++) { out += '<rect class="s12-row s12-r' + (i % 2) + ' s12-in" x="' + (x0 - 6) + '" y="' + (y0 + i * cw + 2) + '" width="' + (C * cw + 12) + '" height="' + (cw - 4) + '" rx="10" style="--d:' + (i * 90) + 'ms"/>'; for (let j = 0; j < C; j++) out += dot(x0 + j * cw + cw / 2, y0 + i * cw + cw / 2, r, i % 2, i * 90 + j * 14); }
        out += text(34, y0 + R * cw / 2 + 6, R + ' 列', 's12-lab', 'middle') + text(W / 2, H - 14, '每列 ' + C + ' 個', 's12-lab');
        return out;
    }
    function sShare(sc) {
        const N = sc.items, P = sc.plates, rd = sc.round || 0; let out = '';
        const left = N - rd * P; const g = grid(Math.max(0, left), 20, 8, W - 40, sc.showPlates ? 120 : H - 60, 14, 12); for (let i = 0; i < left; i++) out += dot(g.pts[i][0], g.pts[i][1], g.r, 0, i * 6);
        if (sc.showPlates) {
            const perRow = P <= 5 ? P : Math.ceil(P / 2), rowsN = P <= 5 ? 1 : 2; const pw = (W - 40) / perRow; const ph = 100;
            for (let k = 0; k < P; k++) {
                const cx = 20 + (k % perRow) * pw + pw / 2, cy = 168 + Math.floor(k / perRow) * (ph - 8) + 28;
                out += '<ellipse class="s12-plate s12-in" cx="' + cx + '" cy="' + cy + '" rx="' + Math.min(48, pw / 2 - 6) + '" ry="26" style="--d:' + (k * 70) + 'ms"/>';
                for (let i = 0; i < rd; i++) out += dot(cx - (rd - 1) * 12 + i * 24, cy - 2, 10, 1, 200 + k * 70 + i * 40);
                if (sc.more && rd > 0) out += text(cx, cy + 50, '…', 's12-lab s12-dots');
            }
            if (sc.rem) out += text(W / 2, H - 6, '剩下的不夠每份再發一個', 's12-lab s12-warn');
        } else out += text(W / 2, H - 24, '全部的東西', 's12-lab');
        return out;
    }
    function sCircle(sc) {
        const N = sc.items, S = sc.size; const rowsAll = Math.ceil(N / S); const maxRows = Math.min(rowsAll, 8); let out = '';
        const cw = Math.min(48, (W - 90) / S), rh = Math.min(56, (H - 50) / Math.max(1, maxRows)); const r = Math.min(18, cw / 2.4, rh / 2.8);
        const x0 = (W - S * cw) / 2 + cw / 2;
        for (let i = 0; i < Math.min(N, maxRows * S); i++) { const c = i % S, rr = Math.floor(i / S); out += dot(x0 + c * cw, 22 + rr * rh, r, rr < sc.circled ? rr % 2 : 2, i * 8); }
        for (let rr = 0; rr < Math.min(sc.circled, maxRows); rr++) out += '<rect class="s12-ring s12-in" x="' + (x0 - cw / 2 - 4) + '" y="' + (22 + rr * rh - rh / 2 + 2) + '" width="' + (S * cw + 8) + '" height="' + (rh - 4) + '" rx="14" style="--d:' + (200 + rr * 200) + 'ms"/>';
        if (rowsAll > maxRows) out += text(W / 2, 22 + maxRows * rh + 4, '…', 's12-lab');
        if (sc.rem) out += text(W - 80, H - 12, '剩下 ' + sc.rem + ' 個', 's12-lab s12-warn');
        return out;
    }
    function sBars(sc) {
        const rows = sc.rows; const mx = Math.max.apply(null, rows.map(r => r.n)); const scale = (W - 190) / mx; let out = '';
        rows.forEach((r, k) => {
            const y = 60 + k * 100, w = r.n * scale;
            out += text(54, y + 32, r.label, 's12-lab') + '<rect class="s12-bar s12-t' + k + 'b s12-in" x="110" y="' + y + '" width="' + w + '" height="52" rx="12" style="--d:' + (k * 200) + 'ms"/>' + text(110 + w + 8, y + 36, String(r.n), 's12-num2', 'start');
        });
        if (sc.diff) { const w0 = rows[1].n * scale, w1 = rows[0].n * scale; out += '<rect class="s12-diff s12-in" x="' + (110 + w0) + '" y="60" width="' + (w1 - w0) + '" height="52" rx="10" style="--d:600ms"/><path class="s12-guide s12-in" d="M' + (110 + w0) + ' 52v150" style="--d:500ms"/>' + text(110 + (w0 + w1) / 2, 140, '多出來的', 's12-lab s12-warn'); }
        return out;
    }
    function sExpr(sc) {
        const tk = sc.tokens; let out = ''; const n = tk.length; const cw = Math.min(70, (W - 40) / n); const x0 = (W - cw * n) / 2 + cw / 2; const sym = { '+': '＋', '-': '－', '*': '×', '/': '÷' };
        const hi = sc.hi || [];
        if (hi.length) out += '<rect class="s12-hi s12-in" x="' + (x0 + hi[0] * cw - cw / 2 - 4) + '" y="96" width="' + ((hi[hi.length - 1] - hi[0] + 1) * cw + 8) + '" height="92" rx="18"/>';
        tk.forEach((t, i) => { const x = x0 + i * cw; const s = t.k === 'n' ? String(t.v) : (t.k === 'o' ? sym[t.v] : t.k); out += text(x, 158, s, 's12-tok' + (t.k === 'o' ? ' s12-op' : '') + (t.k === '(' || t.k === ')' ? ' s12-par' : '') + (hi.indexOf(i) >= 0 ? ' s12-on' : '')); });
        if (hi.length) out += text(x0 + (hi[0] + hi[hi.length - 1]) / 2 * cw, 84, '先算這裡', 's12-lab s12-pick s12-in');
        if (hi.length) out += text(x0 + (hi[0] + hi[hi.length - 1]) / 2 * cw, 232, sc.showResult != null ? '＝ ' + sc.showResult : '＝ ？', 's12-expr s12-in');
        return out;
    }
    function sStory(sc) {
        const chips = sc.chips || []; let out = ''; const cw = 270;
        if (!chips.length) return text(W / 2, H / 2, '找出重要的條件', 's12-expr');
        chips.forEach((c, k) => { const x = 40 + k * (cw + 20), y = 40; out += '<g class="s12-in" style="--d:' + (k * 250) + 'ms"><rect class="s12-chip s12-t' + k + 'c" x="' + x + '" y="' + y + '" width="' + cw + '" height="150" rx="22"/>' + text(x + cw / 2, y + 52, c.role, 's12-lab s12-big') + text(x + cw / 2, y + 118, String(c.n) + (c.u || ''), 's12-num') + '</g>'; });
        if (sc.ask) out += text(W / 2, 250, '問題問的是什麼？', 's12-expr s12-in');
        return out;
    }
    function sTwo(sc) {
        const sym = { '+': '＋', '-': '－', '*': '×', '/': '÷' }; let out = '';
        sc.s.forEach((o, k) => {
            const y = 40 + k * 130; const act = (sc.phase === 1 && k === 0) || (sc.phase >= 3 && k === 1) || (sc.phase === 0);
            const xs = o.x == null ? '（第一步的結果）' : String(o.x);
            out += '<g class="s12-in" style="--d:' + (k * 300) + 'ms"><rect class="s12-chip s12-t' + k + 'c' + (act ? ' s12-act' : '') + '" x="30" y="' + y + '" width="' + (W - 60) + '" height="104" rx="20"/>' + text(80, y + 60, k === 0 ? '第一步' : '第二步', 's12-lab', 'middle') + text(380, y + 64, xs + ' ' + sym[o.op] + ' ' + o.y + ' ＝ ' + (o.r == null ? '？' : o.r), 's12-expr') + '</g>';
        });
        return out;
    }

    const R = { dots: sDots, place: sPlace, tenframe: sTenframe, groups: sGroups, array: sArray, share: sShare, circle: sCircle, bars: sBars, expr: sExpr, story: sStory, two: sTwo };
    function svg(scene, opt) {
        opt = opt || {};
        // 階段 12.1：具體物件場景。素材模組沒載入、或這一題畫不出來，就改畫原本的圓點／模型（scene.fb）
        let used = false;
        if (scene && scene.type === 'o') {
            let body = null; try { if (typeof ScaffoldObjects !== 'undefined' && opt.skin !== null) body = ScaffoldObjects.draw(scene, opt.skin || null); } catch (e) { body = null; }
            if (body) { const label = opt.label ? ' role="img" aria-label="' + esc(opt.label) + '"' : ' aria-hidden="true"'; return '<svg class="s12-svg s12-svg--obj" viewBox="0 0 ' + W + ' ' + H + '" focusable="false"' + label + '>' + body + '</svg>'; }
            scene = scene.fb;
        }
        const f = R[scene && scene.type];
        const label = opt.label ? ' role="img" aria-label="' + esc(opt.label) + '"' : ' aria-hidden="true"';
        if (!f) return '<svg class="s12-svg" viewBox="0 0 ' + W + ' ' + H + '"' + label + '></svg>';
        let body = ''; try { body = f(scene); } catch (e) { body = text(W / 2, H / 2, '（圖示暫時無法顯示）', 's12-lab'); }
        return '<svg class="s12-svg" viewBox="0 0 ' + W + ' ' + H + '" focusable="false"' + label + '>' + body + '</svg>';
    }
    return { svg: svg, W: W, H: H, esc: esc, grid: grid, supports: Object.keys(R).concat(['o']) };
})();
