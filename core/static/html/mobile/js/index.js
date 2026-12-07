(function () {
    "use strict";

    const $ = id => document.getElementById(id);

    const NATIVE_BRIDGE = window.FileSafeChannel || null;
    const USE_HISTORY_BACK = !NATIVE_BRIDGE;

    function hasNativeDirectoryPicker() {
        return !!(NATIVE_BRIDGE && typeof NATIVE_BRIDGE.pickDirectory === "function");
    }

    function pickNativeDirectory(onPicked) {
        if (!hasNativeDirectoryPicker()) return;
        window.__filesafeOnDirectoryPicked = path => {
            window.__filesafeOnDirectoryPicked = null;
            if (path) onPicked(path);
            else showToast("已取消选择目录");
        };
        NATIVE_BRIDGE.pickDirectory();
    }

    function hasNativeExportPicker() {
        return !!(NATIVE_BRIDGE && typeof NATIVE_BRIDGE.pickExportDirectory === "function");
    }

    function pickNativeExportDirectory(onPicked) {
        if (!hasNativeExportPicker()) return;
        window.__filesafeOnExportDirPicked = path => {
            window.__filesafeOnExportDirPicked = null;
            if (path) onPicked(path);
            else showToast("已取消选择导出目录");
        };
        NATIVE_BRIDGE.pickExportDirectory();
    }

    const THEME_KEY = "filesafe-theme";

    const MD_EXT = ["md", "markdown"];
    const TEXT_EXT = ["txt", "log", "json", "js", "mjs", "cjs", "ts", "css", "scss",
        "xml", "yml", "yaml", "ini", "conf", "cfg", "csv", "tsv", "lrc", "c", "h", "hpp",
        "cpp", "cc", "py", "java", "go", "dart", "rs", "sh", "bat", "ps1", "sql", "toml", "gitignore"];
    const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "bmp", "webp", "svg", "ico", "avif"];
    const AUDIO_EXT = ["mp3", "wav", "ogg", "oga", "m4a", "aac", "flac", "opus"];
    const VIDEO_EXT = ["mp4", "webm", "ogv", "m4v", "mov", "mkv", "avi"];
    const PDF_EXT = ["pdf"];
    const WORD_EXT = ["docx", "docm", "dotx", "dotm"];
    const EXCEL_EXT = ["xlsx", "xlsm", "xlsb", "xls", "xltx", "xltm"];
    const PPT_EXT = ["pptx", "pptm", "ppsx", "ppsm", "potx", "potm"];
    const HTML_EXT = ["html", "htm"];

    const SVG_HEAD = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" ' +
        'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">';

    const ICONS = {
        folder: SVG_HEAD +
            '<path d="M2 12.4V4.3a.8.8 0 0 1 .8-.8h3l1.5 1.7h6a.8.8 0 0 1 .8.8v6.4a.8.8 0 0 1-.8.8H2.8a.8.8 0 0 1-.8-.8Z"/>' +
            '</svg>',
        text: SVG_HEAD +
            '<path d="M3.6 2.3h5.1l3.7 3.7v7.7a.8.8 0 0 1-.8.8H3.6a.8.8 0 0 1-.8-.8V3.1a.8.8 0 0 1 .8-.8Z"/>' +
            '<path d="M8.5 2.4v3.6h3.6"/>' +
            '<path d="M5.6 9.1h4.8M5.6 11.4h4.8"/>' +
            '</svg>',
        image: SVG_HEAD +
            '<rect x="2.1" y="3.1" width="11.8" height="9.8" rx="1.1"/>' +
            '<circle cx="5.7" cy="6.5" r="1.1"/>' +
            '<path d="M2.5 11.5 5.9 8.7l2.3 2 2.1-1.7 3.2 2.5"/>' +
            '</svg>',
        audio: SVG_HEAD +
            '<path d="M6.5 11.3V4.7l6-1.4v6.4"/>' +
            '<ellipse cx="5" cy="11.6" rx="1.5" ry="1.2"/>' +
            '<ellipse cx="11" cy="10.2" rx="1.5" ry="1.2"/>' +
            '</svg>',
        video: SVG_HEAD +
            '<rect x="2.1" y="3.5" width="11.8" height="9" rx="1.1"/>' +
            '<path d="M6.6 6.4 10.1 8 6.6 9.6Z"/>' +
            '</svg>',
        pdf: SVG_HEAD +
            '<path d="M3.6 2.3h5.1l3.7 3.7v7.7a.8.8 0 0 1-.8.8H3.6a.8.8 0 0 1-.8-.8V3.1a.8.8 0 0 1 .8-.8Z"/>' +
            '<path d="M8.5 2.4v3.6h3.6"/>' +
            '<path d="M5.8 11.3V6.9h1.2a1.1 1.1 0 0 1 0 2.2H5.8"/>' +
            '</svg>',
        docx: SVG_HEAD +
            '<path d="M3.6 2.3h5.1l3.7 3.7v7.7a.8.8 0 0 1-.8.8H3.6a.8.8 0 0 1-.8-.8V3.1a.8.8 0 0 1 .8-.8Z"/>' +
            '<path d="M8.5 2.4v3.6h3.6"/>' +
            '<text x="8" y="12.4" font-size="5" font-weight="700" text-anchor="middle" ' +
            'fill="currentColor" stroke="none">W</text>' +
            '</svg>',
        xlsx: SVG_HEAD +
            '<path d="M3.6 2.3h5.1l3.7 3.7v7.7a.8.8 0 0 1-.8.8H3.6a.8.8 0 0 1-.8-.8V3.1a.8.8 0 0 1 .8-.8Z"/>' +
            '<path d="M8.5 2.4v3.6h3.6"/>' +
            '<text x="8" y="12.4" font-size="5" font-weight="700" text-anchor="middle" ' +
            'fill="currentColor" stroke="none">X</text>' +
            '</svg>',
        pptx: SVG_HEAD +
            '<path d="M3.6 2.3h5.1l3.7 3.7v7.7a.8.8 0 0 1-.8.8H3.6a.8.8 0 0 1-.8-.8V3.1a.8.8 0 0 1 .8-.8Z"/>' +
            '<path d="M8.5 2.4v3.6h3.6"/>' +
            '<text x="8" y="12.4" font-size="5" font-weight="700" text-anchor="middle" ' +
            'fill="currentColor" stroke="none">P</text>' +
            '</svg>',
        html: SVG_HEAD +
            '<path d="M5.6 5.4 2.8 8l2.8 2.6"/>' +
            '<path d="M10.4 5.4 13.2 8l-2.8 2.6"/>' +
            '<path d="M9.1 3.8 6.9 12.2"/>' +
            '</svg>',
        md: SVG_HEAD +
            '<path d="M3.6 2.3h5.1l3.7 3.7v7.7a.8.8 0 0 1-.8.8H3.6a.8.8 0 0 1-.8-.8V3.1a.8.8 0 0 1 .8-.8Z"/>' +
            '<path d="M8.5 2.4v3.6h3.6"/>' +
            '<text x="8" y="12.4" font-size="5" font-weight="700" text-anchor="middle" ' +
            'fill="currentColor" stroke="none">M</text>' +
            '</svg>',
        other: SVG_HEAD +
            '<circle cx="8" cy="8" r="5.8"/>' +
            '<path d="M6.2 6.3a1.9 1.9 0 1 1 2.4 2.2c-.4.1-.6.5-.6 1"/>' +
            '<circle cx="8" cy="11.4" r=".7" fill="currentColor" stroke="none"/>' +
            '</svg>',
        more: SVG_HEAD +
            '<circle cx="3.6" cy="8" r="1.2" fill="currentColor" stroke="none"/>' +
            '<circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/>' +
            '<circle cx="12.4" cy="8" r="1.2" fill="currentColor" stroke="none"/>' +
            '</svg>',
        download: SVG_HEAD +
            '<path d="M8 2.6v7.4"/><path d="M4.9 7 8 10.1 11.1 7"/><path d="M3.2 12.8h9.6"/>' +
            '</svg>',
        export: SVG_HEAD +
            '<path d="M8 13.4V6"/><path d="M4.9 9.1 8 6l3.1 3.1"/><path d="M3.2 3.2h9.6"/>' +
            '</svg>',
        trash: SVG_HEAD +
            '<path d="M3 4.6h10"/><path d="M5.4 4.6V3.2a.8.8 0 0 1 .8-.8h3.6a.8.8 0 0 1 .8.8v1.4"/>' +
            '<path d="M4.4 4.6l.6 8.2a.8.8 0 0 0 .8.7h4.4a.8.8 0 0 0 .8-.7l.6-8.2"/>' +
            '</svg>',
        add: SVG_HEAD +
            '<path d="M8 3.2v9.6M3.2 8h9.6"/>' +
            '</svg>',
        lock: SVG_HEAD +
            '<rect x="3.4" y="7.1" width="9.2" height="6.6" rx="1.4"/>' +
            '<path d="M5.6 7.1V5.4a2.4 2.4 0 0 1 4.8 0v1.7"/>' +
            '</svg>'
    };

    let stores = [];
    let storesHint = "选择一个库，输入密码后浏览内容";
    let session = { token: "", dir: "", files: [] };
    let currentPath = "";
    let searchTerm = "";
    let tasks = [];
    let watchedTasks = new Set();
    let lastFinished = null;
    let taskTimer = null;
    let toastTimer = null;
    let activeView = "stores";
    let currentPreviewEntry = null;
    let galleryViewerOpen = false;
    let sheetDismiss = null;

    /* ---------------- 基础工具 ---------------- */

    function extOf(path) {
        const name = String(path).split("/").pop() || "";
        const index = name.lastIndexOf(".");
        return index > 0 ? name.slice(index + 1).toLowerCase() : "";
    }

    function baseName(path) {
        const parts = String(path).split(/[\\/]/).filter(Boolean);
        return parts.length ? parts[parts.length - 1] : path;
    }

    function navigateTo(path) {
        if (path === currentPath) {
            renderFiles();
            return;
        }

        currentPath = path;
        searchTerm = "";
        const search = $("fileSearch");
        if (search) search.value = "";
        renderFiles();
    }

    function kindOf(path) {
        const ext = extOf(path);
        if (IMAGE_EXT.includes(ext)) return "image";
        if (AUDIO_EXT.includes(ext)) return "audio";
        if (VIDEO_EXT.includes(ext)) return "video";
        if (PDF_EXT.includes(ext)) return "pdf";
        if (WORD_EXT.includes(ext)) return "docx";
        if (EXCEL_EXT.includes(ext)) return "xlsx";
        if (PPT_EXT.includes(ext)) return "pptx";
        if (HTML_EXT.includes(ext)) return "html";
        if (MD_EXT.includes(ext)) return "md";
        if (TEXT_EXT.includes(ext)) return "text";
        return "other";
    }

    function formatSize(bytes) {
        if (!bytes) return "0 B";
        if (bytes < 1024) return bytes + " B";
        const units = ["KB", "MB", "GB", "TB"];
        let value = bytes;
        let index = -1;
        do {
            value /= 1024;
            index++;
        } while (value >= 1024 && index < units.length - 1);
        return value.toFixed(1) + " " + units[index];
    }

    function showMsg(el, text, type) {
        el.textContent = text;
        el.className = "msg show " + (type || "info");
    }

    function hideMsg(el) {
        el.className = "msg";
        el.textContent = "";
    }

    function showToast(text) {
        const el = $("toast");
        el.textContent = text;
        el.classList.remove("hidden");
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.add("hidden"), 2600);
    }

    async function callApi(path, options) {
        try {
            const response = await fetch(path, options);
            const text = await response.text();
            try {
                return JSON.parse(text);
            } catch (e) {
                return { ok: false, error: text || ("HTTP " + response.status) };
            }
        } catch (e) {
            return { ok: false, error: "网络请求失败: " + e.message };
        }
    }

    function postJson(path, data) {
        return callApi(path, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data)
        });
    }

    function fileUrl(id, download) {
        return "/api/file?token=" + encodeURIComponent(session.token) +
            "&id=" + encodeURIComponent(id) + (download ? "&download=1" : "");
    }

    /* ---------------- 主题 ---------------- */

    function currentTheme() {
        return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    }

    function applyTheme(theme) {
        document.documentElement.setAttribute("data-theme", theme);
        try {
            localStorage.setItem(THEME_KEY, theme);
        } catch (e) { }
        const meta = $("themeColor");
        if (meta) meta.setAttribute("content", theme === "light" ? "#f4f7fc" : "#0f172a");
        if (NATIVE_BRIDGE && typeof NATIVE_BRIDGE.setTheme === "function") {
            try {
                NATIVE_BRIDGE.setTheme(theme);
            } catch (e) { }
        }
    }

    $("themeBtn").addEventListener("click", () => {
        applyTheme(currentTheme() === "light" ? "dark" : "light");
    });

    /* ---------------- 禁用缩放手势 ---------------- */

    ["gesturestart", "gesturechange", "gestureend"].forEach(type => {
        document.addEventListener(type, event => event.preventDefault(), { passive: false });
    });

    document.addEventListener("touchmove", event => {
        if (event.touches.length > 1) event.preventDefault();
    }, { passive: false });

    document.addEventListener("dblclick", event => event.preventDefault(), { passive: false });

    document.addEventListener("wheel", event => {
        if (event.ctrlKey) event.preventDefault();
    }, { passive: false });

    /* ---------------- 弹层状态 ---------------- */

    function sheetVisible() {
        return !$("sheetMask").classList.contains("hidden");
    }

    function previewVisible() {
        const preview = $("preview");
        return !!preview && !preview.classList.contains("hidden");
    }

    /* ---------------- 浏览器返回 ---------------- */

    let backGuards = 0;
    let leaving = false;

    function pushBackGuard() {
        if (!USE_HISTORY_BACK) return;
        try {
            history.pushState({ fsBack: 1 }, "", "");
            backGuards += 1;
            leaving = false;
        } catch (e) { }
    }

    function leavePage() {
        leaving = true;
        try {
            history.back();
        } catch (e) { }
    }

    if (USE_HISTORY_BACK) {
        if (history.state && history.state.fsBack) backGuards = 1;
        else pushBackGuard();

        window.addEventListener("popstate", () => {
            if (backGuards > 0) backGuards -= 1;
            if (leaving) {
                leavePage();
                return;
            }
            if (handleBack()) {
                pushBackGuard();
                return;
            }
            leavePage();
        });
    }

    /* ---------------- 视图切换 ---------------- */

    function hasActiveTasks() {
        return tasks.some(task => task.state === "queued" || task.state === "running");
    }

    function applyView(name) {
        if (name === "files" && !session.token) name = "stores";
        activeView = name;
        document.querySelectorAll(".view").forEach(view => {
            view.classList.toggle("active", view.id === "view-" + name);
        });
        const tabName = name === "stores" ? "files" : name;
        document.querySelectorAll(".tab").forEach(tab => {
            tab.classList.toggle("active", tab.dataset.view === tabName);
        });

        updateAppbar();

        if (name === "stores") loadStores();
        if (name === "files") renderFiles();
        if (name === "tasks") refreshTasks();

        if (name === "tasks" || hasActiveTasks()) startPolling();
        else stopPolling();
    }

    function setView(name) {
        if (name === "files" && !session.token) name = "stores";
        applyView(name);
    }

    document.querySelectorAll(".tab").forEach(tab => {
        tab.addEventListener("click", () => setView(tab.dataset.view));
    });

    /* ---------------- 弹层 ---------------- */

    function showSheet() {
        $("sheetMask").classList.remove("hidden");
    }

    function closeSheet() {
        if (!sheetVisible()) return;
        closeSheetNow();
    }

    function closeSheetNow() {
        $("sheetMask").classList.add("hidden");
        $("sheetBody").innerHTML = "";
        $("sheetActions").innerHTML = "";
        hideMsg($("sheetMsg"));
        const dismiss = sheetDismiss;
        sheetDismiss = null;
        if (dismiss) dismiss();
    }

    $("sheetClose").addEventListener("click", closeSheet);
    $("sheetMask").addEventListener("click", event => {
        if (event.target === $("sheetMask")) closeSheet();
    });

    function openFormSheet(options) {
        sheetDismiss = null;

        const body = $("sheetBody");
        body.innerHTML = "";

        const form = document.createElement("form");
        form.addEventListener("submit", event => {
            event.preventDefault();
            run();
        });
        body.appendChild(form);

        (options.fields || []).forEach(field => {
            const wrap = document.createElement("div");
            wrap.className = "field";

            const label = document.createElement("label");
            label.textContent = field.label;
            label.setAttribute("for", "mf-" + field.id);

            const input = document.createElement("input");
            input.id = "mf-" + field.id;
            input.type = field.type || "text";
            input.value = field.value || "";
            if (field.type === "password") input.autocomplete = "current-password";
            else input.autocomplete = "off";
            if (field.placeholder) input.placeholder = field.placeholder;
            if (field.readonly) input.readOnly = true;

            wrap.appendChild(label);

            const row = document.createElement("div");
            row.className = "field-row";
            row.appendChild(input);
            wrap.appendChild(row);

            if (field.action && typeof field.action.onClick === "function") {
                const action = document.createElement("button");
                action.type = "button";
                action.className = "ghost field-action";
                action.textContent = field.action.text || "选择";
                action.addEventListener("click", () => field.action.onClick(input));
                row.appendChild(action);
                row.classList.add("has-action");
            }

            if (field.hint) {
                const hint = document.createElement("div");
                hint.className = "field-hint";
                hint.textContent = field.hint;
                wrap.appendChild(hint);
            }
            form.appendChild(wrap);
        });

        hideMsg($("sheetMsg"));
        $("sheetTitle").textContent = options.title;

        const actions = $("sheetActions");
        actions.innerHTML = "";

        const submit = document.createElement("button");
        submit.type = "button";
        submit.className = "primary";
        submit.textContent = options.submitText || "提交";

        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "ghost";
        cancel.textContent = "取消";
        cancel.addEventListener("click", closeSheet);

        actions.appendChild(submit);
        actions.appendChild(cancel);

        const readValues = () => {
            const values = {};
            (options.fields || []).forEach(field => {
                const input = $("mf-" + field.id);
                values[field.id] = input ? input.value.trim() : "";
            });
            return values;
        };

        let running = false;
        const run = async () => {
            if (running) return;
            running = true;
            submit.disabled = true;
            hideMsg($("sheetMsg"));
            try {
                const error = await options.onSubmit(readValues());
                if (error) showMsg($("sheetMsg"), error, "err");
                else closeSheet();
            } catch (e) {
                showMsg($("sheetMsg"), (e && e.message) || String(e), "err");
            } finally {
                running = false;
                submit.disabled = false;
            }
        };

        submit.addEventListener("click", run);

        showSheet();
        if (options.autoFocus !== false && !NATIVE_BRIDGE) {
            const first = form.querySelector("input:not([readonly])");
            if (first) setTimeout(() => first.focus(), 90);
        }
    }

    function openActionSheet(title, actions) {
        sheetDismiss = null;

        const body = $("sheetBody");
        body.innerHTML = "";

        const menu = document.createElement("div");
        menu.className = "menu";

        actions.forEach(action => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "menu-item" + (action.danger ? " danger" : "");

            if (action.icon && ICONS[action.icon]) {
                const icon = document.createElement("span");
                icon.innerHTML = ICONS[action.icon];
                button.appendChild(icon);
            }

            const label = document.createElement("span");
            label.className = "menu-label";
            label.textContent = action.label;
            button.appendChild(label);

            button.addEventListener("click", () => {
                closeSheet();
                if (action.onClick) action.onClick();
            });

            menu.appendChild(button);
        });

        body.appendChild(menu);
        hideMsg($("sheetMsg"));
        $("sheetTitle").textContent = title;
        $("sheetActions").innerHTML = "";
        showSheet();
    }

    function confirmSheet(title, text, confirmText, danger) {
        return new Promise(resolve => {
            const body = $("sheetBody");
            body.innerHTML = "";

            const desc = document.createElement("div");
            desc.className = "menu-desc";
            desc.textContent = text;
            body.appendChild(desc);

            hideMsg($("sheetMsg"));
            $("sheetTitle").textContent = title;

            const actions = $("sheetActions");
            actions.innerHTML = "";

            const ok = document.createElement("button");
            ok.type = "button";
            ok.className = "primary" + (danger ? " danger" : "");
            ok.textContent = confirmText || "确定";

            const cancel = document.createElement("button");
            cancel.type = "button";
            cancel.className = "ghost";
            cancel.textContent = "取消";

            const finish = value => {
                sheetDismiss = null;
                closeSheet();
                resolve(value);
            };

            ok.addEventListener("click", () => finish(true));
            cancel.addEventListener("click", () => finish(false));
            sheetDismiss = () => resolve(false);

            actions.appendChild(ok);
            actions.appendChild(cancel);
            showSheet();
        });
    }

    /* ---------------- 加密库 ---------------- */

    async function loadStores() {
        const data = await callApi("/api/stores");
        if (!data.ok) {
            renderStoreMessage("读取加密库失败：" + (data.error || "未知错误"));
            return;
        }
        stores = data.stores || [];
        renderStores();
    }

    function renderStoreMessage(text) {
        const list = $("storeList");
        list.innerHTML = "";
        const empty = document.createElement("div");
        empty.className = "empty-state";
        empty.textContent = text;
        list.appendChild(empty);
        storesHint = "无法读取加密库列表";
        updateAppbar();
    }

    function renderStores() {
        const list = $("storeList");
        list.innerHTML = "";

        if (!stores.length) {
            storesHint = "还没有加密库，先加密一个目录";
            updateAppbar();
            const empty = document.createElement("div");
            empty.className = "empty-state";

            const icon = document.createElement("div");
            icon.className = "empty-icon";
            icon.innerHTML = ICONS.lock;

            const title = document.createElement("div");
            title.className = "empty-title";
            title.textContent = "暂无加密库";

            const text = document.createElement("div");
            text.className = "empty-text";
            text.textContent = "点击下方「加密新目录」把本机目录加密成可浏览的加密库";

            empty.appendChild(icon);
            empty.appendChild(title);
            empty.appendChild(text);
            list.appendChild(empty);
            return;
        }

        storesHint = "共 " + stores.length + " 个加密库";
        updateAppbar();
        stores.forEach(name => list.appendChild(createStoreCard(name)));
    }

    function createStoreCard(name) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "store-card";

        const icon = document.createElement("span");
        icon.className = "store-icon";
        icon.innerHTML = ICONS.lock;

        const main = document.createElement("div");
        main.className = "store-main";

        const title = document.createElement("div");
        title.className = "store-name";
        title.textContent = name;

        const sub = document.createElement("div");
        sub.className = "store-sub";
        sub.textContent = "加密库 · 点击打开";

        main.appendChild(title);
        main.appendChild(sub);

        const arrow = document.createElement("span");
        arrow.className = "store-arrow";
        arrow.textContent = "›";

        card.appendChild(icon);
        card.appendChild(main);
        card.appendChild(arrow);

        card.addEventListener("click", () => openStoreSheet(name));
        return card;
    }

    function openStoreSheet(name) {
        openFormSheet({
            title: "打开加密库",
            submitText: "打开",
            fields: [
                { id: "dir", label: "目录", value: name, readonly: true },
                { id: "password", label: "密码", type: "password", placeholder: "输入打开该目录的密码" }
            ],
            onSubmit: async values => {
                if (!values.password) return "请输入密码";

                let encrypted;
                try {
                    encrypted = await FileSafeCrypto.encryptPassword(values.password);
                } catch (e) {
                    return (e && e.message) || "密码加密失败";
                }

                const data = await postJson("/api/open", { dir: name, password: encrypted });
                if (!data.ok) return data.error || "打开失败";

                openSession(data);
                return "";
            }
        });
    }

    function openEncryptSheet() {
        const native = hasNativeDirectoryPicker();
        openFormSheet({
            title: "加密新目录",
            submitText: "开始加密",
            fields: [
                {
                    id: "dir",
                    label: "目录",
                    placeholder: native ? "点击右侧按钮选择手机目录" : "本机待加密目录的绝对路径",
                    hint: native ? "选择手机存储中的目录，加密后存入 .FileSafe" : "例如 D:\\documents\\photos",
                    action: native ? {
                        text: "选择",
                        onClick: input => pickNativeDirectory(path => {
                            input.value = path;
                        })
                    } : null
                },
                {
                    id: "password",
                    label: "密码",
                    type: "password",
                    placeholder: "用于加密该目录的密码"
                }
            ],
            onSubmit: async values => {
                if (!values.dir) return "请输入待加密目录的绝对路径";
                if (!values.password) return "请输入加密密码";

                let encrypted;
                try {
                    encrypted = await FileSafeCrypto.encryptPassword(values.password);
                } catch (e) {
                    return (e && e.message) || "密码加密失败";
                }

                const data = await postJson("/api/encrypt", {
                    dir: values.dir,
                    password: encrypted
                });
                if (!data.ok) return data.error || "提交失败";

                watchTask(data.id);
                showToast("已提交加密任务");
                setView("tasks");
                refreshTasks();
                return "";
            }
        });
    }

    function openSession(data) {
        session = {
            token: data.token,
            dir: data.dir,
            files: data.files || []
        };
        currentPath = "";
        searchTerm = "";
        const search = $("fileSearch");
        if (search) search.value = "";
        updateAppbar();
        setView("files");
        renderFiles();
        showToast("已打开：" + data.dir);
    }

    function updateAppbar() {
        const titles = { stores: "加密库", files: "文件", tasks: "后台任务" };
        let title = titles[activeView] || "文件保险箱";
        let sub = "AES-256-CTR";

        if (activeView === "stores") {
            sub = storesHint;
        } else if (activeView === "files") {
            if (session.token) {
                title = session.dir;
                sub = "";
            } else {
                sub = "尚未打开加密库";
            }
        } else if (activeView === "tasks") {
            sub = tasks.length ? tasks.length + " 个任务" : "加密、添加、删除与导出按顺序执行";
        }

        $("appbarTitle").textContent = title;
        $("appbarSub").textContent = sub;
        $("appbarSub").classList.toggle("hidden", !sub);

        const inFiles = activeView === "files";
        $("refreshBtn").classList.toggle("hidden", inFiles);
        $("closeSessionBtn").classList.toggle("hidden", !inFiles || !session.token);
    }

    function handleExpired(data) {
        if (data && !data.ok && /会话/.test(data.error || "")) {
            resetSession("会话已失效，请重新打开加密库");
            return true;
        }
        return false;
    }

    function resetSession(message) {
        session = { token: "", dir: "", files: [] };
        currentPath = "";
        searchTerm = "";
        watchedTasks.clear();
        const search = $("fileSearch");
        if (search) search.value = "";
        if (sheetVisible()) closeSheetNow();
        closePreviewNow();
        activeView = "stores";
        applyView("stores");
        if (message) showToast(message);
    }

    /* ---------------- 文件浏览 ---------------- */

    function childrenOf(prefix) {
        const dirs = new Map();
        const files = [];

        session.files.forEach(file => {
            const path = String(file.path);
            if (prefix) {
                if (path !== prefix && !path.startsWith(prefix + "/")) return;
            }
            const rest = prefix ? path.slice(prefix.length + 1) : path;
            if (!rest) return;

            const index = rest.indexOf("/");
            if (index >= 0) {
                const name = rest.slice(0, index);
                const dirPath = prefix ? prefix + "/" + name : name;
                let dir = dirs.get(dirPath);
                if (!dir) {
                    dir = { type: "dir", name: name, path: dirPath, size: 0, count: 0 };
                    dirs.set(dirPath, dir);
                }
                dir.size += file.size || 0;
                dir.count += 1;
            } else {
                files.push({
                    type: "file",
                    name: rest,
                    path: path,
                    size: file.size || 0,
                    file: file
                });
            }
        });

        const dirList = [...dirs.values()].sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
        const fileList = files.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
        return dirList.concat(fileList);
    }

    function visibleEntries() {
        const term = searchTerm.trim().toLowerCase();
        if (!term) return childrenOf(currentPath);

        const scope = currentPath ? currentPath + "/" : "";

        return session.files
            .filter(file => String(file.path).startsWith(scope))
            .filter(file => String(file.path).toLowerCase().includes(term))
            .map(file => ({
                type: "file",
                name: baseName(file.path),
                path: file.path,
                size: file.size || 0,
                file: file,
                searchHit: true
            }))
            .sort((a, b) => a.path.localeCompare(b.path, "zh-CN"));
    }

    function renderFiles() {
        const hasSession = !!session.token;
        $("filesTools").classList.toggle("hidden", !hasSession);
        $("noSession").classList.toggle("hidden", hasSession);

        const list = $("fileList");
        list.innerHTML = "";

        updateAppbar();

        if (!hasSession) {
            $("crumb").classList.add("hidden");
            return;
        }

        renderCrumb();
        $("crumb").classList.toggle("hidden", !!searchTerm);

        const entries = visibleEntries();

        if (!entries.length) {
            const empty = document.createElement("div");
            empty.className = "empty-state";

            if (searchTerm.trim()) {
                const title = document.createElement("div");
                title.className = "empty-title";
                title.textContent = "未找到匹配内容";

                const text = document.createElement("div");
                text.className = "empty-text";
                text.textContent = (currentPath ? "当前目录及其子目录" : "加密库") +
                    "中没有文件匹配「" + searchTerm.trim() + "」";

                const clear = document.createElement("button");
                clear.type = "button";
                clear.className = "ghost";
                clear.textContent = "清除搜索";
                clear.addEventListener("click", clearSearch);

                empty.appendChild(title);
                empty.appendChild(text);
                empty.appendChild(clear);
            } else {
                const title = document.createElement("div");
                title.className = "empty-title";
                title.textContent = "该目录为空";

                const text = document.createElement("div");
                text.className = "empty-text";
                text.textContent = "点击右上角「+」可把本机文件或目录加密添加到当前目录";

                empty.appendChild(title);
                empty.appendChild(text);
            }

            list.appendChild(empty);
            return;
        }

        entries.forEach(entry => list.appendChild(createFileRow(entry)));
    }

    function createFileRow(entry) {
        const row = document.createElement("div");
        row.className = "file-row";

        const icon = document.createElement("span");
        icon.className = "file-icon" + (entry.type === "dir" ? " dir" : "");
        icon.innerHTML = ICONS[entry.type === "dir" ? "folder" : kindOf(entry.path)];

        const main = document.createElement("div");
        main.className = "file-main";

        const name = document.createElement("div");
        name.className = "file-name";
        name.textContent = entry.name;

        const meta = document.createElement("div");
        meta.className = "file-meta";
        if (entry.type === "dir") {
            meta.textContent = entry.count + " 个文件 · " + formatSize(entry.size);
        } else if (entry.searchHit) {
            meta.textContent = entry.path + " · " + formatSize(entry.size);
        } else {
            const ext = extOf(entry.path);
            meta.textContent = (ext ? ext.toUpperCase() + " · " : "") + formatSize(entry.size);
        }

        main.appendChild(name);
        main.appendChild(meta);

        const more = document.createElement("button");
        more.type = "button";
        more.className = "icon-btn";
        more.title = "更多操作";
        more.innerHTML = ICONS.more;
        more.addEventListener("click", event => {
            event.stopPropagation();
            openEntryMenu(entry);
        });

        row.appendChild(icon);
        row.appendChild(main);
        row.appendChild(more);

        row.addEventListener("click", () => {
            if (entry.type === "dir") {
                navigateTo(entry.path);
            } else {
                openPreview(entry);
            }
        });

        return row;
    }

    function renderCrumb() {
        const crumb = $("crumb");
        crumb.innerHTML = "";

        const parts = currentPath.split("/").filter(Boolean);

        const root = document.createElement("button");
        root.type = "button";
        root.className = "crumb-item" + (parts.length ? "" : " current");
        root.textContent = "根目录";
        root.addEventListener("click", () => {
            navigateTo("");
        });
        crumb.appendChild(root);

        parts.forEach((part, index) => {
            const target = parts.slice(0, index + 1).join("/");

            const sep = document.createElement("span");
            sep.className = "crumb-sep";
            sep.textContent = "/";
            crumb.appendChild(sep);

            const item = document.createElement("button");
            item.type = "button";
            item.className = "crumb-item" + (index === parts.length - 1 ? " current" : "");
            item.textContent = part;
            item.addEventListener("click", () => {
                navigateTo(target);
            });
            crumb.appendChild(item);
        });
    }

    function clearSearch() {
        searchTerm = "";
        $("fileSearch").value = "";
        renderFiles();
        $("fileSearch").focus();
    }

    $("fileSearch").addEventListener("input", event => {
        searchTerm = event.target.value;
        renderFiles();
    });

    $("refreshBtn").addEventListener("click", () => {
        if (activeView === "tasks") refreshTasks();
        else loadStores();
    });

    function handleBack() {
        if (sheetVisible()) {
            closeSheetNow();
            return true;
        }
        if (previewVisible()) {
            if (galleryViewerOpen) {
                galleryViewerOpen = false;
                const frame = $("previewStage").firstElementChild;
                if (frame && frame.contentWindow) {
                    frame.contentWindow.postMessage({ type: "filesafe-gallery", action: "close" },
                        window.location.origin);
                }
                return true;
            }
            closePreviewNow();
            return true;
        }
        if (activeView === "files" && searchTerm) {
            searchTerm = "";
            $("fileSearch").value = "";
            renderFiles();
            return true;
        }
        if (activeView === "files" && currentPath) {
            navigateTo(currentPath.split("/").slice(0, -1).join("/"));
            return true;
        }
        return false;
    }

    window.__filesafeBack = handleBack;

    $("gotoStores").addEventListener("click", () => setView("stores"));

    $("closeSessionBtn").addEventListener("click", async () => {
        if (!session.token) return;
        const ok = await confirmSheet("关闭加密库", "关闭后需要重新输入密码才能浏览该加密库。", "关闭");
        if (ok) resetSession("已关闭当前加密库");
    });

    $("addBtn").addEventListener("click", () => openAddSheet(currentPath));

    function openEntryMenu(entry) {
        if (entry.type === "dir") {
            openActionSheet("目录操作", [
                { label: "添加文件到此目录", icon: "add", onClick: () => openAddSheet(entry.path) },
                { label: "导出此目录到下载目录", icon: "export", onClick: () => exportEntry(entry) },
                { label: "删除此目录", icon: "trash", danger: true, onClick: () => deleteEntry(entry) }
            ]);
            return;
        }

        openActionSheet("文件操作", [
            { label: "预览文件", icon: kindOf(entry.path), onClick: () => openPreview(entry) },
            { label: "导出此文件到下载目录", icon: "export", onClick: () => exportEntry(entry) },
            { label: "下载文件", icon: "download", onClick: () => downloadFile(entry.file) },
            { label: "删除文件", icon: "trash", danger: true, onClick: () => deleteEntry(entry) }
        ]);
    }

    function openAddSheet(target) {
        const native = hasNativeDirectoryPicker();
        const targetLabel = "/" + (target || "");
        openFormSheet({
            title: target ? "添加到 " + baseName(target) : "添加到根目录",
            submitText: "添加到队列",
            fields: [
                { id: "target", label: "目标目录", value: targetLabel, readonly: true },
                {
                    id: "path",
                    label: "本机路径",
                    placeholder: native ? "点击右侧按钮选择手机目录" : "要添加的文件或目录绝对路径",
                    hint: native ? "选择手机存储中的目录加入队列" : "该路径位于运行 FileSafe 的电脑上",
                    action: native ? {
                        text: "选择",
                        onClick: input => pickNativeDirectory(path => {
                            input.value = path;
                        })
                    } : null
                }
            ],
            onSubmit: async values => {
                if (!values.path) return "请输入本机路径";

                const data = await postJson("/api/add", {
                    token: session.token,
                    target: target || "",
                    path: values.path
                });
                if (!data.ok) {
                    handleExpired(data);
                    return data.error || "添加失败";
                }

                watchTask(data.id);
                showToast("已加入任务队列：" + (baseName(values.path) || values.path));
                refreshTasks();
                return "";
            }
        });
    }

    async function exportEntry(entry) {
        if (hasNativeExportPicker()) {
            openExportSheet(entry);
            return;
        }

        const ok = await confirmSheet(
            "导出到下载目录",
            "确定把「" + entry.path + "」解密导出到下载目录？",
            "导出"
        );
        if (!ok) return;

        const data = await postJson("/api/export", { token: session.token, path: entry.path });
        if (!data.ok) {
            if (!handleExpired(data)) showToast(data.error || "导出失败");
            return;
        }

        watchTask(data.id);
        showToast("已加入导出任务：" + entry.name);
        refreshTasks();
    }

    function openExportSheet(entry) {
        openFormSheet({
            title: "导出文件",
            submitText: "导出",
            autoFocus: false,
            fields: [
                {
                    id: "dest",
                    label: "导出目录",
                    placeholder: "留空则导出到下载目录",
                    hint: "导出后的明文文件保存在该目录下",
                    action: {
                        text: "选择",
                        onClick: input => pickNativeExportDirectory(path => {
                            input.value = path;
                        })
                    }
                }
            ],
            onSubmit: async values => {
                const data = await postJson("/api/export", {
                    token: session.token,
                    path: entry.path,
                    dest: values.dest
                });
                if (!data.ok) {
                    handleExpired(data);
                    return data.error || "导出失败";
                }

                watchTask(data.id);
                showToast("已加入导出任务：" + entry.name);
                refreshTasks();
                return "";
            }
        });
    }

    async function deleteEntry(entry) {
        const tip = entry.type === "dir"
            ? "将删除目录「" + entry.path + "」及其中全部文件，且无法恢复。"
            : "将删除文件「" + entry.path + "」，且无法恢复。";
        const ok = await confirmSheet("删除确认", tip, "删除", true);
        if (!ok) return;

        const data = await postJson("/api/delete", { token: session.token, path: entry.path });
        if (!data.ok) {
            if (!handleExpired(data)) showToast(data.error || "删除失败");
            return;
        }

        watchTask(data.id);
        showToast("已加入删除任务：" + entry.name);
        if (currentPreviewEntry && currentPreviewEntry.path === entry.path) closePreview();
        refreshTasks();
    }

    function watchTask(id) {
        if (id) watchedTasks.add(id);
    }

    function downloadFile(file) {
        if (!file) return;
        const url = fileUrl(file.id, true);
        const name = baseName(file.path);

        const link = document.createElement("a");
        link.href = url;
        link.download = name;
        link.rel = "noopener";
        link.style.position = "fixed";
        link.style.left = "-9999px";
        link.style.top = "0";
        link.style.opacity = "0";
        document.body.appendChild(link);
        link.click();
        setTimeout(() => link.remove(), 0);
    }

    /* ---------------- 预览 ---------------- */

    const PREVIEW_PAGES = ["image", "video", "audio", "text", "md", "pdf", "docx", "xlsx", "pptx", "html"];

    function buildPreviewFrame(src) {
        const frame = document.createElement("iframe");
        frame.className = "preview-frame";
        let guarded = false;
        frame.addEventListener("load", () => {
            if (guarded) return;
            guarded = true;
            pushBackGuard();
        });
        frame.src = src;
        return frame;
    }

    function openPreview(entry) {
        const file = entry.file || entry;
        currentPreviewEntry = { type: "file", path: file.path, size: file.size, file: file };

        $("previewName").textContent = baseName(file.path);
        $("previewMeta").textContent = formatSize(file.size) + " · " + file.path;

        const stage = $("previewStage");
        stage.innerHTML = "";
        stage.className = "preview-stage";

        const kind = kindOf(file.path);

        if (PREVIEW_PAGES.includes(kind)) {
            const query = new URLSearchParams({
                token: session.token,
                id: String(file.id),
                name: baseName(file.path),
                path: file.path,
                size: String(file.size || 0)
            });

            stage.appendChild(buildPreviewFrame(kind + ".html?" + query.toString()));
        } else {
            stage.classList.add("plain");
            const note = document.createElement("div");
            note.className = "stage-note";
            note.textContent = "该文件类型不支持在线预览，请点击下方按钮下载查看。";
            stage.appendChild(note);
        }

        $("preview").classList.remove("hidden");
    }

    function closePreview() {
        if (!previewVisible()) return;
        closePreviewNow();
    }

    function closePreviewNow() {
        const preview = $("preview");
        if (!preview) return;
        preview.classList.add("hidden");

        const stage = $("previewStage");
        stage.innerHTML = "";
        stage.className = "preview-stage";
        currentPreviewEntry = null;
        galleryViewerOpen = false;
    }

    function openGallery() {
        if (!session.token) {
            showToast("请先打开加密库");
            return;
        }
        currentPreviewEntry = null;
        galleryViewerOpen = false;

        $("previewName").textContent = "图片库";
        $("previewMeta").textContent = currentPath ? "/" + currentPath : "当前目录";

        const stage = $("previewStage");
        stage.innerHTML = "";
        stage.className = "preview-stage plain";

        const query = new URLSearchParams({ token: session.token, dir: currentPath });
        stage.appendChild(buildPreviewFrame("images.html?" + query.toString()));

        $("preview").classList.remove("hidden");
    }

    $("previewBack").addEventListener("click", closePreview);
    $("galleryBtn").addEventListener("click", openGallery);

    window.addEventListener("message", event => {
        if (event.origin !== window.location.origin) return;
        const data = event.data;
        if (!data) return;
        if (data.type === "filesafe-gallery") {
            if (data.action === "viewer") galleryViewerOpen = !!data.open;
            return;
        }
        if (data.type !== "filesafe-toast" || !data.text) return;
        showToast(String(data.text));
    });

    /* ---------------- 后台任务 ---------------- */

    function stateLabel(task) {
        if (task.state === "queued") return "排队中";
        if (task.state === "failed") return "失败";
        if (task.state === "running") {
            return { encrypt: "加密中", add: "添加中", remove: "删除中", export: "导出中" }[task.kind] || "处理中";
        }
        return task.state;
    }

    function computePercent(task) {
        if (task.bytesTotal > 0) {
            return Math.min(99, Math.floor(task.bytesDone * 100 / task.bytesTotal));
        }
        if (task.filesTotal > 0) {
            return Math.min(99, Math.floor(task.filesDone * 100 / task.filesTotal));
        }
        return 0;
    }

    function renderTasks() {
        const list = $("taskList");
        list.innerHTML = "";

        if (!tasks.length) {
            const empty = document.createElement("div");
            empty.className = "empty-state";

            const title = document.createElement("div");
            title.className = "empty-title";
            title.textContent = "暂无进行中的任务";

            const text = document.createElement("div");
            text.className = "empty-text";
            text.textContent = "加密、添加、删除与导出的进度会显示在这里";

            empty.appendChild(title);
            empty.appendChild(text);
            list.appendChild(empty);
            return;
        }

        tasks.forEach(task => list.appendChild(createTaskItem(task)));
    }

    function createTaskItem(task) {
        const item = document.createElement("div");
        item.className = "task-item";

        const head = document.createElement("div");
        head.className = "task-head";

        const dir = document.createElement("div");
        dir.className = "task-dir";
        dir.textContent = task.title || baseName(task.dir);
        dir.title = task.dir;

        const tag = document.createElement("span");
        tag.className = "status " + task.state;
        tag.textContent = stateLabel(task);

        head.appendChild(dir);
        head.appendChild(tag);

        const progress = document.createElement("div");
        progress.className = "progress";

        const percent = computePercent(task);

        const bar = document.createElement("div");
        bar.className = "progress-bar";
        const fill = document.createElement("span");
        fill.style.width = percent + "%";
        bar.appendChild(fill);

        const text = document.createElement("div");
        text.className = "progress-text";
        let info = "";
        if (task.state === "queued") {
            info = "排队等待中…";
        } else {
            info = percent + "% · " + task.filesDone + "/" + task.filesTotal + " 文件";
            if (task.bytesTotal > 0) {
                info += " · " + formatSize(task.bytesDone) + " / " + formatSize(task.bytesTotal);
            }
        }
        text.textContent = info;

        progress.appendChild(bar);
        progress.appendChild(text);

        const current = document.createElement("div");
        current.className = "task-file";
        const currentText = task.state === "failed"
            ? (task.error || "任务失败")
            : (task.current || (task.state === "queued" ? "等待执行…" : "准备中…"));
        current.textContent = currentText;
        current.title = currentText;

        const time = document.createElement("div");
        time.className = "task-time";
        time.textContent = "已用时 " + Number(task.elapsed || 0).toFixed(1) + " s";

        item.appendChild(head);
        item.appendChild(progress);
        item.appendChild(current);
        item.appendChild(time);
        return item;
    }

    function startPolling() {
        if (!taskTimer) taskTimer = setInterval(refreshTasks, 1500);
    }

    function stopPolling() {
        if (taskTimer) {
            clearInterval(taskTimer);
            taskTimer = null;
        }
    }

    async function refreshTasks() {
        const data = await callApi("/api/tasks");
        if (!data.ok) return;

        tasks = data.tasks || [];
        renderTasks();
        updateAppbar();
        $("taskDot").classList.toggle("hidden", !hasActiveTasks());

        const byId = new Map(tasks.map(task => [task.id, task]));
        let changed = false;
        [...watchedTasks].forEach(id => {
            const task = byId.get(id);
            if (!task || task.state === "failed") {
                watchedTasks.delete(id);
                changed = true;
            }
        });
        if (changed) refreshSessionFiles();

        if (lastFinished !== null && data.finished !== lastFinished) loadStores();
        lastFinished = data.finished;

        if (activeView === "tasks" || hasActiveTasks()) startPolling();
        else stopPolling();
    }

    async function refreshSessionFiles() {
        if (!session.token) return;

        const activeToken = session.token;
        const data = await callApi("/api/files?token=" + encodeURIComponent(activeToken));
        if (activeToken !== session.token) return;
        if (!data.ok) {
            handleExpired(data);
            return;
        }

        session.files = data.files || [];
        if (currentPath) {
            const prefix = currentPath + "/";
            const exists = session.files.some(file =>
                file.path === currentPath || file.path.startsWith(prefix));
            if (!exists) currentPath = "";
        }
        renderFiles();
    }

    /* ---------------- 事件绑定 ---------------- */

    $("encryptBtn").addEventListener("click", openEncryptSheet);

    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        if (!$("preview").classList.contains("hidden")) closePreview();
        else if (!$("sheetMask").classList.contains("hidden")) closeSheet();
    });

    updateAppbar();
    loadStores();
    refreshTasks();
})();