(function () {
    const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "bmp", "webp", "svg", "ico", "avif"];

    const params = new URLSearchParams(window.location.search);
    const token = params.get("token") || "";
    const selfId = params.get("id") || "";

    const grid = document.getElementById("grid");
    const sentinel = document.getElementById("sentinel");
    const emptyBox = document.getElementById("empty");
    const dirText = document.getElementById("dirText");
    const countText = document.getElementById("countText");
    const refreshBtn = document.getElementById("refreshBtn");
    const shuffleBtn = document.getElementById("shuffleBtn");
    const lightbox = document.getElementById("lightbox");
    const lightboxStage = document.getElementById("lightboxStage");
    const lightboxImg = document.getElementById("lightboxImg");
    const lightboxCaption = document.getElementById("lightboxCaption");
    const lightboxClose = document.getElementById("lightboxClose");

    const BATCH_SIZE = 42;
    const ZOOM_STEP = 1.15;
    const ZOOM_MAX_RATIO = 8;
    const GRID_ROW = 4;
    const GRID_GAP = 6;

    let pendingFiles = [];
    let currentImages = [];
    let renderedCount = 0;
    let imageObserver = null;
    let sentinelObserver = null;
    let zoomScale = 1;
    let zoomFit = 1;
    let zoomX = 0;
    let zoomY = 0;
    let resizeTimer = null;

    function extOf(path) {
        const name = String(path).split("/").pop() || "";
        const index = name.lastIndexOf(".");
        return index > 0 ? name.slice(index + 1).toLowerCase() : "";
    }

    function baseName(path) {
        const parts = String(path).split("/").filter(Boolean);
        return parts.length ? parts[parts.length - 1] : path;
    }

    function dirOf(path) {
        const normalized = String(path).replace(/\\/g, "/");
        const index = normalized.lastIndexOf("/");
        return index > 0 ? normalized.slice(0, index) : "";
    }

    function fileUrl(id) {
        return "/api/file?token=" + encodeURIComponent(token) + "&id=" + id;
    }

    function showEmpty(message) {
        resetList();
        countText.textContent = "";
        emptyBox.textContent = message;
        emptyBox.classList.remove("hidden");
    }

    function hideEmpty() {
        emptyBox.classList.add("hidden");
    }

    function updateItemSpan(item) {
        const height = item.getBoundingClientRect().height;
        if (!height) return;
        const span = Math.max(1, Math.ceil((height + GRID_GAP) / (GRID_ROW + GRID_GAP)));
        item.style.gridRowEnd = "span " + span;
    }

    function updateAllSpans() {
        Array.prototype.forEach.call(grid.children, updateItemSpan);
    }

    function openLightbox(file) {
        lightboxCaption.textContent = file.path + "  ·  滚轮缩放";
        lightboxImg.alt = baseName(file.path);
        lightboxImg.classList.remove("zoomed");
        lightboxImg.style.transform = "";
        zoomScale = 1;
        zoomFit = 1;
        zoomX = 0;
        zoomY = 0;
        lightbox.classList.remove("hidden");
        lightboxImg.src = fileUrl(file.id);
        if (lightboxImg.complete && lightboxImg.naturalWidth) {
            resetZoom();
        }
    }

    function closeLightbox() {
        lightbox.classList.add("hidden");
        lightboxImg.removeAttribute("src");
        zoomScale = 1;
        zoomFit = 1;
        zoomX = 0;
        zoomY = 0;
        lightboxImg.style.transform = "";
        lightboxImg.classList.remove("zoomed");
    }

    function applyZoom() {
        lightboxImg.style.transform =
            "translate(" + zoomX + "px, " + zoomY + "px) scale(" + zoomScale + ")";
    }

    function clampPan() {
        const width = lightboxImg.naturalWidth * zoomScale;
        const height = lightboxImg.naturalHeight * zoomScale;
        const stageWidth = lightboxStage.clientWidth;
        const stageHeight = lightboxStage.clientHeight;

        if (width <= stageWidth) {
            zoomX = (stageWidth - width) / 2;
        } else {
            zoomX = Math.min(0, Math.max(stageWidth - width, zoomX));
        }

        if (height <= stageHeight) {
            zoomY = (stageHeight - height) / 2;
        } else {
            zoomY = Math.min(0, Math.max(stageHeight - height, zoomY));
        }
    }

    function resetZoom() {
        const width = lightboxImg.naturalWidth;
        const height = lightboxImg.naturalHeight;
        if (!width || !height) return;

        const stageWidth = lightboxStage.clientWidth;
        const stageHeight = lightboxStage.clientHeight;
        zoomFit = Math.min(stageWidth / width, stageHeight / height, 1);
        zoomScale = zoomFit;
        zoomX = (stageWidth - width * zoomScale) / 2;
        zoomY = (stageHeight - height * zoomScale) / 2;
        lightboxImg.classList.add("zoomed");
        applyZoom();
    }

    lightboxImg.addEventListener("load", function () {
        resetZoom();
    });

    lightboxStage.addEventListener("wheel", function (event) {
        if (lightbox.classList.contains("hidden")) return;
        if (!lightboxImg.naturalWidth) return;

        event.preventDefault();

        const rect = lightboxStage.getBoundingClientRect();
        const pointerX = event.clientX - rect.left;
        const pointerY = event.clientY - rect.top;

        const factor = event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
        const maxScale = Math.max(zoomFit * ZOOM_MAX_RATIO, 1);
        const next = Math.min(maxScale, Math.max(zoomFit, zoomScale * factor));
        if (next === zoomScale) return;

        const ratio = next / zoomScale;
        zoomX = pointerX - (pointerX - zoomX) * ratio;
        zoomY = pointerY - (pointerY - zoomY) * ratio;
        zoomScale = next;

        clampPan();
        applyZoom();
    }, { passive: false });

    lightboxClose.addEventListener("click", function (event) {
        event.stopPropagation();
        closeLightbox();
    });

    lightbox.addEventListener("click", function (event) {
        if (event.target === lightboxImg) return;
        closeLightbox();
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") closeLightbox();
    });

    window.addEventListener("resize", function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(updateAllSpans, 150);
    });

    function render(images) {
        hideEmpty();
        countText.textContent = images.length + " 张";
        resetList();

        currentImages = images;
        pendingFiles = images;
        renderedCount = 0;

        if (!("IntersectionObserver" in window)) {
            images.forEach(function (file) {
                grid.appendChild(createItem(file));
            });
            updateAllSpans();
            return;
        }

        imageObserver = new IntersectionObserver(function (entries, observer) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                const img = entry.target;
                observer.unobserve(img);
                loadImage(img);
            });
        }, { rootMargin: "400px 0px" });

        sentinelObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) renderBatch();
            });
        }, { rootMargin: "120px 0px" });

        sentinelObserver.observe(sentinel);
        renderBatch();
    }

    function loadImage(img) {
        if (!img.dataset.src) return;
        img.src = img.dataset.src;
        delete img.dataset.src;
    }

    function createItem(file) {
        const item = document.createElement("figure");
        item.className = "item";
        item.addEventListener("click", function () {
            openLightbox(file);
        });

        const img = document.createElement("img");
        img.alt = baseName(file.path);
        img.decoding = "async";
        img.dataset.src = fileUrl(file.id);
        img.addEventListener("load", function () {
            img.classList.add("loaded");
            requestAnimationFrame(function () {
                updateItemSpan(item);
            });
        });
        img.addEventListener("error", function () {
            item.classList.add("broken");
            requestAnimationFrame(function () {
                updateItemSpan(item);
            });
        });

        const name = document.createElement("div");
        name.className = "name";
        name.textContent = baseName(file.path);

        item.appendChild(img);
        item.appendChild(name);

        if (imageObserver) {
            imageObserver.observe(img);
        } else {
            loadImage(img);
        }

        return item;
    }

    function renderBatch() {
        if (renderedCount >= pendingFiles.length) {
            sentinel.classList.add("hidden");
            return;
        }

        const next = pendingFiles.slice(renderedCount, renderedCount + BATCH_SIZE);
        renderedCount += next.length;

        const fragment = document.createDocumentFragment();
        next.forEach(function (file) {
            fragment.appendChild(createItem(file));
        });
        grid.appendChild(fragment);
        updateAllSpans();

        if (renderedCount >= pendingFiles.length) {
            sentinel.classList.add("hidden");
        } else {
            sentinel.classList.remove("hidden");
        }
    }

    function resetList() {
        if (imageObserver) {
            imageObserver.disconnect();
            imageObserver = null;
        }
        if (sentinelObserver) {
            sentinelObserver.disconnect();
            sentinelObserver = null;
        }
        pendingFiles = [];
        currentImages = [];
        renderedCount = 0;
        grid.innerHTML = "";
        sentinel.classList.add("hidden");
    }

    let loading = false;

    async function load() {
        if (loading) return;
        loading = true;
        refreshBtn.classList.add("spinning");
        try {
            await loadData();
        } finally {
            loading = false;
            refreshBtn.classList.remove("spinning");
        }
    }

    async function loadData() {
        if (!token) {
            dirText.textContent = "—";
            showEmpty("缺少会话令牌，请从主页面打开该文件");
            return;
        }

        dirText.textContent = "加载中…";

        let files = [];
        try {
            const response = await fetch("/api/files?token=" + encodeURIComponent(token));
            if (!response.ok) {
                dirText.textContent = "—";
                showEmpty("读取文件列表失败: HTTP " + response.status);
                return;
            }
            const data = await response.json();
            files = data.files || [];
        } catch (e) {
            dirText.textContent = "—";
            showEmpty("读取文件列表失败: " + e.message);
            return;
        }

        const current = selfId
            ? files.find(function (file) { return String(file.id) === String(selfId); })
            : null;

        if (!current) {
            dirText.textContent = "—";
            showEmpty("未找到当前文件，无法确定图片目录");
            return;
        }

        const baseDir = dirOf(current.path);

        dirText.textContent = baseDir || "/";

        const images = files
            .filter(function (file) {
                const path = String(file.path).replace(/\\/g, "/");
                return dirOf(path) === baseDir && IMAGE_EXT.includes(extOf(path));
            })
            .sort(function (a, b) {
                return String(a.path).localeCompare(String(b.path));
            });

        if (!images.length) {
            showEmpty("目录 " + (baseDir || "/") + " 中没有图片");
            return;
        }

        render(images);
    }

    function shuffle() {
        if (currentImages.length < 2) return;

        const images = currentImages.slice();
        for (let i = images.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const temp = images[i];
            images[i] = images[j];
            images[j] = temp;
        }

        render(images);
        window.scrollTo(0, 0);
    }

    shuffleBtn.addEventListener("click", shuffle);
    refreshBtn.addEventListener("click", load);

    load();

})();