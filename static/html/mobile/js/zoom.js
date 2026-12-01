(function () {
    "use strict";

    const MIN_ZOOM = 1;
    const MAX_ZOOM = 4;
    const DOUBLE_TAP_ZOOM = 2;
    const TAP_GAP = 320;
    const TAP_SLOP = 12;

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const pointOf = touch => ({ x: touch.clientX, y: touch.clientY });
    const distanceOf = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const midOf = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

    function attach(options) {
        const target = options.target;
        const scroller = options.scroller || document.scrollingElement || document.documentElement;
        const maxZoom = Math.min(MAX_ZOOM, options.maxZoom || MAX_ZOOM);
        const onChange = options.onChange || function () { };

        let scale = 1;
        let gesture = null;
        let frame = 0;
        let tap = null;
        let lastTap = null;

        function paint(next, mid) {
            const prev = scale;
            const value = clamp(next, MIN_ZOOM, maxZoom);

            if (value <= MIN_ZOOM + 0.001) {
                scale = MIN_ZOOM;
                target.style.transform = "";
                target.style.transformOrigin = "";
                target.style.willChange = "";
                onChange(scale);
                return;
            }

            if (prev === MIN_ZOOM) {
                target.style.transformOrigin = "0 0";
                target.style.willChange = "transform";
            }

            const rect = target.getBoundingClientRect();
            const scrollLeft = scroller.scrollLeft;
            const scrollTop = scroller.scrollTop;

            scale = value;
            target.style.transform = "scale(" + scale + ")";

            if (mid && scale !== prev) {
                const anchorX = (mid.x - rect.left) / prev;
                const anchorY = (mid.y - rect.top) / prev;

                void scroller.scrollWidth;

                scroller.scrollLeft = scrollLeft + anchorX * (scale - prev);
                scroller.scrollTop = scrollTop + anchorY * (scale - prev);
            }

            onChange(scale);
        }

        function flush() {
            frame = 0;
            if (!gesture) return;
            paint(gesture.next, gesture.mid);
        }

        function onTouchStart(event) {
            if (event.touches.length === 2) {
                const a = pointOf(event.touches[0]);
                const b = pointOf(event.touches[1]);
                gesture = {
                    scale0: scale,
                    dist0: Math.max(1, distanceOf(a, b)),
                    mid: midOf(a, b),
                    next: scale
                };
                tap = null;
                lastTap = null;
                return;
            }

            if (event.touches.length === 1) {
                tap = {
                    x: event.touches[0].clientX,
                    y: event.touches[0].clientY,
                    time: Date.now()
                };
            }
        }

        function onTouchMove(event) {
            if (tap) {
                const touch = event.touches[0];
                if (!touch || Math.abs(touch.clientX - tap.x) > TAP_SLOP ||
                    Math.abs(touch.clientY - tap.y) > TAP_SLOP) {
                    tap = null;
                }
            }

            if (!gesture || event.touches.length < 2) return;

            const a = pointOf(event.touches[0]);
            const b = pointOf(event.touches[1]);
            gesture.mid = midOf(a, b);
            gesture.next = clamp(gesture.scale0 * (Math.max(1, distanceOf(a, b)) / gesture.dist0),
                MIN_ZOOM, maxZoom);

            if (!frame) frame = window.requestAnimationFrame(flush);
        }

        function onTouchEnd(event) {
            if (gesture && event.touches.length < 2) {
                if (frame) {
                    window.cancelAnimationFrame(frame);
                    frame = 0;
                }
                paint(gesture.next, gesture.mid);
                gesture = null;
                return;
            }

            if (!tap || event.touches.length > 0) return;

            const now = Date.now();
            const point = { x: tap.x, y: tap.y };
            const previous = lastTap;
            lastTap = tap;
            tap = null;

            if (previous && now - previous.time < TAP_GAP &&
                Math.hypot(point.x - previous.x, point.y - previous.y) < TAP_SLOP * 2) {
                lastTap = null;
                paint(scale > MIN_ZOOM + 0.001 ? MIN_ZOOM : Math.min(DOUBLE_TAP_ZOOM, maxZoom), point);
            }
        }

        function reset() {
            if (frame) {
                window.cancelAnimationFrame(frame);
                frame = 0;
            }
            gesture = null;
            tap = null;
            lastTap = null;
            paint(MIN_ZOOM);
        }

        function destroy() {
            reset();
            document.removeEventListener("touchstart", onTouchStart);
            document.removeEventListener("touchmove", onTouchMove);
            document.removeEventListener("touchend", onTouchEnd);
            document.removeEventListener("touchcancel", onTouchEnd);
        }

        document.addEventListener("touchstart", onTouchStart, { passive: true });
        document.addEventListener("touchmove", onTouchMove, { passive: true });
        document.addEventListener("touchend", onTouchEnd, { passive: true });
        document.addEventListener("touchcancel", onTouchEnd, { passive: true });

        return {
            get scale() {
                return scale;
            },
            zoomTo: value => paint(value),
            reset: reset,
            destroy: destroy
        };
    }

    window.Zoom = { attach: attach };
})();