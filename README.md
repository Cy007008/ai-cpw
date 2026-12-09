# 内容生产工作台 · Content Studio

**一份母版素材，一次生成五个平台的原生内容。**

抖音 · 小红书 · 视频号 · B站 · 公众号

![主界面](docs/screenshots/01-main.png)

![version](https://img.shields.io/github/v/release/Cy007008/ai-cpw?label=version)
![license](https://img.shields.io/github/license/Cy007008/ai-cpw)

[**⬇ 下载安装包**](https://github.com/Cy007008/ai-cpw/releases/latest) · [查看更新记录](CHANGELOG.md)

Electron 桌面应用 · 数据全部本地存储 · 无需注册

> 不想装 Node.js？直接下载上面的安装包，双击安装即可使用。
> 想改代码？往下看「快速开始」。

---

## 它解决什么问题

多平台运营最耗时的不是创意，是**把同一份内容改写成五种格式**：

| 平台 | 要什么 |
|---|---|
| 抖音 | 前 3 秒钩子、短句口播、30-60 秒 |
| 小红书 | 20 字内标题、emoji 分段、收藏引导 |
| 视频号 | 情绪共鸣、金句封面、转发裂变 |
| B站 | 时间轴分镜、章节标记、深度干货 |
| 公众号 | 故事开篇、小标题分层、1000 字长文 |

同样的意思，五种写法。这个工具把这一层自动化了 —— 你填一次素材，它按各平台的原生规范各出一版。

---

## 封面设计引擎

内置 9 种设计版式 × 10 套配色，**纯代码生成，不消耗任何 API 额度，毫秒级出图**。

![9 种封面版式](docs/screenshots/06-cover-layouts.png)

| 方向 | 版式 | 适用 |
|---|---|---|
| 高冲击 | 大色块 / 关键词条 / 数字主角 | 干货、种草，点击率导向 |
| 精致 | 悬浮卡片 / 杂志边框 / 杂志排版 | 知识、测评，质感导向 |
| 活泼 | 便签纸 / 气泡 | 生活、美食，轻松导向 |
| 备用 | 极简 | 任何场景的稳妥选项 |

标题支持 `|` 分段强调色，例如 `AI提效|准点下班` 会让后半段变成撞色。
也可以切换到 AI 生成真实感背景，或用自己上传的图片。

---

## 功能

### 一键生成

![一键生成](docs/screenshots/02-generate.png)

- 五平台差异化字段模板，各自遵循平台规范
- **参数模板**：常用的受众 / 语气 / 篇幅 / 卖点组合存下来，一键套用
- **单平台重生成**：只重写某一个平台，不用五平台全跑
- JSON 容错解析，模型返回格式异常也能救回来

### 发布日历

![发布日历](docs/screenshots/03-calendar.png)

- 月视图，每个平台一个圆点，颜色区分草稿 / 待发布 / 已发布
- 一眼看清哪天哪个平台还空着
- **拖拽改期**：把明细行拖到别的日期格子，直接改排期
- 时段热力图，按平台给出推荐发布窗口

### 发布前检查

![发布前检查](docs/screenshots/04-risk.png)

发布前拦截高风险表述，避免被限流或删除：

- 绝对化用语（最好 / 第一 / 国家级）
- 医疗功效宣称（治疗 / 根治）
- 金融收益承诺（稳赚 / 保本）
- 诱导互动（点赞过万 / 评论区扣1）
- 站外引流（加微信 / 扫码进群）
- 平台规范：标题超长、必填字段为空

纯本地词库扫描，不联网。卡片上会显示 ⚠ 标记，点「去修改」直接跳转。

### 素材库

![素材库](docs/screenshots/05-materials.png)

四类素材分门别类沉淀：母版素材 / 卖点 / 金句 / 爆款标题。
「用于生成」按钮直接把素材填进生成弹窗。

### 其他

- **发布状态机**：草稿 → 待发布 → 已发布
- **历史内容**：全文搜索 + 平台/状态/日期组合筛选 + 导出 Markdown
- **写入防抖**：避免高频全量写盘

---

## 快速开始

### 方式一：双击启动（推荐新手）

1. 下载并解压项目
2. 双击 **`启动应用.bat`**
3. 首次运行会自动提示安装依赖，回答 `Y` 即可

脚本会自动完成：检测 Node.js → 安装依赖 → 启动应用。
依赖只需安装一次，约 100-300MB，视网络情况需要几分钟。

### 方式二：命令行

```bash
git clone git@github.com:Cy007008/ai-cpw.git
cd ai-cpw
npm install
npm start
```

### 环境要求

**Node.js 18 或更高版本** — 未安装请先到 [nodejs.org](https://nodejs.org) 下载 LTS 版本。

> ⚠️ 从 GitHub 直接下载 zip 解压的包里**不含 `node_modules`**，
> 必须先安装依赖才能运行。`启动应用.bat` 会自动帮你处理这一步。

### 依赖安装慢 / 失败

国内网络建议先换镜像源：

```bash
npm config set registry https://registry.npmmirror.com
```

然后重新双击 `启动应用.bat`。

### 打包安装程序

```bash
npm run build        # 生成安装包到 dist/
npm run build:dir    # 只生成免安装目录
```

> **国内网络注意**：打包时 electron-builder 需要从 GitHub 下载 Electron 二进制包。
> 如果失败，先设置镜像：
>
> ```powershell
> $env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
> npm run build
> ```

---

## 配置 AI

应用支持两种通道，在「设置 → AI 通道」切换。

### 方式一：自有 API Key（推荐）

填任意 OpenAI 兼容接口即可，图片生成也能复用同一套配置。

| 服务商 | Base URL | 模型示例 |
|---|---|---|
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| 自定义 | 你的地址 | — |

### 方式二：免密钥云服务

需要 WorkBuddy 云服务的 `endpoint` 与 `publishableKey`：

```bash
cp src/cloud-config.local.js.example src/cloud-config.local.js
# 编辑并填入你的凭证
```

也可以用环境变量覆盖：

```bash
CLOUD_ENDPOINT=https://your-app.workbuddy.host
CLOUD_PUBLISHABLE_KEY=wbpk_your_key
```

> `cloud-config.local.js` 已被 `.gitignore` 忽略，不会提交。
> 仓库里的 `cloud-config.js` 是空模板，**请不要在其中填真实凭证**。

---

## 数据存储

所有数据只存在本地，不上传任何服务器：

| 系统 | 路径 |
|---|---|
| Windows | `%APPDATA%/content-studio/content-studio-data.json` |
| macOS | `~/Library/Application Support/content-studio/` |
| Linux | `~/.config/content-studio/` |

存储内容：settings / contents / materials / templates。

---

## 项目结构

```
content-studio/
├── src/
│   ├── main.js                 主进程（窗口、IPC、AI 调用）
│   ├── preload.js              渲染进程安全桥
│   ├── index.html              界面结构
│   ├── app.js                  渲染进程逻辑（全部功能）
│   ├── platforms.js            五平台字段配置
│   ├── style.css               样式
│   ├── cloud-config.js         云服务配置模板（空）
│   └── cloud-config.local.js   你的真实配置（不提交）
├── scripts/
│   ├── shot.ps1                开发用 UI 截图
│   └── readme-shots.ps1        文档截图生成
├── docs/
│   ├── screenshots/            文档截图
│   └── 竞品调研.md              同类产品分析
├── assets/                     图标
└── CHANGELOG.md                更新记录
```

---

## 开发说明

### 重新生成文档截图

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/readme-shots.ps1
```

输出到 `docs/screenshots/`。

> **注意**：Electron GUI 必须用 PowerShell 启动。在 MSYS bash 下会以 `0xC0000003` 异常退出。

---

## 已知限制

- **免密钥云服务不提供图片生成** — 该服务只有文本模型，封面 AI 生图需自有 API Key
- **没有自动发布** — 各平台发布 API 门槛较高，需手动复制
- **单用户本地使用** — 没有多账号团队协作
- **截图工具仅 Windows** — 依赖 PowerShell

---

## 更新记录

见 [CHANGELOG.md](CHANGELOG.md)。

---

## License

[MIT](LICENSE)
