# 内容生产工作台 · Content Studio

一个本地的多平台内容生产工具。填一份母版素材，一次生成抖音 / 小红书 / 视频号 / B站 / 公众号五个平台的原生内容，并管理排期、素材、发布状态和封面。

> Electron 桌面应用 · 数据本地存储 · 无需注册
> 


---

## 为什么做这个

多平台运营最耗时的不是创作，是**把同一份内容改写成五个平台的格式**：

- 抖音要前 3 秒钩子 + 短句口播
- 小红书要 20 字内标题 + emoji 分段 + 收藏引导
- 视频号要情绪共鸣 + 金句封面
- B站要时间轴分镜 + 章节标记
- 公众号要故事开篇 + 小标题分层

同样的意思，五种写法。这个工具把这部分自动化了。

---

## 功能

### 内容生产
- **五平台差异化模板** — 每个平台有独立的字段结构和写作要求
- **一键生成** — 一份素材，五个平台各出一版原生内容
- **单平台重生成** — 只重写某一个平台，不用全跑一遍
- **参数模板** — 把常用的受众/语气/篇幅/卖点组合存下来，一键套用
- **素材库** — 沉淀母版素材、卖点、金句、爆款标题

### 封面设计
- **纯代码生成**（默认，免费即时）— 9 种设计版式 × 10 套配色
- **AI 生成** — 生成背景图，文字本地合成，保证标题准确
- **上传图片** — 用自己的图做背景
- 标题支持 `|` 分段强调色，如 `AI提效|准点下班`

### 工作流
- **发布日历** — 月视图，一眼看清哪天哪个平台空着，支持拖拽改期
- **发布前检查** — 本地敏感词库扫描（绝对化用语/医疗功效/金融承诺/诱导互动/站外引流）
- **发布状态** — 草稿 → 待发布 → 已发布
- **时段热力图** — 按平台给出推荐发布时间
- **历史内容** — 搜索、筛选、导出 Markdown

---

## 快速开始

### 环境要求
- Node.js 18+
- Windows / macOS / Linux

### 安装运行

```bash
git clone <你的仓库地址>
cd content-studio
npm install
npm start
```

Windows 用户也可以双击 `启动应用.bat`。

### 打包安装程序

```bash
npm run build        # 生成安装包到 dist/
npm run build:dir    # 只生成免安装目录
```

---

## 配置

应用支持两种 AI 通道。

### 方式一：免密钥云服务

需要 WorkBuddy 云服务的 `endpoint` 和 `publishableKey`。

```bash
# 复制示例配置
cp src/cloud-config.local.js.example src/cloud-config.local.js
# 编辑填入你的凭证
```

也可以用环境变量：

```bash
CLOUD_ENDPOINT=https://xxx.workbuddy.host
CLOUD_PUBLISHABLE_KEY=wbpk_xxx
```

> `cloud-config.local.js` 已被 `.gitignore` 忽略，不会提交。
> 仓库里的 `cloud-config.js` 是空模板，**请不要在其中填真实凭证**。

### 方式二：自有 API Key

在「设置 → AI 通道」选「自有 API Key」，填入任意 OpenAI 兼容接口：

| 服务商 | Base URL | 模型示例 |
|---|---|---|
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| 自定义 | 你自己的地址 | — |

选了自有 Key 之后，**封面 AI 生图可以「跟随内容生成」复用同一套配置**。

---

## 数据存储

所有数据存在本地，不上传任何服务器：

- Windows: `%APPDATA%/content-studio/content-studio-data.json`
- macOS: `~/Library/Application Support/content-studio/`
- Linux: `~/.config/content-studio/`

存储内容：settings / contents / materials / templates。

---

## 项目结构

```
content-studio/
├── src/
│   ├── main.js               Electron 主进程（窗口、IPC、AI 调用）
│   ├── preload.js            渲染进程安全桥
│   ├── index.html            界面结构
│   ├── app.js                渲染进程逻辑（全部功能）
│   ├── platforms.js          五平台字段配置
│   ├── style.css             样式
│   ├── cloud-config.js       云服务配置模板（空）
│   └── cloud-config.local.js 你的真实配置（不提交）
├── scripts/shot.ps1          UI 截图工具（开发用）
├── assets/                   图标
├── docs/竞品调研.md           同类产品分析
└── CHANGELOG.md              更新记录
```

---

## 开发说明

### UI 截图验证

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/shot.ps1
```

截图输出到 `shots/`。注意：**必须用 PowerShell 启动**，MSYS bash 下 Electron GUI 进程会异常退出。

---

## 已知限制

- **免密钥云服务不提供图片生成** — 该服务只有文本模型，封面 AI 生图需自有 API Key
- **没有多账号管理** — 单用户本地使用
- **没有自动发布** — 各平台发布 API 门槛较高，需手动复制
- **截图工具仅 Windows** — 依赖 PowerShell

---

## 更新记录

见 [CHANGELOG.md](CHANGELOG.md)。

---

## License

MIT
