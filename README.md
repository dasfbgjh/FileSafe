# FileSafe

FileSafe 是一个本地运行的文件加密管理工具：把整个目录加密成一个个独立的加密文件，并通过内置的 Web 界面浏览、预览、下载、追加、删除和导出。

> 当前版本：1.0.2（桌面端与 Android 端保持一致）

- 后端：C++17 + Boost.Asio/Beast + OpenSSL，单进程 HTTP 服务
- 前端：纯 HTML/CSS/JavaScript（PC 与移动两套界面），构建时以二进制资源形式嵌入可执行文件；第三方库统一放在 `static/html/common` 供两端共用
- 加密：AES-256-CTR，密钥由 PBKDF2-HMAC-SHA256 派生，文件头内置 HMAC-SHA256 密码校验
- 双端：桌面可执行程序（Windows/Linux）+ Android App（复用同一套 C++ 核心，经 JNI 桥接）

## 功能特性

| 功能 | 说明 |
| --- | --- |
| 目录加密 | 递归遍历目录，将每个文件加密为 `<存储目录>/<目录名>/<id>.bin` |
| 打开目录 | 校验密码后生成会话令牌，按文件树浏览内容 |
| 在线预览 | 文本、图片、音频、视频、PDF、Office（docx/xlsx/pptx）与 HTML 等按扩展名分类预览，支持 HTTP Range 分段读取 |
| 媒体库 | PC 端提供图片库、视频库、音频库独立页面；移动端提供图片库网格与全屏查看 |
| 下载文件 | 支持 `download=1` 触发附件下载，并设置 `nosniff` 等安全响应头 |
| 追加文件 | 把本机路径（文件或目录）加密加入已有加密目录 |
| 删除内容 | 按相对路径删除文件或整个子目录 |
| 导出内容 | 将文件或子目录解密导出到 `<导出目录>/<库名>/`，桌面端可指定绝对路径 |
| 后台任务 | 加密/追加/删除/导出任务串行执行，前端轮询进度 |
| 命令行配置 | 通过 CLI11 解析监听地址、端口、日志等级、存储目录与导出目录 |
| 静态页面 | Web UI（PC 与移动两套界面 + common 共用库）嵌入可执行文件，无需额外部署静态文件 |
| 移动端适配 | 按 User-Agent 自动切换 PC / 移动界面；移动端预览使用独立页面（iframe）并按文件类型加载对应查看器；Android 端通过 JS 桥接调用系统目录选择器，并将 `localStorage` 重定向到 SharedPreferences |

## 项目结构

