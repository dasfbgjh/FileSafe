(function () {
    "use strict";

    const Preview = window.Preview;
    const MAX_SIZE = 60 * 1024 * 1024;

    const container = document.getElementById("docxContainer");
    const statusEl = document.getElementById("docxStatus");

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
        if (typeof docx === "undefined" || typeof docx.renderAsync !== "function") {
            fail("Word 预览组件加载失败，请下载后查看");
            return;
        }

        if (Preview.info.size > MAX_SIZE) {
            fail("文件较大（" + Preview.formatSize(Preview.info.size) + "），请下载后查看");
            return;
        }

        setStatus("正在加载文档…");

        fetch(Preview.fileUrl(false))
            .then(response => {
                if (!response.ok) throw new Error("HTTP " + response.status);
                return response.blob();
            })
            .then(blob => docx.renderAsync(blob, container, null, {
                inWrapper: true,
                ignoreWidth: true,
                ignoreHeight: true,
                breakPages: false,
                renderHeaders: true,
                renderFooters: true,
                renderFootnotes: true,
                renderComments: false
            }))
            .then(() => setStatus(""))
            .catch(e => {
                console.error(e);
                container.innerHTML = "";
                fail("文档解析失败：" + ((e && e.message) || String(e)));
            });
    }

    start();
})();