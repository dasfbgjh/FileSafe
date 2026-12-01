(function () {
    "use strict";

    const Preview = window.Preview;

    const MAX_SCALE = 4;
    const DOUBLE_TAP_SCALE = 2.5;
    const DOUBLE_TAP_DELAY = 280;
    const TAP_TOLERANCE = 12;

    const stage = document.createElement("div");
    stage.className = "image-stage";

    const img = document.createElement("img");
    img.className = "image-view";
    img.src = Preview.fileUrl(false);
    img.alt = Preview.info.name || Preview.baseName(Preview.info.path);
    img.draggable = false;

    stage.appendChild(img);
    document.body.appendChild(stage);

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

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

    const bounds = () => ({
        x: Math.max(0, (baseW * scale - viewW) / 2),
        y: Math.max(0, (baseH * scale - viewH) / 2)
    });

    const apply = () => {
        const limit = bounds();
        tx = clamp(tx, -limit.x, limit.x);
        ty = clamp(ty, -limit.y, limit.y);
        img.style.transform = "translate3d(" + tx + "px," + ty + "px,0) scale(" + scale + ")";
    };

    const layout = () => {
        viewW = stage.clientWidth;
        viewH = stage.clientHeight;
        const naturalW = img.naturalWidth || 0;
        const naturalH = img.naturalHeight || 0;
        if (!viewW || !viewH || !naturalW || !naturalH) return;
        const fit = Math.min(viewW / naturalW, viewH / naturalH, 1);
        baseW = Math.round(naturalW * fit);
        baseH = Math.round(naturalH * fit);
        img.style.width = baseW + "px";
        img.style.height = baseH + "px";
        apply();
    };

    const reset = () => {
        scale = 1;
        tx = 0;
        ty = 0;
        apply();
    };

    const center = () => {
        const rect = stage.getBoundingClientRect();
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

    stage.addEventListener("pointerdown", event => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        stage.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
            fromX: event.clientX,
            fromY: event.clientY,
            moved: false
        });
        if (pointers.size === 1) startPan();
        else if (pointers.size === 2) startPinch();
        stage.classList.add("grabbing");
    });

    stage.addEventListener("pointermove", event => {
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
        if (!pointers.size) stage.classList.remove("grabbing");
    };

    stage.addEventListener("pointerup", finish);
    stage.addEventListener("pointercancel", finish);
    stage.addEventListener("contextmenu", event => event.preventDefault());

    img.addEventListener("load", layout);
    window.addEventListener("resize", layout);

    if (img.complete) layout();
})();