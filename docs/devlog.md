# PromptCraft Studio — Development Log & Architecture Spec

> **重要提示（致每一阶段开工的 AI 助手）**：  
> 本文档是 **PromptCraft Studio** 的唯一事实来源（Single Source of Truth）。每次开启新阶段对话时，必须先完整阅读本文档，严格对齐项目架构、数据契约、UI 风格工具规范与当前阶段边界，**不得随意推翻已确认决策或越界提前实现后续阶段功能**。

---

## 1. 项目基础信息与硬性约束

- **项目名称**：`PromptCraft Studio`（工作区目录名：`lllustrious_helper`）
- **实现形态**：**方案一 — 纯独立本地 Web 工作台**（与 ComfyUI 进程和 Python 环境零耦合，通过剪贴板复制、JSON 导入导出及 PNG 拖拽反解析与 ComfyUI 协作）。
- **核心技术栈**：
  - `Vue 3`（`<script setup lang="ts">`）+ `TypeScript`（strict mode）+ `Vite`
  - `TailwindCSS` + `lucide-vue-next`（图标库，严禁在专业 UI 按钮中用 Emoji 替代图标）
  - `Pinia`（状态管理）
  - `IndexedDB`（本地词库/快照/预设自动持久化）+ `localStorage`（轻量 UI 偏好）+ JSON 全量/单项备份
  - `Vitest`（核心领域逻辑单元测试）
- **首版深度适配与长期可扩展目标**：
  - 首版（Phase 1–5）深度打磨 **`illustrious-comfyui`** 配置包（Illustrious SDXL / Danbooru 词库与 ComfyUI 原生/扩展语法）。
  - 底层抽象 **`PromptProfile`（分区定义 + 语法方言 + 参数配置包）**，为未来升级支持 Pony、Flux、SD3.5、自然语言混合等其他提示词逻辑保留清晰扩展点，避免硬编码耦合。
- **明确的反向约束（Non-Goals / 严禁项）**：
  1. **禁止做主观的「参数 × 提示词对错诊断/说教」**：用户明确指出“参数与提示词搭得对不对只有跑图才知道”。参数面板只负责**客观呈现各项设置对画面风格的影响、提供推荐套餐、支持随预设/快照保存**。
  2. **Linter 仅限纯提示词客观静态检查**：只检查重复 Tag、正负面同词冲突、手写语法括号未闭合、以及 CLIP 75-Token 分块边界估算，不干涉用户艺术风格选择。
  3. **Git 写操作边界**：AI 助手**禁止执行 `git init`、`git add`、`git commit`、`git push`** 等写操作（Git 仓库管理由用户自行操作）。每阶段完成时，只需在回复中提供规范的 **GitHub Pushlog**。

---

## 2. 本地前端 UI/UX 风格优化技能库规范（`dev_tool/`）

工作区已内置 **UI/UX Pro Max** 技能仓库：`dev_tool/ui-ux-pro-max-skill-main/`。

- **何时必须调用**：
  - 凡涉及前端视觉设计、配色系统、排版层级、工作台布局、组件样式优化的阶段（**重点：Phase 2、Phase 3、Phase 4、Phase 5**），在动笔写界面样式前应先查阅并调用该工具获取设计系统与 Vue / Tailwind 最佳实践。
- **关键文件与调用方式**：
  - 中文说明：`dev_tool/ui-ux-pro-max-skill-main/README.zh.md`
  - Agent 指南：`dev_tool/ui-ux-pro-max-skill-main/AGENTS.md`
  - 专项技能文档：`dev_tool/ui-ux-pro-max-skill-main/cli/assets/skills/`（包含 `design-system/SKILL.md`、`ui-styling/SKILL.md`、`brand/SKILL.md` 等）
  - 设计系统与规范检索脚本（CLI）：
    ```bash
    # 生成针对 PromptCraft Studio 的设计系统建议
    python dev_tool/ui-ux-pro-max-skill-main/src/ui-ux-pro-max/scripts/search.py "developer tool dark workbench prompt editor dashboard" --design-system -p "PromptCraft Studio"

    # 查询 Vue 3 与 Tailwind 技术栈专属 UX/样式规范
    python dev_tool/ui-ux-pro-max-skill-main/src/ui-ux-pro-max/scripts/search.py "editor panel drag drop badge slider" --stack vue
    python dev_tool/ui-ux-pro-max-skill-main/src/ui-ux-pro-max/scripts/search.py "dark workbench high density controls" --stack html-tailwind
    ```
- **打包隔离要求**：
  - `dev_tool/` 属于开发期辅助工具，**严禁在 `src/` 中 import 该目录任何文件**；Phase 1 初始化工程时需在 `.gitignore` 与 `tsconfig.json` / `vite.config.ts` 中确保不扫描/不编译 `dev_tool/`。

---

## 3. 核心架构与数据契约（Phase 1 起严格遵循）

为确保跨对话多阶段开发无缝衔接，各核心模块遵循如下目录与契约设计：

### 3.1 领域分层
- `src/core/` 为纯 TypeScript 领域层，**零 Vue / DOM 依赖**，所有核心模块必须具备独立 Vitest 单元测试：
  - `src/core/types/`：统一数据模型与 `PromptProfile` 接口
  - `src/core/syntax/`：ComfyUI 双向语法解析器与序列化器
  - `src/core/conflict/`：备选词库显隐与互斥/冲突状态计算引擎
  - `src/core/linter/`：纯提示词静态检查器与 CLIP 75-Token 估算器
  - `src/core/params/`：Illustrious 1MP 像素桶计算器、参数影响映射与套餐逻辑
  - `src/core/diff/`：快照 A/B 差异对比引擎
  - `src/core/png-parser/`：纯前端 PNG `tEXt`/`iTXt` 块读取与 ComfyUI `prompt`/`workflow` 解析器

### 3.2 核心数据契约概要

#### A. 八大标准分区（`illustrious-comfyui` 默认 Profile）
固定稳定 `ZoneId`（顺序可在运行期通过用户拖拽重排，默认按 Illustrious 推荐语序排列）：
1. `quality` — 质量与年代美学（`positive`）
2. `subject` — 人数与镜头景别（`positive`）
3. `artist_style` — 画师与画风（`positive`）
4. `character` — 角色与作品（`positive`）
5. `appearance` — 外貌与服饰（`positive`）
6. `action_expression` — 动作、表情与视线（`positive`）
7. `scene_lighting` — 场景、光影与氛围（`positive`）
8. `negative` — 负面提示词（`negative`）

#### B. 提示词节点类型（`PromptTokenItem`）
每个分区轨道内有序存放 `PromptTokenItem[]`，支持 4 种节点类型：
- `kind: 'tag'`：标准词条 `{ id, kind: 'tag', raw: string, zh?: string, weight: number, muted: boolean, catalogId?: string }`
  - `raw` 存储规范化的基础词条（不含外层权重括号，也不含人工转义反斜杠，例如 `rem_(re:zero)` 或 `long_hair`），由序列化器按当前 `SyntaxOptions` 统一格式化与转义。
- `kind: 'dynamic'`：ComfyUI 原生动态抽卡 `{ id, kind: 'dynamic', options: Array<{ id, raw, zh?, muted }>, weight: number, muted: boolean }` → 输出 `{a|b|c}`（自动跳过被静音的分支；若仅剩 1 项可按配置保留或简化）。
- `kind: 'break'`：扩展分段标记 `{ id, kind: 'break', muted: boolean }` → 输出 `BREAK`（开启扩展语法时生效）。
- `kind: 'lora'`：扩展 LoRA 文本块 `{ id, kind: 'lora', name: string, weight: number, muted: boolean }` → 输出 `<lora:name:0.8>`（开启扩展语法时生效）。

