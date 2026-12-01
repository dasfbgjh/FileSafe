(function () {
    "use strict";

    const Preview = window.Preview;
    const MAX_SIZE = 60 * 1024 * 1024;

    const container = document.getElementById("pptxContainer");
    const statusEl = document.getElementById("pptxStatus");

    if (window.Zoom) window.Zoom.attach({ target: container });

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

    function start() {
        const api = window.PPTXjs;
        if (!api || typeof api.PptxViewer !== "function") {
            fail("PPT 预览组件加载失败，请下载后查看");
            return;
        }

        if (Preview.info.size > MAX_SIZE) {
            fail("文件较大（" + Preview.formatSize(Preview.info.size) + "），请下载后查看");
            return;
        }

        setStatus("正在加载演示文稿…");

        fetch(Preview.fileUrl(false))
            .then(response => {
                if (!response.ok) throw new Error("HTTP " + response.status);
                return response.blob();
            })
            .then(blob => {
                const viewer = new api.PptxViewer(container, { mode: "list", scale: "fit" });
                return viewer.load(blob);
            })
            .then(() => setStatus(""))
            .catch(e => {
                console.error(e);
                container.innerHTML = "";
                fail("演示文稿解析失败：" + ((e && e.message) || String(e)));
            });
    }

    start();
})();