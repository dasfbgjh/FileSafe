(function () {
    "use strict";

    const Preview = window.Preview;
    const MAX_SIZE = 4 * 1024 * 1024;
    const BLOCKED_TAGS = ["script", "iframe", "object", "embed", "form", "input",
        "button", "link", "meta", "base"];

    const content = document.createElement("div");
    content.className = "md-content";
    content.textContent = "加载中…";
    document.body.appendChild(content);

    if (Preview.info.size > MAX_SIZE) {
        content.textContent = "文件较大（" + Preview.formatSize(Preview.info.size) + "），请下载后查看";
        return;
    }

    function sanitize(html) {
        const doc = new DOMParser().parseFromString(html, "text/html");
        BLOCKED_TAGS.forEach(tag => {
            doc.body.querySelectorAll(tag).forEach(node => node.remove());
        });
        doc.body.querySelectorAll("*").forEach(node => {
            Array.from(node.attributes).forEach(attribute => {
                const name = attribute.name.toLowerCase();
                const value = attribute.value.replace(/[\s\u0000]/g, "").toLowerCase();
                if (name.startsWith("on")) {
                    node.removeAttribute(attribute.name);
                } else if ((name === "href" || name === "src" || name === "xlink:href") &&
                    (value.startsWith("javascript:") || value.startsWith("data:text/html"))) {
                    node.removeAttribute(attribute.name);
                }
            });
        });
        return doc.body.innerHTML;
    }

    function resolveRelative(value) {
        if (!value || !Preview.info.path) return value;
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(value)) return value;

        const dirs = Preview.info.path.split("/").slice(0, -1);
        if (value.startsWith("/")) dirs.length = 0;
        value.replace(/^\//, "").split("/").forEach(part => {
            if (!part || part === ".") return;
            if (part === "..") dirs.pop();
            else dirs.push(part);
        });

        const encoded = dirs.map(encodeURIComponent).join("/");
        return "/api/file/" + encodeURIComponent(Preview.info.token) + "/" + encoded;
    }

    function render(text) {
        if (!window.marked || typeof window.marked.parse !== "function") {
            const pre = document.createElement("pre");
            pre.textContent = text;
            content.textContent = "";
            content.appendChild(pre);
            return;
        }

        content.innerHTML = sanitize(window.marked.parse(text));

        content.querySelectorAll("img[src]").forEach(image => {
            image.setAttribute("src", resolveRelative(image.getAttribute("src")));
        });
        content.querySelectorAll("a[href]").forEach(link => {
            link.setAttribute("href", resolveRelative(link.getAttribute("href")));
            link.target = "_blank";
            link.rel = "noopener noreferrer";
        });
    }

    fetch(Preview.filePathUrl(false))
        .then(response => {
            if (!response.ok) throw new Error("HTTP " + response.status);
            return response.text();
        })
        .then(text => {
            render(text);
        })
        .catch(e => {
            content.textContent = "读取失败: " + ((e && e.message) || String(e));
        });
})();