#### C. ComfyUI 语法规则（`SyntaxOptions` & 行为约定）
- **空格/下划线切换**：`formatMode: 'space' | 'underscore'`（默认 `'space'` 贴合 Illustrious 习惯，可一键切换）；**颜文字与特殊符号白名单**（如 `>_<`, `^_^`, `o_o`, `@_@`, `:d`, `;d`, `x_x`, `=_=`, `t_t`, `u_u`, `v_v`, `+_+'`, `0_0`, `>_>`, `<_<` 等）永不替换下划线。
- **智能括号转义**：序列化时将词条内部 `(` / `)` 转义为 `\(` / `\)`；外层仅在 `weight !== 1.0` 时包裹 `(formattedTag:weight)`（保留至多 2 位小数并去掉末尾多余 0，如 `1.15`、`1.2`）。
- **反解析规则**：解析外部粘贴的 ComfyUI 文本时，正确识别已转义括号 `\(...\)`、标准权重 `(tag:1.2)`、简写加权 `(tag)`（1.1 倍）及多层嵌套 `((tag))`（`1.1^n`）、动态语法 `{a|b}`、`BREAK`、`<lora:name:weight>`。
- **双模式输出**：支持输出完整 Positive / Negative 字符串，以及按单个 `ZoneId` 独立输出字符串（用于多 CLIP 节点分段工作流）。

#### D. 分区备选词库与「选一消一 + 冲突置灰」契约（`core/conflict`）
- **精选词库条目 `CuratedTagEntry`**：
  ```ts
  interface CuratedTagEntry {
    id: string;
    tag: string;             // 规范化原始 Danbooru tag，如 "long_hair"
    zh: string;              // 中文释义，如 "长发"
    zoneId: ZoneId;          // 所属标准分区
    subGroupId: string;      // 区内同类型子组 ID，如 "hair_length"
    subGroupLabel: string;   // 子组显示名，如 "发长"
    mutexGroup?: string;     // 互斥单选组 ID（同组内只能激活一个，其余置灰）
    conflicts?: string[];    // 跨组显式冲突的规范化 tag 列表（双向对称计算）
    aliases?: string[];      // 检索别名（中文俗称/英文缩写）
    frequency?: number;      // Danbooru 词频热度参考
    desc?: string;           // 可选简短说明
  }
  ```
- **状态计算规则（核心 UX 保障）**：
  1. 规范化比对键统一为 `normalizeTagKey(raw)`（小写 + 下划线/空格归一化，保护颜文字）。
  2. **已选消失（Hidden）**：只要该词条已在对应极性（positive/negative）的已选轨道中存在（无论当前是否 muted），它在备选池中标记为 `state: 'selected_hidden'` 并从备选区隐藏；从已选区删除后自动恢复显示。
  3. **冲突置灰（Disabled）**：仅由当前**已选且未静音（active & !muted）**的词条触发冲突锁（命中相同 `mutexGroup` 或命中双向 `conflicts`）。被锁定的备选词标记为 `state: 'conflicted_disabled'`，附带 `conflictReasons: Array<{ tag, zh?, reasonType: 'mutex' | 'explicit' }>`，UI 呈现灰显禁用并 hover 提示冲突来源。
  4. **静音释放锁**：用户将某个已选词点击 **Mute（静音）** 时，该词条仍保留在已选轨道内，但它占用的冲突锁立即释放，备选池中原本灰显的替代词自动恢复可选，支持原地无损切换测试。

#### E. ComfyUI 生图参数模型（`ComfyGenParams`）
- `width: number`, `height: number`（64px 对齐；内置 Illustrious `~1MP` 即 `1,048,576 px` 基准及可选高分参考）
- `steps: number`
- `cfg: number`
- `sampler: ComfySamplerName`（对齐 ComfyUI 原生值：`euler_ancestral`, `euler`, `dpmpp_2m`, `dpmpp_2m_sde`, `dpmpp_sde`, `dpmpp_3m_sde`, `uni_pc`, `ddim` 等）
- `scheduler: ComfySchedulerName`（对齐 ComfyUI 原生值：`normal`, `simple`, `karras`, `sgm_uniform`, `beta`, `exponential`, `ddim_uniform`）
- `denoise: number`（`0.0 ~ 1.0`，文生图 `1.0`，二阶段高清/重绘按档位展示影响）
- `sNoise: number`（采样噪声特性参考系数，默认 `1.0`，展示偏低平滑 vs 偏高颗粒/细节倾向）
- `stylePresetId?: string`, `notes?: string`

---

## 4. 分阶段总览与验收颗粒度

| 阶段 | 名称 | 状态 | 严格范围边界与验收标准 |
| :--- | :--- | :--- | :--- |
| **Phase 0** | 需求定稿与工程规划 | ✅ Done | 产出 `README.md`、`docs/devlog.md`、Phase 0 Pushlog、Phase 1 开工提示词。不写业务代码。 |
| **Phase 1** | 工程初始化与核心引擎层 | ✅ Done | 初始化 Vue 3 + TS + Vite + Tailwind + Pinia + Vitest；配好 `.gitignore`（排除 `dev_tool/`、产物等）；实现 `core/types`、`core/syntax`、`core/conflict`、`core/linter` 及 `illustrious-comfyui` Profile 定义；所有核心模块 Vitest 单测 100% 通过；提供一个最小可运行的工程占位页。**不提前实现 Phase 2 的完整编辑器 UI 与词库 JSON**。 |
| **Phase 2** | 结构化分区编辑与智能备选词库 | ✅ Done | 调用 `dev_tool/` 确立视觉设计系统与配色 token；构建高质量 `curated-zones.json`（覆盖 8 大分区、高频细分子组与精准互斥/冲突表）与 `danbooru-index.json`（高频离线中英词典）；实现智能备选词库（按区分组、选一消一、冲突置灰 hover 说明、全局中英模糊补全）、8 大分区已选轨道（拖拽分区/词块、±0.05 权重、单 Tag/整组 Mute、动态 `{a\|b}`/`BREAK`/`<lora>` 胶囊）、右侧实时 ComfyUI 输出区（整体复制 + 单分区复制 + 空格/下划线切换）。 |
| **Phase 3** | ComfyUI 生图参数视觉向导面板 | ✅ Done | 构建 `comfy-params.json` 与 `core/params`；实现生图参数面板（Illustrious 1MP 像素桶/画幅比例计算器 64px 对齐、Steps/CFG/Sampler/Scheduler/Noisy(`denoise` & `s_noise`) 交互控件 + 实时风格影响展示卡 + 画风推荐套餐一键套用 + 参数配置文本一键复制）。严禁加入主观对错说教诊断。 |
| **Phase 4** | 调试工具集、预设库与本地持久化 | ✅ Done | 接入 Linter 实时提示条（重复词一键去重、正负面冲突定位、CLIP 75-Token 分块可视化条）；实现 IndexedDB 自动持久化与 JSON 全量导入导出；实现预设配方库（提示词片段预设 + 绑定参数的完整方案预设）；实现 `core/diff` 与历史快照管理 / A-B Diff 高亮对比及一键回滚。 |
| **Phase 5** | ComfyUI PNG 反解析导入与体验打磨 | ✅ Done | 实现 `core/png-parser` 与拖拽导入弹窗（解析 ComfyUI PNG 的 `prompt`/`workflow` 元数据、支持多文本节点选择、按词库自动归类至 8 大分区、同步还原采样参数）；支持外部纯文本整段粘贴智能拆块；借助 `dev_tool/` 完成暗/亮主题、键盘可达性与响应式精修；补全端到端回归测试与终版 `README.md`。 |

---

## 5. 每阶段收尾强制规范（End-of-Phase Checklist）

每一阶段实施完毕后，执行模型的最后回复**必须**包含以下全部 4 项交付：
1. **验证通过证明**：核心单测（`npm run test`）与类型/构建检查（`npm run build` / `vue-tsc`）全部通过。
2. **更新 `docs/devlog.md`**：在下方「迭代开发日志」追加本阶段完成记录（新增/修改文件清单、关键设计决策与遗留注意点），并更新第 4 节路线图状态。
3. **输出本阶段 GitHub Pushlog**：按「首行写**英文**提交标题（Conventional Commits 格式）+ 空一行 + **中文**分点变更摘要」的顺序，将**全部内容一次性放在单个 `text` 代码块内**，方便用户直接一键复制提交（**不要执行任何 git 命令**）。
4. **生成下一阶段开工提示词**：使用代码块包裹，方便用户直接复制开启下一轮新对话，且**开头第一句必须要求新对话模型先完整阅读 `docs/devlog.md` 以对齐颗粒度与规范**（涉及前端界面的阶段同时提醒调用 `dev_tool/ui-ux-pro-max-skill-main/`）。

