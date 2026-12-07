# FileSafe

FileSafe 是一个本地运行的文件加密管理工具：把整个目录加密成一个个独立的加密文件，并通过内置的 Web 界面浏览、预览、下载、追加、删除和导出。

> 当前版本：1.0.4（命令行版、Windows 桌面版与 Android 端保持一致）

- 后端：C++17 + Boost.Asio/Beast + OpenSSL，单进程 HTTP 服务
- 前端：纯 HTML/CSS/JavaScript（PC 与移动两套界面），构建时以二进制资源形式嵌入可执行文件；第三方库与文档预览页面统一放在 `core/static/html/common` 供两端共用
- 加密：AES-256-CTR，密钥由 PBKDF2-HMAC-SHA256 派生，文件头内置 HMAC-SHA256 密码校验；页面提交的密码先用服务端临时 RSA 公钥（RSA-OAEP-256）加密再传输
- 多入口：命令行版 `FileSafe`、Windows 桌面版 `FileSafe_win`（WebView2 无边框窗口）、Android App，三者共用同一套 `FileSafeCore` 核心静态库（Android 经 JNI 桥接）

## 功能特性

| 功能 | 说明 |
| --- | --- |
| 目录加密 | 递归遍历目录，将每个文件加密为 `<存储目录>/<目录名>/<id>.bin` |
| 打开目录 | 校验密码后生成会话令牌，按文件树浏览内容 |
| 在线预览 | 图片、音频、视频、文本、Markdown、PDF、Office（docx/xlsx/pptx）与 HTML 按扩展名分类预览，支持 HTTP Range 分段读取；PC 与移动端共用 `common` 下的同一套预览页面 |
| 文档预览 | PDF 统一由 pdf.js 在页面内部分页渲染（不再交给浏览器内置阅读器）；Word 用 docx-preview、Excel 用 SheetJS、PPT 用 pptxjs、Markdown 用 marked 渲染成 HTML（渲染前剔除脚本类标签与事件属性）；HTML 支持「渲染 / 文本」双模式，右下角悬浮按钮一键切换 |
| 媒体库 | PC 端提供图片库、视频库、音频库独立页面；移动端提供图片库网格与全屏查看 |
| 文件搜索 | PC 端目录树搜索框、移动端文件列表搜索框，按名称过滤当前库 |
| 下载文件 | 支持 `download=1` 触发附件下载，并设置 `nosniff` 等安全响应头 |
| 追加文件 | 把本机路径（文件或目录）加密加入已有加密目录 |
| 删除内容 | 按相对路径删除文件或整个子目录 |
| 导出内容 | 将文件或子目录解密导出到 `<导出目录>/<库名>/`，PC 与 Windows 窗口均可指定绝对路径 |
| 后台任务 | 加密/追加/删除/导出任务串行执行，前端轮询进度 |
| 密码传输加密 | 前端通过 `/api/public-key` 获取服务端临时 RSA 公钥，密码以 RSA-OAEP-256 加密后 Base64 提交；私钥只存在于内存，不落盘 |
| 数据目录切换 | Windows 窗口标题栏「数据目录」按钮打开自绘弹窗，切换后服务在原端口重启并自动重载页面；失败时自动回滚到原目录 |
| 偏好持久化 | 主题、音量等 `localStorage` 偏好：Windows 转发到窗口页的 `localStorage` 保存，Android 转发到 SharedPreferences，切换数据目录或重启后不丢失 |
| 命令行配置 | 命令行版通过 CLI11 解析监听地址、端口、日志等级、存储目录与导出目录 |
| 静态页面 | Web UI（PC 与移动两套界面 + common 共用库）与窗口页均嵌入可执行文件，无需额外部署静态文件 |
| 移动端适配 | 按 User-Agent 自动切换 PC / 移动界面；文档类预览（pdf/docx/xlsx/pptx/text/md/html）统一走 `common` 下的独立页面（iframe），图片/视频/音频由各端自行渲染；Android 端通过 JS 桥接调用系统目录选择器，并将 `localStorage` 重定向到 SharedPreferences |

## 项目结构

