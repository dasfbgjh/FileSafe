(function () {
    "use strict";

    const Preview = window.Preview;
    const MAX_SIZE = 4 * 1024 * 1024;

    const pre = document.createElement("pre");
    pre.textContent = "加载中…";
    document.body.appendChild(pre);

    if (Preview.info.size > MAX_SIZE) {
        pre.textContent = "文件较大（" + Preview.formatSize(Preview.info.size) + "），请下载后查看";
        return;
    }

    fetch(Preview.fileUrl(false))
        .then(response => {
            if (!response.ok) throw new Error("HTTP " + response.status);
            return response.text();
        })
        .then(text => {
            pre.textContent = text;
        })
        .catch(e => {
            pre.textContent = "读取失败: " + ((e && e.message) || String(e));
        });
})();