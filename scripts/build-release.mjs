#!/usr/bin/env node
/**
 * Release packager & SHA-256 manifest builder for PromptCraft Studio.
 *
 * Modes:
 *   - Default (`node scripts/build-release.mjs`):
 *       Builds dist/, runs `electron-builder --win nsis zip`, copies release artifacts
 *       into `release/v<version>/`, and generates `SHA256SUMS.txt` + `RELEASE_NOTES_v<version>.md`.
 *   - Hash-only (`node scripts/build-release.mjs --hash-only`):
 *       Collects already-built artifacts from `dist-electron/` into `release/v<version>/`
 *       and generates `SHA256SUMS.txt` + `RELEASE_NOTES_v<version>.md`.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')
const DIST_ELECTRON = path.join(ROOT, 'dist-electron')

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const version = pkg.version || '1.0.0'
const tagName = `v${version}`
const RELEASE_DIR = path.join(ROOT, 'release', tagName)

const EXPECTED_ARTIFACTS = [
  {
    filename: `PromptCraft-Studio-${tagName}-win-x64-setup.exe`,
    label: 'Windows x64 安装包（支持自选安装目录、桌面与开始菜单快捷方式）',
  },
  {
    filename: `PromptCraft-Studio-${tagName}-win-x64-portable.zip`,
    label: 'Windows x64 绿色免安装压缩包（解压后直接运行 PromptCraft Studio.exe）',
  },
]

function runStep(cmd, args) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${cmd} ${args.join(' ')}`)
  }
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256')
  const fd = fs.openSync(filePath, 'r')
  const buf = Buffer.allocUnsafe(1024 * 1024)
  try {
    let bytesRead = 0
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, bytesRead))
    }
  } finally {
    fs.closeSync(fd)
  }
  return hash.digest('hex')
}

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function collectAndHash() {
  fs.mkdirSync(RELEASE_DIR, { recursive: true })

  const results = []
  for (const item of EXPECTED_ARTIFACTS) {
    const src = path.join(DIST_ELECTRON, item.filename)
    if (!fs.existsSync(src)) {
      throw new Error(`Expected release artifact not found: ${src}`)
    }
    const dest = path.join(RELEASE_DIR, item.filename)
    fs.copyFileSync(src, dest)
    const size = fs.statSync(dest).size
    const sha256 = sha256File(dest)
    results.push({ ...item, dest, size, sha256 })
  }

  // Standard sha256sum format (`<hash>  <filename>`)
  const sumsContent =
    results.map((r) => `${r.sha256}  ${r.filename}`).join('\n') + '\n'
  const sumsPath = path.join(RELEASE_DIR, 'SHA256SUMS.txt')
  fs.writeFileSync(sumsPath, sumsContent, 'utf8')

  const notes = [
    `# PromptCraft Studio ${tagName}`,
    '',
    '纯本地、零后端耦合的 AI 绘画结构化提示词编排、ComfyUI 生图参数视觉向导与无损调试桌面工作台（深度适配 Illustrious / SDXL / Danbooru 体系）。',
    '',
    '## 下载与安装方式（Windows x64）',
    '',
    '本版本提供 **安装版** 与 **绿色压缩包** 两种分发形态，按需任选其一即可：',
    '',
    ...results.map(
      (r) =>
        `- **\`${r.filename}\`**（${formatMB(r.size)}）：${r.label}`,
    ),
    '',
    '> 全部词库检索、PNG 反解析、草稿草图、预设配方与历史快照均在本地离线存储（`%APPDATA%\\PromptCraft Studio`），卸载或升级不会删除你的提示词数据。',
    '',
    `## ${tagName} 核心更新亮点`,
    '',
    '- **12.9 万全量词库冲突检测引擎与层级细分目录树**：新增 `src/core/conflict/tagRules.ts`（32 组互斥域、显式双向冲突、多前缀颜色冲突与极性隔离），让 128,993 条全量 Danbooru 词条全部生效 O(1) 实时冲突校验；重构树状目录为精细解剖/场景/服饰多级子目录（人物头部→头发/眼睛/五官、上装/下装/鞋袜配饰、镜头构图、环境光影等），大幅压缩杂项「其他」归类。',
    '- **标签选词飞入动画 + 原位灰态点击收回 + 冲突红态锁死**：左侧目录树与全局搜索中点选标签时触发 GPU 弧线飞入目标分区；已选标签不再消失而是保留原位变灰并支持再次点击飞回撤销；冲突词条醒目标红且彻底禁用点击（含 store 层硬拦截）。',
    '- **ComfyUI 生图参数全面补齐与极简布局**：按 ComfyUI 实测列表补全 **46 种原生 Sampler** 与 **9 种原生 Scheduler**；将参数说明改为更直观的「拉低呈现风格 vs 拉高呈现风格」客观倾向卡，新增「高分参考档（1.25×–1.5× / Hires.fix 64px 对齐）」清晰说明，并移除右侧冗余参数摘要栏以减轻视觉干扰。',
    '- **GPU 合成级动效与手风琴平滑展开重构**：主视图切换采用左右侧栏反向推拉淡隐 + 中央淡入淡出 + 顶栏方框平滑平移变形（零 `display:none` 重排）；重构全局 `<CollapseTransition>` 手风琴过渡，彻底解决轨道展开/折叠 56px 跳变与连点打断残影，同步完善亮色高对比主题与全量端到端 QA 修复。',
    '',
    '## 完整核心能力一览',
    '',
    '- **8 大标准分区 + 精细树状目录浏览器 + NSFW (18+) 专项卡片**：默认全折叠省空间，涵盖 274 条精选互斥词库与 **128,993 条**内置离线 Danbooru 中英词库，支持毫秒级中英模糊检索；18+ 专项卡片默认锁定，需显式勾选满 18 周岁后解锁。',
    '- **ComfyUI 双向语法引擎**：智能括号转义、±0.05 权重调节、空格/下划线切换、颜文字保护、动态抽卡 `{a|b|c}`、`BREAK`、`<lora:...>` 及整段/按分区一键复制。',
    '- **ComfyUI 生图参数视觉向导**：Illustrious `~1MP` 像素桶计算器、46 Sampler / 9 Scheduler、拉低/拉高客观风格倾向卡与 7 套画风套餐。',
    '- **无损调试工具集与纯前端 PNG 反解析**：实时静态 Linter、CLIP 75-Token 分块估算、预设配方库、历史快照 A/B Diff 回滚，以及全窗口拖拽 ComfyUI `.png` 离线反解析 `tEXt`/`iTXt`/`zTXt` 元数据与外部文本智能拆块。',
    '',
    '## 文件完整性校验（SHA-256）',
    '',
    '| 文件名 | 大小 | SHA-256 |',
    '| :--- | ---: | :--- |',
    ...results.map((r) => `| \`${r.filename}\` | ${formatMB(r.size)} | \`${r.sha256}\` |`),
    '',
    'Windows PowerShell 校验示例：',
    '```powershell',
    `Get-FileHash .\\PromptCraft-Studio-${tagName}-win-x64-setup.exe -Algorithm SHA256`,
    '```',
    '',
  ].join('\n')

  const notesPath = path.join(RELEASE_DIR, `RELEASE_NOTES_${tagName}.md`)
  fs.writeFileSync(notesPath, notes, 'utf8')

  console.log(`\n=== Release ${tagName} Ready ===`)
  console.log(`Directory: ${RELEASE_DIR}`)
  for (const r of results) {
    console.log(`- ${r.filename} (${formatMB(r.size)})`)
    console.log(`  SHA256: ${r.sha256}`)
  }
  console.log(`- SHA256SUMS.txt`)
  console.log(`- RELEASE_NOTES_${tagName}.md`)
}

function main() {
  const args = new Set(process.argv.slice(2))
  const hashOnly = args.has('--hash-only')

  if (!hashOnly) {
    if (fs.existsSync(DIST_ELECTRON)) {
      fs.rmSync(DIST_ELECTRON, { recursive: true, force: true })
    }
    runStep('npm', ['run', 'build'])
    runStep('npx', ['electron-builder', '--win', 'nsis', 'zip'])
  }

  collectAndHash()
}

main()
