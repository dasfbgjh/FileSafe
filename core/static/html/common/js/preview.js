(function () {
    "use strict";

    const params = new URLSearchParams(window.location.search);

    const info = {
        token: params.get("token") || "",
        id: params.get("id") || "",
        name: params.get("name") || "",
        path: params.get("path") || "",
        size: Number(params.get("size") || 0)
    };

    function extOf(path) {
        const name = String(path).split("/").pop() || "";
        const index = name.lastIndexOf(".");
        return index > 0 ? name.slice(index + 1).toLowerCase() : "";
    }

    function baseName(path) {
        const parts = String(path).split(/[\\/]/).filter(Boolean);
        return parts.length ? parts[parts.length - 1] : path;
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

    function formatTime(seconds) {
        const total = Math.max(0, Math.floor(isFinite(seconds) ? seconds : 0));
        const hour = Math.floor(total / 3600);
        const minute = Math.floor((total % 3600) / 60);
        const second = total % 60;
        const pad = value => String(value).padStart(2, "0");
        return hour > 0 ? hour + ":" + pad(minute) + ":" + pad(second) : minute + ":" + pad(second);
    }

    function fileUrl(download) {
        return "/api/file?token=" + encodeURIComponent(info.token) +
            "&id=" + encodeURIComponent(info.id) + (download ? "&download=1" : "");
    }

    function filePathUrl(download) {
        if (!info.path) return fileUrl(download);
        const encodedPath = info.path.split("/").map(encodeURIComponent).join("/");
        return "/api/file/" + encodeURIComponent(info.token) + "/" + encodedPath +
            (download ? "?download=1" : "");
    }

    function toast(text) {
        try {
            window.parent.postMessage({ type: "filesafe-toast", text: String(text) },
                window.location.origin);
        } catch (e) { }
    }

    ["gesturestart", "gesturechange", "gestureend"].forEach(type => {
        document.addEventListener(type, event => event.preventDefault(), { passive: false });
    });

    document.addEventListener("touchmove", event => {
        if (event.touches.length > 1) event.preventDefault();
    }, { passive: false });

    document.addEventListener("dblclick", event => event.preventDefault(), { passive: false });

    window.Preview = {
        info: info,
        extOf: extOf,
        baseName: baseName,
        formatSize: formatSize,
        formatTime: formatTime,
        fileUrl: fileUrl,
        filePathUrl: filePathUrl,
        toast: toast
    };
})();