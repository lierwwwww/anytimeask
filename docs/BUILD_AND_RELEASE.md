# 构建与发布

## 本机构建

在 macOS 上运行，脚本调用 osacompile 将 src/motion.js 与 src/app.js 合并编译为常驻 JXA 应用，再安装 Info.plist 与图标。源码无需 npm 安装，也不依赖原开发者的绝对路径。

```sh
chmod +x scripts/*.sh
ALLOW_UNSIGNED=1 ./scripts/build.sh
```

默认在 build/随时问.app 生成应用。为避免误覆盖，已有构建会被拒绝；请自行移走上次生成的 build/随时问.app 后重试。未经本地信任的构建可能被系统拦截；脚本不会尝试绕过。

脚本在没有指定签名身份时必须显式设置 ALLOW_UNSIGNED=1，否则退出。若提供 SIGN_IDENTITY 却签名失败，构建直接失败，不回退临时签名。

## 签名

```sh
SIGN_IDENTITY='你自己的代码签名身份' ./scripts/build.sh
```

不要复制作者的证书或私钥到项目。不同开发者本机自签名的应用身份不同，不能据此保证共享钥匙串访问授权。保持 bundle ID 仅有助于延续数据位置，不能单独解决升级信任问题。

当前脚本使用本地签名、timestamp=none，不是完整的 Developer ID 公证发布流程。未来正式分发需要另行准备适用的签名、公证和干净系统验证。本稿不要求为了测试而立即购买证书。

## 打包

```sh
./scripts/package.sh
# 或传入已经签名并验证的应用路径
./scripts/package.sh '/绝对路径/随时问.app'
```

脚本验证签名后使用 ditto 生成 ZIP 和 SHA-256 校验文件。签名验证通过不等于 Gatekeeper 放行或已经公证。

## GitHub 上传范围

仅将本独立项目目录作为仓库根目录。不要直接上传上级 work/ 或 outputs/ 整个文件夹。

源码仓库包括 src、assets、scripts、tests、docs、.github 和根目录说明；build、dist、运行记录和本机密钥均排除。安装包放 GitHub Releases，源码压缩包供阅读或编译使用。

发布建议使用 v0.1.0-beta.1 并标记 Pre-release。发布说明使用 docs/RELEASE_NOTES.md，先完成 docs/TEST_PLAN.md 中的安装与账号检查，再公开分享下载链接。

## 当前准备稿的状态

已包含源码、图标、构建和打包脚本以及发布文档。源码中没有预置个人对话地址或登录信息。本地准备目录尚未创建远程仓库，也没有上传或公开发布。

源码采用 MIT，图标采用独立的素材授权；发布前需确认素材权利。原作者电脑已运行的应用与本脚本新生成的应用应分别记录验证结果，不将编译通过等同于新安装验证通过。