```
FileSafe/
├── CMakeLists.txt              # 顶层构建脚本：核心静态库、可执行目标、依赖、输出目录
├── appInfo/                    # 应用元信息（版本、图标、Windows manifest/资源）
│   ├── AppInfo.cmake           # 生成 AppInfo.h 与 Windows 资源
│   ├── config/                 # 模板：AppInfo.h.in / winRC.rc.in / winManifest.manifest.in / winLogo.ico
│   ├── include/                # AppExtension.hpp / WinInfo.h
│   └── output/                 # configure_file 生成结果（不纳入版本管理）
├── resource/                   # 静态资源 -> C++ 数组的打包工具
│   ├── CMakeLists.txt          # 构建 generate 工具并生成 data.h
│   ├── include/resource.h      # 资源查询接口（数量/索引/名称/大小/数据/存在性）
│   ├── src/                    # generate.cpp 生成器、resource.cpp 运行时
│   ├── output/data.h           # 生成结果（桌面构建自动生成；Android 构建由 Gradle 预生成）
│   └── host/                   # 宿主侧生成脚本：Generate.java / generate.py（无需 C++ 工具链）
├── static/html/                # 被打包进程序的 Web 界面
│   ├── common/                 # 两端共用资源（资源名前缀 /html/common）
│   │   ├── favicon.ico / favicon.svg
│   │   └── lib/                # 第三方库：pdf.js（lib/pdf）、jsmediatags、jszip、docx-preview、pptxjs、xlsx
│   ├── pc/                     # 桌面端界面（资源名前缀 /html/pc）
│   │   ├── index.html          # 主界面：文件树、内联预览、后台任务面板
│   │   ├── audios.html         # 音频库页面
│   │   ├── images.html         # 图片库页面
│   │   ├── videos.html         # 视频库页面
│   │   ├── 404.html            # 未命中页面
│   │   ├── css/                # index.css / audios.css / images.css / videos.css
│   │   └── js/                 # index.js / audios.js / images.js / videos.js / theme.js
│   └── mobile/                 # 移动端界面（资源名前缀 /html/mobile）
│       ├── index.html          # 单页式主界面：库 / 文件 / 任务三个视图与预览浮层
│       ├── images.html         # 图片库网格与全屏查看
│       ├── image.html / video.html / audio.html
│       ├── text.html / pdf.html / html.html
│       ├── docx.html / xlsx.html / pptx.html
│       ├── css/                # index / audio / video / text / pdf / office / images / image / html
│       └── js/                 # index / preview / zoom / theme 及各预览页脚本
├── src/
│   ├── main.cpp                # 入口：解析命令行参数、设置日志等级与存储/导出目录、启动 Service
│   ├── Logger.hpp              # 多级别日志（DEBUG/LOG/INFO/WARN/ERROR），支持控制台、文件与回调输出
│   ├── FileSafeService.h/.cpp  # 服务门面（PImpl），供桌面入口与 Android JNI 共同复用
│   ├── App.h / App.cpp         # 路由注册与各 API 处理器、静态资源分发
│   ├── Utils.h / Utils.cpp     # JSON/URL/Range/资源读取等工具
│   ├── CryptoFile.h/.cpp       # 单文件加解密流（AES-256-CTR + PBKDF2 + HMAC）
│   ├── CryptoStore.h/.cpp      # 加密仓库：目录加密、配置读写、文件读写
│   ├── EncryptQueue.h/.cpp     # 单线程后台任务队列（加密/追加/删除/导出）
│   ├── SessionStore.h/.cpp     # 会话令牌管理（30 分钟 TTL）
│   ├── platform/BoostJsonHeaderOnly.cpp  # Android 下 Boost.JSON header-only 实例化
│   ├── cli11/CLI11.hpp         # 第三方单头文件命令行解析库（CLI11 2.4.2）
│   └── http/                   # 轻量 HTTP 框架（基于 Boost.Beast）
│       ├── HttpServer.h/.cpp   # 当前参与编译
│       └── HttpClient.h/.cpp   # 源码保留，CMake 中未参与编译
├── android/                    # Android 工程（Gradle + NDK + JNI）
│   ├── build.gradle / settings.gradle
│   ├── gradlew / gradlew.bat / gradle/wrapper/   # Gradle 8.9 wrapper
│   └── app/
│       ├── build.gradle        # compileSdk 35 / minSdk 24 / Java 17 / arm64-v8a + armeabi-v7a
│       │                       # preBuild 依赖 generateResources：调用 Generate.java 重新生成 data.h
│       ├── cpp/
│       │   ├── CMakeLists.txt  # 引入主工程，构建 libfilesafe.so
│       │   └── JniBridge.cpp   # JNI 桥：start/stop/isRunning/getPort/setLogLevel
│       └── src/main/
│           ├── AndroidManifest.xml
│           ├── assets/web_storage_shim.js  # 将 localStorage 重定向到 SharedPreferences
│           ├── java/com/filesafe/  # MainActivity / FileSafeService / NativeBridge
│           └── res/            # 布局、图标、字符串、主题
└── bin/                        # 桌面构建产物输出目录；bin/data 为默认存储目录，bin/output 为默认导出目录
```

## 构建

### 依赖

- CMake ≥ 3.10，C++17 编译器
- Boost（`asio`、`filesystem`、`regex`、`json`、`beast`，需提供 CMake config 包）
- OpenSSL（`SSL`、`Crypto`）
- Windows 额外链接 `ws2_32`、`mswsock`

> 命令行解析使用仓库内置的单头文件库 `src/cli11/CLI11.hpp`（CLI11 2.4.2），无需额外安装依赖。

