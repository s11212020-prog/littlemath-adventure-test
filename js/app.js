/* 共用工具、API 呼叫、畫面切換、登出 */
        const ISLAND_ALIASES = {
            "加法島":"加法島", "減法島":"減法島", "乘法島":"乘法島", "除法島":"除法島",
            "應用題島":"應用題島", "四則運算島":"四則運算島",
            "addition":"加法島", "subtraction":"減法島", "multiplication":"乘法島", "division":"除法島",
            "wordProblems":"應用題島", "mixedOperations":"四則運算島"
        };
        const SESSION_ID = 'SES_' + new Date().getTime() + '_' + Math.floor(Math.random() * 10000);
        function genLogId() { return 'LOG_' + new Date().getTime() + '_' + Math.floor(Math.random() * 1000000); }

        let currentUser = null; let selectedIslandForModal = ""; let globalUsers = []; let globalLogs = [];
        const delay = ms => new Promise(res => setTimeout(res, ms));

        function escapeHTML(str) { if(str == null) return ''; return String(str).replace(/[&<>'"]/g, tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag])); }
        function generateUUID() { return 'USR_' + new Date().getTime() + '_' + Math.floor(Math.random() * 10000); }
        /* 示範／離線模式的臨時編號：前綴 TMP_，和後端核發的正式學號（USR_）一眼可分，也絕不會被當成正式學號送出 */
        function generateTempId() { return 'TMP_' + new Date().getTime() + '_' + Math.floor(Math.random() * 10000); }
        
        /* 學生登入後會自動附上 token 的動作（9B-2 起不只作答） */
        const STUDENT_TOKEN_ACTIONS = ['submit_answer', 'scaffold_status', 'practice_log', 'mistake_list', 'mistake_get', 'mistake_summary', 'review_plan', 'mistake_backfill', 'change_pin', 'create_recovery_code', 'regenerate_recovery_code', 'get_upgrade_info', 'get_profile', 'update_student_profile', 'get_my_history', 'preview_class_by_code', 'join_class', 'leave_class', 'confirm_class_share', 'request_class_transfer', 'cancel_class_transfer', 'get_student_class', 'list_student_assignments', 'get_student_inventory', 'claim_reward', 'redeem_voucher', 'save_equipped_items', 'list_student_quizzes', 'quiz_start', 'quiz_save_draft', 'quiz_submit', 'quiz_result'];
        const NO_RETRY_ACTIONS = ['register', 'activate_pin', 'change_pin', 'create_recovery_code', 'regenerate_recovery_code', 'reset_pin_with_recovery_code', 'update_student_profile', 'join_class', 'leave_class', 'confirm_class_share', 'request_class_transfer', 'cancel_class_transfer', 'create_class', 'archive_class', 'restore_class', 'regenerate_class_code', 'decide_transfer_request', 'remove_class_student', 'update_student_real_name', 'approve_pending_identity', 'issue_activation_code', 'revoke_activation_code', 'reset_student_pin', 'create_assignment', 'update_assignment', 'close_assignment'];
        /* 階段 9F-3a：後端回「系統維護中」（SERVICE_MAINTENANCE）時，一律改用這句固定的白話訊息，並顯示提醒條。
           不顯示後端傳來的任何文字，也不顯示表格名稱、欄位或安全資訊；登入／註冊畫面本來就會跳出訊息，所以那兩個不再重複顯示提醒條。 */
        const MAINT_TEXT = '系統暫時維護中，暫時不能登入或作答。請稍後再試，或告訴老師。';
        function showMaintenanceNotice() {
            try {
                let b = document.getElementById('maint-notice');
                if (!b) {
                    b = document.createElement('div'); b.id = 'maint-notice'; b.setAttribute('role', 'alert');
                    b.style.cssText = 'position:fixed;left:12px;right:12px;top:12px;z-index:100000;background:#fff4d6;color:#4a3000;border:2px solid #b07a00;border-radius:14px;padding:12px 14px;font-size:18px;line-height:1.5;box-shadow:0 4px 14px rgba(0,0,0,.25);display:flex;gap:12px;align-items:center;justify-content:space-between';
                    const t = document.createElement('span'); t.id = 'maint-notice-text'; t.textContent = MAINT_TEXT;
                    const x = document.createElement('button'); x.type = 'button'; x.id = 'maint-notice-close'; x.textContent = '知道了';
                    x.style.cssText = 'min-width:44px;min-height:44px;padding:8px 14px;font-size:16px;border-radius:10px;border:2px solid #b07a00;background:#fff;color:#4a3000;cursor:pointer';
                    x.addEventListener('click', function () { b.hidden = true; });
                    b.appendChild(t); b.appendChild(x); document.body.appendChild(b);
                }
                b.hidden = false;
            } catch (e) { /* 提醒條失敗不影響其他流程 */ }
        }
        /* 使用者看得到的用詞：後端訊息裡的「PIN」一律顯示成「密碼」、「保護碼」顯示成「密碼重設碼」、學生帳號的「代碼」顯示成「帳號」（tourfix2.1）。
           只換顯示用的文字欄位（message／note／compat_notice）；後端、API 動作與欄位名稱、錯誤代碼（例如 MUST_CHANGE_PIN）都不變。 */
        function userWords(t) {
            return String(t == null ? '' : t).replace(/代碼或[ \t]*PIN[ \t]*/g, '帳號或密碼').split('代碼或').join('帳號或').split('找不到這個代碼喔！請點擊「註冊新帳號」。').join('找不到這個帳號喔！請點擊「建立帳號」。').split('此代碼已經被使用囉').join('這個帳號已經被使用囉').split('代碼太長了').join('帳號太長了').split('代碼不能以').join('帳號不能以').split('你的代碼裡').join('你的帳號裡').split('保護碼').join('密碼重設碼').replace(/(?<![A-Za-z_])[ \t]*PIN[ \t]*(?![A-Za-z_])/g, '密碼');
        }
        function userWordsData(data) {
            if (data && typeof data === 'object') ['message', 'note', 'compat_notice'].forEach(function (k) { if (typeof data[k] === 'string') data[k] = userWords(data[k]); });
            return data;
        }
        /* 階段 12.3：學生練習路徑的連線有逾時（一般 15 秒、作答與交卷 20 秒）；逾時視同網路失敗。送出作答（submit_answer）逾時時，伺服器可能已經寫入，
           所以重送一律使用同一個 log_id（後端以 log_id 去重），不會變成兩筆。 */
        const API_TIMEOUT_MS = 15000, API_TIMEOUT_SUBMIT_MS = 20000;
        /* 逾時只用在「學生練習路徑」：作答、練習紀錄、錯題本、小屋物品、老師正式測驗的學生端。這些動作都有同一個 log_id／request_id 的安全重送機制。
           教師、管理員、登入、班級等動作維持原本的行為（沒有逾時；它們本來就有自己的「連線時間較長，請勿重複點擊」畫面與冪等的 request_id），避免把「慢但會成功」的操作誤判成失敗。 */
        const API_TIMEOUT_ACTIONS = { submit_answer: API_TIMEOUT_SUBMIT_MS, quiz_submit: API_TIMEOUT_SUBMIT_MS, practice_log: API_TIMEOUT_MS, quiz_start: API_TIMEOUT_MS, quiz_save_draft: API_TIMEOUT_MS, quiz_result: API_TIMEOUT_MS, scaffold_status: API_TIMEOUT_MS, mistake_list: API_TIMEOUT_MS, mistake_get: API_TIMEOUT_MS, mistake_summary: API_TIMEOUT_MS, review_plan: API_TIMEOUT_MS, mistake_backfill: API_TIMEOUT_MS, mistake_reconcile: API_TIMEOUT_MS, get_student_inventory: API_TIMEOUT_MS };
        function apiPrepare(payload) {
            /* 階段 9B-1：學生登入後若拿到 token，作答時自動附上（後端旗標關閉時會被忽略） */
            if (STUDENT_TOKEN_ACTIONS.indexOf(payload.action) >= 0 && !payload.token && typeof AuthSession !== 'undefined' && AuthSession.student && AuthSession.student.token) payload = Object.assign({}, payload, { token: AuthSession.student.token });
            return payload;
        }
        /* 單次連線：成功回傳處理過的資料；網路失敗或逾時丟出例外（e.timeout === true 表示逾時） */
        async function apiAttempt(payload) {
            const ms = API_TIMEOUT_ACTIONS[payload.action] || 0;
            const ac = (ms && typeof AbortController !== 'undefined') ? new AbortController() : null; let timedOut = false;
            const timer = ac ? setTimeout(function () { timedOut = true; ac.abort(); }, ms) : 0;
            try {
                const opt = { method: 'POST', cache: 'no-store', body: JSON.stringify(payload) }; if (ac) opt.signal = ac.signal;
                const r = await fetch(GAS_URL, opt); let data = await r.json();
                if (data && data.status === 'error' && data.code === 'SERVICE_MAINTENANCE') { data = { status: 'error', code: 'SERVICE_MAINTENANCE', message: MAINT_TEXT }; if (payload.action !== 'login' && payload.action !== 'register') showMaintenanceNotice(); return data; }
                if (data && data.code === 'SESSION_INVALID' && payload.action === 'submit_answer' && typeof SessionGuard !== 'undefined') SessionGuard.studentExpired();
                if (data && data.code === 'MUST_CHANGE_PIN' && payload.action === 'submit_answer' && typeof StudentPin !== 'undefined') StudentPin.forceChange();
                if (data && data.status === 'success' && payload.action === 'submit_answer' && typeof CabinNet !== 'undefined' && CabinNet.invalidate) CabinNet.invalidate();   /* 階段 12.3：星星可能變了，小屋物品的暫存失效 */
                return userWordsData(data);
            } catch (e) { if (timedOut) { const te = new Error('timeout'); te.timeout = true; throw te; } throw e; }
            finally { if (timer) clearTimeout(timer); }
        }
        async function apiCall(payload) {
            if(!GAS_URL || !GAS_URL.startsWith("http")) return { status: 'offline' };
            payload = apiPrepare(payload);
            /* 會改變憑證或只顯示一次結果的動作，絕不自動重送（重送可能讓第一次的結果遺失，或重複核發） */
            const canRetry = NO_RETRY_ACTIONS.indexOf(payload.action) < 0;
            for (let t = 0; t < 2; t++) {
                try { return await apiAttempt(payload); }
                catch(e) { if (t === 1 || !canRetry) return { status: 'error', message: '連線失敗，請檢查網路後再試一次' }; await delay(800); }
            }
        }
        /* 只連線一次（不自動重試）：給「暫存佇列」使用，由佇列自己決定下一次什麼時候再試。網路失敗回傳 netError:true（逾時另外標 timeout:true） */
        async function apiCallOnce(payload) {
            if(!GAS_URL || !GAS_URL.startsWith("http")) return { status: 'offline' };
            try { return await apiAttempt(apiPrepare(payload)); }
            catch (e) { return { status: 'error', netError: true, timeout: !!(e && e.timeout), message: '連線失敗，請檢查網路後再試一次' }; }
        }

        /* 全畫面「資料同步中」（階段 8.1：救生圈動畫）。只管顯示／隱藏，不碰 API 內容。
           show() 之後一定要 hide()：呼叫端用 try／finally，成功、失敗、例外都會收尾。busy 用來擋住重複送出。 */
        const Loading = {
            busy: false,
            show: function() { this.busy = true; const e = document.getElementById('loading'); if (e) { e.style.display = 'flex'; e.setAttribute('aria-busy', 'true'); } },
            hide: function() { this.busy = false; const e = document.getElementById('loading'); if (e) { e.style.display = 'none'; e.setAttribute('aria-busy', 'false'); } }
        };

        // 綁定首頁身分按鈕
        document.addEventListener("DOMContentLoaded", () => {
            const studentBtn = document.getElementById("btn-role-student");
            const teacherBtn = document.getElementById("btn-role-teacher");
            if(studentBtn) studentBtn.addEventListener("click", () => switchScreen("screen-student-login"));
            if(teacherBtn) teacherBtn.addEventListener("click", () => switchScreen("screen-teacher-login"));   /* 我是老師：直接進教師登入，不經過管理員頁面 */
            const adminBtn = document.getElementById("btn-role-admin");
            if(adminBtn) adminBtn.addEventListener("click", () => switchScreen("screen-admin-login"));   /* 管理員只從首頁右上角的小按鈕進入 */
        });

        function switchScreen(id) { document.querySelectorAll('.screen').forEach(s => s.classList.remove('active')); document.getElementById(id).classList.add('active'); if (id === 'screen-map' && typeof SeaMap !== 'undefined') SeaMap.onShow(); if (typeof Tutorial !== 'undefined') Tutorial.onScreen(id); }
        /* 階段 12.3：學生登出前，若這台裝置還有這位學生沒同步的作答，先提醒並提供「現在同步／先離開／放棄」；其他情況（教師、管理員、已過期）照舊直接登出 */
        function logoutToRoleSelect() {
            try { if (typeof AnswerQueue !== 'undefined' && AnswerQueue.guardLogout(function () { logoutNow(); })) return; } catch (e) { console.error(e); }
            logoutNow();
        }
        function logoutNow() { try { if (typeof AdaptiveStore !== 'undefined') { AdaptiveStore.flush(true); AdaptiveStore.reset(); } } catch (e) { /* 略過 */ } try { if (typeof CabinNet !== 'undefined' && CabinNet.invalidate) CabinNet.invalidate(); if (typeof AnswerQueue !== 'undefined') AnswerQueue.onLogout(); if (typeof QuizDraft !== 'undefined') QuizDraft.clearAll(); } catch (e) { console.error(e); } if (typeof Tutorial !== 'undefined') Tutorial.abort(); if (typeof TitleRoute !== 'undefined') TitleRoute.close(); Loading.hide(); WP2.reset(); AnimationEngine.cleanup(); QF.state = 'IDLE'; QuestionKeys.detach(); LighthouseSystem.skip(); if (typeof AuthSession !== 'undefined') AuthSession.clearAll(); if (typeof StudentIdentity !== 'undefined') StudentIdentity.set('none'); if (typeof StudentPin !== 'undefined') StudentPin.reset(); if (typeof TeacherPortal !== 'undefined') TeacherPortal.reset(); if (typeof StudentClass !== 'undefined') StudentClass.reset(); if (typeof TeacherClass !== 'undefined') TeacherClass.reset(); if (typeof TaskRun !== 'undefined') TaskRun.reset(); if (typeof StudentTasks !== 'undefined') StudentTasks.reset(); if (typeof TeacherTasks !== 'undefined') TeacherTasks.reset(); if (typeof AdminCenter !== 'undefined') AdminCenter.reset(); if (typeof TeacherQuiz !== 'undefined') TeacherQuiz.reset(); if (typeof StudentQuiz !== 'undefined') StudentQuiz.reset(); if (typeof S12 !== 'undefined') S12.resetAll(); globalUsers = []; globalLogs = []; currentUser = null; selectedIslandForModal = ""; document.getElementById('student-username').value = ""; document.getElementById('admin-pwd').value = ""; switchScreen('screen-role-select'); }
