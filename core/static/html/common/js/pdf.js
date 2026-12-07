(function () {
    "use strict";

    const Preview = window.Preview;
    const pagesEl = document.getElementById("pdfPages");
    const statusEl = document.getElementById("pdfStatus");
    const scroller = document.body;

    const PREFETCH = 640;
    const MAX_WIDTH = 900;
    const MIN_ZOOM = 1;
    const MAX_ZOOM = 4;
    const MAX_CANVAS_WIDTH = 2400;

    const items = [];
    let doc = null;
    let dpr = Math.max(1, window.devicePixelRatio || 1);
    let zoom = 1;
    let columnWidth = 0;
    let renderedCount = 0;
    let generation = 0;
    let observer = null;
    let queue = Promise.resolve();
    let resizeTimer = 0;
    let pinching = false;
    let pinch = null;
    let pinchFrame = 0;

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

    function setStatus(text) {
        if (!text) {
            statusEl.classList.add("hidden");
            return;
        }
        statusEl.textContent = text;
        statusEl.classList.remove("hidden", "failed");
    }

    function fail(text) {
        statusEl.textContent = text;
        statusEl.classList.remove("hidden");
        statusEl.classList.add("failed");
        Preview.toast(text);
    }

    function baseWidth() {
        const width = document.documentElement.clientWidth || window.innerWidth || 0;
        return Math.max(1, Math.min(width, MAX_WIDTH));
    }

    function applyWidth() {
        columnWidth = Math.max(1, Math.round(baseWidth() * zoom));
        pagesEl.style.width = columnWidth + "px";
    }

    function enqueue(task) {
        queue = queue.then(task).catch(e => console.error(e));
        return queue;
    }

    function schedule(item) {
        if (item.done || item.queued || pinching) return;
        item.queued = true;
        enqueue(() => renderItem(item));
    }

    function renderItem(item) {
        if (item.done || !doc) return;
        const gen = generation;
        const width = columnWidth;
        return doc.getPage(item.number).then(page => {
            const base = page.getViewport({ scale: 1 });
            const cap = Math.min(dpr, MAX_CANVAS_WIDTH / Math.max(1, width));
            const scale = (width / base.width) * cap;
            const viewport = page.getViewport({ scale: scale });

            const canvas = item.canvas;
            canvas.width = Math.max(1, Math.floor(viewport.width));
            canvas.height = Math.max(1, Math.floor(viewport.height));

            return page.render({
                canvasContext: canvas.getContext("2d"),
                viewport: viewport
            }).promise.then(() => {
                page.cleanup();
                item.queued = false;
                if (gen !== generation) {
                    canvas.width = 0;
                    canvas.height = 0;
                    item.wrapper.classList.remove("rendered");
                    item.wrapper.style.aspectRatio = String(item.ratio);
                    schedule(item);
                    return;
                }
                item.done = true;
                item.wrapper.classList.add("rendered");
                item.wrapper.style.aspectRatio = "";
                renderedCount++;
                if (renderedCount === 1) setStatus("");
            });
        }).catch(e => {
            item.queued = false;
            console.error(e);
            fail("第 " + item.number + " 页渲染失败：" + ((e && e.message) || String(e)));
        });
    }

    function watch(item) {
        if (!observer) {
            schedule(item);
            return;
        }
        observer.observe(item.wrapper);
    }

    function observeAll() {
        items.forEach(item => watch(item));
    }

    function buildObserver() {
        if (typeof IntersectionObserver !== "function") return null;
        return new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const item = entry.target.pdfItem;
                if (!item || pinching) return;
                observer.unobserve(entry.target);
                schedule(item);
            });
        }, { rootMargin: PREFETCH + "px 0px" });
    }

    function buildPages(numPages, ratio) {
        applyWidth();

        for (let i = 1; i <= numPages; i++) {
            const wrapper = document.createElement("div");
            wrapper.className = "pdf-page";
            wrapper.style.aspectRatio = String(ratio);

            const canvas = document.createElement("canvas");
            canvas.className = "pdf-canvas";

            const label = document.createElement("span");
            label.className = "pdf-label";
            label.textContent = i + " / " + numPages;

            wrapper.appendChild(canvas);
            wrapper.appendChild(label);
            pagesEl.appendChild(wrapper);

            const item = { number: i, wrapper: wrapper, canvas: canvas, ratio: ratio, done: false, queued: false };
            wrapper.pdfItem = item;
            items.push(item);
            watch(item);
        }
    }

    function invalidate() {
        generation++;
        items.forEach(item => {
            if (!item.done) return;
            item.done = false;
            item.canvas.width = 0;
            item.canvas.height = 0;
            item.wrapper.classList.remove("rendered");
            item.wrapper.style.aspectRatio = String(item.ratio);
        });
        renderedCount = 0;
    }

    function renderVisible() {
        const viewBottom = window.innerHeight + PREFETCH;
        items.forEach(item => {
            if (item.done) return;
            const rect = item.wrapper.getBoundingClientRect();
            if (rect.top < viewBottom && rect.bottom > -PREFETCH) schedule(item);
        });
    }

    function relayout() {
        const previous = columnWidth;
        dpr = Math.max(1, window.devicePixelRatio || 1);
        applyWidth();
        if (Math.abs(columnWidth - previous) < 2) return;
        invalidate();
        observeAll();
        renderVisible();
    }

    function scrollPos() {
        return { x: scroller.scrollLeft || 0, y: scroller.scrollTop || 0 };
    }

    function scrollTo(x, y) {
        const maxX = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
        const maxY = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        scroller.scrollLeft = clamp(x, 0, maxX);
        scroller.scrollTop = clamp(y, 0, maxY);
    }

    function pointOf(touch) {
        return { x: touch.clientX, y: touch.clientY };
    }

    function distanceOf(a, b) {
        return Math.hypot(a.x - b.x, a.y - b.y);
    }

    function midOf(a, b) {
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }

    function resetTransform() {
        pagesEl.style.transform = "";
        pagesEl.style.transformOrigin = "";
        pagesEl.style.willChange = "";
    }

    function onTouchStart(event) {
        if (event.touches.length !== 2 || !items.length || !doc) return;

        const a = pointOf(event.touches[0]);
        const b = pointOf(event.touches[1]);
        const mid = midOf(a, b);
        const origin = pagesEl.getBoundingClientRect();

        pinch = {
            zoom0: zoom,
            k: 1,
            dist0: Math.max(1, distanceOf(a, b)),
            mid: mid,
            local: { x: mid.x - origin.left, y: mid.y - origin.top },
            origin: { x: origin.left, y: origin.top }
        };
        pinching = true;
        pinchFrame = 0;
        pagesEl.style.transformOrigin = "0 0";
        pagesEl.style.willChange = "transform";
    }

    function onTouchMove(event) {
        if (!pinch || event.touches.length < 2) return;

        const a = pointOf(event.touches[0]);
        const b = pointOf(event.touches[1]);
        const dist = Math.max(1, distanceOf(a, b));
        const target = clamp(pinch.zoom0 * (dist / pinch.dist0), MIN_ZOOM, MAX_ZOOM);
        pinch.k = target / pinch.zoom0;
        pinch.mid = midOf(a, b);

        if (!pinchFrame) pinchFrame = requestAnimationFrame(applyPinch);
    }

    function applyPinch() {
        pinchFrame = 0;
        if (!pinch) return;

        const k = pinch.k;
        const tx = (pinch.mid.x - pinch.origin.x) - pinch.local.x * k;
        const ty = (pinch.mid.y - pinch.origin.y) - pinch.local.y * k;
        pagesEl.style.transform = "translate3d(" + tx + "px," + ty + "px,0) scale(" + k + ")";
    }

    function endPinch() {
        if (!pinch) return;

        const state = pinch;
        pinch = null;
        pinching = false;
        if (pinchFrame) {
            cancelAnimationFrame(pinchFrame);
            pinchFrame = 0;
        }

        const k = state.k;
        const nextZoom = clamp(state.zoom0 * k, MIN_ZOOM, MAX_ZOOM);

        if (Math.abs(nextZoom - zoom) < 0.001) {
            resetTransform();
            return;
        }

        zoom = nextZoom;
        applyWidth();
        resetTransform();

        const scroll = scrollPos();
        const rect = pagesEl.getBoundingClientRect();
        const originX = rect.left + scroll.x;
        const originY = rect.top + scroll.y;

        scrollTo(
            originX + state.local.x * k - state.mid.x,
            originY + state.local.y * k - state.mid.y
        );

        dpr = Math.max(1, window.devicePixelRatio || 1);
        invalidate();
        observeAll();
        renderVisible();
    }

    function onTouchEnd(event) {
        if (!pinch || event.touches.length >= 2) return;
        endPinch();
    }

    function start() {
        if (typeof pdfjsLib === "undefined") {
            fail("PDF 组件加载失败，请下载后查看");
            return;
        }

        pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf/pdf.worker.min.js";
        observer = buildObserver();

        setStatus("正在加载 PDF…");
        pdfjsLib.getDocument({ url: Preview.fileUrl(false) }).promise.then(loaded => {
            doc = loaded;
            setStatus("共 " + doc.numPages + " 页，正在渲染…");

            return doc.getPage(1).then(first => {
                const viewport = first.getViewport({ scale: 1 });
                const ratio = viewport.width / viewport.height;
                first.cleanup();
                buildPages(doc.numPages, ratio || 0.7071);
            });
        }).catch(e => {
            console.error(e);
            fail("PDF 加载失败：" + ((e && e.message) || String(e)));
        });
    }

    pagesEl.addEventListener("touchstart", onTouchStart, { passive: true });
    pagesEl.addEventListener("touchmove", onTouchMove, { passive: true });
    pagesEl.addEventListener("touchend", onTouchEnd);
    pagesEl.addEventListener("touchcancel", onTouchEnd);

    window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(relayout, 200);
    });

    start();
})();