### 桌面端编译

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
```

可执行文件会输出到 `bin/`（由 `CMAKE_RUNTIME_OUTPUT_DIRECTORY` 指定）。构建过程中会先编译资源生成器，把 `static/` 下的页面转换成 `data.h`，再链接进 `FileSafe_resource` 静态库。

> 链接选项使用了 `-static`、`-static-libstdc++`、`-static-libgcc`，因此推荐使用 MinGW/MSYS2 或支持静态链接的工具链。

### Android 编译

Android 端复用主工程的 `FileSafeCore` 静态库，构建前需要资源头文件与预编译依赖（资源头文件由 Gradle 自动生成）：

1. **预生成资源头文件**：交叉编译无法运行 C++ 资源生成器，需在宿主机先生成 `resource/output/data.h`。Gradle 已在 `preBuild` 前自动执行 `generateResources` 任务（用宿主 JDK 运行 `resource/host/Generate.java`），正常构建 APK 无需手动处理；也可单独执行：

   ```bash
   cd android
   ./gradlew :app:generateResources     # Windows: gradlew.bat :app:generateResources
   ```

   或使用 Python 脚本：

   ```bash
   python resource/host/generate.py --input-dir static --output resource/output/data.h
   ```

2. **Boost 头文件**：Android 下只用头文件库。按以下顺序查找：
   - `-DFILESAFE_BOOST_INCLUDE_DIR=<path>`（显式指定）
   - 环境变量 `BOOST_ROOT`（取其 `include` 子目录）
   - 默认探测 `C:/msys64/mingw64/include`

3. **OpenSSL 预编译库**：默认按 `CMAKE_ANDROID_NDK` 推导到 SDK 根目录下的 `android_openssl/static`（也可用 `-DFILESAFE_OPENSSL_ROOT=<path>` 指定），需要包含 `include/` 与 `lib/<abi>/libcrypto.a`、`libssl.a`。Gradle 的 ABI 名与 android_openssl 的短名自动映射（`armeabi-v7a→arm`、`arm64-v8a→arm64`）。

4. **构建 APK**：用 Android Studio 打开 `android/` 目录，或使用仓库自带的 Gradle wrapper 执行 `./gradlew assembleDebug`、`./gradlew assembleRelease`（Windows 使用 `gradlew.bat`）。NDK 版本固定为 `27.0.12077973`，STL 使用 `c++_static`；`compileSdk`/`targetSdk` 为 35、`minSdk` 为 24，release 构建默认沿用 debug 签名且未开启混淆。

> 交叉编译要点：Boost 头文件用 `-idirafter` 引入，避免遮蔽 NDK sysroot 的 `time.h` 等系统头；Boost.JSON 无预编译库，通过 `src/platform/BoostJsonHeaderOnly.cpp` 在单一 TU 内实例化。

## 运行

```bash
./bin/FileSafe                                  # 默认监听 127.0.0.1:8080，日志等级 info
./bin/FileSafe -H 0.0.0.0                       # 监听所有网卡
./bin/FileSafe -p 9000                          # 指定端口
./bin/FileSafe -l info                          # 指定日志等级
./bin/FileSafe -d /path/to/data                 # 指定存储目录
./bin/FileSafe -o /path/to/output               # 指定导出目录
./bin/FileSafe -H 0.0.0.0 -p 9000 -l warn -d /path/to/data -o /path/to/output # 组合使用
```

启动后访问 `http://127.0.0.1:<端口>/` 打开 Web 界面，`./bin/FileSafe --help` 可查看完整参数说明。

### 命令行参数

| 参数 | 说明 | 默认值 |
| --- | --- | --- |
| `-H, --host <地址>` | HTTP 监听地址 | `127.0.0.1` |
| `-p, --port <1-65535>` | HTTP 监听端口 | `8080` |
| `-l, --log-level <级别>` | 日志等级，可选 `debug`/`log`/`info`/`warn`/`error`（大小写不敏感） | `info` |
| `-d, --data-dir <路径>` | 存储目录；相对路径以程序所在目录为基准 | 程序目录下的 `data/` |
| `-o, --output-dir <路径>` | 导出目录；相对路径以程序所在目录为基准 | 程序目录下的 `output/` |
| `-h, --help` | 打印帮助信息并退出 | — |

参数校验由 CLI11 完成：端口越界、日志等级不在枚举内、或传入未知参数时，程序会打印错误信息并以非 0 退出码退出。

运行目录约定：

- 存储目录默认是程序所在目录（`argv[0]` 的父目录）下的 `data/`，可用 `-d` 覆盖
- 导出目录默认是程序所在目录下的 `output/`，可用 `-o` 覆盖
- 首次加密某个目录时，会以该源目录名作为加密库名称，若已存在同名库则拒绝

### Android 运行

