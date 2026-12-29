# PromptCraft Studio

> 面向 AI 绘画的结构化提示词编排、生图参数视觉向导与无损调试工作台  
> 采用**「自选生图模型（9 套）× 自选客户端（6 套）」**正交解耦架构：深度适配 **Illustrious / Anima / NoobAI-XL / Pony V6 / NovelAI / Flux.1 / SD 3.5 / SDXL / SD 1.5** 与 **ComfyUI / A1111 WebUI & Forge / SwarmUI / InvokeAI / NovelAI Web / 纯文本 API** 全链路语法规范。

![Version](https://img.shields.io/badge/Version-v1.0.1%20%2B%20Model%C3%97Client-22c55e)
![Status](https://img.shields.io/badge/Phase-Phase%200--5%20All%20Complete-22c55e)
![Stack](https://img.shields.io/badge/Stack-Vue%203%20%2B%20TypeScript%20%2B%20Vite%20%2B%20TailwindCSS-42b883)
![Target](https://img.shields.io/badge/Matrix-9%20Models%20%C3%97%206%20Clients-0ea5e9)
![Tests](https://img.shields.io/badge/Vitest-18%20Suites%20%7C%2085%20Tests%20Passing-16a34a)

---

## 项目定位与设计原则

**PromptCraft Studio** 采用 **纯独立本地 Web 工作台（零后端、零 ComfyUI 进程耦合）** 形态，通过剪贴板编译输出、JSON 本地备份、以及纯前端 PNG 二进制元数据反解析与 ComfyUI 协作：

- **客观工具定位**：参数向导仅客观呈现分辨率桶、Steps、CFG、Sampler、Scheduler、Denoise、`s_noise` 对画面线条、色彩、构图与细节的影响及推荐套餐，**不做任何主观的「参数 × 提示词对错诊断或说教」**。
- **纯静态提示词检查**：Linter 只负责重复词去重、正负面同词冲突定位、括号/花括号语法闭合校验及 CLIP 75-Token 分块估算，不干涉艺术风格选择。
- **纯本地隐私持久化**：全部词库检索、PNG 反解析、工作区草稿、预设配方与历史快照均在本地浏览器（`IndexedDB` + JSON）中完成。

---

## v1.0 已完成核心功能

### 1. 八大标准分区 + 智能备选词库（Phase 2）
- **8 大标准分区轨道**：正面 7 大结构化分区（`quality` 质量与年代美学、`subject` 人数与镜头景别、`artist_style` 画师与画风、`character` 角色与作品、`appearance` 外貌与服饰、`action_expression` 动作/表情/视线、`scene_lighting` 场景/光影/氛围）+ 独立 `negative` 负面提示词；支持折叠、拖拽与按钮重排分区最终输出语序。
- **内置离线精选词库与 12.9 万全量检索索引**：
  - `public/data/curated-zones.json`：274 条精选词条，按 8 大分区 + 细分子组聚类，内置精准互斥单选组（`mutexGroup`）与跨组双向冲突（`conflicts`）。
  - `public/data/danbooru-full.tsv.gz`：**128,993 条**紧凑 Gzip 压缩离线 Danbooru 中英词库（含 82,450 中文释义、49,884 画师、37,506 角色、7,336 作品与 33,669 通用词条，仅 4.10 MB），配合 `shallowRef` 扁平预编译索引支持毫秒级中英模糊搜索与类别筛选（并保留 475 条 `danbooru-index.json` 种子兜底）。
- **精细多级树状文件目录浏览器 + NSFW (18+) 专项卡片**：左侧词库采用默认全折叠的多级文件树结构（按 8 大分区细分为人物头部/发眼五官、上装/下装/鞋袜配饰、镜头构图、环境光影、精选互斥库、热门 Top 榜单与 A-Z 目录分组，支持「仅中文」过滤、目录内搜索与渐进分页）；内置默认锁定的 **NSFW (18+) 专项分类卡片**，需显式勾选满 18 周岁后解锁，汇总 5 大类成人向提示词并自动归入标准分区。
- **飞入动画 + 灰态原位收回 + 全量红态冲突锁**：全量 12.9 万词条均接入 O(1) 实时冲突引擎；点选标签时触发 GPU 弧线飞入目标分区，原位变灰保留并支持点击飞回撤销；命中互斥或显式冲突的备选词醒目标红禁用并硬拦截点击，将已选词**单条或整组静音（Mute）**后冲突锁立即释放。

### 2. 自选生图模型 × 自选客户端多方言语法引擎（Phase 1, 2 & Multi-Model × Client）
- **9 套内置生图模型配置包（模型维度）**：支持 `Illustrious`、`Anima (Cosmos + Qwen-3)`、`NoobAI-XL / Animagine`、`Pony Diffusion V6`、`NovelAI (v3 / v4)`、`Flux.1 (Dev / Schnell)`、`SD 3.5 / Qwen-Image`、`SDXL 写实` 与 `SD 1.5 (512px)`；每个模型独立保存草稿与参数，支持一键跨模型词条迁移（自动适配 `score_9` / `score_7` 质量前缀与 `@画师` / `artist:` 前缀）。
- **6 套主流客户端语法配置包（客户端维度）**：支持自由搭配 `ComfyUI`、`A1111 / Forge / reForge`、`SwarmUI`、`InvokeAI (Compel)`、`NovelAI Web / API` 与 `纯文本 / 云端 API`；切换客户端保留全部已选词条并实时重排语法，同时提供客观的组合兼容标注与 WebUI 采样器/调度器下拉名实时对照（如 `euler_ancestral` → `Euler a`、`dpmpp_2m_sde` → `DPM++ 2M SDE`）。
- **全方言双向解析与序列化**：
  - **5 种权重语法**：`(tag:1.15)`（ComfyUI/WebUI/SwarmUI）、`(tag)1.15`（InvokeAI Compel）、`1.15::tag::`（NovelAI v4）、`{tag}/[tag]`（NovelAI v3）、无权重直出（Anima/Flux/SD3.5/纯文本 API）；
  - **4 种动态抽卡语法**：`{a|b|c}`（ComfyUI/WebUI）、`<random:a|b|c>`（SwarmUI）、`||a|b|c||`（NovelAI）、首项直出（纯文本 API）；
  - **智能转义、颜文字与评分前缀保护**：自动转义词条内置括号（如 `rem_(re:zero)` → `rem_\(re:zero\)`），在空格模式下自动保护颜文字（`>_<`、`^_^`、`:d`）与 `score_*`/`source_*`/`rating_*` 下划线；支持自然语言句式智能标点拼接、完整与单分区独立一键复制。

### 3. ComfyUI 生图参数视觉向导面板（Phase 3）
- **Illustrious `~1MP` 像素桶计算器**：锚定 `1,048,576 px` 训练预算与 `64px` 潜空间步进对齐，内置 9 组 `~1MP` 标准画幅与 4 组高分/二阶段放大档位，支持可视化画幅比例框、横竖翻转与任意自定义宽高比换算。
- **全参数拉低/拉高风格倾向展示**：对齐 ComfyUI 完整原生列表（**46 种 Sampler**、**9 种 Scheduler**、Steps、CFG、`denoise`、`s_noise`），以「拉低呈现风格 vs 拉高呈现风格」客观对比卡与「高分参考档（1.25×–1.5× / Hires.fix）」说明直观呈现画面取向，去除冗余侧栏聚焦核心参数调节。
- **7 套 Illustrious 画风推荐套餐**：清爽赛璐璐、华丽厚涂光影、锁种严格对比调词、柔光淡彩、高速构图探索、宽屏叙事场景、二阶段高清放大参考，一键套用并支持多格式（文本 / `comfy_json` / 单行速记）复制。

### 4. 无损调试工具集、预设配方库与本地持久化（Phase 4）
- **实时静态 Linter 与 CLIP 75-Token 分块条**：跨分区/区内重复词一键去重、正负面同词冲突点击定位高亮、语法括号校验，以及 `75 / 150 / 225` CLIP 分块可视化进度条。
- **预设配方库**：同时支持「纯提示词片段（可勾选指定分区）」与「绑定 `ComfyGenParams` 的完整方案」保存、检索、覆盖套用与增量追加。
- **历史快照与 A/B Diff 对比**：随时一键打快照，任选两版快照高亮对比分区词条增删、权重/静音/语序变化及生图参数差值，并支持一键回滚。
- **IndexedDB 自动持久化 + JSON 备份**：300ms 防抖自动保存草稿至本地 `IndexedDB`（不可用时自动安全回退），支持全量工作区与单项预设/快照的 JSON 导入导出。

### 5. ComfyUI PNG 反解析导入、外部纯文本智能拆块与体验打磨（Phase 5）
- **纯前端 PNG 二进制元数据反解析（`src/core/png-parser/`）**：纯 TypeScript 解析 PNG `IHDR` / `tEXt` / `iTXt`（内置纯 TS RFC 1950/1951 zlib 解压） / `zTXt` 块，零外部依赖提取 ComfyUI `prompt` API JSON 与 `workflow` UI JSON。
- **多文本节点选择与参数还原**：自动追踪 `KSampler` / `KSamplerAdvanced` / `SamplerCustom` 连线关系，识别 `CLIPTextEncode`、`CLIPTextEncodeSDXL`、`StringLiteral` 等全部文本节点供自由指定 Positive / Negative，并提取分辨率与采样参数映射为 `ComfyGenParams`。
- **8 大分区智能归类与外部纯文本拆块**：结合精选词库、Danbooru 索引与 Danbooru 启发式规则，将 PNG 提取词条或直接粘贴的外部 ComfyUI 纯文本自动拆块归类至 8 大标准分区，支持导入前逐词微调目标分区、筛选回落词、覆盖或增量去重导入。
- **全局交互与无障碍打磨**：支持全窗口拖拽 `.png` 自动唤起解析、OLED 暗色 / 明亮高对比双主题切换、焦点陷阱与 `Esc` 键盘导航以及完整快捷键体系。

---

## 键盘快捷键一览

| 快捷键 | 功能 |
| :--- | :--- |
| `Ctrl + K` / `⌘ + K` 或 `/` | 聚焦左侧全局中英文词库搜索框 |
| `Ctrl + I` / `⌘ + I` | 打开「导入 PNG 元数据 / 外部纯文本智能拆块」向导 |
| `Ctrl + Shift + S` / `⌘ + Shift + S` | 快速捕获当前提示词与参数为一版历史快照 |
| `Alt + 1` / `Alt + 2` / `Alt + 3` | 在「提示词编排」「生图参数」「调试与快照」视图间切换 |
| `?` | 打开 / 关闭快捷键指南弹窗 |
| `Esc` | 关闭当前弹窗，或在搜索框内清空检索词 |
| 任意位置拖入 `.png` | 自动唤起 ComfyUI PNG 反解析导入向导 |

---

## 架构与目录结构

```text
PromptCraft Studio/
├── docs/
│   └── devlog.md                      # 全局架构决策、数据契约与 Phase 0–5 完整开发日志
├── public/
│   └── data/
│       ├── curated-zones.json         # 8 大分区 + 细分子组 + 互斥/冲突精选词库 (274 条)
│       ├── danbooru-full.tsv.gz       # 紧凑 Gzip 全量离线 Danbooru 中英词库 (128,993 条)
│       ├── danbooru-index.json        # 离线高频 Danbooru 种子回退索引 (475 条)
│       └── comfy-params.json          # Illustrious 1MP 像素桶、参数影响库与 7 套画风套餐
├── src/
│   ├── core/                          # 纯 TS 领域核心层（零 Vue / DOM 依赖，全量 Vitest 单测）
│   │   ├── types/                     # 统一数据契约与可扩展 PromptProfile 接口
│   │   ├── syntax/                    # ComfyUI 双向语法解析/序列化/转义/扩展语法
│   │   ├── conflict/                  # 选一消一 + mutexGroup & conflicts 冲突计算引擎
│   │   ├── linter/                    # 重复词、正负面冲突、语法闭合、CLIP 75-Token 估算
│   │   ├── params/                    # 1MP 像素桶计算器、风格影响映射与多格式摘要
│   │   ├── diff/                      # 快照 A/B 差异对比引擎
│   │   └── png-parser/                # 纯 TS zlib/PNG 块读取、ComfyUI 节点图解析与 8 分区归类器
│   ├── stores/                        # Pinia 状态仓（app / catalog / editor / params / workspace）
│   ├── components/                    # 模块化前端工作台（编辑器 / 参数向导 / 调试与快照 / PNG 导入）
│   ├── utils/                         # IndexedDB 持久化、JSON 备份、离线模糊搜索、焦点陷阱与剪贴板
│   ├── App.vue
│   ├── main.ts
│   └── style.css                      # Dark Mode OLED + Daylight Light 主题 Token
├── tests/                             # 18 组 Vitest 单元测试与集成回归测试（85 用例）
├── electron/                          # Electron 桌面外壳（app:// 协议 + 原生暗/亮标题栏）
├── scripts/                           # 快速预览、词库编译、图标生成与 Release 打包脚本
├── dev_tool/                          # （本地开发期辅助）UI/UX 设计规范库，构建与 Git 严格隔离
├── start.bat                          # Windows 一键热更新快速预览入口
├── electron-builder.yml               # Windows NSIS 自选目录安装包 + 绿色 ZIP 发布配置
├── README.md
└── package.json
```

---

## 技术栈

| 维度 | 选型 |
| :--- | :--- |
| 前端框架 | Vue 3 (`<script setup lang="ts">`) + TypeScript (`strict` + `noUncheckedIndexedAccess`) |
| 构建与打包 | Vite 6 + `vue-tsc` |
| 样式与图标 | TailwindCSS v4 + `lucide-vue-next`（全量矢量图标，零 Emoji 按钮） |
| 状态管理 | Pinia |
| 本地持久化 | IndexedDB + localStorage + JSON 导入导出 |
| 单元测试 | Vitest |

---

## 分阶段路线图完成情况

详细设计与每阶段记录见 [docs/devlog.md](./docs/devlog.md)。

| 阶段 | 名称 | 状态 | 核心交付 |
| :--- | :--- | :--- | :--- |
| **Phase 0** | 需求定稿与工程规划 | ✅ Done | 明确产品定位、反向约束、数据契约与 `PromptProfile` 架构 |
| **Phase 1** | 工程初始化与核心引擎层 | ✅ Done | Vue 3 + TS + Vite + Tailwind + Pinia + Vitest 骨架与 `types` / `syntax` / `conflict` / `linter` 核心引擎 |
| **Phase 2** | 结构化分区编辑与智能备选词库 | ✅ Done | 274 精选词库 + 475 中英索引、选一消一、冲突置灰、拖拽轨道、Mute 与 ComfyUI 双模式输出 |
| **Phase 3** | ComfyUI 生图参数视觉向导面板 | ✅ Done | `comfy-params.json` + `core/params`、1MP 像素桶计算器、7 张参数影响卡与 7 套画风套餐 |
| **Phase 4** | 调试工具集、预设库与本地持久化 | ✅ Done | 实时 Linter 与 75-Token 条、IndexedDB 自动保存、JSON 备份、预设配方库、快照 A/B Diff 回滚 |
| **Phase 5** | ComfyUI PNG 反解析导入与体验打磨 | ✅ Done | 纯 TS PNG `tEXt`/`iTXt` 解析器、多节点选择、8 分区智能归类、外部文本拆块、暗/亮双主题与快捷键体系 |

---

## 本地运行与构建指南

> 环境要求：Node.js 18+（建议 Node.js 20+）

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发工作台 / 快速独立窗口预览（Vite HMR 热更新，免打包）
npm start
# 或直接双击根目录下的 `start.bat`；也可使用 `npm run dev` 在浏览器打开

# 3. 运行全量核心引擎与状态集成测试（18 suites / 85 tests）
npm run test

# 4. 运行严格 TypeScript 类型检查
npm run typecheck

# 5. 构建纯静态生产产物（输出至 dist/，可任意本地静态托管）
npm run build

# 6. 构建 Windows GitHub Release 双分发包（NSIS 自选目录安装包 + 绿色 ZIP + SHA256SUMS.txt）
npm run release:win
# 产物输出至 release/v1.0.1/：
# - PromptCraft-Studio-v1.0.1-win-x64-setup.exe     （Windows 安装包，支持自选安装目录）
# - PromptCraft-Studio-v1.0.1-win-x64-portable.zip  （Windows 绿色免安装压缩包）
# - SHA256SUMS.txt                                  （SHA-256 完整性校验哈希表）
# - RELEASE_NOTES_v1.0.1.md                         （GitHub Release 发布说明）
```

---

## 协作与架构文档

- 架构决策与全阶段开发日志：[docs/devlog.md](./docs/devlog.md)
