(function () {
    "use strict";

    const Preview = window.Preview;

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

    const SVG_HEAD = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" ' +
        'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">';

    const AUDIO_ICON = SVG_HEAD +
        '<path d="M6.5 11.3V4.7l6-1.4v6.4"/>' +
        '<ellipse cx="5" cy="11.6" rx="1.5" ry="1.2"/>' +
        '<ellipse cx="11" cy="10.2" rx="1.5" ry="1.2"/>' +
        '</svg>';

    const PLAYER_ICONS = {
        play: '<svg viewBox="0 0 24 24" fill="currentColor">' +
            '<path d="M9.2 5.8a1 1 0 0 1 1.5-.9l8 6.1a1 1 0 0 1 0 1.6l-8 6.1a1 1 0 0 1-1.5-.9Z"/>' +
            '</svg>',
        pause: '<svg viewBox="0 0 24 24" fill="currentColor">' +
            '<rect x="6.4" y="5.2" width="3.8" height="13.6" rx="1.3"/>' +
            '<rect x="13.8" y="5.2" width="3.8" height="13.6" rx="1.3"/>' +
            '</svg>',
        back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
            'stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M11.4 4.6a7.4 7.4 0 1 1-7 5.5"/><path d="M4.7 4.4v4.5h4.5"/>' +
            '<text x="12" y="15.9" font-size="7.5" font-weight="700" text-anchor="middle" ' +
            'fill="currentColor" stroke="none">10</text>' +
            '</svg>',
        forward: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
            'stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M12.6 4.6a7.4 7.4 0 1 0 7 5.5"/><path d="M19.3 4.4v4.5h-4.5"/>' +
            '<text x="12" y="15.9" font-size="7.5" font-weight="700" text-anchor="middle" ' +
            'fill="currentColor" stroke="none">10</text>' +
            '</svg>'
    };

    const VOLUME_ICONS = {
        on: SVG_HEAD +
            '<path d="M3 6.2h2.2L8.6 3.8v8.4L5.2 9.8H3z"/>' +
            '<path d="M10.7 6.2a3 3 0 0 1 0 3.6"/>' +
            '<path d="M12.5 4.7a5.4 5.4 0 0 1 0 6.6"/>' +
            '</svg>',
        off: SVG_HEAD +
            '<path d="M3 6.2h2.2L8.6 3.8v8.4L5.2 9.8H3z"/>' +
            '<path d="M10.9 6.2l3 3.6"/><path d="M13.9 6.2l-3 3.6"/>' +
            '</svg>'
    };

    const player = document.createElement("div");
    player.className = "audio-player";

    const art = document.createElement("div");
    art.className = "audio-art";
    art.innerHTML = AUDIO_ICON;
    player.appendChild(art);

    const info = document.createElement("div");
    info.className = "audio-info";

    const name = document.createElement("div");
    name.className = "audio-name";
    name.textContent = Preview.info.name || Preview.baseName(Preview.info.path);

    const meta = document.createElement("div");
    meta.className = "audio-meta";
    meta.textContent = (Preview.extOf(Preview.info.path) || "audio").toUpperCase() +
        " · " + Preview.formatSize(Preview.info.size);

    info.appendChild(name);
    info.appendChild(meta);
    player.appendChild(info);

    const spectrum = document.createElement("canvas");
    spectrum.className = "audio-spectrum";
    player.appendChild(spectrum);

    const track = document.createElement("div");
    track.className = "audio-track";

    const fill = document.createElement("div");
    fill.className = "audio-fill";

    const knob = document.createElement("div");
    knob.className = "audio-knob";

    track.appendChild(fill);
    track.appendChild(knob);
    player.appendChild(track);

    const times = document.createElement("div");
    times.className = "audio-times";

    const elapsed = document.createElement("span");
    elapsed.textContent = "0:00";

    const total = document.createElement("span");
    total.textContent = "0:00";

    times.appendChild(elapsed);
    times.appendChild(total);
    player.appendChild(times);

    const controls = document.createElement("div");
    controls.className = "audio-controls";

    const back = document.createElement("button");
    back.type = "button";
    back.className = "audio-btn";
    back.innerHTML = PLAYER_ICONS.back;

    const play = document.createElement("button");
    play.type = "button";
    play.className = "audio-btn main";
    play.innerHTML = PLAYER_ICONS.play;

    const forward = document.createElement("button");
    forward.type = "button";
    forward.className = "audio-btn";
    forward.innerHTML = PLAYER_ICONS.forward;

    controls.appendChild(back);
    controls.appendChild(play);
    controls.appendChild(forward);
    player.appendChild(controls);

    const volume = document.createElement("div");
    volume.className = "audio-volume";

    const volBtn = document.createElement("button");
    volBtn.type = "button";
    volBtn.className = "audio-vol-btn";
    volBtn.innerHTML = VOLUME_ICONS.on;

    const volPop = document.createElement("div");
    volPop.className = "audio-vol-pop";

    const mute = document.createElement("button");
    mute.type = "button";
    mute.className = "audio-mute";
    mute.innerHTML = VOLUME_ICONS.on;

    const volTrack = document.createElement("div");
    volTrack.className = "audio-vol-track";

    const volFill = document.createElement("div");
    volFill.className = "audio-vol-fill";

    const volKnob = document.createElement("div");
    volKnob.className = "audio-vol-knob";

    volTrack.appendChild(volFill);
    volTrack.appendChild(volKnob);
    volPop.appendChild(mute);
    volPop.appendChild(volTrack);
    volume.appendChild(volBtn);
    volume.appendChild(volPop);
    controls.appendChild(volume);

    const audio = document.createElement("audio");
    audio.preload = "metadata";
    audio.src = Preview.fileUrl(false);
    player.appendChild(audio);

    document.body.appendChild(player);

    const BARS = 40;

    let audioCtx = null;
    let analyser = null;
    let bins = null;
    let rafId = 0;
    let accent = "#3b82f6";

    const readAccent = () => {
        const value = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
        if (value) accent = value;
    };

    const buildGraph = () => {
        if (analyser || !audioCtx || audioCtx.state !== "running") return false;
        try {
            const source = audioCtx.createMediaElementSource(audio);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.78;
            source.connect(analyser);
            analyser.connect(audioCtx.destination);
            bins = new Uint8Array(analyser.frequencyBinCount);
            return true;
        } catch (error) {
            analyser = null;
            bins = null;
            return false;
        }
    };

    const ensureAnalyser = () => {
        if (analyser) return true;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return false;
        try {
            if (!audioCtx) {
                audioCtx = new Ctx();
                audioCtx.addEventListener("statechange", () => {
                    if (audioCtx && audioCtx.state === "running") buildGraph();
                });
            }
            if (audioCtx.state === "running") return buildGraph();
            audioCtx.resume().catch(() => { });
            return false;
        } catch (error) {
            audioCtx = null;
            analyser = null;
            bins = null;
            return false;
        }
    };

    const binOf = index => {
        const count = bins.length;
        const ratio = index / (BARS - 1);
        return Math.min(count - 1, Math.round((count - 1) * Math.pow(ratio, 1.6)));
    };

    const idleValues = time => {
        const values = [];
        for (let i = 0; i < BARS; i++) {
            const wave = Math.sin(time * 0.0016 + i * 0.42) * 0.5 + 0.5;
            values.push(0.04 + wave * 0.34);
        }
        return values;
    };

    const FLAT_HEIGHT = 3;

    const flatValues = () => {
        const values = [];
        for (let i = 0; i < BARS; i++) values.push(0);
        return values;
    };

    const roundBar = (context, x, y, width, height, radius) => {
        const r = Math.min(radius, width / 2, height / 2);
        context.beginPath();
        context.moveTo(x + r, y);
        context.lineTo(x + width - r, y);
        context.arcTo(x + width, y, x + width, y + r, r);
        context.lineTo(x + width, y + height - r);
        context.arcTo(x + width, y + height, x + width - r, y + height, r);
        context.lineTo(x + r, y + height);
        context.arcTo(x, y + height, x, y + height - r, r);
        context.lineTo(x, y + r);
        context.arcTo(x, y, x + r, y, r);
        context.closePath();
        context.fill();
    };

    const drawSpectrum = time => {
        const width = spectrum.clientWidth;
        const height = spectrum.clientHeight;
        if (!width || !height) return;

        const dpr = window.devicePixelRatio || 1;
        const pixelWidth = Math.round(width * dpr);
        const pixelHeight = Math.round(height * dpr);
        if (spectrum.width !== pixelWidth || spectrum.height !== pixelHeight) {
            spectrum.width = pixelWidth;
            spectrum.height = pixelHeight;
        }

        const context = spectrum.getContext("2d");
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, width, height);

        let values;
        if (analyser && bins && !audio.paused) {
            analyser.getByteFrequencyData(bins);
            values = [];
            for (let i = 0; i < BARS; i++) {
                const from = i === 0 ? 0 : binOf(i - 1);
                const to = binOf(i);
                let peak = 0;
                for (let b = from; b <= to; b++) peak = Math.max(peak, bins[b]);
                values.push(peak / 255);
            }
        } else if (!audio.paused) {
            values = idleValues(time);
        } else {
            values = flatValues();
        }

        const gap = 2;
        const barWidth = (width - gap * (BARS - 1)) / BARS;
        const gradient = context.createLinearGradient(0, height, 0, 0);
        gradient.addColorStop(0, "#8b5cf6");
        gradient.addColorStop(1, accent);
        context.fillStyle = gradient;

        const minHeight = audio.paused ? FLAT_HEIGHT : 2;
        values.forEach((value, index) => {
            const barHeight = Math.max(minHeight, value * height);
            roundBar(context, index * (barWidth + gap), height - barHeight, barWidth, barHeight, 2);
        });
    };

    const loop = time => {
        drawSpectrum(time);
        rafId = requestAnimationFrame(loop);
    };

    const startSpectrum = () => {
        if (rafId) return;
        rafId = requestAnimationFrame(loop);
    };

    const stopSpectrum = () => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        drawSpectrum(0);
    };

    const sync = () => {
        const length = audio.duration;
        const current = audio.currentTime;
        const percent = length ? Math.min(100, (current / length) * 100) : 0;
        fill.style.width = percent + "%";
        knob.style.left = percent + "%";
        elapsed.textContent = Preview.formatTime(current);
        total.textContent = length ? Preview.formatTime(length) : "--:--";
    };

    let dragging = false;
    const seek = clientX => {
        if (!audio.duration) return;
        const rect = track.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        audio.currentTime = ratio * audio.duration;
        sync();
    };

    track.addEventListener("pointerdown", event => {
        dragging = true;
        track.setPointerCapture(event.pointerId);
        seek(event.clientX);
    });
    track.addEventListener("pointermove", event => {
        if (dragging) seek(event.clientX);
    });
    track.addEventListener("pointerup", () => {
        dragging = false;
    });
    track.addEventListener("pointercancel", () => {
        dragging = false;
    });

    let lastVolume = 1;
    let volDragging = false;

    const storedVolume = readVolume();
    if (storedVolume !== null) {
        audio.volume = storedVolume;
        savedVolume = storedVolume;
        lastVolume = storedVolume > 0 ? storedVolume : 1;
    }

    const setVolumeIcon = (element, off) => {
        if ((element.dataset.off === "1") !== off) {
            element.dataset.off = off ? "1" : "0";
            element.innerHTML = off ? VOLUME_ICONS.off : VOLUME_ICONS.on;
        }
    };

    const syncVolume = () => {
        const value = audio.muted ? 0 : audio.volume;
        const percent = Math.round(value * 100);
        volFill.style.width = percent + "%";
        volKnob.style.left = percent + "%";
        const off = value <= 0;
        setVolumeIcon(volBtn, off);
        setVolumeIcon(mute, off);
        saveVolume(audio.volume);
    };

    const setVolume = clientX => {
        const rect = volTrack.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        audio.muted = false;
        audio.volume = ratio;
        if (ratio > 0) lastVolume = ratio;
        syncVolume();
    };

    volTrack.addEventListener("pointerdown", event => {
        volDragging = true;
        volTrack.setPointerCapture(event.pointerId);
        setVolume(event.clientX);
    });
    volTrack.addEventListener("pointermove", event => {
        if (volDragging) setVolume(event.clientX);
    });
    volTrack.addEventListener("pointerup", () => {
        volDragging = false;
    });
    volTrack.addEventListener("pointercancel", () => {
        volDragging = false;
    });

    mute.addEventListener("click", () => {
        if (audio.muted || audio.volume === 0) {
            audio.muted = false;
            audio.volume = lastVolume || 1;
        } else {
            lastVolume = audio.volume;
            audio.muted = true;
        }
        syncVolume();
    });

    const setVolOpen = open => {
        volume.classList.toggle("open", open);
    };

    volBtn.addEventListener("click", event => {
        event.stopPropagation();
        setVolOpen(!volume.classList.contains("open"));
    });

    document.addEventListener("pointerdown", event => {
        if (!volume.classList.contains("open")) return;
        if (volume.contains(event.target)) return;
        setVolOpen(false);
    });

    const setPlaying = playing => {
        player.classList.toggle("playing", playing);
        play.innerHTML = playing ? PLAYER_ICONS.pause : PLAYER_ICONS.play;
        if (playing) startSpectrum();
        else stopSpectrum();
    };

    play.addEventListener("click", () => {
        if (audio.paused) {
            readAccent();
            ensureAnalyser();
            if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(() => { });
            audio.play().catch(() => Preview.toast("无法播放该音频"));
        } else {
            audio.pause();
        }
    });

    const autoStart = () => {
        if (!audio.paused) return;
        readAccent();
        ensureAnalyser();
        const promise = audio.play();
        if (promise && typeof promise.catch === "function") promise.catch(() => { });
    };

    const retryAnalyser = () => {
        if (analyser) return;
        readAccent();
        ensureAnalyser();
    };

    document.addEventListener("pointerdown", retryAnalyser, true);
    document.addEventListener("touchstart", retryAnalyser, { capture: true, passive: true });

    back.addEventListener("click", () => {
        audio.currentTime = Math.max(0, audio.currentTime - 10);
        sync();
    });

    forward.addEventListener("click", () => {
        const length = audio.duration || 0;
        audio.currentTime = Math.min(length, audio.currentTime + 10);
        sync();
    });

    audio.addEventListener("play", () => setPlaying(true));
    audio.addEventListener("pause", () => setPlaying(false));
    audio.addEventListener("ended", () => setPlaying(false));
    audio.addEventListener("timeupdate", sync);
    audio.addEventListener("loadedmetadata", sync);
    audio.addEventListener("durationchange", sync);
    audio.addEventListener("volumechange", syncVolume);

    syncVolume();
    autoStart();

    requestAnimationFrame(() => drawSpectrum(0));
    window.addEventListener("resize", () => {
        if (!rafId) drawSpectrum(0);
    });
    window.addEventListener("storage", () => {
        readAccent();
        if (!rafId) drawSpectrum(0);
    });
})();