App 以**前台服务**（`FileSafeService`）方式启动本地 HTTP 服务，再用全屏 WebView 加载 `http://127.0.0.1:<port>/`：

- 端口传 `0`，由系统分配后通过 JNI `getPort()` 回传，避免冲突
- 存储目录固定为外部存储下的 `.FileSafe`，导出目录为公共 `Downloads`
- 需要存储权限：Android 11+ 使用 `MANAGE_EXTERNAL_STORAGE`（引导到系统设置授权），低版本按 `maxSdkVersion` 回退到 `READ_EXTERNAL_STORAGE`（≤ 32）与 `WRITE_EXTERNAL_STORAGE`（≤ 28）；同时申请通知权限，前台服务常驻通知栏并提供停止入口
- WebView 注入 `FileSafeAndroid` 桥，页面可调用 `hasDirectoryPicker` / `pickDirectory` / `pickExportDirectory` / `setTheme`，以及 `storageGet` / `storageSet` / `storageRemove` / `storageClear` / `storageKeys`
- 页面启动时注入 `assets/web_storage_shim.js`，用 SharedPreferences（`filesafe_web_storage`）实现 `window.localStorage`，保证主题、音量等偏好跨页面持久化
- 系统目录选择器（`ACTION_OPEN_DOCUMENT_TREE`）返回的 tree URI 会转换为文件系统路径回传给页面
- WebView 只允许访问本机服务地址，外部导航被拦截；文件下载交给系统 `DownloadManager` 保存到公共 `Downloads`
- 主界面底部为「文件 / 任务」两个标签页，另有独立的「库」视图用于选择加密库；打开密码、添加/导出表单与操作菜单使用底部抽屉；文件预览使用独立页面（`image/video/audio/text/pdf/docx/xlsx/pptx/html.html`）通过 iframe 加载，支持双击/双指缩放

## 加密设计

### 加密库布局

```
<存储目录>/<库名>/
├── store.cfg        # 加密后的配置文件（JSON：版本、名称、创建时间、文件列表）
├── 1.bin            # 第 1 个文件（加密后的完整内容）
├── 2.bin
└── ...
```

`store.cfg` 中记录每个文件的 `id`、原始相对路径 `path` 与明文大小 `size`。文件与配置均使用同一密码独立加密，因此可以单独读取某个文件。

### 单文件格式（`CryptoFile`）

```
+--------+---------+--------+----------------+-------------------------+
| CFS1   | salt    | IV     | verify         | ciphertext              |
| 4 B    | 16 B    | 16 B   | 32 B           | AES-256-CTR 密文流      |
+--------+---------+--------+----------------+-------------------------+
```

- 密钥派生：`PKCS5_PBKDF2_HMAC(password, salt, 100000 次, SHA-256)` 输出 32 字节密钥
- 加密算法：`AES-256-CTR`，计数器初始值为文件头中的 16 字节 IV
- 密码校验：`HMAC-SHA256(key, salt)` 写入 `verify` 字段，读取时用 `CRYPTO_memcmp` 比对
- 读写分块：1 MiB 一块流式处理，避免整文件载入内存
- 随机访问：CTR 模式下按块号推进 IV 计数并定位到对应密文偏移，实现 `seek`，从而支持 HTTP Range 请求

> 注意：CTR 模式未做完整性认证（MAC），`verify` 仅用于校验密码是否正确；如需防篡改需额外引入 AEAD（如 AES-GCM）方案。

## HTTP API

