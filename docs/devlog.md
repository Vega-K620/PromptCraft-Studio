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
| **Phase 2** | 结构化分区编辑与智能备选词库 | ⏳ Next | 调用 `dev_tool/` 确立视觉设计系统与配色 token；构建高质量 `curated-zones.json`（覆盖 8 大分区、高频细分子组与精准互斥/冲突表）与 `danbooru-index.json`（高频离线中英词典）；实现智能备选词库（按区分组、选一消一、冲突置灰 hover 说明、全局中英模糊补全）、8 大分区已选轨道（拖拽分区/词块、±0.05 权重、单 Tag/整组 Mute、动态 `{a\|b}`/`BREAK`/`<lora>` 胶囊）、右侧实时 ComfyUI 输出区（整体复制 + 单分区复制 + 空格/下划线切换）。 |
| **Phase 3** | ComfyUI 生图参数视觉向导面板 | ⏳ Planned | 构建 `comfy-params.json` 与 `core/params`；实现生图参数面板（Illustrious 1MP 像素桶/画幅比例计算器 64px 对齐、Steps/CFG/Sampler/Scheduler/Noisy(`denoise` & `s_noise`) 交互控件 + 实时风格影响展示卡 + 画风推荐套餐一键套用 + 参数配置文本一键复制）。严禁加入主观对错说教诊断。 |
| **Phase 4** | 调试工具集、预设库与本地持久化 | ⏳ Planned | 接入 Linter 实时提示条（重复词一键去重、正负面冲突定位、CLIP 75-Token 分块可视化条）；实现 IndexedDB 自动持久化与 JSON 全量导入导出；实现预设配方库（提示词片段预设 + 绑定参数的完整方案预设）；实现 `core/diff` 与历史快照管理 / A-B Diff 高亮对比及一键回滚。 |
| **Phase 5** | ComfyUI PNG 反解析导入与体验打磨 | ⏳ Planned | 实现 `core/png-parser` 与拖拽导入弹窗（解析 ComfyUI PNG 的 `prompt`/`workflow` 元数据、支持多文本节点选择、按词库自动归类至 8 大分区、同步还原采样参数）；支持外部纯文本整段粘贴智能拆块；借助 `dev_tool/` 完成暗/亮主题、键盘可达性与响应式精修；补全端到端回归测试与终版 `README.md`。 |

---

## 5. 每阶段收尾强制规范（End-of-Phase Checklist）

每一阶段实施完毕后，执行模型的最后回复**必须**包含以下全部 4 项交付：
1. **验证通过证明**：核心单测（`npm run test`）与类型/构建检查（`npm run build` / `vue-tsc`）全部通过。
2. **更新 `docs/devlog.md`**：在下方「迭代开发日志」追加本阶段完成记录（新增/修改文件清单、关键设计决策与遗留注意点），并更新第 4 节路线图状态。
3. **输出本阶段 GitHub Pushlog**：提供清晰的 commit title、分点变更摘要与推荐 tag/branch 提示（**不要执行任何 git 命令**）。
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
