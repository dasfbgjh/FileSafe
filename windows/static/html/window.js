(function () {
    'use strict';

    function nativeCall(name) {
        var args = Array.prototype.slice.call(arguments, 1);
        if (window.native && window.native[name]) return window.native[name].apply(null, args);
    }

    function onLayoutChange(source) {
        var el = document.querySelector('.content');
        if (!el) return;
        var rect = el.getBoundingClientRect();
        var info = {
            source: source,
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            pageWidth: window.innerWidth,
            pageHeight: window.innerHeight
        };
        if (typeof window.onLayoutUpdate === 'function') {
            window.onLayoutUpdate(info);
        }
    }

    function setupLayoutWatcher() {
        var content = document.querySelector('.content');
        if (!content) return;

        var resizeObserver = new ResizeObserver(function () {
            onLayoutChange('resize');
        });
        resizeObserver.observe(content);

        var lastRect = content.getBoundingClientRect();
        var positionTimer = null;

        function checkPosition() {
            var rect = content.getBoundingClientRect();
            if (Math.round(rect.x) !== Math.round(lastRect.x) ||
                Math.round(rect.y) !== Math.round(lastRect.y)) {
                lastRect = rect;
                onLayoutChange('position');
            } else {
                lastRect = rect;
            }
        }

        var mutationObserver = new MutationObserver(function () {
            if (positionTimer) clearTimeout(positionTimer);
            positionTimer = setTimeout(checkPosition, 16);
        });
        mutationObserver.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['style', 'class']
        });

        window.addEventListener('resize', function () {
            onLayoutChange('window');
        });

        onLayoutChange('init');
    }

    function setupWindowControls() {
        var EDGE = 10;
        var cursorMap = {
            n: 'n-resize', s: 's-resize', w: 'w-resize', e: 'e-resize',
            nw: 'nw-resize', ne: 'ne-resize', sw: 'sw-resize', se: 'se-resize'
        };

        function getResizeDir(x, y, w, h) {
            var top = y < EDGE, bottom = y > h - EDGE, left = x < EDGE, right = x > w - EDGE;
            if (top && left) return 'nw'; if (top && right) return 'ne';
            if (bottom && left) return 'sw'; if (bottom && right) return 'se';
            if (top) return 'n'; if (bottom) return 's'; if (left) return 'w'; if (right) return 'e';
            return null;
        }

        document.addEventListener('mousemove', function (e) {
            if (e.buttons !== 0) return;
            var dir = getResizeDir(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
            document.body.style.cursor = dir ? cursorMap[dir] : '';
        });

        document.addEventListener('mousedown', function (e) {
            if (e.button !== 0) return;
            var dir = getResizeDir(e.clientX, e.clientY, window.innerWidth, window.innerHeight);
            if (dir) { e.preventDefault(); e.stopPropagation(); nativeCall('windowResize', dir); }
        }, true);

        var titlebar = document.querySelector('.titlebar');
        if (titlebar) {
            titlebar.addEventListener('mousedown', function (e) {
                if (e.target.closest('.titlebar-buttons')) return;
                if (e.button !== 0) return;
                if (getResizeDir(e.clientX, e.clientY, window.innerWidth, window.innerHeight)) return;
                nativeCall('windowDrag');
            });
        }

        var minBtn = document.querySelector('.titlebar-btn.minimize');
        var maxBtn = document.querySelector('.titlebar-btn.maximize');
        var closeBtn = document.querySelector('.titlebar-btn.close');

        if (minBtn) minBtn.addEventListener('click', function () { nativeCall('windowMinimize'); });
        if (maxBtn) maxBtn.addEventListener('click', function () { nativeCall('windowMaximize'); });
        if (closeBtn) closeBtn.addEventListener('click', function () { nativeCall('windowClose'); });
    }

    function currentTheme() {
        return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    }

    function applyTheme(theme) {
        if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
        else document.documentElement.removeAttribute('data-theme');
    }

    function applySystemTheme() {
        var saved = null;
        try {
            saved = window.localStorage.getItem('filesafe-theme');
        } catch (e) { }
        if (saved === 'light' || saved === 'dark') {
            applyTheme(saved);
            return;
        }

        var theme = 'dark';
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
            theme = 'light';
        }
        applyTheme(theme);
    }

    function setupThemeSync() {
        window.addEventListener('message', function (event) {
            var data = event.data;
            if (!data || data.type !== 'filesafe-theme') return;
            if (data.theme !== 'light' && data.theme !== 'dark') return;
            applyTheme(data.theme);
        });
    }

    var STORAGE_MESSAGE_TYPE = 'filesafe-storage';
    var STORAGE_HASH_PREFIX = '#fs-storage=';

    function storageSnapshot() {
        var data = {};
        try {
            for (var i = 0; i < window.localStorage.length; i++) {
                var key = window.localStorage.key(i);
                if (key === null) continue;
                data[key] = window.localStorage.getItem(key);
            }
        } catch (e) { }
        return data;
    }

    function setupStorageHost() {
        window.addEventListener('message', function (event) {
            var data = event.data;
            if (!data || data.type !== STORAGE_MESSAGE_TYPE) return;
            try {
                if (data.op === 'set' && typeof data.key === 'string') {
                    window.localStorage.setItem(data.key, String(data.value));
                } else if (data.op === 'remove' && typeof data.key === 'string') {
                    window.localStorage.removeItem(data.key);
                } else if (data.op === 'clear') {
                    window.localStorage.clear();
                }
            } catch (e) { }
        });
    }

    var homeFrameSeq = 0;

    function homeFrameUrl(url, forceReload) {
        var base = (typeof url === 'string' && url) ? url : '/index.html';
        var hashIndex = base.indexOf('#');
        if (hashIndex >= 0) base = base.slice(0, hashIndex);
        if (forceReload) {
            homeFrameSeq += 1;
            base += (base.indexOf('?') >= 0 ? '&' : '?') + 'fs-reload=' + homeFrameSeq;
        }
        var snapshot = storageSnapshot();
        if (!Object.keys(snapshot).length) return base;
        return base + STORAGE_HASH_PREFIX + encodeURIComponent(JSON.stringify(snapshot));
    }

    function focusHomeFrame(frame) {
        if (!frame) return;
        try {
            frame.focus();
        } catch (e) { }
        try {
            if (frame.contentWindow) frame.contentWindow.focus();
        } catch (e) { }
    }

    function setupHomeFrame() {
        var content = document.querySelector('.content');
        if (!content) return;

        var frame = document.createElement('iframe');
        frame.className = 'app-frame';
        frame.setAttribute('frameborder', '0');
        frame.src = homeFrameUrl(window.__filesafeHomeUrl);
        frame.addEventListener('load', function () {
            focusHomeFrame(frame);
        });
        content.appendChild(frame);
        focusHomeFrame(frame);
        return frame;
    }

    var homeFrame = null;

    function loadHomeFrame(url) {
        if (typeof url === 'string' && url) window.__filesafeHomeUrl = url;
        if (!homeFrame) {
            homeFrame = setupHomeFrame();
            return;
        }
        homeFrame.src = homeFrameUrl(window.__filesafeHomeUrl, true);
    }

    function setupDataDirDialog() {
        var btn = document.getElementById('dataDirBtn');
        var mask = document.getElementById('dataDirMask');
        var input = document.getElementById('dataDirInput');
        var msg = document.getElementById('dataDirMsg');
        var pickBtn = document.getElementById('dataDirPick');
        var cancelBtn = document.getElementById('dataDirCancel');
        var submitBtn = document.getElementById('dataDirSubmit');
        if (!btn || !mask || !input) return;

        function showMsg(text) {
            if (!msg) return;
            msg.textContent = text || '';
            if (text) msg.classList.remove('hidden');
            else msg.classList.add('hidden');
        }

        function close() {
            mask.classList.add('hidden');
            showMsg('');
        }

        function open() {
            mask.classList.remove('hidden');
            showMsg('');
            if (!window.native || !window.native.getServiceInfo) return;
            window.native.getServiceInfo().then(function (info) {
                if (info && typeof info.dataDir === 'string') {
                    input.value = info.dataDir;
                }
            }).catch(function () { });
        }

        btn.addEventListener('click', open);
        if (cancelBtn) cancelBtn.addEventListener('click', close);
        mask.addEventListener('click', function (event) {
            if (event.target === mask) close();
        });

        if (pickBtn) {
            pickBtn.addEventListener('click', function () {
                if (!window.native || !window.native.pickDirectory) return;
                window.native.pickDirectory().then(function (path) {
                    if (path) input.value = path;
                }).catch(function () { });
            });
        }

        input.addEventListener('keydown', function (event) {
            if (event.key === 'Enter') {
                event.preventDefault();
                submit();
            }
        });

        function submit() {
            var dir = (input.value || '').trim();
            if (!dir) {
                showMsg('请输入数据目录');
                return;
            }
            if (!window.native || !window.native.setDataDir) {
                showMsg('当前环境不支持修改数据目录');
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = '处理中…';
            showMsg('');

            window.native.setDataDir(dir).then(function (result) {
                submitBtn.disabled = false;
                submitBtn.textContent = '确定';
                if (result && result.ok) {
                    close();
                    loadHomeFrame(result.homeUrl);
                    return;
                }
                showMsg((result && result.error) || '切换数据目录失败');
            }).catch(function (error) {
                submitBtn.disabled = false;
                submitBtn.textContent = '确定';
                showMsg((error && error.message) || '切换数据目录失败');
            });
        }

        if (submitBtn) submitBtn.addEventListener('click', submit);
    }

    window.WindowKit = {
        nativeCall: nativeCall,
        onLayoutChange: onLayoutChange,
        applyTheme: applyTheme,
        currentTheme: currentTheme,
        loadHomeFrame: loadHomeFrame,
        setup: function () {
            applySystemTheme();
            setupThemeSync();
            setupStorageHost();
            setupWindowControls();
            setupLayoutWatcher();
            setupDataDirDialog();
            loadHomeFrame();
        }
    };

    WindowKit.setup();
})();