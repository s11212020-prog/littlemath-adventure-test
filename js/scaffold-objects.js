/* =====================================================================
   階段 12.1：逐題解題動畫的「具體物件」素材與繪圖（原創輕量 SVG；沒有外部圖片、沒有 emoji、沒有影片）
   ---------------------------------------------------------------------
   1. 物件：蘋果、貝殼、星星、餅乾、糖果、貼紙、鉛筆、彈珠、書、氣球、卡片、積木、橡皮擦、花、座位、小人。
      容器：花盆、籃子、盒子、袋子、盤子、寶箱、小車、日曆格。
   2. 角色：直接借用遊戲裡的船員（AvatarKit.svg，半身）；沒有名字對應時用學生自己選的船員。
   3. 場景：依題目的 skin（物件、容器、角色，由 ScaffoldPlan.skinOf 依題目文字與句型算出）畫出
      「兩堆合併」「拿走離開」「分給角色」「裝進容器」「每組一樣多」「比較對齊」。
   4. 不認得的物品：用中性的圓形代幣，寫上題目自己的單位字（例如「個」）；絕不用和題意不符的圖。
   5. 這個檔案是 ScaffoldArt 的「加強層」：載入失敗或畫不出來時，ScaffoldArt 會自動退回原本的圓點圖
      （每個物件場景都帶著 fb＝原本的場景），所以不影響任何功能。
   只定義全域物件 ScaffoldObjects；不讀寫學生資料、不呼叫網路。
   ===================================================================== */
