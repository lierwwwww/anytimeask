# 随时问 · AnytimeAsk

让 AI 在需要时出现，在不需要时收起。

随时问是一款支持 macOS 与 Windows 的轻量 AI 悬浮助手，使用原生窗口承载 ChatGPT 网页。将鼠标移到屏幕右上角并稍作停留，即可呼出小窗；移开后自动收起，需要持续参考时，可点击标题栏图钉保持显示。

**当前阶段：个人独立项目 / 测试版。主要经过作者本机使用验证，尚未完成其他设备的兼容性验证。**

![随时问实录：右上角唤出，提问后自动收起](assets/anytimeask-demo.gif)

## 为什么做它

工作、设计或阅读时，常常只想向 AI 问一句话，却需要离开当前界面寻找聊天窗口。本项目尝试缩短这条路径，同时处理快速访问与误触、自动收起与持续阅读之间的冲突。

## 当前功能

- 右上角短暂停留唤起；快速经过时尽量避免触发。
- 从右上角伸展打开、吸回收起，系统减少动态效果时使用淡入淡出。
- 区分未进入窗口的误触与已进入使用，采用不同收起延迟。
- 标题栏图钉切换保持显示 / 自动收起。
- 隐藏时保留网页实例，正常再次呼出时复用页面。
- 自动保存最后确认可使用的具体对话，重启时恢复；收起再唤起保持当前页面。
- Mac 菜单栏与 Windows 系统托盘提供显示窗口、重新加载和退出。
- 拖动调整窗口大小后自动保存，下次唤起和重启后恢复。

窗口本身使用浮动层级；图钉主要控制是否暂停自动收起。“未置顶”图标不代表窗口会变成普通窗口层级。

## 安装与使用

从 [Releases 下载测试版](https://github.com/lierwwwww/anytimeask/releases)。Mac 当前版本为 beta.2，Windows 当前版本为 beta.1。Windows 安装包上传到 Release 附件后提供下载。

### macOS

1. 解压应用包，将 `随时问.app` 移到“应用程序”文件夹。
2. 打开应用，并在小窗中登录自己的 ChatGPT 账号。无需为本工具提供 API Key；ChatGPT 的使用条件、可用功能与限额仍以你的账号为准。
3. 鼠标在屏幕右上角稍作停留，或从菜单栏选择“显示窗口”。
4. 点击图钉保持显示，再次点击恢复自动收起。
5. 点击红色关闭按钮会隐藏窗口；完全退出请使用菜单栏“退出”。

安装安全提示、授权说明和自启动方法见 [使用指南](docs/USAGE.md)。测试版已知问题见 [已知问题](docs/KNOWN_ISSUES.md)。

### Windows

1. 从 Release 附件下载 Windows x64 的 Setup.exe，运行中文安装向导。
2. 可选择登录 Windows 时后台启动，完成后选择立即启动。
3. 将鼠标移到屏幕右上角稍作停留，在小窗内登录 ChatGPT。
4. 点击 × 收起小窗，点击图钉保持显示；完全退出使用右下角托盘菜单。
5. 在 Windows 设置的应用列表中卸载，可选择保留或清除本机登录和缓存。

首次打开、第三方登录和上传速度受网络及网站服务影响。应用沿用系统网络配置，浏览器扩展中的代理配置可能只覆盖该浏览器。

## 平台与依赖

- macOS 使用 AppKit / WKWebView；参考环境为 Apple Silicon、macOS 26.6，其他系统及芯片组合待验证。
- Windows 测试版面向 Windows 10 1809 或更新系统的 x64 设备，使用 .NET / WPF / WebView2。需要 Microsoft Edge WebView2 Runtime。安装包自带 .NET 桌面运行环境。
- Intel Mac、较旧 macOS、多显示器、全屏空间与其他设备尚未系统验证。
- 运行需要网络及可正常访问 ChatGPT 的环境。
- 两个平台均在小窗中承载 ChatGPT 网页，使用自己的账号。

## macOS 源码构建

当前仓库收录 macOS 源码，Windows 版另行维护。Windows 安装程序通过 Release 附件分发。

源码使用 JavaScript for Automation（JXA）调用 AppKit 和 WKWebView；不是 SwiftUI 应用，也不需要安装 npm 依赖。构建脚本使用 macOS 自带工具；运行交互逻辑测试另需 Node.js。

仅本机调试：

```sh
ALLOW_UNSIGNED=1 ./scripts/build.sh
```

使用自己的签名身份：

```sh
SIGN_IDENTITY='你自己的代码签名身份' ./scripts/build.sh
./scripts/package.sh
```

签名脚本不会生成、导入或上传证书，不会自动信任证书，也不会修改钥匙串访问列表。完整说明见 [构建与发布](docs/BUILD_AND_RELEASE.md)。

测试：

```sh
node tests/hover.cjs
node tests/motion.cjs
node tests/login-navigation.cjs
node tests/account-switch.cjs
node tests/logout-observer.cjs
node tests/conversation-resume.cjs
```

这些检查覆盖鼠标状态、动画时序及部分登录会话逻辑，不替代安装、真实登录和跨设备测试。

## 项目结构

```text
src/        当前应用代码与应用配置
assets/     应用、菜单栏和图钉图标
scripts/    本机构建、签名与打包脚本
tests/      鼠标、动画和登录会话逻辑回归测试
docs/       使用、隐私、已知问题、发布与测试说明
.github/    问题反馈模板
```

## 隐私与独立性

聊天通过内嵌网页直接使用 ChatGPT；本项目没有自建聊天服务器或自建遥测上传接口。网页服务自身的数据处理以其政策为准。Mac 登录与本地网页数据由 WebKit 管理，部分加密密钥使用 macOS 钥匙串。Windows 登录和缓存保存在当前用户的 WebView2 本地配置中，窗口尺寸与上次对话地址也仅保存于本机。详见 [隐私说明](docs/PRIVACY.md)。

这是独立个人项目，与 OpenAI 没有隶属或官方合作关系。ChatGPT 及相关商标归各自权利人所有。

## 素材发布状态

作者确认图标使用思源黑体 2。素材来源见 [素材来源](docs/ASSET_SOURCES.md)。

## 项目授权

源码、脚本、测试与文档采用 [MIT 许可证](LICENSE)，允许修改、再分发和商用，须保留版权及许可声明。图标单独保留版权，可随本项目构建与分发，不能当作其他产品的品牌标识，详见 [素材授权](assets/LICENSE.md)。