---

## 6. 迭代开发日志

### [Phase 0] 2026-12-28 — 需求对齐、架构定型与工程规划

- **完成内容**：
  - 确定项目正式名称为 **`PromptCraft Studio`**，确立面向未来多模型/多提示词逻辑扩展的 `PromptProfile` 解耦架构，首版深度聚焦 **Illustrious + ComfyUI**。
  - 选定 **方案一（纯独立本地 Web 工作台）**，技术栈定型为 `Vue 3 + TypeScript + Vite + TailwindCSS + Pinia + lucide-vue-next + Vitest` + `IndexedDB` 本地持久化。
  - 明确核心交互与功能边界：
    - 8 大标准分区 + 分区内置同类型细分子组备选词库；
    - 备选词「选中即消失、删除即恢复」与「互斥/冲突词自动置灰禁选、静音/删除自动释放」机制；
    - ComfyUI 完整语法引擎（转义、权重步进、空格/下划线切换与颜文字白名单、`{a|b|c}`、`BREAK`、`<lora:...>`、整体与单分区复制）；
    - ComfyUI 生图参数影响可视化面板（1MP 训练像素桶 64px 对齐、Steps、CFG、Sampler、Scheduler、Noisy/`denoise` & 噪声特性），只呈现风格影响、推荐套餐与绑定保存，不做主观对错诊断；
    - 调试套件（单 Tag/整组 Mute、纯提示词静态 Linter、快照 A/B Diff、ComfyUI PNG 拖拽反解析）。
  - 核查并登记本地前端优化工具 `dev_tool/ui-ux-pro-max-skill-main/` 的调用方式与隔离规范。
  - 落地初始文档：[README.md](../README.md) 与 [docs/devlog.md](./devlog.md)。
- **下一阶段（Phase 1）交接要点**：
  - 脚手架初始化时务必配置 `.gitignore` 与编译配置忽略 `dev_tool/`。
  - 重点把 `src/core/types`、`src/core/syntax`、`src/core/conflict`、`src/core/linter` 的边界场景（嵌套权重、已转义与未转义括号混合、颜文字下划线保护、静音释放冲突锁、双向对称冲突、动态语法内分支静音、Token 估算）用 Vitest 单测打牢，为 Phase 2 铺平道路。

### [Phase 1] 2026-12-28 — 工程初始化与核心领域引擎落地

- **完成内容**：
  1. **工程脚手架初始化与隔离配置**：
     - 初始化 `Vue 3 (<script setup lang="ts">) + TypeScript (strict + noUncheckedIndexedAccess) + Vite 6 + TailwindCSS v4 (@tailwindcss/vite) + Pinia + lucide-vue-next + Vitest` 工程：`package.json`、`tsconfig.json`、`tsconfig.app.json`、`tsconfig.node.json`、`vite.config.ts`、`index.html`、`src/main.ts`、`src/style.css`、`src/vite-env.d.ts`。
     - 完善 `.gitignore`，并在 `tsconfig.app.json`、`tsconfig.node.json`、`vite.config.ts`（`optimizeDeps.entries`、`server.watch.ignored`、`server.fs.deny`、`test.exclude`）多处确保 `dev_tool/` 彻底排除在版本控制、监听、类型检查、测试与生产构建之外。
     - 建立标准分层目录并落地最小占位验证页：`src/stores/app.ts`、`src/components/EngineHealthCard.vue`、`src/utils/id.ts`、`src/App.vue`。
  2. **纯 TypeScript 核心领域层（`src/core/`，零 Vue/DOM 耦合）**：
     - **`src/core/types/`**（`models.ts`、`profile.ts`、`profiles.ts`、`index.ts`）：完整落地 `ZoneId`、`PromptTokenItem`（`tag`/`dynamic`/`break`/`lora`）、`ZoneTrack`、`PromptDocument`、`SyntaxOptions`、`CuratedTagEntry`、`CatalogTagState`、`ComfyGenParams`、`LintReport`、`ClipTokenEstimate` 及泛型可扩展接口 `PromptProfile<TZoneId>`；内置 `ILLUSTRIOUS_COMFYUI_PROFILE`（8 大标准分区、~1MP 像素预算、64px 步进、75-Token 分块及默认采样参数）与 `createEmptyPromptDocument` / `getBuiltinPromptProfile` / `listBuiltinPromptProfiles` / `getZonePolarity`。
     - **`src/core/syntax/`**（`normalize.ts`、`serializer.ts`、`parser.ts`、`index.ts`）：
       - 实现 `normalizeTagKey`、`isUnderscoreProtectedTag`、`formatTagText`、`formatWeight`、`isDefaultWeight`，内置颜文字与特殊符号白名单及正则保护，支持用户扩展 `preserveUnderscoreWhitelist`。
       - 实现 `serializeToken`、`serializeTokens`、`serializeZone`、`serializeDocument`：支持内部括号自动转义 `\(...\)` 且防重复转义、权重格式化与中性权重 `1.0` 省略、空格/下划线切换、`{a|b|c}` 单分支静音及单活跃项简化开关、`BREAK` / `<lora:name:weight>` 开关控制、完整正/负面输出与按 `ZoneId` 独立输出（遵循自定义 `zoneOrder` 与整组 Mute）。
       - 实现 `parseComfyPrompt` 双向解析器：准确区分已转义/未转义词条括号（含 `rem_(re:zero)` 内置冒号防误切）与权重括号；支持 `(tag:1.15)`、简写 `(tag)`（1.1x）、多层嵌套 `((tag))`（`1.1^n`）、多词加权组 `(a, b:1.2)`、动态 `{a|b}`（含外层权重）、逗号或空白/换行分隔的 `BREAK` 以及行内/双权重 `<lora:name:weight[:clip]>`。
     - **`src/core/conflict/`**（`engine.ts`、`index.ts`）：实现 `evaluateCatalogConflicts` 与 `evaluateZoneCatalogConflicts`，基于 `normalizeTagKey` 且按正/负向极性严格隔离；已选词（无论是否静音）标为 `selected_hidden`；仅激活态（`!token.muted && !track.muted`）触发 `mutexGroup` 与双向对称显式 `conflicts` 锁（含手写词触发对称冲突），标为 `conflicted_disabled` 并附完整 `conflictReasons` 来源；单条静音或整组静音立即释放冲突锁。
     - **`src/core/linter/`**（`tokenEstimator.ts`、`linter.ts`、`index.ts`）：严格限定纯提示词客观静态检查，实现 `lintRawComfySyntax`、`lintPromptDocument`、`estimateClipTokens`；覆盖同极性跨分区/区内重复词、正负面同词冲突、未闭合/多余括号与花括号（跳过白名单颜文字如 `:)` 防误报）、非法权重、空动态块、异常 LoRA 语法以及剥离权重/LoRA 语法、按动态最坏分支估算并支持 `BREAK` 分块补齐的 CLIP 75-Token 估算器。
  3. **单元测试与构建验证**：
     - 编写 `tests/profile.test.ts`、`tests/syntax.test.ts`、`tests/conflict.test.ts`、`tests/linter.test.ts` 共 4 组 28 个测试用例。
     - `npm run test`（Vitest）：**4/4 文件、28/28 用例全部通过**。
     - `npm run build`（`vue-tsc --noEmit -p tsconfig.app.json && tsc --noEmit -p tsconfig.node.json && vite build`）：**严格类型检查与生产构建全部通过**（Tailwind v4 CSS 正常产出）。
