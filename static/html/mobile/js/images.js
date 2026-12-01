(function () {
    "use strict";

    const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "bmp", "webp", "svg", "ico", "avif"];
    const MAX_SCALE = 4;
    const DOUBLE_TAP_SCALE = 2.5;
    const DOUBLE_TAP_DELAY = 280;
    const TAP_TOLERANCE = 12;

    const params = new URLSearchParams(window.location.search);
    const token = params.get("token") || "";
    const dir = (params.get("dir") || "").replace(/^\/+|\/+$/g, "");

    const scroll = document.getElementById("galleryScroll");
    const grid = document.getElementById("galleryGrid");
    const emptyBox = document.getElementById("galleryEmpty");
    const shuffleBtn = document.getElementById("shuffleBtn");

    const viewer = document.getElementById("viewer");
    const viewerStage = document.getElementById("viewerStage");
    const viewerImg = document.getElementById("viewerImg");
    const viewerCaption = document.getElementById("viewerCaption");
    const viewerClose = document.getElementById("viewerClose");

    const baseName = path => String(path || "").split("/").pop();
    const dirOf = path => {
        const index = String(path || "").lastIndexOf("/");
        return index < 0 ? "" : path.slice(0, index);
    };
    const extOf = path => {
        const name = baseName(path);
        const dot = name.lastIndexOf(".");
        return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
    };
    const fileUrl = id => "/api/file?token=" + encodeURIComponent(token) + "&id=" + encodeURIComponent(id);
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

    function notify(action, open) {
        try {
            window.parent.postMessage({ type: "filesafe-gallery", action: action, open: open },
                window.location.origin);
        } catch (e) { }
    }

    function showEmpty(message) {
        emptyBox.textContent = message;
        emptyBox.classList.remove("hidden");
    }

    /* ---------------- 瀑布流 ---------------- */

    const ROW_UNIT = 2;
    const ITEM_GAP = 8;

    let observer = null;

    function applySpan(item) {
        const height = item.getBoundingClientRect().height;
        if (!height) return;
        item.style.gridRowEnd = "span " + Math.ceil((height + ITEM_GAP) / ROW_UNIT);
    }

    function refreshSpans() {
        const items = Array.from(grid.children);
        const spans = items.map(item => {
            const height = item.getBoundingClientRect().height;
            return height ? Math.ceil((height + ITEM_GAP) / ROW_UNIT) : 0;
        });
        items.forEach((item, index) => {
            if (spans[index]) item.style.gridRowEnd = "span " + spans[index];
        });
    }

    let resizePending = false;

    function scheduleSpanRefresh() {
        if (resizePending) return;
        resizePending = true;
        requestAnimationFrame(() => {
            resizePending = false;
            refreshSpans();
        });
    }

    window.addEventListener("resize", scheduleSpanRefresh);

    function startLoad(img) {
        const src = img.getAttribute("data-src");
        if (!src) return;
        img.removeAttribute("data-src");
        img.src = src;
    }

    function watch(item) {
        if (!("IntersectionObserver" in window)) {
            const img = item.firstElementChild;
            if (img) startLoad(img);
            return;
        }
        if (!observer) {
            observer = new IntersectionObserver(entries => {
                entries.forEach(entry => {
                    if (!entry.isIntersecting) return;
                    observer.unobserve(entry.target);
                    const img = entry.target.firstElementChild;
                    if (img) startLoad(img);
                });
            }, { root: scroll, rootMargin: "320px 0px" });
        }
        observer.observe(item);
    }

    function createItem(file) {
        const name = baseName(file.path);
        const item = document.createElement("button");
        item.type = "button";
        item.className = "gallery-item";
        item.title = name;

        const img = document.createElement("img");
        img.alt = name;
        img.decoding = "async";
        img.draggable = false;
        img.setAttribute("data-src", fileUrl(file.id));

        img.addEventListener("load", () => {
            img.classList.add("loaded");
            applySpan(item);
        }, { once: true });
        img.addEventListener("error", () => {
            img.classList.add("loaded");
            img.style.aspectRatio = "3 / 4";
            applySpan(item);
        }, { once: true });

        const caption = document.createElement("span");
        caption.className = "gallery-name";
        caption.textContent = name;

        item.appendChild(img);
        item.appendChild(caption);
        item.addEventListener("click", () => openViewer(file));
        return item;
    }

    function render(files) {
        const fragment = document.createDocumentFragment();
        files.forEach(file => fragment.appendChild(createItem(file)));
        grid.appendChild(fragment);

        refreshSpans();
        Array.from(grid.children).forEach(item => watch(item));
    }

    let galleryFiles = [];

    function shuffle(list) {
        const result = list.slice();
        for (let i = result.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = result[i];
            result[i] = result[j];
            result[j] = tmp;
        }
        return result;
    }

    function clearGrid() {
        if (observer) {
            observer.disconnect();
            observer = null;
        }
        grid.innerHTML = "";
    }

    function shuffleGallery() {
        if (galleryFiles.length < 2) return;
        galleryFiles = shuffle(galleryFiles);
        clearGrid();
        scroll.scrollTop = 0;
        render(galleryFiles);
    }

    shuffleBtn.addEventListener("click", shuffleGallery);

    async function load() {
        if (!token) {
            showEmpty("缺少会话令牌，请从主页面打开图片库");
            return;
        }
        showEmpty("加载中…");
        try {
            const response = await fetch("/api/files?token=" + encodeURIComponent(token));
            if (!response.ok) {
                showEmpty("读取文件列表失败: HTTP " + response.status);
                return;
            }
            const data = await response.json();
            if (!data.ok) {
                showEmpty(data.error || "读取文件列表失败");
                return;
            }
            const files = (data.files || [])
                .filter(file => dirOf(file.path) === dir)
                .filter(file => IMAGE_EXT.indexOf(extOf(file.path)) >= 0)
                .sort((a, b) => String(a.path).localeCompare(String(b.path)));
            if (!files.length) {
                showEmpty("当前目录中没有图片");
                return;
            }
            galleryFiles = files;
            emptyBox.classList.add("hidden");
            shuffleBtn.classList.toggle("hidden", files.length < 2);
            render(files);
        } catch (e) {
            showEmpty("读取文件列表失败: " + e.message);
        }
    }

    /* ---------------- 查看器手势 ---------------- */

    let viewW = 0;
    let viewH = 0;
    let baseW = 0;
    let baseH = 0;
    let scale = 1;
    let tx = 0;
    let ty = 0;

    const pointers = new Map();
    let gesture = null;
    let lastTap = 0;

    const bounds = () => ({
        x: Math.max(0, (baseW * scale - viewW) / 2),
        y: Math.max(0, (baseH * scale - viewH) / 2)
    });

    const apply = () => {
        const limit = bounds();
        tx = clamp(tx, -limit.x, limit.x);
        ty = clamp(ty, -limit.y, limit.y);
        viewerImg.style.transform = "translate3d(" + tx + "px," + ty + "px,0) scale(" + scale + ")";
    };

    const layout = () => {
        viewW = viewerStage.clientWidth;
        viewH = viewerStage.clientHeight;
        const naturalW = viewerImg.naturalWidth || 0;
        const naturalH = viewerImg.naturalHeight || 0;
        if (!viewW || !viewH || !naturalW || !naturalH) return;
        const fit = Math.min(viewW / naturalW, viewH / naturalH, 1);
        baseW = Math.round(naturalW * fit);
        baseH = Math.round(naturalH * fit);
        viewerImg.style.width = baseW + "px";
        viewerImg.style.height = baseH + "px";
        apply();
    };

    const reset = () => {
        scale = 1;
        tx = 0;
        ty = 0;
        apply();
    };

    const center = () => {
        const rect = viewerStage.getBoundingClientRect();
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    };

    const zoomAt = (clientX, clientY, nextScale) => {
        const point = center();
        const dx = clientX - point.x;
        const dy = clientY - point.y;
        const ratio = nextScale / scale;
        tx = dx - (dx - tx) * ratio;
        ty = dy - (dy - ty) * ratio;
        scale = nextScale;
        apply();
    };

    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

    const startPan = () => {
        const list = Array.from(pointers.values());
        gesture = { type: "pan", x: list[0].x, y: list[0].y, tx: tx, ty: ty };
    };

    const startPinch = () => {
        const list = Array.from(pointers.values());
        gesture = {
            type: "pinch",
            dist: Math.max(1, distance(list[0], list[1])),
            mid: midpoint(list[0], list[1]),
            scale: scale,
            tx: tx,
            ty: ty
        };
    };

    const handleTap = (clientX, clientY) => {
        const now = performance.now();
        if (now - lastTap < DOUBLE_TAP_DELAY) {
            lastTap = 0;
            if (scale > 1.05) reset();
            else zoomAt(clientX, clientY, DOUBLE_TAP_SCALE);
            return;
        }
        lastTap = now;
    };

    viewerStage.addEventListener("pointerdown", event => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        viewerStage.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
            fromX: event.clientX,
            fromY: event.clientY,
            moved: false
        });
        if (pointers.size === 1) startPan();
        else if (pointers.size === 2) startPinch();
        viewerStage.classList.add("grabbing");
    });

    viewerStage.addEventListener("pointermove", event => {
        const pointer = pointers.get(event.pointerId);
        if (!pointer) return;
        if (distance({ x: event.clientX, y: event.clientY }, { x: pointer.fromX, y: pointer.fromY }) > TAP_TOLERANCE) {
            pointer.moved = true;
        }
        pointer.x = event.clientX;
        pointer.y = event.clientY;

        if (!gesture) return;
        if (gesture.type === "pan" && pointers.size === 1) {
            tx = gesture.tx + (pointer.x - gesture.x);
            ty = gesture.ty + (pointer.y - gesture.y);
            apply();
        } else if (gesture.type === "pinch" && pointers.size >= 2) {
            const list = Array.from(pointers.values());
            const dist = Math.max(1, distance(list[0], list[1]));
            const mid = midpoint(list[0], list[1]);
            const nextScale = clamp(gesture.scale * (dist / gesture.dist), 1, MAX_SCALE);
            const ratio = nextScale / gesture.scale;
            const point = center();
            const baseX = gesture.mid.x - point.x;
            const baseY = gesture.mid.y - point.y;
            tx = baseX - (baseX - gesture.tx) * ratio + (mid.x - gesture.mid.x);
            ty = baseY - (baseY - gesture.ty) * ratio + (mid.y - gesture.mid.y);
            scale = nextScale;
            apply();
        }
    });

    const finish = event => {
        const pointer = pointers.get(event.pointerId);
        pointers.delete(event.pointerId);

        if (pointer && !pointer.moved && gesture && gesture.type === "pan" && pointers.size === 0) {
            handleTap(event.clientX, event.clientY);
        }

        if (pointers.size === 1) startPan();
        else if (pointers.size >= 2) startPinch();
        else {
            gesture = null;
            if (scale < 1.02) reset();
            else apply();
        }
        if (!pointers.size) viewerStage.classList.remove("grabbing");
    };

    viewerStage.addEventListener("pointerup", finish);
    viewerStage.addEventListener("pointercancel", finish);
    viewerStage.addEventListener("contextmenu", event => event.preventDefault());

    /* ---------------- 查看器开关 ---------------- */

    function openViewer(file) {
        pointers.clear();
        gesture = null;
        lastTap = 0;
        scale = 1;
        tx = 0;
        ty = 0;
        baseW = 0;
        baseH = 0;
        viewerImg.style.width = "";
        viewerImg.style.height = "";
        viewerImg.style.transform = "";
        viewerCaption.textContent = baseName(file.path);
        viewer.classList.remove("hidden");
        viewerImg.src = fileUrl(file.id);
        if (viewerImg.complete) layout();
        notify("viewer", true);
    }

    function closeViewer() {
        if (viewer.classList.contains("hidden")) return;
        viewer.classList.add("hidden");
        viewerImg.removeAttribute("src");
        pointers.clear();
        gesture = null;
        notify("viewer", false);
    }

    viewerClose.addEventListener("click", closeViewer);
    viewerImg.addEventListener("load", layout);
    window.addEventListener("resize", layout);

    window.addEventListener("message", event => {
        if (event.origin !== window.location.origin) return;
        const data = event.data;
        if (data && data.type === "filesafe-gallery" && data.action === "close") closeViewer();
    });

    load();
})();