```
FileSafe/
├── CMakeLists.txt              # 顶层构建脚本：版本号、核心库、CLI 与 Windows GUI 目标
├── appInfo/                    # 应用元信息（版本、图标、Windows manifest/资源）
│   ├── AppInfo.cmake           # 由 PROJECT_VERSION 生成 AppInfo.h 与 Windows 资源
│   ├── config/                 # 模板：AppInfo.h.in / winRC.rc.in / winManifest.manifest.in / winLogo.ico
│   ├── include/                # AppExtension.hpp / WinInfo.h
│   └── output/                 # configure_file 生成结果（不纳入版本管理）
├── core/                       # 核心静态库 FileSafeCore（桌面与 Android 共用）
│   ├── CMakeLists.txt          # 依赖查找、核心库目标、资源打包、平台差异编译选项
│   ├── src/
│   │   ├── App.h/.cpp          # 路由注册与各 API 处理器、静态资源分发
│   │   ├── FileSafeService.h/.cpp  # 服务门面（PImpl），供 CLI、Windows 与 JNI 复用
│   │   ├── CryptoFile.h/.cpp   # 单文件加解密流（AES-256-CTR + PBKDF2 + HMAC）
│   │   ├── CryptoStore.h/.cpp  # 加密仓库：目录加密、配置读写、文件读写
│   │   ├── PasswordCipher.h/.cpp   # 服务端临时 RSA 密钥对，解密前端提交的密码
│   │   ├── EncryptQueue.h/.cpp # 单线程后台任务队列（加密/追加/删除/导出）
│   │   ├── SessionStore.h/.cpp # 会话令牌管理（30 分钟 TTL）
│   │   ├── Utils.h/.cpp        # JSON/URL/Range/资源读取等工具
│   │   ├── Logger.hpp          # 多级别日志（DEBUG/LOG/INFO/WARN/ERROR），支持控制台、文件与回调输出
│   │   ├── cli11/CLI11.hpp     # 第三方单头文件命令行解析库（CLI11 2.4.2）
│   │   ├── http/               # 轻量 HTTP 框架（Boost.Beast）：HttpServer / HttpClient
│   │   └── platform/BoostJsonHeaderOnly.cpp  # Android 下 Boost.JSON header-only 实例化
│   └── static/html/            # 嵌入核心库的 Web 界面（资源名前缀 /html）
│       ├── common/             # 两端共用：文档预览页、通用 css/js、第三方 lib
│       │   ├── favicon.ico / favicon.svg
│       │   ├── pdf.html / docx.html / xlsx.html / pptx.html / text.html / md.html / html.html
│       │   ├── css/            # viewer.css / office.css / pdf.css / text.css / md.css / html.css
│       │   ├── js/             # preview.js / zoom.js / password-crypto.js 及各预览页脚本
│       │   └── lib/            # pdf.js（lib/pdf）、jsmediatags、jszip、docx-preview、pptxjs、xlsx、marked
│       ├── pc/                 # PC 界面：index.html / audios.html / images.html / videos.html / 404.html
│       │   ├── css/            # index.css / audios.css / images.css / videos.css
│       │   └── js/             # index.js / audios.js / images.js / videos.js / theme.js
│       └── mobile/             # 移动界面：index.html / images.html / image.html / video.html / audio.html
│           ├── css/            # index / audio / video / images / image
│           └── js/             # index / theme / image / images / video / audio
├── cli/                        # 命令行入口（目标 FileSafe）
│   ├── CMakeLists.txt
│   └── main.cpp                # CLI11 解析参数，启动 Service 并等待退出
├── windows/                    # Windows 桌面入口（目标 FileSafe_win）
│   ├── CMakeLists.txt          # 链接 FileSafeCore、WebView2 相关系统库与窗口资源
│   ├── main.cpp                # 启动本地服务、创建无边框窗口、注册原生桥与注入脚本
│   ├── lib/
│   │   ├── webview.cmake       # 汇总 webview 源码与系统库依赖
│   │   ├── common/             # Utils：JSON 取值、编码转换、图标、系统文件/目录对话框、窗口区域
│   │   └── webview/            # EventLoop / Widget / WebView / WebviewWidget / WebviewWindow / Dialog / TrayIcon + WebView2.h
│   └── static/                 # 窗口资源库（资源库名 FileSafe-win）
│       ├── inject.js           # 注入到主窗口与所有子帧的脚本（资源名 /inject.js）
│       └── html/               # 窗口页：window.html / window.js / favicon
├── resource/                   # 静态资源 -> C++ 数组的打包工具
│   ├── CMakeLists.txt          # 构建 generate 工具并生成 data.h（每个资源库一份）
│   ├── include/resource.h      # 资源查询接口（数量/索引/名称/大小/数据/存在性）
│   ├── src/                    # generate.cpp 生成器、resource.cpp 运行时
│   ├── host/                   # 宿主侧生成脚本：Generate.java / generate.py（无需 C++ 工具链）
│   └── output/<资源库名>/data.h # 生成结果（FileSafeCore / FileSafe-Win，不纳入版本管理）
├── android/                    # Android 工程（Gradle + NDK + JNI）
│   ├── build.gradle / settings.gradle / gradle.properties
│   ├── gradlew / gradlew.bat / gradle/wrapper/   # Gradle 8.9 wrapper
│   └── app/
│       ├── build.gradle        # AGP 8.6.0 / compileSdk 35 / minSdk 24 / Java 17 / arm64-v8a + armeabi-v7a
│       │                       # preBuild 依赖 generateResources：调用 Generate.java 重新生成 data.h
│       ├── cpp/
│       │   ├── CMakeLists.txt  # 引入主工程，构建 libfilesafe.so
│       │   └── JniBridge.cpp   # JNI 桥：start/stop/isRunning/getPort/setLogLevel
│       └── src/main/
│           ├── AndroidManifest.xml
│           ├── assets/web_storage_shim.js  # 将 localStorage 重定向到 SharedPreferences
│           ├── java/com/filesafe/  # MainActivity / FileSafeService / NativeBridge
│           └── res/            # 布局、图标、字符串、主题
└── bin/                        # 桌面构建产物；bin/data 为默认存储目录，bin/output 为默认导出目录，bin/config 为 WebView2 用户数据目录
```