- **下一阶段（Phase 2）交接要点**：
  - 动手编写任何 Phase 2 前端组件与样式前，**必须先调用 `dev_tool/ui-ux-pro-max-skill-main/`** 生成 PromptCraft Studio 设计系统与 Vue/Tailwind 规范（参考本文档第 2 节 CLI 命令）。
  - Phase 2 直接复用 `src/core/` 全部导出（`src/core/index.ts`），重点建设 `public/data/curated-zones.json`、`public/data/danbooru-index.json`、Pinia 编辑器状态仓（`src/stores/`）以及三栏结构化编辑工作台 UI（左侧智能备选词库 + 中央 8 大分区可拖拽轨道 + 右侧实时 ComfyUI 输出区）。
  - 注：`npm install` 时 npm 11 提示 `lucide-vue-next@0.487.0` 已标记 deprecated 并建议 `@lucide/vue`，当前运行与打包完全正常，后续如需升级图标包可在合适阶段平滑替换。

### [Phase 2] 2026-12-28 — 结构化分区编辑与智能备选词库落地

- **前端设计系统基准（源自 `dev_tool/ui-ux-pro-max-skill-main/`）**：
  - **模式与风格**：App Shell 高密度暗色工作台（Dark Mode OLED），面向键盘操作、快速扫读与低视觉疲劳优化。
  - **色彩 Token**：主画布 `#0F172A`、卡片层 `#1B2336`、控件底色 `#1E293B`、静音/弱强调 `#272F42`、边框 `#475569`、主前景色 `#F8FAFC`、次要文本 `#94A3B8`、动作强调绿（Run Green）`#22C55E`（前景色 `#0F172A`）、警示/负面红 `#EF4444`。
  - **字体与无障碍规范**：UI 正文采用 `IBM Plex Sans` + 中文无衬线回退，Tag/权重/ComfyUI 输出采用 `JetBrains Mono` 等宽字体；按钮全部使用 `lucide-vue-next` SVG 图标（零 Emoji）；标签集合采用 `flex-wrap gap-1.5` 与 `min-w-0 whitespace-nowrap truncate` + `shrink-0` 控件布局；保留可见 `:focus-visible` 轮廓与 `prefers-reduced-motion` 适配。
- **完成内容**：
  1. **静态词库数据集（`public/data/`）**：
     - **`public/data/curated-zones.json`**：严格遵循 `CuratedTagEntry` 契约，内置 **274 条** `illustrious-comfyui` 精选词条，完整覆盖 8 大标准分区与高频同类型细分子组（`subGroupId` / `subGroupLabel`），配置精准的 `mutexGroup`（如 `era_tag`、`girl_count`、`shot_framing`、`camera_angle`、`coloring_style`、`hair_length`、`hair_color`、`eye_color`、`outfit_main`、`gaze_direction`、`expression_mood`、`body_pose`、`scene_setting`、`location`、`time_of_day`）与跨组双向 `conflicts` 规则，并包含括号转义用例（`rem_(re:zero)`、`ask_(askzy)`、`furina_(genshin_impact)`）与颜文字白名单用例（`>_<`、`^_^`、`:d`）。
     - **`public/data/danbooru-index.json`**：内置 **475 条**高频离线 Danbooru 中英词典索引（含英文 tag、中文释义、中文俗称/缩写别名、分类、目标分区提示 `zoneHint` 与词频热度），支撑毫秒级离线中英文模糊检索补全。
  2. **领域类型补充、检索工具与 Pinia 状态层**：
     - 扩展 `src/core/types/models.ts`，补充 `DanbooruTagCategory` 与 `DanbooruIndexEntry` 契约。
     - 新增 `src/utils/catalogSearch.ts`（纯 TS 离线中英模糊评分检索 + `selected_hidden` 与 `conflicted_disabled` 冲突状态继承）、`src/utils/clipboard.ts`（剪贴板写入与非 HTTPS 回退）与 `src/utils/zoneTheme.ts`（8 大分区色标映射与词频热度格式化）。
     - 新增 `src/stores/catalog.ts`（词库异步并行加载、测试直注与中英映射查询）与 `src/stores/editor.ts`（管理 `PromptDocument`、分区排序重排、单条/整组 Mute、±0.05 权重步进与边界钳制、动态 `{a|b|c}` 分支增删改与单分支静音、`BREAK` / `<lora:name:weight>` 扩展语法、同极性区内/跨正面分区拖拽移动、`SyntaxOptions` 实时切换及一键起手模板）。
  3. **三栏结构化工作台 UI（`src/components/` & `src/App.vue`）**：
     - **`src/components/WorkbenchHeader.vue`**：顶部高密度工具栏，含 `illustrious-comfyui` 标识、Phase 2 激活与 Phase 3/4 预留导航标签位、实时词库/激活/静音统计、起手模板、一键全折叠/恢复默认语序/二次确认清空。
     - **`src/components/CatalogPanel.vue`**：左侧智能备选词库，支持 8 大分区切换、子组聚类展示、「选一消一（`selected_hidden`）」与「冲突禁选（`conflicted_disabled`）及悬停冲突来源提示」、全局中英模糊检索补全（同样遵循已选隐藏与冲突置灰）以及一键添加自定义 Tag 到指定分区。
     - **`src/components/ZoneBoard.vue`、`ZoneTrackCard.vue`、`TokenChip.vue`、`DynamicTokenEditor.vue`**：中央 8 大标准分区已选轨道，支持正面分区拖拽/上下按钮调整最终输出语序、区内与跨正面分区词块拖拽排序（负面极性严格隔离）、`±0.05` 按钮/滚轮/内联输入权重微调、双击编辑原词、单 Tag Mute 与整组 Mute（实时释放左侧冲突锁）、可视化 `{a|b|c}` 动态抽卡分支编辑器及 `BREAK` / `<lora:...>` 快捷插入。
     - **`src/components/OutputPanel.vue`**：右侧实时 ComfyUI 输出区，支持空格/下划线一键切换、括号转义/`BREAK`/`LoRA`/单分支简写开关、完整 Positive/Negative 一键复制，以及适配多 `CLIP Text Encode` 工作流的「单分区独立预览与逐区复制」视图。
     - **`src/App.vue`、`src/style.css`、`index.html`**：落地完整三栏响应式工作台骨架（桌面三栏并行 + 中小屏三标签切换）。
  4. **单元测试与构建验证**：
     - 新增 `tests/catalog-data.test.ts`（校验双 JSON 文件合法性、去重、8 分区覆盖与真实词库冲突规则）与 `tests/editor-store.test.ts`（覆盖选一消一、冲突禁用、单条/整组 Mute 解锁、±0.05 权重、语法切换、动态抽卡分支编辑、分区与词块拖拽及中英模糊搜索冲突继承）。
     - `npm run test`：**6/6 测试文件、37/37 用例全部通过**。
     - `npm run build`（`vue-tsc --noEmit -p tsconfig.app.json && tsc --noEmit -p tsconfig.node.json && vite build`）：**严格类型检查与生产构建全部通过**，`src/` 零 `dev_tool/` 引入。
- **下一阶段（Phase 3）交接要点**：
  - Phase 3 聚焦 **ComfyUI 生图参数视觉向导面板**：需先复用 `dev_tool/ui-ux-pro-max-skill-main/` 暗色 OLED 设计 Token（`src/style.css` 中 `--pc-*` 变量体系），将 `WorkbenchHeader.vue` 中的「生图参数 (P3)」导航标签激活为真实切换视图（或与提示词编排无损切换）。
  - 构建 `public/data/comfy-params.json` 与纯 TS 领域模块 `src/core/params/`（Illustrious `~1MP` 像素桶计算器 64px 对齐、Steps / CFG / Sampler / Scheduler / Noisy(`denoise` & `s_noise`) 风格影响映射、画风推荐套餐与配置文本输出），并补充对应 Pinia Store、参数面板 UI 与 Vitest 单测。
  - **严格牢记反向约束**：只客观呈现各项参数对画面线条/色彩/构图/细节的影响与推荐套餐，**严禁对参数 × 提示词搭配进行主观对错说教或诊断**。

### [Phase 3] 2026-12-28 — ComfyUI 生图参数视觉向导面板落地