所有接口返回 JSON（`Content-Type: application/json`）；文件下载接口返回原始字节流。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/stores` | 列出存储目录下所有加密库名称 |
| POST | `/api/encrypt` | 提交目录加密任务，body：`{ "dir": "...", "password": "..." }`，返回任务 `id` |
| GET | `/api/tasks` | 查询任务列表与进度（`finished`、`state`、`filesDone/filesTotal`、`bytesDone/bytesTotal`、`elapsed` 等） |
| POST | `/api/open` | 打开加密库，body：`{ "dir": "<库名>", "password": "..." }`，返回 `token`、`dir`、`created` 与文件列表 |
| POST | `/api/add` | 追加文件/目录，body：`{ "token": "...", "target": "子目录", "path": "本机路径" }` |
| POST | `/api/delete` | 删除文件或目录，body：`{ "token": "...", "path": "相对路径" }` |
| POST | `/api/export` | 导出文件或目录到 `<导出目录>/<库名>/`，body：`{ "token": "...", "path": "相对路径", "dest": "绝对路径(可选)" }`（`dest` 必须是绝对路径） |
| GET | `/api/files?token=...` | 获取当前会话下的文件列表 |
| GET | `/api/file?token=...&id=...&download=0\|1` | 读取文件内容，支持 `Range` 头（206/416） |
| GET | `*` | 其余路径按嵌入资源分发，未命中返回 404 页面 |

任务提交接口返回 `202 Accepted`，前端通过 `/api/tasks` 轮询进度；任务完成后队列回调会刷新对应库的会话文件列表。

`/api/file` 会根据扩展名推断 `Content-Type`，通过 `Content-Disposition` 区分在线预览与附件下载，并对非 PDF/HTML 的预览内容附加 `Content-Security-Policy: sandbox`。

## 运行时行为说明

- **日志**：由 `Logger.hpp` 提供，分 `DEBUG`/`LOG`/`INFO`/`WARN`/`ERROR` 五级，输出到控制台并带彩色级别标记与线程号。默认等级 `INFO`，可用 `-l/--log-level` 调整；日志内容为中文，覆盖启动退出、HTTP 监听与请求、任务入队/执行/完成/失败、加密库扫描、加密/追加/删除/导出、会话创建与过期清理等关键节点。此外 `Logger` 还支持关闭控制台输出、单文件/按日期多文件写入（默认关闭），以及通过 `LogCallback` 转接第三方日志系统（Android 端即转发到 logcat）。
- **会话**：令牌为 16 字节随机值的十六进制串，有效期 30 分钟；过期需重新输入密码打开。密码仅保存在内存会话中，不落盘。
- **任务队列**：单工作线程串行执行加密/追加/删除/导出，避免同一库被并发修改；失败任务最多保留 20 条，超出后按顺序清理。
- **静态资源**：`static/html` 下的文件在构建时嵌入程序，资源名以 `/html` 为前缀，并按 User-Agent 分流到 `/html/pc` 或 `/html/mobile`；未命中时回退到 `/html/common`（第三方库与 favicon 等共用资源），无扩展名的路径会尝试重定向到同名 `index.html` 或 `.html`，仍未命中返回 404。运行时通过 `resource_get` / `resource_exists` 按名称读取。Windows Debug 构建会额外定义 `RESOURCE_PATH` 以便直接访问源目录。
- **前端（PC）**：`index.html` + `js/index.js` 实现目录树、内联预览器（图片/音频/视频/PDF/文本，HTML 支持「渲染 / 源码」切换）、后台任务面板与主题切换；`audios.html` / `images.html` / `videos.html` 分别配 `js/audios.js`、`js/images.js`、`js/videos.js` 提供媒体库浏览，音频标签由 `common/lib/jsmediatags.min.js` 读取。主题与音量偏好记录在 `localStorage`。
- **前端（移动）**：`mobile/index.html` 为单页式界面（`js/index.js`），提供「文件 / 任务」标签、库视图与底部抽屉；文件预览在 `js/index.js` 中按类型通过 iframe 加载 `image/video/audio/text/pdf/docx/xlsx/pptx/html.html` 独立页面，`js/preview.js` 为各预览页提供共享的 URL/格式化/消息工具，`js/zoom.js` 负责双指/双击缩放；Office 预览分别使用 `common/lib` 下的 jszip + docx-preview、xlsx、pptxjs，PDF 使用 pdf.js；存在 `FileSafeAndroid` 桥时，添加/导出改用系统目录选择器，并同步状态栏主题与本地存储。

## 开发提示

- `appInfo/output` 由 CMake 生成，不纳入版本管理
- 修改 `static/` 下的页面后重新构建即可刷新嵌入资源（桌面构建由 `CONFIGURE_DEPENDS` 触发重新生成；Android 构建会在 `preBuild` 前自动执行 `generateResources`，也可手动运行 `./gradlew :app:generateResources` 或 `python resource/host/generate.py`）
- 修改 `resource/host/` 的生成脚本时，需保证 `Generate.java`、`generate.py` 与 `src/generate.cpp` 三者的输出格式一致
- Android 端修改 `cpp/` 或 `src/` 后，重新构建 APK 即可，Gradle 会驱动 NDK 编译