## 构建

### 依赖

- CMake ≥ 3.10，C++17 编译器
- Boost（`asio`、`filesystem`、`regex`、`json`、`beast`，需提供 CMake config 包）
- OpenSSL（`SSL`、`Crypto`）
- Windows 额外链接 `ws2_32`、`mswsock`，窗口库还依赖 `advapi32`、`ole32`、`oleaut32`、`shell32`、`shlwapi`、`user32`、`version`、`uuid`、`dwmapi`、`comdlg32`
- Windows 桌面版运行时需要 Microsoft Edge WebView2 Runtime（已安装版或可注册的固定版本；若存在 `WebView2Loader.dll` 也会优先尝试加载）

> 命令行解析使用仓库内置的单头文件库 `core/src/cli11/CLI11.hpp`（CLI11 2.4.2），无需额外安装依赖。

### 桌面端编译

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
```

构建产物输出到 `bin/`（由 `CMAKE_RUNTIME_OUTPUT_DIRECTORY` 指定）：

| 目标 | 产物 | 说明 |
| --- | --- | --- |
| `FileSafeCore` | `libFileSafeCore.a` | 核心静态库，供 CLI、Windows 与 Android 复用 |
| `FileSafe` | `bin/FileSafe(.exe)` | 命令行入口，带控制台，支持全部命令行参数 |
| `FileSafe_win` | `bin/FileSafe_win.exe` | Windows 桌面入口，Release 使用 `WIN32` 子系统（无控制台） |

只构建其中一个入口可指定目标，例如 `cmake --build build --target FileSafe_win -j`。

构建过程中会先编译资源生成器，把 `core/static` 与 `windows/static` 分别转换成各自的 `data.h`（`resource/output/FileSafeCore`、`resource/output/FileSafe-Win`），再链接进对应的 `*_resource` 静态库。

> 链接选项使用了 `-static`、`-static-libstdc++`、`-static-libgcc`，因此推荐使用 MinGW/MSYS2 或支持静态链接的工具链。

### Windows 桌面窗口

`windows/main.cpp` 在启动本地服务后创建无边框圆角窗口（WebView2），窗口尺寸默认 1800×1200 并居中；窗口框架由 `windows/lib/webview` 提供（`EventLoop`、`Widget`、`WebView`、`WebviewWidget`、`WebviewWindow`、`Dialog`、`TrayIcon`），系统对话框与图标等工具位于 `windows/lib/common`。

窗口页为 `windows/static/html/window.html` + `window.js`，通过虚拟主机 `https://file-safe.app/html/...` 加载（对应 `windows/static` 资源库）；内容区创建 iframe 加载 `http://127.0.0.1:<port>/index.html`（即 PC 端主页）。标题栏自绘：左侧为 Logo 与副标题，右侧为带文件夹图标的胶囊形「数据目录」按钮和最小化/最大化/关闭按钮；拖动标题栏与边缘缩放分别调用原生 `windowDrag` / `windowResize`。