- **设计对齐与反向约束落实**：
  - 复用 `dev_tool/ui-ux-pro-max-skill-main/` 检索结果与 Phase 2 确立的暗色 OLED 工作台 Token（`#0F172A` 画布、`#1B2336` 卡片、`#1E293B` 控件、`#22C55E` 动作绿、`IBM Plex Sans` + `JetBrains Mono`），所有按钮均使用 `lucide-vue-next` 图标并保留可见焦点轮廓、关联 `<label>` 与 `prefers-reduced-motion` 适配；`src/` 零 `dev_tool/` 引入。
  - 严格坚守最高优先级反向约束：全模块仅客观呈现分辨率桶、Steps、CFG、Sampler、Scheduler、`denoise` 与 `s_noise` 对画面线条、色彩、构图、锐度、细节质感与收敛特性的实际影响及 Illustrious 推荐套餐，**零主观对错说教或参数 × 提示词兼容诊断**。
- **完成内容**：
  1. **静态参数知识库（`public/data/comfy-params.json`）**：
     - 锚定 Illustrious `~1MP`（`1,048,576 px`，64px 对齐）基准，收录 9 组常用 `~1MP` 标准画幅比例桶（`1:1`、`2:3`、`3:4`、`4:5`、`9:16`、`3:2`、`4:3`、`16:9`、`21:9`）及 4 组高分/二阶段放大参考档位（`1.25x` / `1.5x`）。
     - 完整覆盖对齐 ComfyUI 原生命名的 **10 种 Sampler**（`euler_ancestral`、`euler`、`dpmpp_2m`、`dpmpp_2m_sde`、`dpmpp_sde`、`dpmpp_3m_sde`、`dpmpp_2s_ancestral`、`uni_pc`、`ddim`、`heun`）、**7 种 Scheduler**（`normal`、`karras`、`sgm_uniform`、`simple`、`beta`、`exponential`、`ddim_uniform`），以及 **分辨率像素桶、Steps、CFG、`denoise`、`s_noise`** 各区间客观风格影响描述。
     - 内置 **7 套 Illustrious 画风参数推荐套餐**（清爽赛璐璐、华丽厚涂光影、锁种严格对比调词、柔光淡彩、高速构图探索、宽屏叙事场景、二阶段高清放大参考），覆盖文生图、调词对比与二阶段精修场景。
  2. **纯 TypeScript 核心参数引擎（`src/core/params/`，零 Vue/DOM 依赖）**：
     - `src/core/params/types.ts`：定义知识库、分辨率指标、影响卡片与摘要格式化数据契约。
     - `src/core/params/resolution.ts`：实现 `alignToStep`、`analyzeResolution`、`calculateBucketForRatio`（任意宽高比换算至最贴合 `~1MP` 的 64px 对齐尺寸）、`swapResolution`、`formatExactRatio`、`formatFriendlyRatio`。
     - `src/core/params/impact.ts`：实现 `findNumericRange`、`normalizeComfyGenParams`、`applyStylePreset`、`detectMatchingStylePreset` 与 `evaluateParamImpacts`（实时汇总 7 项参数的客观风格影响与确定性采样器 `s_noise` 说明）。
     - `src/core/params/formatter.ts`：实现 `formatComfyParamsSummary`，支持 ComfyUI 友好的多行文本摘要（`text`）、节点结构化 `comfy_json` 以及单行速记（`compact`）三种格式，并统一通过 `src/core/index.ts` 导出。
  3. **Pinia 参数状态层与前端视觉向导面板**：
     - 扩展 `src/stores/app.ts`（新增 `WorkspaceView = 'prompt' | 'params'` 与视图切换动作），新增 `src/stores/params.ts`（管理当前 `ComfyGenParams`、异步加载/测试注入知识库、64px 步进、横竖翻转、自定义比例换算、套餐套用与实时摘要）。
     - 在 `src/style.css` 补充 OLED 暗色自定义滑块样式（`.pc-range`）；更新 `src/components/WorkbenchHeader.vue` 激活「生图参数」导航标签并随视图动态呈现顶部 KPI 与快捷重置；更新 `src/App.vue` 通过 `v-show` 实现「提示词编排」与「生图参数」零状态丢失切换。
     - 新增模块化参数工作台组件：`src/components/params/ParamsWorkbench.vue`、`StylePresetsSidebar.vue`（画风推荐套餐筛选与一键套用）、`ResolutionBucketCard.vue`（可视化画幅比例预览框、64px 步进、横竖一键翻转、1MP 像素标尺与任意比例换算器）、`SamplerControlsCard.vue`（Steps / CFG / Sampler / Scheduler / `denoise` / `s_noise` 控件与备注字段）及 `ParamImpactSidebar.vue`（多格式一键复制摘要 + 7 张实时画面风格影响展示卡）。
  4. **单元测试与构建验证**：
     - 新增 `tests/params-core.test.ts` 与 `tests/params-data-and-store.test.ts`。
     - `npm run test`：**8/8 测试文件、48/48 用例全部通过**。
     - `npm run build`（`vue-tsc --noEmit -p tsconfig.app.json && tsc --noEmit -p tsconfig.node.json && vite build`）：**严格类型检查与生产构建全部通过**。
- **下一阶段（Phase 4）交接要点**：
  - Phase 4 聚焦 **调试工具集、预设库与本地持久化**：
    - 复用 `src/core/linter/`（Phase 1 已落地的纯提示词静态检查器与 CLIP 75-Token 估算器），在提示词工作台接入实时 Linter 提示条（跨分区重复词一键去重、正负面同词冲突高亮定位、括号闭合提醒、CLIP 75/150/225 Token 分块可视化条）。
    - 新增纯 TS 领域模块 `src/core/diff/`（快照 A/B 差异对比引擎，覆盖分区词条增删、权重/静音变动及 `ComfyGenParams` 参数差异）。
    - 实现 `IndexedDB` 自动持久化封装与全量/单项 JSON 备份导入导出（同时保存提示词文档、语法选项与当前 `ComfyGenParams`）。
    - 激活顶部 `WorkbenchHeader.vue` 的「调试与快照」导航视图，实现预设配方库（纯提示词片段预设 + 绑定 `ComfyGenParams` 的完整方案预设）及历史快照管理 / A-B Diff 高亮对比与一键回滚。
  - **边界提醒**：不要提前实现 Phase 5 的 PNG `tEXt`/`iTXt` 反解析或外部纯文本整段粘贴智能拆块功能。

### [Phase 4] 2026-12-28 — 调试工具集、预设库、快照 A/B Diff 与本地持久化落地

- **设计对齐与反向约束落实**：
  - 延续 `dev_tool/ui-ux-pro-max-skill-main/` 确立的暗色 OLED 工作台 Token（`#0F172A` / `#1B2336` / `#1E293B` / `#22C55E`、`IBM Plex Sans` + `JetBrains Mono`），所有操作按钮统一使用 `lucide-vue-next` 图标（零 Emoji），保留可见焦点轮廓、关联 `<label>` 与 `prefers-reduced-motion` 适配；`src/` 零 `dev_tool/` 引入。
  - 严格坚守反向约束：实时 Linter 面板仅执行客观静态检查（同极性重复词、正负面同词冲突、手写括号/花括号闭合、非法权重/空动态块/异常 LoRA 及 CLIP `75 / 150 / 225` Token 分块边界估算），零主观风格说教；未提前实现 Phase 5 的 PNG 反解析或外部纯文本整段拆块导入。
