(function () {
    "use strict";

    const Preview = window.Preview;
    const SPEED = 4;
    const GESTURE_RATE = 0.4;
    const VOLUME_KEY = "filesafe-volume";

    const readVolume = () => {
        try {
            const raw = localStorage.getItem(VOLUME_KEY);
            if (raw === null) return null;
            const value = Number(raw);
            if (!isFinite(value)) return null;
            return Math.min(1, Math.max(0, value));
        } catch (error) {
            return null;
        }
    };

    let savedVolume = null;

    const saveVolume = value => {
        const level = Math.round(value * 100) / 100;
        if (savedVolume === level) return;
        savedVolume = level;
        try {
            localStorage.setItem(VOLUME_KEY, String(level));
        } catch (error) { }
    };

    const ICONS = {
        play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.4v13.2c0 .9 1 1.4 1.7.9l9.7-6.6a1.1 1.1 0 0 0 0-1.8L9.7 4.5C9 4 8 4.5 8 5.4Z"/></svg>',
        pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.2" y="4.4" width="4.2" height="15.2" rx="1.6"/><rect x="13.6" y="4.4" width="4.2" height="15.2" rx="1.6"/></svg>',
        replay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
            'stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 12a7.8 7.8 0 1 0 2.5-5.7"/>' +
            '<path d="M4.2 4.6v4.4h4.4"/></svg>',
        landscape: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
            'stroke-linecap="round" stroke-linejoin="round"><rect x="2.6" y="7" width="18.8" height="10" rx="2.6"/>' +
            '<path d="M5.6 15.4v1.6"/></svg>',
        portrait: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
            'stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.6" width="10" height="18.8" rx="2.6"/>' +
            '<path d="M10.4 18.4h3.2"/></svg>',
        volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
            'stroke-linecap="round" stroke-linejoin="round"><path d="M4.4 9.2h3.2l4.4-3.6v12.8L7.6 14.8H4.4z"/>' +
            '<path d="M15.4 8.6a4.6 4.6 0 0 1 0 6.8"/><path d="M17.8 6.2a8 8 0 0 1 0 11.6"/></svg>',
        mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
            'stroke-linecap="round" stroke-linejoin="round"><path d="M4.4 9.2h3.2l4.4-3.6v12.8L7.6 14.8H4.4z"/>' +
            '<path d="M15.4 9.4l4.4 5.2"/><path d="M19.8 9.4l-4.4 5.2"/></svg>',
        gesture: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
            'stroke-linecap="round" stroke-linejoin="round"><path d="M9.4 11.6V6.6a1.7 1.7 0 0 1 3.4 0v4.2"/>' +
            '<path d="M12.8 10.4V5.8a1.7 1.7 0 0 1 3.4 0v4.8"/>' +
            '<path d="M16.2 11.2v-1a1.7 1.7 0 0 1 3.4 0v6.2a5.4 5.4 0 0 1-5.4 5.4h-2.2' +
            'a5 5 0 0 1-4-2l-3.2-4.4a1.7 1.7 0 0 1 2.6-2.1l1.4 1.6"/></svg>',
        gestureOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
            'stroke-linecap="round" stroke-linejoin="round"><path d="M9.4 11.6V6.6a1.7 1.7 0 0 1 3.4 0v4.2"/>' +
            '<path d="M12.8 10.4V5.8a1.7 1.7 0 0 1 3.4 0v4.8"/>' +
            '<path d="M16.2 11.2v-1a1.7 1.7 0 0 1 3.4 0v6.2a5.4 5.4 0 0 1-5.4 5.4h-2.2' +
            'a5 5 0 0 1-4-2l-3.2-4.4a1.7 1.7 0 0 1 2.6-2.1l1.4 1.6"/>' +
            '<path d="M3.4 3.4l17.2 17.2"/></svg>'
    };

    const player = document.createElement("div");
    player.className = "video-player";

    const video = document.createElement("video");
    video.playsInline = true;
    video.preload = "metadata";
    video.src = Preview.fileUrl(false);

    const gesture = document.createElement("div");
    gesture.className = "video-gesture";

    const ui = document.createElement("div");
    ui.className = "video-ui";

    const top = document.createElement("div");
    top.className = "video-top";

    const title = document.createElement("div");
    title.className = "video-title";
    title.textContent = Preview.info.name || Preview.baseName(Preview.info.path);
    top.appendChild(title);

    const center = document.createElement("div");
    center.className = "video-center";

    const bigBtn = document.createElement("button");
    bigBtn.type = "button";
    bigBtn.className = "video-big";
    bigBtn.innerHTML = ICONS.play;
    center.appendChild(bigBtn);

    const hint = document.createElement("div");
    hint.className = "video-hint";

    const volumeBox = document.createElement("div");
    volumeBox.className = "video-volume";

    const volumeIcon = document.createElement("div");
    volumeIcon.className = "video-volume-icon";
    volumeIcon.innerHTML = ICONS.volume;

    const volumeBar = document.createElement("div");
    volumeBar.className = "video-volume-bar";

    const volumeFill = document.createElement("div");
    volumeFill.className = "video-volume-fill";

    volumeBar.appendChild(volumeFill);

    const volumeValue = document.createElement("div");
    volumeValue.className = "video-volume-value";
    volumeValue.textContent = "100%";

    volumeBox.appendChild(volumeIcon);
    volumeBox.appendChild(volumeBar);
    volumeBox.appendChild(volumeValue);

    const speedTag = document.createElement("div");
    speedTag.className = "video-speed";
    speedTag.textContent = SPEED + "× 倍速";

    const bottom = document.createElement("div");
    bottom.className = "video-bottom";

    const track = document.createElement("div");
    track.className = "video-progress";

    const buffer = document.createElement("div");
    buffer.className = "video-buffer";

    const fill = document.createElement("div");
    fill.className = "video-fill";

    const knob = document.createElement("div");
    knob.className = "video-knob";

    track.appendChild(buffer);
    track.appendChild(fill);
    track.appendChild(knob);

    const row = document.createElement("div");
    row.className = "video-row";

    const playBtn = document.createElement("button");
    playBtn.type = "button";
    playBtn.className = "video-btn";
    playBtn.innerHTML = ICONS.play;

    const timeBox = document.createElement("div");
    timeBox.className = "video-time";

    const elapsed = document.createElement("span");
    elapsed.textContent = "0:00";

    const slash = document.createElement("span");
    slash.className = "video-time-sep";
    slash.textContent = "/";

    const duration = document.createElement("span");
    duration.textContent = "--:--";

    timeBox.appendChild(elapsed);
    timeBox.appendChild(slash);
    timeBox.appendChild(duration);

    const spacer = document.createElement("div");
    spacer.className = "video-spacer";

    const gestureBtn = document.createElement("button");
    gestureBtn.type = "button";
    gestureBtn.className = "video-btn";
    gestureBtn.innerHTML = ICONS.gesture;

    const rotateBtn = document.createElement("button");
    rotateBtn.type = "button";
    rotateBtn.className = "video-btn";
    rotateBtn.innerHTML = ICONS.landscape;

    row.appendChild(playBtn);
    row.appendChild(timeBox);
    row.appendChild(spacer);
    row.appendChild(gestureBtn);
    row.appendChild(rotateBtn);

    bottom.appendChild(track);
    bottom.appendChild(row);

    ui.appendChild(top);
    ui.appendChild(center);
    ui.appendChild(hint);
    ui.appendChild(volumeBox);
    ui.appendChild(speedTag);
    ui.appendChild(bottom);

    player.appendChild(video);
    player.appendChild(gesture);
    player.appendChild(ui);
    document.body.appendChild(player);

    let landscape = false;
    let hideTimer = 0;
    let tapTimer = 0;
    let pressTimer = 0;
    let lastTapAt = 0;

    const pressed = { active: false, moved: false, seeking: false, volume: false, speed: false, id: null };
    let startX = 0;
    let startY = 0;
    let startAt = 0;
    let seekBase = 0;
    let seekTarget = 0;
    let previewSeeking = false;
    let volumeBase = 1;
    let uiHold = false;
    let gesturesOn = true;

    const syncButtons = () => {
        const icon = video.ended ? ICONS.replay : (video.paused ? ICONS.play : ICONS.pause);
        playBtn.innerHTML = icon;
        bigBtn.innerHTML = icon;
        player.classList.toggle("paused", video.paused && !video.ended);
        player.classList.toggle("ended", video.ended);
    };

    const syncProgress = () => {
        if (previewSeeking) return;
        const length = video.duration;
        const ratio = length ? Math.min(1, video.currentTime / length) : 0;
        fill.style.width = (ratio * 100) + "%";
        knob.style.left = (ratio * 100) + "%";
        elapsed.textContent = Preview.formatTime(video.currentTime);
        duration.textContent = length ? Preview.formatTime(length) : "--:--";
    };

    const previewSeek = time => {
        const length = video.duration;
        const ratio = length ? Math.min(1, Math.max(0, time / length)) : 0;
        fill.style.width = (ratio * 100) + "%";
        knob.style.left = (ratio * 100) + "%";
        elapsed.textContent = Preview.formatTime(time);
    };

    const syncBuffer = () => {
        const length = video.duration;
        if (!length || !video.buffered.length) {
            buffer.style.width = "0%";
            return;
        }
        const end = video.buffered.end(video.buffered.length - 1);
        buffer.style.width = Math.min(100, (end / length) * 100) + "%";
    };

    const showUi = () => {
        player.classList.add("ui-visible");
        clearTimeout(hideTimer);
        if (uiHold) return;
        if (!video.paused && !video.ended) {
            hideTimer = setTimeout(() => player.classList.remove("ui-visible"), 3200);
        }
    };

    const toggleUi = () => {
        if (player.classList.contains("ui-visible")) {
            player.classList.remove("ui-visible");
            clearTimeout(hideTimer);
        } else {
            showUi();
        }
    };

    const toggle = () => {
        if (video.ended) {
            video.currentTime = 0;
            video.play().catch(() => Preview.toast("无法播放该视频"));
            return;
        }
        if (video.paused) video.play().catch(() => Preview.toast("无法播放该视频"));
        else video.pause();
    };

    const autoPlay = () => {
        if (!video.paused) return;
        const promise = video.play();
        if (promise && typeof promise.catch === "function") promise.catch(() => { });
    };

    playBtn.addEventListener("click", toggle);
    bigBtn.addEventListener("click", toggle);

    video.addEventListener("play", () => {
        syncButtons();
        showUi();
    });
    video.addEventListener("pause", () => {
        syncButtons();
        showUi();
    });
    video.addEventListener("ended", () => {
        syncButtons();
        showUi();
    });
    video.addEventListener("timeupdate", syncProgress);
    video.addEventListener("progress", syncBuffer);
    video.addEventListener("loadedmetadata", () => {
        syncProgress();
        syncBuffer();
    });
    video.addEventListener("durationchange", syncProgress);
    video.addEventListener("error", () => Preview.toast("无法加载该视频"));

    let barDragging = false;

    const localPoint = event => {
        if (landscape) {
            const width = window.innerWidth || document.documentElement.clientWidth;
            return { x: event.clientY, y: width - event.clientX };
        }
        const rect = player.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const boxInPlayer = element => {
        let x = 0;
        let node = element;
        while (node && node !== player) {
            x += node.offsetLeft;
            node = node.offsetParent;
        }
        return { x: x, width: element.offsetWidth };
    };

    const ratioAt = event => {
        const box = boxInPlayer(track);
        if (!box.width) return 0;
        return Math.min(1, Math.max(0, (localPoint(event).x - box.x) / box.width));
    };

    const seekTo = ratio => {
        if (!video.duration) return;
        video.currentTime = ratio * video.duration;
        syncProgress();
    };

    track.addEventListener("pointerdown", event => {
        barDragging = true;
        track.setPointerCapture(event.pointerId);
        seekTo(ratioAt(event));
        showUi();
    });
    track.addEventListener("pointermove", event => {
        if (barDragging) seekTo(ratioAt(event));
    });
    track.addEventListener("pointerup", () => {
        barDragging = false;
    });
    track.addEventListener("pointercancel", () => {
        barDragging = false;
    });

    const applyRotate = () => {
        rotateBtn.innerHTML = landscape ? ICONS.portrait : ICONS.landscape;
        rotateBtn.setAttribute("aria-label", landscape ? "切换为竖屏" : "切换为横屏");
    };

    const setLandscape = on => {
        landscape = on;
        player.classList.toggle("landscape", on);
        applyRotate();
    };

    rotateBtn.addEventListener("click", () => setLandscape(!landscape));

    const applyGestures = () => {
        gestureBtn.innerHTML = gesturesOn ? ICONS.gesture : ICONS.gestureOff;
        gestureBtn.classList.toggle("off", !gesturesOn);
        gestureBtn.setAttribute("aria-label", gesturesOn ? "禁用手势" : "启用手势");
        player.classList.toggle("gesture-off", !gesturesOn);
    };

    const resetPress = () => {
        cancelPress();
        stopSpeed();
        hideHint();
        hideVolume();
        previewSeeking = false;
        uiHold = false;
        syncProgress();
        pressed.active = false;
        pressed.moved = false;
        pressed.seeking = false;
        pressed.volume = false;
        pressed.id = null;
    };

    gestureBtn.addEventListener("click", () => {
        gesturesOn = !gesturesOn;
        if (!gesturesOn) resetPress();
        applyGestures();
        showUi();
    });

    const showHint = (text) => {
        hint.textContent = text;
        hint.classList.add("show");
    };

    const hideHint = () => hint.classList.remove("show");

    const applyVolume = value => {
        const level = Math.min(1, Math.max(0, value));
        if (video.muted && level > 0) video.muted = false;
        video.volume = level;
        volumeFill.style.width = (level * 100) + "%";
        volumeValue.textContent = Math.round(level * 100) + "%";
        volumeIcon.innerHTML = level > 0 ? ICONS.volume : ICONS.mute;
        saveVolume(level);
    };

    const showVolume = () => {
        volumeBox.classList.add("show");
        hideHint();
    };

    const hideVolume = () => volumeBox.classList.remove("show");

    const startSpeed = () => {
        if (video.paused || video.ended) return;
        pressed.speed = true;
        video.playbackRate = SPEED;
        speedTag.classList.add("show");
        showUi();
    };

    const stopSpeed = () => {
        if (!pressed.speed) return;
        pressed.speed = false;
        video.playbackRate = 1;
        speedTag.classList.remove("show");
    };

    const cancelPress = () => {
        clearTimeout(pressTimer);
    };

    gesture.addEventListener("pointerdown", event => {
        if (!gesturesOn) {
            toggleUi();
            return;
        }
        if (event.pointerType === "mouse" && event.button !== 0) return;
        pressed.active = true;
        pressed.moved = false;
        pressed.seeking = false;
        pressed.volume = false;
        pressed.speed = false;
        pressed.id = event.pointerId;
        uiHold = true;
        const point = localPoint(event);
        startX = point.x;
        startY = point.y;
        startAt = Date.now();
        seekBase = video.currentTime;
        seekTarget = seekBase;
        volumeBase = video.muted ? 0 : video.volume;
        try {
            gesture.setPointerCapture(event.pointerId);
        } catch (error) { }

        cancelPress();
        pressTimer = setTimeout(() => {
            if (pressed.active && !pressed.moved && !pressed.seeking) startSpeed();
        }, 500);
    });

    gesture.addEventListener("pointermove", event => {
        if (!gesturesOn) return;
        if (!pressed.active || event.pointerId !== pressed.id) return;

        const point = localPoint(event);
        const dx = point.x - startX;
        const dy = point.y - startY;

        if (!pressed.moved && Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (pressed.speed) return;

        pressed.moved = true;
        cancelPress();

        if (!pressed.seeking && !pressed.volume && Math.abs(dy) > Math.abs(dx)) {
            pressed.volume = true;
            showUi();
            showVolume();
        }

        if (pressed.volume) {
            const span = player.clientHeight || 1;
            applyVolume(volumeBase - (dy / span) * GESTURE_RATE);
            return;
        }

        if (!pressed.seeking && Math.abs(dx) > Math.abs(dy)) {
            pressed.seeking = true;
            previewSeeking = true;
            showUi();
        }

        if (!pressed.seeking) return;

        const length = video.duration || 0;
        const width = player.clientWidth || 1;
        seekTarget = Math.min(length, Math.max(0, seekBase + (dx / width) * length * GESTURE_RATE));
        previewSeek(seekTarget);

        const delta = seekTarget - seekBase;
        const sign = delta >= 0 ? "+" : "-";
        showHint(Preview.formatTime(seekTarget) + "   " + sign + Preview.formatTime(Math.abs(delta)));
    });

    const finishPress = () => {
        if (!gesturesOn) {
            resetPress();
            return;
        }
        cancelPress();
        const held = Date.now() - startAt;
        uiHold = false;

        if (pressed.speed) {
            stopSpeed();
            showUi();
        } else if (pressed.volume) {
            hideVolume();
            showUi();
        } else if (pressed.seeking) {
            previewSeeking = false;
            if (video.duration && isFinite(seekTarget)) video.currentTime = seekTarget;
            syncProgress();
            hideHint();
            showUi();
        } else if (!pressed.moved && held < 300) {
            handleTap();
        } else {
            showUi();
        }

        pressed.active = false;
        pressed.moved = false;
        pressed.seeking = false;
        pressed.volume = false;
        pressed.id = null;
    };

    gesture.addEventListener("pointerup", finishPress);
    gesture.addEventListener("pointercancel", () => {
        resetPress();
        showUi();
    });

    const handleTap = () => {
        const now = Date.now();
        if (now - lastTapAt < 280) {
            clearTimeout(tapTimer);
            lastTapAt = 0;
            toggle();
            return;
        }
        lastTapAt = now;
        clearTimeout(tapTimer);
        tapTimer = setTimeout(() => {
            lastTapAt = 0;
            toggleUi();
        }, 280);
    };

    player.addEventListener("contextmenu", event => event.preventDefault());

    window.addEventListener("pagehide", () => {
        if (landscape) setLandscape(false);
    });

    syncButtons();
    syncProgress();
    const storedVolume = readVolume();
    applyVolume(storedVolume === null ? 1 : storedVolume);
    applyGestures();
    showUi();
    autoPlay();
})();