注入到每个文档的脚本统一放在 `windows/static/inject.js`，由 `main.cpp` 从内置资源读取后通过 `addScriptToExecuteOnDocumentCreated` 注入（对主窗口与所有子帧生效，`__FILESAFE_HOME_URL__` 占位符会在启动时替换为实际主页地址），其中：

- `window.FileSafeChannel`：指向原生桥（即 `window.native`），页面通过它调用 `pickDirectory` / `pickExportDirectory`（弹出系统目录选择对话框）与 `hasDirectoryPicker`
- `window.__filesafeHomeUrl`：窗口侧用来确定 iframe 的加载地址
- `localStorage` 代理：仅在 iframe 中生效（窗口页保持原生 `localStorage`）。iframe 的读写落到同源镜像存储上（同步语义不变），写操作再通过 `postMessage`（`{type:'filesafe-storage', op, key, value}`）转发给窗口页，由窗口页写入自己的 `localStorage` 持久化；窗口页创建/重载 iframe 时，把当前快照以 `#fs-storage=<JSON>` 追加到 iframe 地址，iframe 注入脚本在文档创建时同步读取该快照补齐镜像，因此即使本地服务端口每次启动都变化，主题、音量等偏好也不会丢失

原生桥方法（均返回 Promise）：

| 方法 | 说明 |
| --- | --- |
| `pickDirectory()` | 弹出系统目录选择对话框，返回选中路径或空字符串 |
| `pickExportDirectory()` | 同上，标题为「选择导出目录」 |
| `getServiceInfo()` | 返回当前 `dataDir`、`outputDir` 与 `homeUrl` |
| `setDataDir(dir)` | 切换数据目录并重启本地服务（沿用原端口）；失败时自动回滚到原目录，返回 `{ ok, dataDir, homeUrl, error? }` |
| `windowMinimize()` / `windowMaximize()` / `windowClose()` | 窗口控制按钮 |
| `windowDrag()` / `windowResize(dir)` | 标题栏拖动与边缘缩放（`dir` 由 `n/s/e/w` 组合，如 `nw`、`se`） |

窗口标题栏没有独立的主题开关：主页切换主题时通过 `postMessage` 发送 `filesafe-theme`，窗口据此同步标题栏与边框配色；启动时优先读取窗口页 `localStorage` 中保存的主题，无保存值再回退到系统主题。

标题栏「数据目录」按钮会打开窗口侧自绘的模态弹窗（不依赖 iframe 内的组件），可手动输入或选择目录；提交后服务在原端口上以新目录重启，随后 iframe 自动重载到新的主页地址。

PC 端导出按钮同样以弹窗收集导出目录：留空则使用默认导出目录，否则把绝对路径作为 `dest` 传给 `/api/export`。

### Android 编译

Android 端复用主工程的 `FileSafeCore` 静态库，构建前需要资源头文件与预编译依赖（资源头文件由 Gradle 自动生成）：

1. **预生成资源头文件**：交叉编译无法运行 C++ 资源生成器，需在宿主机先生成 `resource/output/FileSafeCore/data.h`。Gradle 已在 `preBuild` 前自动执行 `generateResources` 任务（用宿主 JDK 运行 `resource/host/Generate.java`），正常构建 APK 无需手动处理；也可单独执行：

   ```bash
   cd android
   ./gradlew :app:generateResources     # Windows: gradlew.bat :app:generateResources
   ```

   或使用 Python 脚本：

   ```bash
   python resource/host/generate.py --input-dir core/static --output resource/output/FileSafeCore/data.h
   ```

2. **Boost 头文件**：Android 下只用头文件库。按以下顺序查找：
   - `-DFILESAFE_BOOST_INCLUDE_DIR=<path>`（显式指定）
   - 环境变量 `BOOST_ROOT`（取其 `include` 子目录）
   - 默认探测 `C:/msys64/mingw64/include`

