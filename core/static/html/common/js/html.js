(function () {
    "use strict";

    const Preview = window.Preview;
    const MAX_TEXT_SIZE = 4 * 1024 * 1024;

    const content = document.createElement("div");
    content.className = "html-content";

    const frame = document.createElement("iframe");
    frame.className = "html-render";
    frame.src = Preview.filePathUrl(false);

    const textBox = document.createElement("pre");
    textBox.className = "html-text hidden";
    textBox.textContent = "加载中…";

    const toggle = document.createElement("button");
    toggle.className = "html-toggle";
    toggle.type = "button";

    content.appendChild(frame);
    content.appendChild(textBox);
    document.body.appendChild(content);
    document.body.appendChild(toggle);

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
        fetch(Preview.filePathUrl(false))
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
        toggle.textContent = mode === "text" ? "渲染" : "文本";
        toggle.dataset.mode = mode;
        frame.classList.toggle("hidden", mode !== "render");
        textBox.classList.toggle("hidden", mode !== "text");
        if (mode === "text") loadSource();
    }

    toggle.addEventListener("click", () => {
        setMode(mode === "text" ? "render" : "text");
    });

    setMode("render");
})();