const ScaffoldObjects = (function () {
    'use strict';
    const INK = '#17324D';
    const S = ' stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"';
    const SW = ' stroke="' + INK + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"';
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const W = 640, H = 340;

    /* ---------- 物件圖（48×48，中心在 0,0） ---------- */
    const G = {
        apple: '<path d="M0-12C-8-18-21-12-21 2c0 12 8 21 14 21 3 0 5-1 7-1s4 1 7 1c6 0 14-9 14-21 0-14-13-20-21-14z" fill="#FF5A4D"' + S + '/><path d="M0-12c0-5 2-9 5-12" fill="none"' + S + '/><path d="M3-17c4-6 11-6 15-3-2 6-9 8-15 3z" fill="#47C98B"' + S + '/><path d="M-13 0c0-5 3-8 7-9" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" opacity=".75"/>',
        shell: '<path d="M0 21C-12 19-24 7-23-3a8 8 0 0 1 8-9 8 8 0 0 1 8-6 8 8 0 0 1 14 0 8 8 0 0 1 8 6 8 8 0 0 1 8 9C24 7 12 19 0 21z" fill="#FFB8C6"' + S + '/><path d="M0 20V-12M-6 19-14-9M6 19l8-28M-12 15-21-1M12 15l9-16" fill="none" stroke="#D9627F" stroke-width="2.4" stroke-linecap="round"/><path d="M-6 22h12" fill="none"' + S + '/>',
        star: '<path d="M0-23l6.4 14.2 15.4 1.7-11.5 10.4 3.2 15.2L0 10.2-13.5 18.5l3.2-15.2-11.5-10.4 15.4-1.7z" fill="#FFD166"' + S + '/><path d="M-5-10l-3 8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/>',
        cookie: '<circle r="21" fill="#E9B26A"' + S + '/><g fill="#8A5A2B"><ellipse cx="-8" cy="-8" rx="3.6" ry="3"/><ellipse cx="8" cy="-10" rx="3.2" ry="2.8"/><ellipse cx="-11" cy="6" rx="3" ry="3.4"/><ellipse cx="4" cy="3" rx="3.8" ry="3"/><ellipse cx="12" cy="11" rx="3" ry="3.2"/><ellipse cx="-2" cy="14" rx="2.8" ry="2.4"/></g>',
        candy: '<path d="M-12 0-24-11v22zM12 0l12-11v22z" fill="#FF7AA2"' + S + '/><ellipse rx="14" ry="11" fill="#FF7AA2"' + S + '/><path d="M-4-10 4 10M4-10 12 8" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".85"/>',
        sticker: '<rect x="-19" y="-19" width="38" height="38" rx="9" fill="#FFF3C9"' + S + '/><path d="M19 7v6a6 6 0 0 1-6 6H7z" fill="#FFD166"' + SW + '/><path d="m-2-11 3 7 7.4.8-5.6 5 1.7 7.4L-2 4.2-8.5 9.2l1.7-7.4L-12.4-3.2 -5-4z" fill="#FF7A59"' + SW + ' transform="translate(1 1) scale(.95)"/>',
        pencil: '<g transform="rotate(42)"><rect x="-7" y="-21" width="14" height="9" rx="3" fill="#FF9DB5"' + S + '/><rect x="-7" y="-13" width="14" height="5" fill="#C9D3DC"' + S + '/><rect x="-7" y="-8" width="14" height="24" fill="#FFD166"' + S + '/><path d="M-7 16h14l-7 12z" fill="#F2C894"' + S + '/><path d="M-2.6 24.4h5.2L0 29z" fill="' + INK + '"/><path d="M-1.5-7v22" fill="none" stroke="#fff" stroke-width="2.4" opacity=".7"/></g>',
        marble: '<circle r="19" fill="#2FA8E0"' + S + '/><path d="M-12 2C-8-8 2-12 10-8M-9 10C-2 14 8 12 13 4" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/><circle cx="-7" cy="-9" r="4" fill="#fff" opacity=".85"/>',
        book: '<path d="M-17-21h27a6 6 0 0 1 6 6v30a6 6 0 0 1-6 6h-27z" fill="#FF7A59"' + S + '/><path d="M-17-21v42" fill="none" stroke="#C9492B" stroke-width="7"/><path d="M-17-21h27a6 6 0 0 1 6 6v30a6 6 0 0 1-6 6h-27z" fill="none"' + S + '/><rect x="-6" y="-12" width="15" height="9" rx="3" fill="#FFF3C9"' + SW + '/><path d="M-6 6h15M-6 12h10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
        balloon: '<path d="M0 12 3 21H-3z" fill="#E8447A"' + SW + '/><path d="M0 21c-4 4 4 7 0 12" fill="none"' + SW + '/><path d="M0 14C-14 8-20-4-17-13c3-8 11-11 17-11s14 3 17 11c3 9-3 21-17 27z" fill="#FF5A8A"' + S + '/><path d="M-10-12c0-4 3-7 7-8" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".8"/>',
        card: '<rect x="-15" y="-21" width="30" height="42" rx="6" fill="#fff"' + S + '/><rect x="-15" y="-21" width="30" height="12" rx="6" fill="#8B6FE8"' + S + '/><path d="m0-4 6 6-6 6-6-6z" fill="#FF7A59"' + SW + '/><path d="M-8 14h16" fill="none" stroke="#C9D3DC" stroke-width="3" stroke-linecap="round"/>',
        block: '<path d="M-17-3 0-12 17-3 0 6z" fill="#FFB199"' + S + '/><path d="M-17-3 0 6V24L-17 15z" fill="#FF7A59"' + S + '/><path d="M17-3 0 6V24L17 15z" fill="#E4573A"' + S + '/><path d="m0-4 2.4 4.8 5.3.7-3.8 3.7.9 5.3L0 11.9-4.8 14.5l.9-5.3-3.8-3.7 5.3-.7z" fill="#FFD166" stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round" transform="translate(0 -2) scale(.8)"/>',
        eraser: '<g transform="rotate(-24)"><rect x="-21" y="-11" width="42" height="22" rx="6" fill="#FFB3C1"' + S + '/><rect x="-21" y="-11" width="15" height="22" rx="6" fill="#2FA8E0"' + S + '/><path d="M-6-11v22" fill="none"' + S + '/></g>',
        flower: '<path d="M0 6V24" fill="none" stroke="#2FA86F" stroke-width="4" stroke-linecap="round"/><path d="M0 18c-9 0-12-5-12-9 7 0 11 3 12 9z" fill="#47C98B"' + SW + '/><g fill="#FF8FB1"' + SW + '><circle cx="0" cy="-12" r="8"/><circle cx="11" cy="-4" r="8"/><circle cx="7" cy="8" r="8"/><circle cx="-7" cy="8" r="8"/><circle cx="-11" cy="-4" r="8"/></g><circle cy="0" r="6.5" fill="#FFD166"' + SW + '/>',
        seat: '<path d="M-14-22h28v26h-28z" fill="#8B6FE8"' + S + ' /><rect x="-18" y="2" width="36" height="12" rx="4" fill="#B7A5F5"' + S + '/><path d="M-13 14v9M13 14v9" fill="none"' + S + '/>',
        person: '<circle cy="-11" r="9" fill="#F6CFA9"' + S + '/><path d="M-15 22c0-10 6-17 15-17s15 7 15 17z" fill="#47C98B"' + S + '/>'
    };
    /* 這些是「可以數的物品」：題目沒有出現它們的名字，就不會用到 */
    const ITEM_KEYS = ['apple', 'shell', 'star', 'cookie', 'candy', 'sticker', 'pencil', 'marble', 'book', 'balloon', 'card', 'block', 'eraser', 'flower', 'seat', 'person'];

    function token(unit) { return '<circle r="19" fill="#E6F8FB"' + S + '/><text class="s12-tx s12-tokunit" y="8" text-anchor="middle">' + esc(String(unit || '').slice(0, 1)) + '</text>'; }
    function glyph(key, unit) { return G[key] || token(unit); }
    /* 給互動按鈕用的小圖（HTML 字串） */
    function glyphHTML(key, size, unit) {
        return '<svg class="s12-glyph" viewBox="-26 -26 52 52" width="' + (size || 36) + '" height="' + (size || 36) + '" aria-hidden="true" focusable="false">' + glyph(key, unit) + '</svg>';
    }

    /* ---------- 容器（寬 w、高 h，左上角在 0,0）：back 先畫、front 後畫（蓋住物品下半部） ---------- */
    const C = {
        pot: function (w, h) { const r = h * .52; return { back: '', front: '<path d="M' + (w * .16) + ' ' + (h - r + 6) + 'h' + (w * .68) + 'l-' + (w * .07) + ' ' + (r - 8) + 'q-2 4-6 4h-' + (w * .48) + 'q-4 0-6-4z" fill="#E98A4B"' + SW + '/>' + '<rect x="' + (w * .08) + '" y="' + (h - r - 4) + '" width="' + (w * .84) + '" height="14" rx="6" fill="#F2A369"' + SW + '/>', slot: { x: w * .1, y: 0, w: w * .8, h: h - r + 8 } }; },
        basket: function (w, h) { const t = h * .45; return { back: '<path d="M' + (w * .1) + ' ' + (h - t) + 'q' + (w * .4) + '-' + (h * .5) + ' ' + (w * .8) + ' 0" fill="none" stroke="#A8703F" stroke-width="5" stroke-linecap="round"/>', front: '<path d="M' + (w * .06) + ' ' + (h - t) + 'h' + (w * .88) + 'l-' + (w * .09) + ' ' + (t - 2) + 'q-1 4-5 4h-' + (w * .6) + 'q-4 0-5-4z" fill="#E2AA6F"' + SW + '/><path d="M' + (w * .2) + ' ' + (h - t + 4) + 'v' + (t - 6) + 'M' + (w * .4) + ' ' + (h - t + 4) + 'v' + (t - 4) + 'M' + (w * .6) + ' ' + (h - t + 4) + 'v' + (t - 4) + 'M' + (w * .8) + ' ' + (h - t + 4) + 'v' + (t - 6) + '" fill="none" stroke="#A8703F" stroke-width="2"/>', slot: { x: w * .12, y: h * .05, w: w * .76, h: h - t + 2 } }; },
        box: function (w, h) { const t = h * .42; return { back: '<path d="M' + (w * .06) + ' ' + (h - t) + 'l' + (w * .1) + '-' + (h * .14) + 'h' + (w * .68) + 'l' + (w * .1) + ' ' + (h * .14) + 'z" fill="#F2C894"' + SW + '/>', front: '<rect x="' + (w * .06) + '" y="' + (h - t) + '" width="' + (w * .88) + '" height="' + t + '" rx="4" fill="#E2AA6F"' + SW + '/><rect x="' + (w * .38) + '" y="' + (h - t) + '" width="' + (w * .24) + '" height="' + (t * .35) + '" fill="#F2C894"' + SW + '/>', slot: { x: w * .12, y: h * .04, w: w * .76, h: h - t } }; },
        bag: function (w, h) { const t = h * .62; return { back: '', front: '<path d="M' + (w * .14) + ' ' + (h - t) + 'q-' + (w * .06) + ' ' + (t * .6) + ' 0 ' + (t - 4) + 'q' + (w * .36) + ' 8 ' + (w * .72) + ' 0q' + (w * .06) + '-' + (t * .4) + ' 0-' + (t - 4) + 'z" fill="#F2C894"' + SW + '/><path d="M' + (w * .12) + ' ' + (h - t + 3) + 'q' + (w * .38) + ' 12 ' + (w * .76) + ' 0" fill="none" stroke="#C9492B" stroke-width="4" stroke-linecap="round"/>', slot: { x: w * .16, y: h * .02, w: w * .68, h: h - t + 4 } }; },
        plate: function (w, h) { return { back: '<ellipse cx="' + (w / 2) + '" cy="' + (h - h * .2) + '" rx="' + (w * .48) + '" ry="' + (h * .18) + '" fill="#fff"' + SW + '/><ellipse cx="' + (w / 2) + '" cy="' + (h - h * .21) + '" rx="' + (w * .32) + '" ry="' + (h * .1) + '" fill="#E8F3F7" stroke="#BFD3DF" stroke-width="2"/>', front: '', slot: { x: w * .14, y: h * .06, w: w * .72, h: h * .62 } }; },
        chest: function (w, h) { const t = h * .5; return { back: '<path d="M' + (w * .08) + ' ' + (h - t) + 'v-' + (h * .2) + 'q' + (w * .42) + '-' + (h * .24) + ' ' + (w * .84) + ' 0v' + (h * .2) + 'z" fill="#A8703F"' + SW + '/>', front: '<rect x="' + (w * .08) + '" y="' + (h - t) + '" width="' + (w * .84) + '" height="' + t + '" rx="6" fill="#C98B4B"' + SW + '/><rect x="' + (w * .44) + '" y="' + (h - t) + '" width="' + (w * .12) + '" height="' + (t * .5) + '" fill="#FFD166"' + SW + '/><path d="M' + (w * .08) + ' ' + (h - t + t * .55) + 'h' + (w * .84) + '" fill="none" stroke="#FFD166" stroke-width="4"/>', slot: { x: w * .14, y: h * .1, w: w * .72, h: h - t } }; },
        car: function (w, h) { const b = h * .5; return { back: '<path d="M' + (w * .04) + ' ' + (h - b) + 'q0-' + (h * .18) + ' ' + (w * .12) + '-' + (h * .24) + 'h' + (w * .6) + 'q' + (w * .08) + ' 0 ' + (w * .12) + ' ' + (h * .12) + 'l' + (w * .08) + ' ' + (h * .12) + 'v' + b + 'h-' + (w * .92) + 'z" fill="#47C0D8"' + SW + '/>', front: '<circle cx="' + (w * .24) + '" cy="' + (h - 6) + '" r="' + (h * .1) + '" fill="#17324D"/><circle cx="' + (w * .76) + '" cy="' + (h - 6) + '" r="' + (h * .1) + '" fill="#17324D"/>', slot: { x: w * .14, y: 0, w: w * .6, h: h - b + 4 } }; },
        day: function (w, h) { return { back: '<rect x="' + (w * .06) + '" y="' + (h * .12) + '" width="' + (w * .88) + '" height="' + (h * .86) + '" rx="10" fill="#fff"' + SW + '/><path d="M' + (w * .06) + ' ' + (h * .12 + 10) + 'a10 10 0 0 1 10-10h' + (w * .88 - 20) + 'a10 10 0 0 1 10 10v' + (h * .16) + 'h-' + (w * .88) + 'z" fill="#FF7A59"' + SW + '/><text class="s12-tx s12-conlab" x="' + (w / 2) + '" y="' + (h * .12 + 22) + '" text-anchor="middle" fill="#fff">一天</text>', front: '', slot: { x: w * .12, y: h * .36, w: w * .76, h: h * .58 } }; },
        row: function (w, h) { return { back: '<rect x="' + (w * .04) + '" y="' + (h * .1) + '" width="' + (w * .92) + '" height="' + (h * .86) + '" rx="10" fill="#EEE9FF"' + SW + '/>', front: '', slot: { x: w * .08, y: h * .16, w: w * .84, h: h * .74 } }; }
    };

    /* ---------- 角色（遊戲裡的船員，半身） ---------- */
    const NAMES_TO_CREW = {};
    function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
    function ownCode() {
        try { const a = (typeof currentUser !== 'undefined' && currentUser && currentUser.progress) ? currentUser.progress.avatar : ''; if (a && typeof AvatarKit !== 'undefined' && AvatarKit.parse(a)) return a; } catch (e) { }
        return 'C1-1-0';
    }
    /* 題目裡的人名 → 固定的一位船員（同一個名字永遠是同一位；一題裡的兩個人一定不同） */
    function codeFor(name, taken) {
        if (name === '__me') return ownCode();
        const base = hashStr(String(name)) % 6; let c = base;
        for (let k = 0; k < 6; k++) { c = (base + k) % 6; if (!taken || taken.indexOf(c) < 0) break; }
        if (taken) taken.push(c);
        return 'C' + (c + 1) + '-' + (c % 5) + '-' + (c % 3);
    }
    function crew(code, cx, y, h, extraCls) {
        try {
            if (typeof AvatarKit === 'undefined') return '';
            const a = AvatarKit.parse(code) || AvatarKit.defaultsFor(1);
            const s = AvatarKit.svg(a, { view: 'bust', label: false });
            const m = /^<svg ([^>]*)>/.exec(s); if (!m) return '';
            const vb = (/viewBox="([^"]+)"/.exec(m[1]) || [])[1]; if (!vb) return '';
            const st = (/style="([^"]*)"/.exec(m[1]) || [])[1] || '';
            const w = h * 96 / 104;
            return '<svg class="cw cw--bust s12-crew ' + (extraCls || '') + '" x="' + (cx - w / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" viewBox="' + vb + '" focusable="false" aria-hidden="true" style="' + st + '">' + s.slice(m[0].length, s.length - 6) + '</svg>';
        } catch (e) { return ''; }
    }

    /* ---------- 小工具 ---------- */
    const text = (x, y, s, cls, anchor) => '<text class="s12-tx ' + (cls || '') + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + (anchor || 'middle') + '">' + esc(s) + '</text>';
    // 把一個物件畫在 (x,y)：外層固定位置，中層放動畫，內層縮放
    function obj(key, unit, x, y, size, o) {
        o = o || {};
        const sc = size / 48; const d = o.d || 0;
        let cls = o.anim === 'none' ? '' : (o.anim === 'fly' ? 's12-fly' : (o.anim === 'leave' ? 's12-leave' : 's12-in'));
        let style = '--d:' + d + 'ms';
        if (o.dx != null) style += ';--dx:' + o.dx.toFixed(1) + 'px;--dy:' + (o.dy || 0).toFixed(1) + 'px';
        let h = '<g class="s12-ob" data-k="' + (key || 'token') + '" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')">';
        if (o.halo != null) h += '<circle class="s12-halo s12-h' + o.halo + '" r="' + (size * .62).toFixed(1) + '"/>';
        h += '<g' + (cls ? ' class="' + cls + '"' : '') + ' style="' + style + '"><g transform="scale(' + sc.toFixed(3) + ')">' + glyph(key, unit) + '</g></g>';
        if (o.leaveMark) h += '<path class="s12-xmark" d="M' + (-size * .42).toFixed(1) + ' ' + (-size * .42).toFixed(1) + 'L' + (size * .42).toFixed(1) + ' ' + (size * .42).toFixed(1) + 'M' + (size * .42).toFixed(1) + ' ' + (-size * .42).toFixed(1) + 'L' + (-size * .42).toFixed(1) + ' ' + (size * .42).toFixed(1) + '"/>';
        return h + '</g>';
    }
    function ghost(x, y, size) { return '<circle class="s12-ghost" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (size * .5).toFixed(1) + '"/>'; }

    // 在區塊 (x0,y0,w,h) 排 n 個物件：回傳 { pts, size }（間距夠，不重疊、容易點數）
    function layout(n, x0, y0, w, h, maxCols, maxSize) {
        if (n <= 0) return { pts: [], size: maxSize || 40 };
        let best = null;
        for (let cols = 1; cols <= Math.min(maxCols || 10, n); cols++) {
            const rows = Math.ceil(n / cols); const sz = Math.min(maxSize || 46, w / (cols * 1.18), h / (rows * 1.18));
            if (!best || sz > best.size + 0.01 || (Math.abs(sz - best.size) <= 0.01 && (Math.abs(cols - rows) + (cols < rows ? .1 : 0)) < (Math.abs(best.cols - best.rows) + (best.cols < best.rows ? .1 : 0)))) best = { cols: cols, rows: rows, size: sz };
        }
        const cw = best.size * 1.18, ch = best.size * 1.18; const tw = best.cols * cw, th = best.rows * ch; const pts = [];
        for (let i = 0; i < n; i++) { const c = i % best.cols, r = Math.floor(i / best.cols); pts.push([x0 + (w - tw) / 2 + cw / 2 + c * cw, y0 + (h - th) / 2 + ch / 2 + r * ch]); }
        return { pts: pts, size: Math.max(14, best.size), cols: best.cols, rows: best.rows };
    }

    /* ---------- 場景繪製 ---------- */
    // piles：join / combine / 基本加法合併；phase：show（只看第一堆）、arrive（第二堆從旁邊進來）、merge（移到一起）
    function oPiles(sc, sk) {
        const P = sc.piles; const A = P[0], B = P[1] || null; const key = sk.item; const unit = sk.unit; let out = '';
        const two = sc.actors === 2; const cap = Math.max(A.n, B ? B.n : 0);
        const areaX = 108, areaW = W - areaX - 14, top = 18, areaH = 236;
        const actorX = 54;
        if (sc.phase === 'merge' && B) {
            const tot = A.n + B.n; const g = layout(tot, areaX, top, areaW, areaH, 10, 46);
            // 原本兩堆的位置（用來算「從哪裡移過來」）
            const ga = layout(A.n, areaX, top, areaW * .48, areaH, 6, 46), gb = layout(B.n, areaX + areaW * .52, top, areaW * .48, areaH, 6, 46);
            for (let i = 0; i < tot; i++) {
                const isB = i >= A.n; const j = isB ? i - A.n : i; const src = isB ? gb.pts[j] : ga.pts[j];
                out += obj(key, unit, g.pts[i][0], g.pts[i][1], g.size, { anim: 'fly', dx: src[0] - g.pts[i][0], dy: src[1] - g.pts[i][1], d: isB ? 120 + j * 55 : 0, halo: isB ? 1 : 0 });
            }
            const xs = g.pts.map(q => q[0]), ys = g.pts.map(q => q[1]); const pad = g.size * .78;
            const rx0 = Math.min.apply(null, xs) - pad, rx1 = Math.max.apply(null, xs) + pad, ry0 = Math.min.apply(null, ys) - pad, ry1 = Math.max.apply(null, ys) + pad;
            out += '<rect class="s12-ring s12-in" x="' + rx0.toFixed(1) + '" y="' + ry0.toFixed(1) + '" width="' + (rx1 - rx0).toFixed(1) + '" height="' + (ry1 - ry0).toFixed(1) + '" rx="22" style="--d:' + (300 + B.n * 55) + 'ms"/>';
            out += text(areaX + areaW / 2, H - 28, '合在一起', 's12-lab s12-in', 'middle').replace('class="s12-tx', 'style="--d:' + (360 + B.n * 55) + 'ms" class="s12-tx');
            out += crew(codeFor(sk.names[0] || '__me', []), actorX, 120, 96);
            if (sk.names[0]) out += text(actorX, H - 38, sk.names[0], 's12-nm');
            return out;
        }
        if (!B) {
            const g = layout(A.n, areaX, top, areaW, areaH, 10, 48);
            for (let i = 0; i < A.n; i++) out += obj(key, unit, g.pts[i][0], g.pts[i][1], g.size, { d: i * 45 });
            out += crew(codeFor(sk.names[0] || '__me', []), actorX, 120, 96);
            if (sk.names[0]) out += text(actorX, H - 38, sk.names[0], 's12-nm');
            out += text(areaX + areaW / 2, H - 28, A.label || (A.n + (unit || '')), 's12-lab');
            return out;
        }
        // 兩堆並排：第一堆在左、第二堆在右（arrive：第二堆從右邊飄進來）
        const gw = areaW * .48; const ga = layout(A.n, areaX, top, gw, areaH, 6, 46), gb = layout(B.n, areaX + areaW * .52, top, gw, areaH, 6, 46);
        for (let i = 0; i < A.n; i++) out += obj(key, unit, ga.pts[i][0], ga.pts[i][1], ga.size, { anim: 'none' });
        for (let i = 0; i < B.n; i++) out += obj(key, unit, gb.pts[i][0], gb.pts[i][1], gb.size, { anim: 'fly', dx: 150, dy: -10, d: i * 70, halo: 1 });
        out += text(areaX + gw / 2, H - 28, A.label || String(A.n), 's12-lab') + text(areaX + areaW * .52 + gw / 2, H - 28, B.label || String(B.n), 's12-lab s12-b');
        const taken = []; out += crew(codeFor(sk.names[0] || '__me', taken), actorX, 120, 96);
        if (sk.names[0]) out += text(actorX, H - 38, sk.names[0], 's12-nm');
        if (two && sk.names[1]) { out += crew(codeFor(sk.names[1], taken), W - 40, 4, 62) + text(W - 40, 80, sk.names[1], 's12-nm'); }
        return out;
    }
    function oTake(sc, sk) {
        const n = sc.n, t = sc.take, key = sk.item, unit = sk.unit; let out = '';
        const areaX = 108, areaW = W - areaX - 14, top = 18, areaH = 236;
        const g = layout(n, areaX, top, areaW, areaH, 10, 48);
        for (let i = 0; i < n; i++) {
            const leaving = sc.phase !== 'all' && i >= n - t;
            if (leaving && sc.phase === 'rest') { out += ghost(g.pts[i][0], g.pts[i][1], g.size); continue; }
            if (leaving) out += ghost(g.pts[i][0], g.pts[i][1], g.size) + obj(key, unit, g.pts[i][0], g.pts[i][1], g.size, { anim: 'leave', dx: 90 + (i % 3) * 14, dy: -50 - (i % 2) * 18, d: 500 + (i - (n - t)) * 90, halo: 2, leaveMark: true });
            else out += obj(key, unit, g.pts[i][0], g.pts[i][1], g.size, { anim: sc.phase === 'all' ? 'in' : 'none', d: i * 40 });
        }
        out += crew(codeFor(sk.names[0] || '__me', []), 54, 120, 96);
        if (sk.names[0]) out += text(54, H - 38, sk.names[0], 's12-nm');
        out += text(areaX + areaW / 2, H - 28, sc.label || '', 's12-lab');
        return out;
    }
    // 比較：兩列物件上下對齊，一對一配好，多出來的就是差
    function oCompare(sc, sk) {
        const a = sc.a, b = sc.b; const key = sk.item, unit = sk.unit; let out = '';
        const areaX = 108, areaW = W - areaX - 14; const cols = Math.max(a, b); const size = Math.min(40, areaW / (cols * 1.15));
        const cw = size * 1.15; const x0 = areaX + (areaW - cols * cw) / 2 + cw / 2;
        const rows = [{ n: a, y: 80, who: sk.names[0] }, { n: b, y: 190, who: sk.names[1] }];
        const taken = [];
        rows.forEach((r, k) => {
            if (k === 1 && sc.showB === false) return;
            for (let i = 0; i < r.n; i++) {
                const extra = k === 0 && sc.pair && i >= b;
                out += obj(key, unit, x0 + i * cw, r.y, size, { d: i * 35 + k * 150, halo: extra ? 2 : null });
                if (sc.pair && k === 0 && i < b) out += '<path class="s12-pairline s12-in" d="M' + (x0 + i * cw).toFixed(1) + ' ' + (r.y + size / 2 + 2) + 'V' + (rows[1].y - size / 2 - 2) + '" style="--d:' + (400 + i * 30) + 'ms"/>';
            }
            out += crew(codeFor(r.who || (k ? '__other' : '__me'), taken), 54, r.y - 44, 80);
            if (r.who) out += text(54, r.y + 52, r.who, 's12-nm');
        });
        if (sc.pair) out += text(areaX + areaW / 2, H - 22, '一個對一個配好，上面多出來的就是差。', 's12-lab');
        return out;
    }
    // 每組一樣多：容器 × count，每個容器放 each 個物件
    function oGroups(sc, sk) {
        const n = sc.count, e = sc.each; let out = ''; const ck = sc.cont || 'box'; const ik = sk.item; const unit = sk.unit;
        const perRow = n <= 4 ? n : (n <= 6 ? 3 : 4); const rowsN = Math.ceil(n / perRow);
        const areaH = H - 46 - (sc.expr ? 30 : 0); const gw = (W - 40) / perRow, gh = areaH / rowsN;
        for (let k = 0; k < n; k++) {
            const cw = Math.min(gw - 16, 190), ch = Math.min(gh - 8, 150); const x0 = 20 + (k % perRow) * gw + (gw - cw) / 2, y0 = 8 + Math.floor(k / perRow) * gh + (gh - 8 - ch) / 2;
            const c = (C[ck] || C.box)(cw, ch); const d = k * 150;
            out += '<g transform="translate(' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ')"><g class="s12-in" style="--d:' + d + 'ms">' + c.back + '</g>';
            // 物件排在容器開口處
            const cols = e <= 3 ? e : (e === 4 ? 2 : 3), rowsE = Math.ceil(e / cols);
            const sz = Math.min(36, c.slot.w / (cols * 1.1), c.slot.h / (rowsE * 1.05)); const sw = c.slot.w / cols, sh = c.slot.h / rowsE;
            for (let i = 0; i < e; i++) {
                const cx = c.slot.x + (i % cols + .5) * sw, cy = c.slot.y + (Math.floor(i / cols) + .5) * sh;
                out += obj(ik, unit, cx, cy, sz, { d: d + 120 + i * 60 });
            }
            out += '<g class="s12-in" style="--d:' + d + 'ms">' + c.front + '</g></g>';
        }
        if (sc.expr) out += text(W / 2, H - 14, sc.expr, 's12-expr s12-in');
        else out += text(W / 2, H - 14, n > 1 ? '共 ' + n + ' 組，每組 ' + e + ' 個' : '1 組有 ' + e + ' 個', 's12-lab');
        return out;
    }
    // 平均分：物品從「一堆」依序飛到每個角色（或盤子／盒子）面前，一輪一輪發
    function oShare(sc, sk) {
        const N = sc.items, P = sc.plates, rd = sc.round || 0; const key = sk.item, unit = sk.unit; let out = '';
        const useCrew = sc.recv === 'people' && P <= 6;
        const left = N - rd * P; const poolH = sc.showPlates ? 66 : 220;
        const pool = layout(Math.max(0, left), 40, 2, W - 80, poolH, 16, sc.showPlates ? 26 : 44);
        for (let i = 0; i < left; i++) out += obj(key, unit, pool.pts[i][0], pool.pts[i][1], pool.size, { anim: 'none' });
        if (!sc.showPlates) { out += text(W / 2, H - 30, '全部有 ' + N + ' ' + (unit || '個'), 's12-lab'); return out; }
        const perRow = P <= 4 ? P : Math.ceil(P / 2), rowsN = P <= 4 ? 1 : 2; const pw = (W - 28) / perRow; const top = 78, bh = (H - top - 2) / rowsN;
        const taken = [];
        for (let k = 0; k < P; k++) {
            const cx = 14 + (k % perRow + .5) * pw, y0 = top + Math.floor(k / perRow) * bh;
            const prx = Math.min(54, pw / 2 - 6); const isz = Math.min(24, prx * 2 / 3.4); const qmax = Math.max(1, Math.ceil(Math.floor(N / P) / 3));
            const chh = Math.max(36, Math.min(66, bh - 14 - qmax * isz - 24)); const pyc = y0 + (useCrew ? chh + 12 + qmax * isz : 50);   // 盤子中心
            if (useCrew) out += crew(codeFor('__r' + k, taken), cx, y0, chh, 's12-in');
            let slotY = pyc - 10;
            if (useCrew || (sc.cont || 'plate') === 'plate') out += '<ellipse class="s12-plate s12-in" cx="' + cx.toFixed(1) + '" cy="' + pyc.toFixed(1) + '" rx="' + prx.toFixed(1) + '" ry="15" style="--d:' + (k * 60) + 'ms"/>';
            let front = '';
            if (!(useCrew || (sc.cont || 'plate') === 'plate')) { const cw = Math.min(110, pw - 8), chn = Math.min(84, bh - 6); const c = (C[sc.cont] || C.box)(cw, chn); const tr = 'translate(' + (cx - cw / 2).toFixed(1) + ' ' + (y0 + 2).toFixed(1) + ')'; out += '<g transform="' + tr + '"><g class="s12-in" style="--d:' + (k * 60) + 'ms">' + c.back + '</g></g>'; slotY = y0 + 2 + c.slot.y + c.slot.h * .75; front = '<g transform="' + tr + '"><g class="s12-in" style="--d:' + (k * 60) + 'ms">' + c.front + '</g></g>'; }
            let items = '';
            for (let i = 0; i < rd; i++) {
                const tx = cx + ((i % 3) - (Math.min(3, rd) - 1) / 2) * isz * 1.12, ty = slotY - Math.floor(i / 3) * isz * .98 - 2;
                const sx = W / 2 - tx, sy = 40 - ty;
                items += obj(key, unit, tx, ty, isz, { anim: 'fly', dx: sx, dy: sy, d: 150 + (k * 70) + i * 260 });
            }
            out += items + front;
            if (sc.more && rd > 0) out += text(cx, y0 + bh - 2, '…', 's12-lab s12-dots');
        }
        if (sc.rem) out += text(W / 2, H - 4, '剩下的不夠每份再發一個', 's12-lab s12-warn');
        return out;
    }
    // 每幾個一組：物品排好，依序圈成一組（袋子／車子／人）
    function oPack(sc, sk) {
        const N = sc.items, Sz = sc.size; const key = sk.item, unit = sk.unit; let out = '';
        const rowsAll = Math.ceil(N / Sz); const maxRows = Math.min(rowsAll, 6);
        const areaX = 14, areaW = W - 28, top = 10, areaH = H - 54; const rh = areaH / maxRows; const size = Math.min(40, rh / 1.2, (areaW - 100) / (Sz * 1.15));
        const cw = size * 1.15; const x0 = (W - 70 - Sz * cw) / 2 + cw / 2;
        for (let i = 0; i < Math.min(N, maxRows * Sz); i++) { const c = i % Sz, r = Math.floor(i / Sz); const grouped = r < sc.circled; out += obj(key, unit, x0 + c * cw, top + r * rh + rh / 2, size, { anim: grouped ? 'none' : 'in', d: i * 14 }); }
        for (let r = 0; r < Math.min(sc.circled, maxRows); r++) {
            out += '<rect class="s12-ring s12-in" x="' + (x0 - cw / 2 - 5).toFixed(1) + '" y="' + (top + r * rh + 2).toFixed(1) + '" width="' + (Sz * cw + 10).toFixed(1) + '" height="' + (rh - 4).toFixed(1) + '" rx="16" style="--d:' + (r * 160) + 'ms"/>';
            const tag = sc.tag || 'bag'; const bx = x0 - cw / 2 + Sz * cw + 12, by = top + r * rh + rh / 2;
            out += '<g class="s12-in" style="--d:' + (r * 160 + 120) + 'ms" transform="translate(' + bx.toFixed(1) + ' ' + (by - Math.min(26, rh * .45)).toFixed(1) + ') scale(' + Math.min(1.8, rh / 34).toFixed(2) + ')">' + ({ bag: '<path d="M4 10q-3 10 0 18q12 4 24 0q3-8 0-18z" fill="#F2C894"' + SW + '/><path d="M2 11q15 8 30 0" fill="none" stroke="#C9492B" stroke-width="3.4" stroke-linecap="round"/>', car: '<path d="M2 24q0-8 6-10l5-7h14l6 7q4 1 4 6v4H2z" fill="#47C0D8"' + SW + '/><circle cx="10" cy="30" r="4" fill="#17324D"/><circle cx="28" cy="30" r="4" fill="#17324D"/>', person: '<circle cx="18" cy="9" r="7" fill="#F6CFA9"' + SW + '/><path d="M5 31c0-9 5-14 13-14s13 5 13 14z" fill="#47C98B"' + SW + '/>' }[tag] || '') + '</g>';
        }
        if (rowsAll > maxRows) out += text(W / 2, top + maxRows * rh + 2, '…', 's12-lab');
        if (sc.rem) out += text(W - 70, H - 12, '剩下 ' + sc.rem + ' 個', 's12-lab s12-warn');
        return out;
    }


    // 兩步驟：每一步畫成「數量關係圖」（線段／分成幾份），旁邊是角色與題目裡的物品；兩步之間用「第一步的結果」接起來
    function oQbar(sc, sk) {
        let out = ''; const X0 = 112, BW = 500, BH = 46; const key = sk.item, unit = sk.unit;
        const taken = [];
        sc.s.forEach(function (o, k) {
            const y0 = 14 + k * 160; const act = (sc.phase === 1 && k === 0) || (sc.phase >= 3 && k === 1) || sc.phase === 0; const known = o.x != null;
            const xl = known ? String(o.x) : '第一步的結果'; const rl = o.r == null ? '？' : String(o.r);
            out += '<g class="s12-in" style="--d:' + (k * 260) + 'ms">';
            out += '<rect class="s12-chip s12-t' + k + 'c' + (act ? ' s12-act' : '') + '" x="10" y="' + y0 + '" width="' + (W - 20) + '" height="146" rx="20"/>';
            out += crew(codeFor(k === 0 ? (sk.names[0] || '__me') : (sk.names[0] || '__me'), []), 54, y0 + 8, 76);
            out += text(54, y0 + 112, k === 0 ? '第一步' : '第二步', 's12-lab');
            const by = y0 + 52;
            const seg = function (x, w, cls, label, ic) { return '<rect class="s12-seg ' + cls + '" x="' + x.toFixed(1) + '" y="' + by + '" width="' + w.toFixed(1) + '" height="' + BH + '" rx="9"/>' + (ic && w > 64 ? '<g transform="translate(' + (x + 22).toFixed(1) + ' ' + (by + BH / 2).toFixed(1) + ') scale(.46)">' + glyph(key, unit) + '</g>' : '') + text(x + w / 2 + (ic && w > 64 ? 12 : 0), by + BH / 2 + 8, label, 's12-seglab'); };
            if (o.op === '+') {
                const w1 = BW * .5, w2 = BW * .5;
                out += seg(X0, w1 - 3, 's12-t0c', xl, true) + seg(X0 + w1 + 3, w2 - 3, 's12-t1c', String(o.y), true);
                out += '<path class="s12-brace" d="M' + X0 + ' ' + (by - 8) + 'q0-10 10-10h' + (BW - 20) + 'q10 0 10 10"/>' + text(X0 + BW / 2, by - 18, '合起來 ' + (o.r == null ? '？' : o.r), 's12-lab');
            } else if (o.op === '-') {
                const w1 = BW * .64, w2 = BW - w1;
                out += seg(X0, w1 - 3, 's12-t0c', '剩下 ' + rl, true) + seg(X0 + w1 + 3, w2 - 3, 's12-take', '拿走 ' + o.y, false);
                out += '<path class="s12-brace" d="M' + X0 + ' ' + (by - 8) + 'q0-10 10-10h' + (BW - 20) + 'q10 0 10 10"/>' + text(X0 + BW / 2, by - 18, '原本 ' + xl, 's12-lab');
            } else if (o.op === '*') {
                const n = Math.min(o.y, 8); const gap = 8; const bw = (BW - gap * (n - 1)) / n;
                for (let i = 0; i < n; i++) out += seg(X0 + i * (bw + gap), bw, 's12-t' + (i % 2) + 'c', xl === '第一步的結果' ? '每份' : xl, bw > 52);
                if (o.y > 8) out += text(X0 + BW + 2, by + BH / 2 + 8, '…', 's12-lab', 'start');
                out += text(X0 + BW / 2, by - 14, '共 ' + o.y + ' 份，每份一樣多', 's12-lab');
            } else {
                const n = Math.min(o.y, 8); const gap = 6; const bw = (BW - gap * (n - 1)) / n;
                for (let i = 0; i < n; i++) out += seg(X0 + i * (bw + gap), bw, i === 0 ? 's12-take' : 's12-t' + (i % 2) + 'c', i === 0 ? rl : '', false);
                out += text(X0 + BW / 2, by - 14, '把 ' + xl + ' 平分成 ' + o.y + ' 份', 's12-lab');
            }
            out += text(X0 + BW / 2, y0 + 128, o.op === '+' ? '用加法' : o.op === '-' ? '用減法' : o.op === '*' ? '用乘法' : '用除法', 's12-lab s12-sub');
            out += '</g>';
        });
        return out;
    }


    // 數量大（排不下、數不清）的應用題：角色＋題目的物品圖示＋「線段／分成幾份」的數量關係圖（比例依題目數字）
    function oBar(sc, sk) {
        const key = sk.item, unit = sk.unit || '個', a = sc.a, b = sc.b, kind = sc.kind, ph = sc.phase; let out = '';
        const X0 = 112, BW = 500, BH = 52; const taken = [];
        const icon = function (x, y, k) { return '<g transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(' + (k || .5) + ')">' + glyph(key, unit) + '</g>'; };
        const seg = function (x, w, y, cls, label, o) { o = o || {}; const cx = x + w / 2; let h = '<g class="' + (o.fly ? 's12-fly' : 's12-in') + '" style="--d:' + (o.d || 0) + 'ms;--dx:' + (o.fly ? 140 : 0) + 'px;--dy:0px"><rect class="s12-seg ' + cls + '" x="' + x.toFixed(1) + '" y="' + y + '" width="' + w.toFixed(1) + '" height="' + BH + '" rx="10"/>'; if (w > 96) h += icon(x + 26, y + BH / 2, .5); h += text(cx + (w > 96 ? 14 : 0), y + BH / 2 + 8, label, 's12-seglab') + '</g>'; return h; };
        const brace = function (x, w, y, label, d) { return '<g class="s12-in" style="--d:' + (d || 0) + 'ms"><path class="s12-brace" d="M' + x.toFixed(1) + ' ' + (y - 8) + 'q0-10 10-10h' + (w - 20).toFixed(1) + 'q10 0 10 10"/>' + text(x + w / 2, y - 24, label, 's12-lab') + '</g>'; };
        const who = sk.names[0] || '__me';
        if (kind === 'compare') {
            out += crew(codeFor(who, taken), 54, 90, 70) + crew(codeFor(sk.names[1] || '__other', taken), 54, 166, 70);
        } else out += crew(codeFor(who, taken), 54, 112, 96) + (sk.names[0] ? text(54, 232, sk.names[0], 's12-nm') : '');
        if (kind === 'combine' && sk.names[1]) out += crew(codeFor(sk.names[1], taken), W - 40, 6, 58) + text(W - 40, 78, sk.names[1], 's12-nm');
        const u = unit;
        if (kind === 'join' || kind === 'combine') {
            const tot = a + b; const wa = Math.max(70, Math.min(BW - 70, BW * a / tot)), wb = BW - wa; const y = 140;
            out += seg(X0, wa - 3, y, 's12-t0c', a + ' ' + u, { d: 0 });
            if (ph >= 1) out += seg(X0 + wa + 3, wb - 3, y, 's12-t1c', b + ' ' + u, { fly: ph === 1, d: 120 });
            if (ph >= 2) out += brace(X0, BW, y, '合起來 ？', 150);
        } else if (kind === 'take') {
            const wb = Math.max(70, Math.min(BW - 70, BW * b / a)), wa = BW - wb; const y = 140;
            if (ph === 0) out += seg(X0, BW, y, 's12-t0c', a + ' ' + u, {});
            else { out += seg(X0, wa - 3, y, 's12-t0c', ph >= 2 ? '剩下 ？' : '', {}); out += seg(X0 + wa + 3, wb - 3, y, 's12-take', '拿走 ' + b, { d: 80 }); out += brace(X0, BW, y, '原本 ' + a + ' ' + u, 0); }
            if (ph >= 2) out += text(X0 + wa / 2, y + BH + 34, '留下來的', 's12-lab');
        } else if (kind === 'compare') {
            const wb = Math.max(60, BW * b / a); const y1 = 100, y2 = 176;
            out += seg(X0, BW, y1, 's12-t0c', (sk.names[0] ? sk.names[0] + ' ' : '') + a + ' ' + u, {});
            out += seg(X0, wb, y2, 's12-t1c', (sk.names[1] && wb > 150 ? sk.names[1] + ' ' : '') + b + ' ' + u, { d: 150 });
            if (ph >= 1) out += '<g class="s12-in" style="--d:300ms"><path class="s12-pairline" d="M' + (X0 + wb).toFixed(1) + ' ' + (y1 + BH) + 'V' + y2 + '"/></g>';
            if (ph >= 1) out += '<g class="s12-in" style="--d:420ms"><rect class="s12-seg s12-take" x="' + (X0 + wb + 3).toFixed(1) + '" y="' + y2 + '" width="' + (BW - wb - 3).toFixed(1) + '" height="' + BH + '" rx="10"/>' + text(X0 + wb + (BW - wb) / 2, y2 + BH / 2 + 8, '差 ？', 's12-seglab') + '</g>';
        } else if (kind === 'groups') {
            const n = Math.min(b, 8); const gap = 8; const bw = (BW - gap * (n - 1)) / n; const y = 140; const cnt = ph === 0 ? 1 : n;
            for (let i = 0; i < cnt; i++) out += seg(X0 + i * (bw + gap), bw, y, 's12-t' + (i % 2) + 'c', String(a), { d: i * 90 });
            if (b > 8 && ph >= 1) out += text(X0 + BW + 4, y + BH / 2 + 8, '…', 's12-lab', 'start');
            out += text(X0 + BW / 2, y - 18, ph === 0 ? '每組有 ' + a + ' ' + u : '共 ' + b + ' 組，每組一樣多', 's12-lab');
        } else if (kind === 'share') {
            const n = Math.min(b, 8); const gap = 6; const bw = (BW - gap * (n - 1)) / n; const y = 140;
            if (ph === 0) out += seg(X0, BW, y, 's12-t0c', a + ' ' + u, {});
            else { for (let i = 0; i < n; i++) out += seg(X0 + i * (bw + gap), bw, y, i === 0 ? 's12-take' : 's12-t' + (i % 2) + 'c', i === 0 ? '？' : '', { d: i * 70 }); out += brace(X0, BW, y, a + ' ' + u + ' 平分成 ' + b + ' 份', 0); }
        } else if (kind === 'pack') {
            const q = Math.floor(a / b); const n = Math.min(q, 8); const gap = 6; const bw = (BW - gap * (n - 1)) / n; const y = 140;
            if (ph === 0) out += seg(X0, BW, y, 's12-t0c', a + ' ' + u, {});
            else { for (let i = 0; i < n; i++) out += seg(X0 + i * (bw + gap), bw, y, 's12-t' + (i % 2) + 'c', String(b), { d: i * 70 }); if (q > 8) out += text(X0 + BW + 4, y + BH / 2 + 8, '…', 's12-lab', 'start'); out += brace(X0, BW, y, a + ' ' + u + '，每 ' + b + ' 個一組', 0); }
        }
        return out;
    }

    const KINDS = { wpbar: oBar, qbar: oQbar, piles: oPiles, take: oTake, compare: oCompare, groups: oGroups, share: oShare, pack: oPack };
    /* 畫得出來就回傳場景內容字串；畫不出來回傳 null（ScaffoldArt 會改畫原本的圓點圖） */
    function draw(scene, skin) {
        try {
            if (!scene || scene.type !== 'o' || !skin) return null; const f = KINDS[scene.k]; if (!f) return null;
            const s = f(scene, skin); return (typeof s === 'string' && s.length > 40) ? s : null;
        } catch (e) { return null; }
    }
    return { draw: draw, glyph: glyph, glyphHTML: glyphHTML, ITEM_KEYS: ITEM_KEYS, G: G, C: C, crew: crew, codeFor: codeFor, ownCode: ownCode, layout: layout, KINDS: Object.keys(KINDS), version: 1 };
})();