3. **OpenSSL 预编译库**：默认按 `CMAKE_ANDROID_NDK` 推导到 SDK 根目录下的 `android_openssl/static`（也可用 `-DFILESAFE_OPENSSL_ROOT=<path>` 指定），需要包含 `include/` 与 `lib/<abi>/libcrypto.a`、`libssl.a`。Gradle 的 ABI 名与 android_openssl 的短名自动映射（`armeabi-v7a→arm`、`arm64-v8a→arm64`）。

   > `android_openssl` 预编译包为 OpenSSL 1.1.1，而桌面端通常是 OpenSSL 3.x。源码中的少量 API 已用 `OPENSSL_VERSION_NUMBER` 做条件编译（如 `EVP_PKEY_get_size` / `EVP_PKEY_size`），两端共用同一份代码即可编译通过。

4. **构建 APK**：用 Android Studio 打开 `android/` 目录，或使用仓库自带的 Gradle wrapper（8.9）执行 `./gradlew assembleDebug`、`./gradlew assembleRelease`（Windows 使用 `gradlew.bat`）。AGP 版本 8.6.0，NDK 版本固定为 `27.0.12077973`，STL 使用 `c++_static`；`compileSdk`/`targetSdk` 为 35、`minSdk` 为 24，只打包 `arm64-v8a` 与 `armeabi-v7a`，release 构建默认沿用 debug 签名且未开启混淆。

> 交叉编译要点：Boost 头文件用 `-idirafter` 引入，避免遮蔽 NDK sysroot 的 `time.h` 等系统头；Boost.JSON 无预编译库，通过 `core/src/platform/BoostJsonHeaderOnly.cpp` 在单一 TU 内实例化。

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

Windows 桌面版直接运行 `bin/FileSafe_win.exe` 即可，不解析命令行参数：存储目录固定为程序目录下的 `data`，导出目录为 `output`，监听 `127.0.0.1` 并传端口 `0` 由系统分配（切换数据目录时沿用当前端口）；WebView2 用户数据位于程序目录下的 `config`。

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
- WebView 注入 `FileSafeChannel` 桥，页面可调用 `hasDirectoryPicker` / `pickDirectory` / `pickExportDirectory` / `setTheme`，以及 `storageGet` / `storageSet` / `storageRemove` / `storageClear` / `storageKeys`
- 页面启动时注入 `assets/web_storage_shim.js`，用 SharedPreferences（`filesafe_web_storage`）实现 `window.localStorage`，保证主题、音量等偏好跨页面持久化
- 系统目录选择器（`ACTION_OPEN_DOCUMENT_TREE`）返回的 tree URI 会转换为文件系统路径回传给页面
- WebView 只允许访问本机服务地址，外部导航被拦截；文件下载交给系统 `DownloadManager` 保存到公共 `Downloads`
- 主界面底部为「文件 / 任务」两个标签页，另有独立的「库」视图用于选择加密库；打开密码、添加/导出表单与操作菜单使用底部抽屉；文件预览通过 iframe 加载独立页面（图片/视频/音频用 `mobile/` 下的 `image/video/audio.html`，文档类用 `common/` 下的 `text/md/pdf/docx/xlsx/pptx/html.html`），支持双击/双指缩放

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

### 密码传输（`PasswordCipher`）

服务启动时在内存中生成一对临时 RSA 密钥，前端先请求 `/api/public-key` 拿到 PEM 公钥与可加密的最大明文字节数，再用 `RSA-OAEP-256` 加密密码并 Base64 编码后提交；服务端解密得到明文密码，仅保存在会话内存中。这样密码不会以明文出现在请求体、日志或磁盘上。

## HTTP API