- **完成内容**：
  1. **纯 TypeScript 快照 A/B 差异对比引擎（`src/core/diff/`，零 Vue/DOM 依赖）**：
     - `src/core/diff/types.ts`：定义 `WorkspaceDraft`、`WorkspaceSnapshot`、`PromptPreset`（明确区分 `prompt_fragment` 纯提示词片段与 `full_recipe` 绑定 `ComfyGenParams` 的完整方案）、`WorkspaceBackupPayload`（含 `schemaVersion = 1` 契约）以及 `SnapshotDiffReport` 等差异结果契约。
     - `src/core/diff/diffEngine.ts` & `src/core/diff/index.ts`：实现 `diffSnapshots(snapshotA, snapshotB, profile?)`，客观对比两版快照在 8 大分区中的词条增删、权重差值、单条/整组静音变化、区内位次与分区语序变动、动态分支与 LoRA 变动、`SyntaxOptions` 差异、`ComfyGenParams` 逐项差值以及编译后正/负面文本差异；统一由 `src/core/index.ts` 导出。
  2. **本地持久化与 JSON 备份体系（`src/utils/storage/` & Pinia Store）**：
     - `src/utils/storage/indexedDb.ts`：实现纯本地 `IndexedDB`（`PromptCraftStudioDB`：`meta` / `presets` / `snapshots` 三存储区）持久化封装，内置 Vue 响应式对象去代理深拷贝（`clonePlain`）及不可用/受限环境下的 `localStorage` → 内存安全回退策略。
     - `src/utils/storage/backup.ts` & `src/utils/storage/index.ts`：实现全量工作区与单项预设/快照的 JSON 生成、版本与结构严格校验（`parseAndValidateBackupJson`）及文件读写工具。
     - 扩展 `src/stores/app.ts`（`WorkspaceView = 'prompt' | 'params' | 'debug'`）、`src/stores/editor.ts`（实时 `lintReport`、词块定位高亮 `focusTokenLocation`、跨分区/区内一键去重 `deduplicateTag` / `deduplicateAllTags`、文档替换与预设替换/追加套用）并新增 `src/stores/workspace.ts`（启动自动恢复草稿/预设/快照、300ms 防抖自动保存、预设与快照 CRUD、A/B Diff 状态管理、一键回滚与全量/单项 JSON 导入导出）。
  3. **实时静态 Linter 提示条与 CLIP 75-Token 分块可视化（提示词编排视图）**：
     - `src/components/ClipTokenMeter.vue`：实现紧凑型与详细分段型（`75 / 150 / 225` 三段及超界溢出指示）CLIP Token 进度可视化条，同时集成于 Linter 抽屉与 `OutputPanel.vue` 的 Positive / Negative 实时输出卡片中。
     - `src/components/LinterStatusBar.vue`：停靠于 `ZoneBoard.vue` 底部的静态检查状态条与可展开诊断抽屉，支持跨分区/区内重复词一键去重（单条/全部）、正负面同词冲突点击定位跳转并联动 `TokenChip.vue` 高亮滚动，以及行内快捷静音/删除与语法错误提示。
  4. **激活顶部「调试与快照」视图（`WorkbenchHeader.vue`、`App.vue` & `src/components/debug/`）**：
     - 激活 `WorkbenchHeader.vue` 中的「调试与快照」标签并在全视图提供一键「打快照」快捷按钮；`App.vue` 通过 `v-show` 实现三视图无损切换并在挂载时完成 IndexedDB 恢复与自动保存绑定。
     - 新增 `DebugWorkbench.vue`、`SnapshotTimelinePanel.vue`、`SnapshotDiffViewer.vue` 与 `PresetLibraryPanel.vue`：支持本地存储引擎状态展示与全量/单项 JSON 导入导出（支持增量合并/完全覆盖）；支持历史快照捕获、命名备注、任选两版 A/B 高亮对比词条/权重/静音/语序/参数差异与一键回滚；支持预设配方库（按「纯提示词片段勾选分区」或「绑定生图参数的完整方案」保存、搜索筛选、预览、覆盖套用/追加词条与单项导出）。
  5. **单元测试与构建验证**：
     - 新增 `tests/diff-core.test.ts`、`tests/storage-and-backup.test.ts`、`tests/workspace-and-linter-store.test.ts`。
     - `npm run test`：**11/11 测试文件、58/58 用例全部通过**。
     - `npm run build`（`vue-tsc --noEmit -p tsconfig.app.json && tsc --noEmit -p tsconfig.node.json && vite build`）：**严格类型检查与生产构建全部通过**，`src/` 零 `dev_tool/` 引入。
- **下一阶段（Phase 5）交接要点**：
  - Phase 5 为收官阶段，聚焦 **ComfyUI PNG 反解析导入、外部纯文本智能拆块与全局体验打磨**：
    - 新增纯 TS 领域模块 `src/core/png-parser/`（零 Vue/DOM 依赖，解析 PNG 二进制 `tEXt` / `iTXt` 块、提取 ComfyUI `prompt` API JSON 与 `workflow` 节点图、识别多 `CLIPTextEncode` 文本节点供用户选择、提取 `KSampler` / `EmptyLatentImage` 采样与分辨率参数、并结合 `curated-zones.json` / `danbooru-index.json` 自动将正负面词条智能归类至 8 大标准分区）。
    - 实现拖拽 PNG 导入弹窗与外部纯文本整段粘贴智能拆块入口（复用 `src/core/syntax/parser.ts` 与词库分区映射）。
    - 借助 `dev_tool/ui-ux-pro-max-skill-main/` 完成暗/亮主题切换或高对比精修、键盘可达性、响应式细节打磨、全量回归测试与终版 `README.md` 更新。

### [Phase 5] 2026-12-28 — ComfyUI PNG 反解析导入、外部文本智能拆块与 v1.0 收官打磨

- **设计对齐与反向约束落实**：
  - 遵循 `dev_tool/ui-ux-pro-max-skill-main/` 检索规范（Vue 3 `defineAsyncComponent` 弹窗懒加载、WCAG 焦点陷阱 / `Esc` 关闭 / 焦点归还触发元素、可见 `:focus-visible` 轮廓、Dark OLED + Daylight Light 高对比度双主题），延续 `#0F172A` / `#1B2336` / `#1E293B` / `#22C55E` 与 `IBM Plex Sans` + `JetBrains Mono` 体系，全量使用 `lucide-vue-next` 图标（零 Emoji），`src/` 零 `dev_tool/` 引入。
  - 严格坚守客观工具定位与纯前端零耦合约束：PNG 二进制与 zlib 解压完全在纯 TypeScript 内完成，解析与归类过程仅呈现客观节点连线、提取参数与归类置信度，**零主观风格诊断或对错说教**。
