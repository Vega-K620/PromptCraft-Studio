# PromptCraft Studio

> 面向 AI 绘画的结构化提示词编排、生图参数视觉参考与无损调试工作台  
> 首版深度适配 **Illustrious（SDXL / Danbooru 体系）** 与 **ComfyUI** 语法工作流，并基于可扩展 `PromptProfile` 架构面向未来多模型与多提示词逻辑演进。

![Status](https://img.shields.io/badge/Phase-Phase%200%20Planning%20Complete-blue)
![Stack](https://img.shields.io/badge/Stack-Vue%203%20%2B%20TypeScript%20%2B%20Vite%20%2B%20TailwindCSS-42b883)
![Target](https://img.shields.io/badge/Workflow-ComfyUI%20%7C%20Illustrious-orange)

---

## 项目愿景

在 ComfyUI 中手写和调试 Illustrious 提示词时，常见痛点集中在四个方面：
1. **词库组织混乱**：纯文本框堆叠几十上百个 Danbooru Tag，难以管理语序、查找同类型词条或避免逻辑互斥词（如同时写了 `short hair` 和 `long hair`）。
2. **ComfyUI 语法易错**：角色/作品 Tag 自带括号（如 `rem_(re:zero)`）漏转义会导致权重误解析；下划线与空格格式混杂；多节点分段工作流复制繁琐。
3. **调词试错成本高**：想排查某组画师词或光影词的影响，只能反复删除粘贴，缺少静音屏蔽、版本快照与差异对比手段。
4. **参数与风格关系不直观**：分辨率（像素总量对齐 Illustrious 训练桶）、Steps、CFG、Sampler、Scheduler、Noisy（Denoise / 采样噪声）共同决定画面质感，但缺少直观的效果影响参考与绑定存档方式。

**PromptCraft Studio** 采用 **纯独立本地 Web 工作台（零耦合 ComfyUI 环境）** 方案，将结构化选词、ComfyUI 语法编译、生图参数风格说明、调试快照与 PNG 元数据反解析整合于一体。

---

## 核心特性规划

### 1. 八大标准分区 + 智能备选词库
- **标准分区轨道**：正面划分 7 大结构化分区（`质量与年代美学`、`人数与镜头景别`、`画师与画风`、`角色与作品`、`外貌与服饰`、`动作/表情/视线`、`场景/光影/氛围`）+ 独立 `负面提示词` 分区；支持折叠与拖拽调整分区最终输出语序。
- **分区+子组聚类备选池**：备选 Danbooru 词条严格按标准分区归类，并在分区内部按同类型语义细分子组（如发色、发长、发型、瞳色、服饰、景别、时段等）排布。
- **选一个消失一个**：点选词条进入已选轨道后自动从备选池隐藏；删除后自动还原。
- **冲突/互斥词自动置灰**：支持互斥单选组（`mutexGroup`）与跨组显式冲突（`conflicts`），选中某词后与其冲突的备选词立即变灰禁止选择并悬停提示原因；将已选词**静音（Mute）或删除**后冲突锁自动释放。
- **离线 Danbooru 中英检索补全**：全局支持中英文模糊搜索高频词库（含词频热度与分类色标），搜索结果同样遵守隐藏与冲突置灰规则。

### 2. 严格遵循 ComfyUI 的提示词语法引擎
- **智能括号转义**：自动将词条内置括号转义为 `\(...\)`（如 `fate_\(series\)`），反解析粘贴文本时准确区分权重括号 `(tag:1.15)` 与词条括号。
- **权重精细步进**：支持 `±0.05` 步进、滚轮或直接编辑，权重为 `1.0` 输出裸词，非 `1.0` 输出标准 `(tag:1.15)`。
- **空格 / 下划线规范切换**：一键切换输出格式，内置颜文字白名单（`>_<`、`^_^`、`:d` 等防误替换）。
- **动态与扩展语法支持**：支持 ComfyUI 原生动态抽卡 `{a|b|c}`（可视化编辑与单分支静音）、`BREAK` 分段符以及 `<lora:name:weight>` 块。
- **双模式一键复制**：支持复制完整正/负面文本，也支持**按单个分区单独复制**（完美适配多 `CLIP Text Encode` 分段拼接工作流）。

### 3. ComfyUI 生图参数影响可视化与推荐套餐
- **全参数风格影响直出呈现**：对齐 ComfyUI 原生命名，覆盖 **分辨率与画幅比例**（锚定 Illustrious `~1MP` 训练像素范围与 `64px` 步进对齐）、**Steps**、**CFG**、**Sampler**、**Scheduler**、**Noisy（`denoise` 去噪幅度与采样噪声特性）**，直观展示每个取值区间对线条、色彩、构图、锐度与细节的影响。
- **画风参数推荐套餐**：内置 Illustrious 常用画风参考套餐（如清爽赛璐璐、华丽厚涂光影、锁种严格对比调词、二阶段高清放大参考），一键套用并附说明。
- **参数绑定保存**：支持随预设与调试快照一并保存，不做主观对错说教，把画面评判权完全留给实际跑图。

### 4. 无损调试与工作流闭环
- **单 Tag / 整组静音（Mute）**：不删词即可临时剔除输出，快速排查单个元素对画面的影响。
- **纯提示词静态检查（Linter）**：跨分区重复词定位与一键去重、正负面同词冲突提醒、未闭合语法校验、CLIP `75 / 150 / 225` Token 分块边界估算。
- **历史快照（Snapshot）与 A/B Diff 对比**：随时存档当前提示词与参数配置，支持任选两版快照高亮对比增删、权重及参数差异并一键回滚。
- **ComfyUI PNG 元数据拖拽反解析**：纯前端解析 ComfyUI 生成 PNG 内嵌的 `prompt` / `workflow` 元数据，提取正负面提示词（自动按词库智能归类至对应分区）与采样参数一键还原调试。
- **纯本地持久化**：浏览器 `IndexedDB` 自动保存 + 全量/单项 JSON 备份导入导出。

### 5. 面向未来的可扩展架构
- 核心层通过 **`PromptProfile`（模型分区 + 语法方言 + 参数配置包）** 解耦：首版内置完整的 `illustrious-comfyui` 配置包，未来可直接扩展 Pony、Flux、SD3.5、自然语言混合提示词等不同提示词逻辑，无需重写底层编辑器与调试引擎。

---

## 技术栈

| 维度 | 选型 |
| :--- | :--- |
| 前端框架 | Vue 3 (`<script setup lang="ts">`) + TypeScript (strict) |
| 构建工具 | Vite |
| 样式与图标 | TailwindCSS + `lucide-vue-next` |
| 状态管理 | Pinia |
| 数据持久化 | IndexedDB + localStorage + JSON 导入导出 |
| 单元测试 | Vitest |

---

## 项目目录结构规划

```text
lllustrious_helper/
├── docs/
│   └── devlog.md                # 全局架构决策、数据契约与分阶段开发日志
├── public/
│   └── data/
│       ├── curated-zones.json   # 8 大分区 + 细分子组 + 互斥/冲突规则精选词库
│       ├── danbooru-index.json  # 离线高频 Danbooru 中英补全索引
│       └── comfy-params.json    # Illustrious 分辨率桶、参数影响库与画风套餐
├── src/
│   ├── core/                    # 纯 TS 领域核心层（零 UI 依赖，全量 Vitest 单测）
│   │   ├── types/               # 统一数据契约与 PromptProfile 扩展接口
│   │   ├── syntax/              # ComfyUI 语法解析/序列化/转义/扩展语法
│   │   ├── conflict/            # 选一消一 + mutexGroup & conflicts 冲突计算引擎
│   │   ├── linter/              # 重复词、正负面冲突、语法闭合、75-Token 估算
│   │   ├── params/              # 1MP 像素桶计算器 & 参数影响/套餐逻辑
│   │   ├── diff/                # 快照版本 A/B Diff 引擎
│   │   └── png-parser/          # 纯前端 PNG tEXt/iTXt 解析与 ComfyUI 参数提取
│   ├── stores/                  # Pinia 状态仓
│   ├── components/              # 模块化前端工作台组件
│   ├── utils/                   # IndexedDB 封装、剪贴板、JSON 导入导出
│   └── App.vue / main.ts
├── tests/                       # Vitest 单元测试
├── dev_tool/                    # （本地开发辅助）前端 UI/UX 风格优化技能库，不打包进生产产物
├── README.md
└── package.json
```

---

## 分阶段实施路线图

详细设计与每阶段验收颗粒度见 [docs/devlog.md](./docs/devlog.md)。

| 阶段 | 名称 | 状态 | 核心目标 |
| :--- | :--- | :--- | :--- |
| **Phase 0** | 需求定稿与工程规划 | ✅ 已完成 | 明确项目定位与架构方案，落地 `README.md` 与 `docs/devlog.md` |
| **Phase 1** | 工程初始化与核心引擎层 | ⏳ 待开工 | 搭建 Vue 3 + TS + Vite + Tailwind + Pinia + Vitest 骨架，完成 `core/types`、`core/syntax`、`core/conflict`、`core/linter` 与全量单测 |
| **Phase 2** | 结构化分区编辑与智能备选词库 | ⏳ 待开工 | 内置分区/子组/互斥词库与中英补全，实现选一消一、冲突置灰、拖拽排序、静音 Mute、ComfyUI 双模式复制 |
| **Phase 3** | ComfyUI 生图参数视觉向导面板 | ⏳ 待开工 | 实现 Illustrious `~1MP` 分辨率桶、Steps/CFG/Sampler/Scheduler/Noisy 参数调节、影响说明与风格推荐套餐 |
| **Phase 4** | 调试工具集、预设库与本地持久化 | ⏳ 待开工 | 接入 Linter 面板与 Token 条、IndexedDB 持久化、JSON 备份、预设配方库与快照 A/B Diff 回滚 |
| **Phase 5** | ComfyUI PNG 反解析导入与体验打磨 | ⏳ 待开工 | 实现 PNG 元数据拖拽反解析（含多节点选择与自动分区归类）、外部文本智能拆块、主题完善与全量回归测试 |

---

## 本地运行（Phase 1 工程初始化后生效）

```bash
# 安装依赖
npm install

# 启动本地开发工作台
npm run dev

# 运行核心引擎单元测试
npm run test

# 构建生产静态产物
npm run build
```

---

## 开发协作文档

- 开发日志与架构基准：[docs/devlog.md](./docs/devlog.md)
- 前端 UI/UX 设计辅助工具（本地工作区）：`dev_tool/ui-ux-pro-max-skill-main/`（详见其 `README.zh.md` 与 `AGENTS.md`）