所有接口返回 JSON（`Content-Type: application/json`）；文件下载接口返回原始字节流。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/public-key` | 获取服务端 RSA 公钥（PEM，`RSA-OAEP-256`），同时返回可加密的最大明文字节数 `maxBytes` |
| GET | `/api/stores` | 列出存储目录下所有加密库名称 |
| POST | `/api/encrypt` | 提交目录加密任务，body：`{ "dir": "...", "password": "<公钥加密后的 Base64 密文>" }`，返回任务 `id` |
| GET | `/api/tasks` | 查询任务列表与进度（`finished`、`state`、`filesDone/filesTotal`、`bytesDone/bytesTotal`、`elapsed` 等） |
| POST | `/api/open` | 打开加密库，body：`{ "dir": "<库名>", "password": "<公钥加密后的 Base64 密文>" }`，返回 `token`、`dir`、`created` 与文件列表 |
| POST | `/api/add` | 追加文件/目录，body：`{ "token": "...", "target": "子目录", "path": "本机路径" }` |
| POST | `/api/delete` | 删除文件或目录，body：`{ "token": "...", "path": "相对路径" }` |
| POST | `/api/export` | 导出文件或目录到 `<导出目录>/<库名>/`，body：`{ "token": "...", "path": "相对路径", "dest": "绝对路径(可选)" }`（`dest` 必须是绝对路径） |
| GET | `/api/files?token=...` | 获取当前会话下的文件列表 |
| 任意 | `/api/proxy?token=...&url=...&method=GET&timeout=10000` | HTTP 请求代理（需添加 `HTTP_ENABLE_PROXY` 宏）：由服务端代为请求任意 `http`/`https` 地址并透传状态码与响应体，`url` 必填且需 URL 编码，`method` 默认 `GET`，`timeout` 默认 10000ms（范围 1000–30000ms） |
| GET | `/api/file?token=...&id=...&download=0\|1` | 读取文件内容，支持 `Range` 头（206/416） |
| GET | `/api/file/{token}/{path}` | 按库内相对路径读取文件内容（`path` 需 URL 编码，如 `a%2Fb.txt`），同样支持 `download` 与 `Range` |
| GET | `*` | 其余路径按嵌入资源分发，未命中返回 404 状态 |

任务提交接口返回 `202 Accepted`，前端通过 `/api/tasks` 轮询进度；任务完成后队列回调会刷新对应库的会话文件列表。

`/api/file` 会根据扩展名推断 `Content-Type`，通过 `Content-Disposition` 区分在线预览与附件下载，并对非 PDF/HTML 的预览内容附加 `Content-Security-Policy: sandbox`。

HTML 预览页（`common/html.html`）通过 `Preview.filePathUrl` 走 `/api/file/{token}/{path}` 接口，iframe 的文档地址即为该路径，因此被预览页面内的相对资源引用会解析成 `/api/file/{token}/<相对路径>`，可继续命中同一会话中的文件；其余预览页仍使用 `id` 形式的 `/api/file`。

`/api/proxy` 复用内置的 `HttpClient`，需要有效会话令牌（`401`），仅允许 `http`/`https`（其余协议 `400`）；请求体对 `GET`/`HEAD` 以外的转发方法原样透传，并转发 `Content-Type`、`Accept`、`Accept-Language` 三个请求头。响应侧只回传 `Content-Type`、`Content-Disposition`、`Content-Encoding`、`Content-Language`、`Cache-Control`、`ETag`、`Last-Modified`、`Expires`、`Location`、`Accept-Ranges`、`Content-Range`，`Set-Cookie` 等不会被带出。单次响应体上限 32MB，上游超时返回 `504`，解析失败或其他上游错误返回 `502`。为防止被用作内网探测器，目标地址在 DNS 解析阶段即校验，回环、未指定、组播、链路本地以及 `10/8`、`172.16/12`、`192.168/16`、`100.64/10`、`169.254/16`、`fc00::/7` 等私有网段一律返回 `403`。代理调用在 HTTP 服务的事件循环内同步执行，因此 `timeout` 同时也是本次请求处理的最长阻塞时间。

## 运行时行为说明

- **日志**：由 `Logger.hpp` 提供，分 `DEBUG`/`LOG`/`INFO`/`WARN`/`ERROR` 五级，输出到控制台并带彩色级别标记与线程号。默认等级 `INFO`，命令行版可用 `-l/--log-level` 调整；日志内容为中文，覆盖启动退出、HTTP 监听与请求、任务入队/执行/完成/失败、加密库扫描、加密/追加/删除/导出、会话创建与过期清理等关键节点。此外 `Logger` 还支持关闭控制台输出、单文件/按日期多文件写入（默认关闭），以及通过 `LogCallback` 转接第三方日志系统（Android 端即转发到 logcat）。
- **会话**：令牌为 16 字节随机值的十六进制串，有效期 30 分钟；过期需重新输入密码打开。密码仅保存在内存会话中，不落盘。
- **任务队列**：单工作线程串行执行加密/追加/删除/导出，避免同一库被并发修改；失败任务最多保留 20 条，超出后按顺序清理。
- **静态资源**：`core/static/html` 下的文件在构建时嵌入 `FileSafeCore_resource`，资源名以 `/html` 为前缀，并按 User-Agent 分流到 `/html/pc` 或 `/html/mobile`；未命中时回退到 `/html/common`（第三方库、favicon 与双端共用的文档预览页等），无扩展名的路径会尝试重定向到同名 `index.html` 或 `.html`，仍未命中返回 404 状态。运行时通过 `resource_get` / `resource_exists`（经 `Utils` 的 `loadResource` / `resourceExists` 包装）按名称读取，响应带 `Cache-Control: no-cache`。Windows Debug 构建会额外定义 `RESOURCE_PATH` 以便直接访问源目录。
- **窗口页资源**：`windows/static` 单独生成 `FileSafe-Win_resource`，通过虚拟主机 `https://file-safe.app/html` 提供 `window.html`、`window.js`、`inject.js` 与 favicon；`inject.js` 通过 WebView2 的“文档创建时执行”接口注入到主窗口与所有子帧。
- **前端（PC）**：`index.html` + `js/index.js` 实现目录树（带搜索与收起/展开）、内联预览器、后台任务面板、加密弹窗与主题切换。图片/音频/视频直接由 `<img>`/`<audio>`/`<video>` 渲染；文本、PDF、Word、Excel、PPT、HTML 则与移动端完全一致，通过 iframe 加载 `common` 下的 `kind + ".html"` 预览页（携带 `token/id/name/path/size` 参数）。`audios.html` / `images.html` / `videos.html` 分别配 `js/audios.js`、`js/images.js`、`js/videos.js` 提供媒体库浏览，音频标签由 `common/lib/jsmediatags.min.js` 读取。主题与音量偏好记录在 `localStorage`；预览页通过 `postMessage` 回传 `filesafe-toast` 提示。
- **前端（移动）**：`mobile/index.html` 为单页式界面（`js/index.js`），提供「文件 / 任务」标签、库视图、文件搜索与底部抽屉；文件预览在 `js/index.js` 中按类型通过 iframe 加载：文档类走 `common` 下的 `text/pdf/docx/xlsx/pptx/html.html`，图片/视频/音频走移动端专属的 `image/video/audio.html`。`common/js/preview.js` 为各预览页提供共享的参数解析、URL 拼接、格式化与消息工具，`common/js/zoom.js` 负责双指/双击缩放；Office 预览分别使用 `common/lib` 下的 jszip + docx-preview、xlsx、pptxjs，PDF 使用 pdf.js 分页 canvas 渲染。存在 `FileSafeChannel` 桥时，添加/导出改用系统目录选择器，并同步状态栏主题与本地存储。
- **窗口页（Windows）**：`window.js` 负责窗口控制（最小化/最大化/关闭、标题栏拖动、边缘缩放）、iframe 布局跟随、主题同步、数据目录弹窗与存储宿主；iframe 的 `localStorage` 写入经 `postMessage` 汇聚到窗口页并持久化在 WebView2 用户数据目录（`bin/config`）下，因此不受本地服务端口变化影响。