- **完成内容**：
  1. **纯 TypeScript ComfyUI PNG 元数据反解析引擎与智能归类器（`src/core/png-parser/`，零 Vue/DOM 依赖）**：
     - `src/core/png-parser/types.ts`：定义 PNG 文本块、多文本节点候选（`ComfyTextNodeCandidate`）、图解析结果（`PngImportParseResult`）与 8 分区归类契约（`ClassifiedTokenItem` / `ClassifiedPromptResult`）。
     - `src/core/png-parser/inflate.ts`：纯 TS 同步 RFC 1950 (zlib) + RFC 1951 (DEFLATE：存储块、固定/动态霍夫曼树与 LZ77 回溯) 解压器，零外部或 DOM 依赖，在浏览器与 Vitest 中行为完全一致。
     - `src/core/png-parser/pngChunks.ts`：校验标准 8 字节 PNG 签名，提取 `IHDR` 尺寸及 `tEXt`（UTF-8 优先 + Latin-1 回退）、`iTXt`（支持未压缩与 zlib 压缩）与 `zTXt` 文本块。
     - `src/core/png-parser/comfyGraph.ts`：实现 `parseComfyPng`，优先解析 ComfyUI `prompt` API JSON 并支持 `workflow` UI JSON 兜底；沿 `KSampler` / `KSamplerAdvanced` / `SamplerCustom` / `SamplerCustomAdvanced` / `CFGGuider` 的 `positive` / `negative` 条件连线向上回溯穿透 `ConditioningCombine` / `StringLiteral` / `StringConcatenate`，列出全部 `CLIPTextEncode` / `CLIPTextEncodeSDXL` (`text_g`/`text_l`) / `StringLiteral` 等文本候选节点供用户自由选择，并同步提取 `EmptyLatentImage` / `EmptySD3LatentImage` 分辨率与采样参数映射为 `ComfyGenParams`（附来源节点与 `checkpoint`/`seed` 元信息）。
     - `src/core/png-parser/zoneClassifier.ts` & `src/core/png-parser/index.ts`：实现 `classifyComfyPrompts` 与 `buildDocumentFromClassifiedItems`，复用 `parseComfyPrompt`、精选词库（`curated-zones.json`）、高频索引（`danbooru-index.json`）及 Danbooru 词法启发式规则，将正负面词条智能映射至 8 大标准分区，标记 `exact` / `heuristic` / `fallback` 置信度；统一导出于 `src/core/index.ts`。
     - **顺带修复核心语法解析器边界缺陷（`src/core/syntax/parser.ts`）**：收窄尖括号深度匹配仅针对 `<lora|lyco|hypernet|embedding:...>` 块，彻底消除颜文字（如 `>_<`、`<3`）末尾 `<` 导致后续逗号被误吞的边界问题。
  2. **拖拽 PNG 导入向导与外部纯文本智能拆块 UI**：
     - 新增 `src/utils/focusTrap.ts`、`src/components/import/ClassifiedPreviewGrid.vue`、`src/components/import/ImportModal.vue`（经 `defineAsyncComponent` 懒加载）。
     - 在 `WorkbenchHeader.vue` 提供全视图可达的「导入 PNG/文本 (`Ctrl+I`)」入口，并在 `App.vue` 落地全窗口 `.png` 拖拽蒙层，松手即唤起反解析向导。
     - **PNG 反解析导入页**：缩略图与 `prompt`/`workflow`/`checkpoint`/`seed` 徽章、多文本节点正/负面自由指定、提取到的 `ComfyGenParams` 预览与「同步覆盖生图参数」选项、8 分区归类预览（支持筛选启发式/回落词、逐词切换目标分区或移除）以及「覆盖导入 / 追加合并（自动去重）」。
     - **外部文本智能拆块页**：双栏 Positive / Negative 等宽输入（含示例填入与清空），实时联动 `ClassifiedPreviewGrid` 逐词调整分区并一键拆块导入。
  3. **全局体验打磨、暗/亮主题与键盘可达性**：
     - 扩展 `src/stores/app.ts`（管理 `dark` / `light` 主题与 `localStorage` 持久化、导入/快捷键弹窗状态与全局 Toast 通知）及 `src/stores/editor.ts`（新增 `importClassifiedItems`，覆盖模式下支持仅覆盖非空极性以保护未导入极性的现有词条）。
     - 新增 `src/components/ShortcutsHelpModal.vue`，并在 `App.vue` 接入全局快捷键（`Ctrl+K` / `/` 聚焦搜索、`Ctrl+I` 打开导入、`Ctrl+Shift+S` 快速打快照、`Alt+1/2/3` 视图切换、`?` 快捷键指南、`Esc` 关弹窗/清搜索）与 `aria-live="polite"` 状态通知栏。
     - 在 `src/style.css` 落地完整 `html[data-theme="light"]` 明亮高对比主题覆盖层（默认保持 OLED 暗色工作台原样不变），并完善 `WorkbenchHeader.vue` 与 `CatalogPanel.vue` 的 `aria-label` 与响应式断点。
  4. **全量回归测试、构建验证与终版文档**：
     - 新增 `tests/png-parser.test.ts`（含真实二进制 PNG 构造器：`IHDR` + `tEXt` + 压缩/非压缩 `iTXt` + `zTXt` + CRC32，验证 zlib 解压、多节点图连线追踪、SDXL `text_g`/`text_l`、`workflow` 回退与真实双词库 8 分区归类）与 `tests/import-and-theme-store.test.ts`。
     - `npm run test`：**13/13 测试文件、68/68 用例全部通过**。
     - `npm run build`（`vue-tsc --noEmit -p tsconfig.app.json && tsc --noEmit -p tsconfig.node.json && vite build`）：**严格类型检查与生产构建全部通过**，`ImportModal` 与 `ShortcutsHelpModal` 自动拆分异步 chunk，`src/` 零 `dev_tool/` 引入。
     - 同步更新终版 [README.md](../README.md) 与 [docs/devlog.md](./devlog.md)，**PromptCraft Studio v1.0 全阶段圆满收官**。

### [v1.0.0 Release Polish] 2026-12-28 — 12.9 万全量离线词库、树状文件标签浏览器、NSFW (18+) 专项卡片与双形态桌面端发布

- **全量离线词库扩容与毫秒级检索引擎**：
  - 编写可复用词库编译器 `scripts/build-danbooru-index.mjs`（`npm run dict:build`），融合开源 `danbooru.csv`（140k）与 `danbooru_zh_dict.csv`（125k 中文名/同义词）及项目精选词库，编译为紧凑 Gzip TSV `public/data/danbooru-full.tsv.gz`（**128,993 条词条**，82,450 中文译名，49,884 画师，37,506 角色，7,336 作品，仅 4.10 MB）。
  - 新增 `src/utils/danbooruTsv.ts`（原生 `DecompressionStream('gzip')` 单遍解码）；升级 `src/stores/catalog.ts` 使用 `shallowRef` 彻底消除深层 Proxy 开销；重构 `src/utils/catalogSearch.ts` 为预编译扁平并行数组单遍扫描 + 频次分层截断，12.9 万词条检索耗时仅 `11–28ms`，并支持搜索类别筛选（`全部/通用/画师/角色/作品/元标签`）。
- **树状文件结构标签系统与 NSFW (18+) 专项卡片**：
  - 新增 `src/utils/catalogTree.ts` 与递归组件 `src/components/CatalogTreeNode.vue`，改造 `CatalogPanel.vue` 为**默认全折叠**的 8 大分区文件树（挂载精选互斥库、语义子目录、热门画师/角色 Top 500 与 A-Z 索引，支持「仅中文」开关、大目录内快速过滤与 +80 渐进分页）。
  - 新增 `src/utils/nsfwCatalog.ts`、`src/components/NsfwAgeGateModal.vue` 及 `src/stores/app.ts` 18+ 状态机：默认隐藏锁定，需显式勾选确认年满 18 周岁后解锁，汇总分级审查、内衣泳装、裸露体态、神态姿势与私密场景 5 大类成人向 Danbooru 词条（内置严格安全排除过滤），并支持一键隐藏或重新上锁。
- **桌面端打包形态重构（面向 GitHub Release `v1.0.0`）**：
  - 清理旧单文件便携 `.exe` 配置与冗余 Edge 启动器（移除 `PromptCraft Studio.vbs`、`start-workbench.bat`、`scripts/launch-app.mjs` 与旧 `dist-electron/` 产物）；保留开发期热更新快速预览入口 `start.bat` + `scripts/dev-preview.mjs`（并将 Chromium 临时配置迁至项目外 `%LOCALAPPDATA%` 避免触发 Vite `EBUSY`）。
  - 重构 `electron-builder.yml` 为 **Windows NSIS 自选目录安装包**（`PromptCraft-Studio-v1.0.0-win-x64-setup.exe`，`oneClick: false` + `allowToChangeInstallationDirectory: true`）与 **Windows 绿色免安装压缩包**（`PromptCraft-Studio-v1.0.0-win-x64-portable.zip`），配套 `scripts/build-release.mjs` 自动输出至 `release/v1.0.0/` 并生成 `SHA256SUMS.txt` 与 `RELEASE_NOTES_v1.0.0.md`。
- **验证结果**：`npm run test`（**15/15 测试文件、71/71 用例**）与 `npm run build`（`vue-tsc` + `vite build`）100% 通过。

### [v1.0.1 Release] 2026-12-28 — 全量词库冲突引擎、精细层级分类树、46 Sampler/9 Scheduler、GPU 动效、飞入收回选词与全量 QA

- **全量 12.9 万词条冲突引擎与精细解剖/场景层级目录树**：
  - 新增 `src/core/conflict/tagRules.ts` 并在 `src/core/conflict/engine.ts` 中扩展 `evaluateTag(normalizedKey, polarity)`，覆盖 32 组互斥域、显式双向冲突与多前缀颜色互斥规则，令 128,993 条全量 Danbooru 词条全部生效 O(1) 冲突判定；新增全量冲突审计回归测试 `tests/full-conflict-audit.test.ts`。
  - 深度细化 `src/utils/catalogTree.ts` 及 `scripts/build-danbooru-index.mjs`（重建 `public/data/danbooru-full.tsv.gz`），将杂项「其他」拆解为人物头部（发长/发色/发型/眼瞳/眉脸嘴鼻耳）、上半身与下装服饰、鞋袜配饰、镜头景别构图、动作神态、场景天气时段等直观嵌套树目录。
