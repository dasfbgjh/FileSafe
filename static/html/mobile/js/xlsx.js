(function () {
    "use strict";

    const Preview = window.Preview;
    const MAX_SIZE = 40 * 1024 * 1024;
    const MAX_ROWS = 2000;
    const MAX_COLS = 60;

    const tabsEl = document.getElementById("xlsxTabs");
    const bodyEl = document.getElementById("xlsxBody");
    const statusEl = document.getElementById("xlsxStatus");

    const zoom = window.Zoom ? window.Zoom.attach({ target: bodyEl }) : null;

    let workbook = null;
    let active = 0;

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

    function buildTable(sheet) {
        const ref = sheet["!ref"];
        if (!ref) return null;

        const range = XLSX.utils.decode_range(ref);
        const shown = {
            s: { r: range.s.r, c: range.s.c },
            e: {
                r: Math.min(range.e.r, range.s.r + MAX_ROWS - 1),
                c: Math.min(range.e.c, range.s.c + MAX_COLS - 1)
            }
        };

        const rows = XLSX.utils.sheet_to_json(sheet, {
            header: 1,
            defval: "",
            raw: false,
            range: XLSX.utils.encode_range(shown)
        });

        const cols = shown.e.c - shown.s.c + 1;
        const truncated = shown.e.r < range.e.r || shown.e.c < range.e.c;

        const wrap = document.createElement("div");
        wrap.className = "xlsx-sheet";

        const table = document.createElement("table");
        table.className = "xlsx-table";

        const head = document.createElement("tr");
        for (let c = 0; c < cols; c++) {
            const th = document.createElement("th");
            th.className = "xlsx-col";
            th.textContent = XLSX.utils.encode_col(shown.s.c + c);
            head.appendChild(th);
        }
        table.appendChild(head);

        rows.forEach(row => {
            const tr = document.createElement("tr");
            for (let c = 0; c < cols; c++) {
                const td = document.createElement("td");
                const value = row[c];
                td.textContent = value === undefined || value === null ? "" : String(value);
                tr.appendChild(td);
            }
            table.appendChild(tr);
        });

        wrap.appendChild(table);

        if (truncated) {
            const note = document.createElement("div");
            note.className = "xlsx-note";
            note.textContent = "内容较多，仅显示前 " + cols + " 列、前 " + rows.length + " 行，完整内容请下载查看";
            wrap.appendChild(note);
        }

        return wrap;
    }

    function renderSheet(index) {
        active = index;
        bodyEl.innerHTML = "";
        if (zoom) zoom.reset();

        const sheet = workbook.Sheets[workbook.SheetNames[index]];
        const content = buildTable(sheet);

        if (content) {
            bodyEl.appendChild(content);
        } else {
            const empty = document.createElement("div");
            empty.className = "xlsx-note";
            empty.textContent = "该工作表为空";
            bodyEl.appendChild(empty);
        }

        Array.prototype.forEach.call(tabsEl.children, (tab, i) => {
            tab.classList.toggle("active", i === index);
        });

        window.scrollTo(0, 0);
    }

    function buildTabs() {
        tabsEl.innerHTML = "";

        const names = workbook.SheetNames;
        if (names.length < 2) {
            tabsEl.classList.add("hidden");
            return;
        }

        names.forEach((name, index) => {
            const tab = document.createElement("button");
            tab.type = "button";
            tab.className = "xlsx-tab";
            tab.textContent = name;
            tab.addEventListener("click", () => renderSheet(index));
            tabsEl.appendChild(tab);
        });

        tabsEl.classList.remove("hidden");
    }

    function start() {
        if (typeof XLSX === "undefined") {
            fail("Excel 预览组件加载失败，请下载后查看");
            return;
        }

        if (Preview.info.size > MAX_SIZE) {
            fail("文件较大（" + Preview.formatSize(Preview.info.size) + "），请下载后查看");
            return;
        }

        setStatus("正在加载表格…");

        fetch(Preview.fileUrl(false))
            .then(response => {
                if (!response.ok) throw new Error("HTTP " + response.status);
                return response.arrayBuffer();
            })
            .then(buffer => {
                workbook = XLSX.read(new Uint8Array(buffer), { type: "array" });
                if (!workbook.SheetNames.length) throw new Error("表格中没有工作表");
                buildTabs();
                renderSheet(0);
                setStatus("");
            })
            .catch(e => {
                console.error(e);
                bodyEl.innerHTML = "";
                fail("表格解析失败：" + ((e && e.message) || String(e)));
            });
    }

    start();
})();