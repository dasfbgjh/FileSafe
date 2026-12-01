(function () {
    "use strict";

    const Preview = window.Preview;
    const MAX_TEXT_SIZE = 4 * 1024 * 1024;

    const bar = document.createElement("div");
    bar.className = "html-bar";

    const content = document.createElement("div");
    content.className = "html-content";

    const frame = document.createElement("iframe");
    frame.className = "html-render";
    frame.src = Preview.fileUrl(false);

    const textBox = document.createElement("pre");
    textBox.className = "html-text hidden";
    textBox.textContent = "加载中…";

    const buttons = {};

    ["text", "render"].forEach(mode => {
        const button = document.createElement("button");
        button.className = "html-mode";
        button.dataset.mode = mode;
        button.textContent = mode === "text" ? "文本" : "渲染";
        button.addEventListener("click", () => setMode(mode));
        bar.appendChild(button);
        buttons[mode] = button;
    });

    content.appendChild(frame);
    content.appendChild(textBox);
    document.body.appendChild(bar);
    document.body.appendChild(content);

    let mode = "render";
    let sourceLoaded = false;

    function loadSource() {
        if (sourceLoaded) return;

        if (Preview.info.size > MAX_TEXT_SIZE) {
            textBox.textContent = "文件较大（" + Preview.formatSize(Preview.info.size) +
                "），请下载后查看";
            return;
        }

        textBox.textContent = "加载中…";
        fetch(Preview.fileUrl(false))
            .then(response => {
                if (!response.ok) throw new Error("HTTP " + response.status);
                return response.text();
            })
            .then(text => {
                textBox.textContent = text;
                sourceLoaded = true;
            })
            .catch(e => {
                textBox.textContent = "读取失败: " + ((e && e.message) || String(e));
            });
    }

    function setMode(next) {
        mode = next;
        buttons.text.classList.toggle("active", mode === "text");
        buttons.render.classList.toggle("active", mode === "render");
        frame.classList.toggle("hidden", mode !== "render");
        textBox.classList.toggle("hidden", mode !== "text");
        if (mode === "text") loadSource();
    }

    setMode("render");
})();