## 开发提示

- `appInfo/output` 与 `resource/output` 由构建生成，不纳入版本管理
- 修改 `core/static` 下的页面后重新构建即可刷新嵌入资源（桌面构建由 `CONFIGURE_DEPENDS` 触发重新生成）；修改 `windows/static` 同理，会重新生成 `FileSafe-Win` 的资源头文件。Android 构建会在 `preBuild` 前自动执行 `generateResources`，也可手动运行 `./gradlew :app:generateResources` 或 `python resource/host/generate.py --input-dir core/static --output resource/output/FileSafeCore/data.h`
- 文档类预览页放在 `core/static/html/common`，PC 与移动端都按 `kind + ".html"` 经 `/html/common` 回退命中，改一处即两端生效；页面内资源引用使用相对路径（`css/`、`js/`、`lib/`），新增预览类型时同步在 `core/static/html/pc/js/index.js` 与 `core/static/html/mobile/js/index.js` 的扩展名列表和预览分支中登记
- 修改 `resource/host/` 的生成脚本时，需保证 `Generate.java`、`generate.py` 与 `resource/src/generate.cpp` 三者的输出格式一致
- 版本号统一由顶层 `CMakeLists.txt` 的 `project(FileSafe VERSION ...)` 提供，同时生成 `AppInfo.h` 与 Windows 资源；Android 的 `versionName` 需在 `android/app/build.gradle` 中同步修改
- Android 端修改 `cpp/` 或 `core/` 后，重新构建 APK 即可，Gradle 会驱动 NDK 编译