- **ComfyUI 生图参数补齐与面板减负**：
  - 扩展 `public/data/comfy-params.json`、`src/core/params/types.ts`、`src/core/params/impact.ts` 与 `src/core/png-parser/comfyGraph.ts`，完整收录 ComfyUI 实测 **46 种原生 Sampler** 与 **9 种原生 Scheduler**；新增客观「拉低风格倾向 vs 拉高风格倾向」对照描述及「高分参考档（1.25×–1.5× / Hires.fix）」说明。
  - 移除冗余的右侧参数摘要栏（删除 `src/components/params/ParamImpactSidebar.vue`），收紧 `ParamsWorkbench.vue`、`ResolutionBucketCard.vue` 与 `SamplerControlsCard.vue` 的信息密度。
- **GPU 合成级视图切换动画、手风琴展开修复与标签选词交互升级**：
  - 在 `src/App.vue`、`src/components/WorkbenchHeader.vue`、`src/components/debug/DebugWorkbench.vue` 与 `src/style.css` 中实现常驻渲染零重排的 GPU 合成级分栏切换（左右侧栏外滑淡隐/反向滑入、中央淡出淡入、顶栏方框平滑平移变形/展开收敛）。
  - 新增 `src/utils/tagFlight.ts` 并改造 `CatalogTreeNode.vue`、`CatalogPanel.vue`、`src/utils/catalogSearch.ts`、`src/stores/editor.ts`：点选标签触发 WAAPI 弧线飞入目标分区，原位置保留灰态支持二次点击反向飞回撤销，冲突词条醒目标红且彻底禁用点击（含 store 层硬拦截）。
  - 新增并深度打磨 `src/components/common/CollapseTransition.vue`，以纯净外层裁剪壳 + `getBoundingClientRect()` 可视高度测量 + `requestAnimationFrame` 起帧 + `WeakMap` 打断接力覆盖全项目 8 处展开/折叠面板，彻底根除 `ZoneTrackCard` 因 `min-h-14`/`py-2.5` 导致的 56px 跳变。
- **全量端到端浏览器 QA 与收尾修复**：
  - 全量验证 `npm run build`（`vue-tsc` + `tsc` + `vite build` 0 错）、`npm run test`（**16/16 测试文件、74/74 用例全绿**）及 5 大模块 70+ 步实机浏览器交互 QA（全程 0 Console/Vue 错误，逐帧确认轨道展开/折叠平滑过 `56px` 线）。
  - 同步修复 QA 发现的 3 处 UI 细节：补齐亮色主题 `ZoneTrackCard` 顶栏与统计胶囊浅色表面覆盖、抬升全局 Toast 避开底部 Linter 状态栏、固定调试栏「导入策略」下拉框单行不折行。
  - 更新版本号至 `1.0.1`，通过 `npm run release:win` 生成 `release/v1.0.1/` 双分发包（NSIS 安装包 + 绿色 ZIP）、`SHA256SUMS.txt` 与 `RELEASE_NOTES_v1.0.1.md`。

### [Multi-Model × Client Architecture] 2026-12-30 — 自选生图模型（9 套）× 自选客户端（6 套）正交解耦体系

- **架构演进与反向约束落实**：
  - 将提示词生成规范正交拆分为**生图模型维度（`PromptProfile`）**与**目标客户端维度（`PromptClientProfile`）**：模型负责语义结构、质量/评分/画师前缀、编码器窗口、是否吃权重及训练像素桶；客户端负责权重括号方言、动态抽卡语法、字面括号转义、`BREAK`/`<lora>` 能力及采样器/调度器字段显示名对照。
  - 严格坚守客观工具定位与零后端耦合原则：模型 × 客户端兼容性提示仅客观陈述事实（原生兼容 / 常规兼容 / 语法预览参考），**零主观风格或参数对错说教**。
- **核心领域引擎扩展（`src/core/`，纯 TS 零 Vue/DOM 依赖）**：
  - **9 套内置模型配置包（`src/core/types/profile.ts`、`profiles.ts`、`migration.ts`）**：覆盖 `Illustrious`、`Anima (Cosmos + Qwen-3)`、`NoobAI-XL / Animagine`、`Pony Diffusion V6`、`NovelAI (v3 / v4)`、`Flux.1 (Dev / Schnell)`、`SD 3.5 / Qwen-Image`、`SDXL 写实` 与 `SD 1.5 (512px)`，含各自专属起手模板、快捷词组、编码器窗口（`CLIP 75` / `NAI 225` / `T5 256` / `Qwen-3 512`）、像素桶步进（`64px` / `32px` / `~0.26MP`）与纯 TS 跨模型词条迁移器 `migratePromptDocument`。
  - **6 套内置客户端配置包与正交组合引擎（`src/core/types/clients.ts`）**：内置 `ComfyUI`、`A1111 / Forge / reForge`、`SwarmUI`、`InvokeAI (Compel)`、`NovelAI Web / API` 与 `纯文本 / 云端 API`；新增 `resolveEffectiveSyntaxOptions(model, client)`、`evaluateModelClientCompatibility(model, client)` 以及 WebUI/Forge 采样器/调度器名称映射（`getClientSamplerDisplayName` / `getClientSchedulerDisplayName`）。
  - **多方言双向语法引擎升级（`src/core/syntax/normalize.ts`、`serializer.ts`、`parser.ts`）**：
    - 支持 5 种权重方言：`comfy` `(tag:1.15)`、`invokeai` `(tag)1.15`、`nai-v4` `1.15::tag::`、`nai-braces` `{tag}/[tag]`、`none` 无权重；
    - 支持 4 种动态抽卡方言：`braces` `{a|b}`、`swarm-random` `<random:a|b>`、`nai-bars` `||a|b||`、`plain-first` 首项直出；
    - 支持画师前缀规范（`@` / `artist:` / 原样）、`score_*`/`source_*`/`rating_*` 下划线保护、自然语言标点智能拼接与反向解析。
- **状态仓与前端工作台升级**：
  - 升级 `src/stores/app.ts`、`editor.ts`、`params.ts`、`workspace.ts` 与 `src/utils/storage/indexedDb.ts`：支持按模型独立持久化草稿与绑定客户端（兼容旧版 `current_draft`）、切换客户端保留全部词条并即时重编语法、切至不兼容模型时自动匹配原生客户端、以及快照保存/回滚还原 `clientId`。
  - 重构 `src/components/ModelProfileSwitcher.vue` 为顶部「自选模型 × 自选客户端」双胶囊切换器（含生效格式预览、兼容徽章、已存草稿标与一键跨模型迁移），并同步适配 `WorkbenchHeader.vue`、`OutputPanel.vue`（权重/抽卡/画师快捷切换、动态 `Undesired Content` 栏名与组合说明）、`ParamsWorkbench.vue`、`ResolutionBucketCard.vue`（动态像素桶/步进）与 `SamplerControlsCard.vue`（WebUI 采样器/调度器下拉名实时标注、NovelAI `Prompt Guidance` 标示）。
- **验证结果**：
  - 新增 `tests/multi-model-profiles.test.ts` 与 `tests/model-client-matrix.test.ts`；在 `vite.config.ts` 调整 `testTimeout: 15000` 消除 18 路并行解压 12.9 万词库时的偶发超时。
  - 全量验证 `npm run test`（**18/18 测试文件、85/85 用例 100% 通过**）、`npm run build`（`vue-tsc` + `tsc` + `vite build` 零报错）及 9 步端到端实机浏览器 QA（覆盖双胶囊布局、InvokeAI/WebUI/NovelAI/Anima 语法切换、WebUI 采样器别名、独立草稿恢复与暗/亮主题对比度，全程 0 Console 错误）。
