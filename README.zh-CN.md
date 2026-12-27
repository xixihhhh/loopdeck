<div align="center">

<svg width="48" height="48" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
  <rect width="32" height="32" rx="6" fill="#09090B" stroke="#222226"/>
  <path d="M6 10v12M26 10v12M6 10h3M6 22h3M26 10h-3M26 22h-3" stroke="#F4F4F5" stroke-width="2" stroke-linecap="square" fill="none"/>
  <path d="M11 16h2v-4h2v8h2v-6h2v4h2" stroke="#F97316" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>

# LoopDeck · 扒练台

**100% 本地离线运行的 60fps 镜像扒舞台、四轨分轨 / 实时 DSP 混音器、变速不变调提速训练器与 A-B 循环练习台。**

零云端上传 · 本地曲目数量不限 · 免费开源（MIT）替代 Moises.ai（$48–$300/年）与收费镜像扒舞 App。

[立即打开在线离线版](https://xixihhhh.github.io/loopdeck/) · [English README](./README.md) · [命令行工具](#命令行工具-cli) · [快捷键一览](#键盘快捷键)

[![CI](https://github.com/xixihhhh/loopdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/xixihhhh/loopdeck/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/xixihhhh/loopdeck?color=F97316)](https://github.com/xixihhhh/loopdeck/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C55E.svg)](./LICENSE)

</div>

---

### 实机演示 — 镜像翻转（`M`）、人声推子实时消音与 `0.70× → 1.00×` 阶梯提速

![LoopDeck v0.2.0 实机交互演示](./docs/assets/demo.gif)

![LoopDeck 曜石黑工作台 — 镜像舞镜、四轨混音台、自动提速阶梯与高分波形](./docs/assets/studio-obsidian.png)

## 为什么做 LoopDeck（扒练台）？

舞者、编舞师、歌手、吉他手与鼓手每天都要反复扒 8 拍动作、镜像翻转视频、单独听鼓组或消掉人声、把速度从 `0.70×` 慢慢练回 `1.00×`。市面上主流工具要么年费 **$48–$300**、免费版每月限 5 首，要么必须把未公开的排练视频上传到云端服务器。

**LoopDeck** 将全部音视频处理搬进**本地浏览器内存**（Web Audio API + 60fps 高分 Canvas），打开网页即可拖入本地视频/音频零等待开练（点击顶栏查看浏览器观测到的外部请求次数，舞台右下角内置 iPhone `.mov` / B站 / YouTube 本地文件格式与 Demucs 拆四轨预处理指南），同时附带零运行时依赖的命令行工具 `npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck`，支持调用本机 FFmpeg / Demucs 离线拆四轨并打包练习工程。

| 核心能力 | LoopDeck（MIT 开源免费） | Moises.ai（$48–$300/年） | 传统镜像扒舞 App |
| :--- | :---: | :---: | :---: |
| **100% 离线 PWA · 零上传** | 支持（可安装离线桌面版 + `sw.js` + CLI） | 需上传云端 | 部分支持 |
| **本地音视频数量上限** | 无上限 + 批量练习队列 | 免费版月度限额 | 视版本而定 |
| **60fps 镜像翻转 + 摄像头左右对比（`W`）** | 内置（`M` / `W` / `[` `]` / 3.0× 缩放） | 无视频镜像 | 仅视频无分轨 |
| **四轨分轨同步 + 零等待中置消人声 DSP** | 双模式无缝切换 | 仅云端分轨 | 无 |
| **变速不变调 + 升降半音 + 自动提速阶梯** | 内置（`0.25×–1.50×`） | 付费版 | 仅基础变速 |
| **导出含分轨混音与当前倍速的 A-B 循环 WAV** | 内置 OLA 变速不变调 `.wav` 渲染 | 付费版 | 无 |
| **练习时长日志 & 分段最高速度掌握追踪** | 内置 `localStorage` 持久化 + CSV 导出 | 无 | 无 |
| **纯本地自动测速 BPM + 全屏舞镜视觉倒数（`4·3·2·1`）** | 能量瞬态自相关测速 + `½×`/`2×` 倍频矫正 + 3 米可视倒数（`C` / `T`） | 付费版 | 较少支持 |
| **完整 简体中文 / English + 曜石黑 / 暖白瓷** | 内置一键切换 | 部分支持 | 部分支持 |

---

## 核心功能亮点

### 1. 60fps 镜像舞镜、局部缩放锁定与本地摄像头左右分屏对比（`W`）
- 一键 **水平镜像翻转（`M`）**，自带清晰的 `L ⇄ R` 硬件状态指示。
- **本地摄像头左右分屏对比（`W`）**：可选开启 100% 本地 `getUserMedia` 镜像镜头，与原舞视频左右并排实时对比发力与角度（零上传，无摄像头或未授权时优雅提示不报错）。
- **1.0×–3.0× 自由缩放 + 拖动平移 + 锁定平移**，轻松锁死脚部步法、手部细节或吉他指板。
- 内置 **身体对齐辅助线**（中轴线 / 九宫格 / 靶心地板线），支持 **逐帧前进/后退（`[` / `]`）** 与 **一键截取动作定格图 PNG**。

### 2. 双模式实时四轨混音台（四轨同步 + 零等待 DSP）
- **零等待 DSP 模式**：拖入任意单个 `MP4/WebM/MOV/MP3/WAV/M4A/FLAC` 立即生效，基于真实 Web Audio 音频图实现 **Mid-Side 中置人声反相消除（`L − R`）** 与 **四段 Linkwitz-Riley / Biquad 分频推子**（人声、鼓组、贝斯、乐器）。
- **四轨精确同步模式**：拖入由本地 Demucs / UVR 或 `loopdeck stems` 拆出的 4 条 WAV/MP3 分轨（或点击任意通道标题单独替换分轨），四轨与播放头精确锁同步，配备独立垂直硬件推子、实时电平表、**静音（`1–4`）**、**独奏（Solo）** 与 5 组常用预设（全轨平衡 / 消人声伴奏 / 纯节奏底鼓 / 纯人声清唱 / 突出乐器）。

### 3. 变速不变调、移调与自动提速阶梯训练器
- `0.25×`–`1.50×` 平滑变速与快捷档位（`0.5× · 0.7× · 0.85× · 1.0× · 1.25×`），默认开启 **锁定原调（`preservesPitch = true`）**。
- 支持 **`-6` 到 `+6` 半音实时移调**，适配歌手调音域与吉他手免变调夹扒谱。
- **自动提速阶梯训练**：设置起始速度（如 `0.70×`）→ 目标速度（`1.00×`）、步进（`+0.05×`）、每阶循环遍数（`2 遍`），每完成一个循环自动阶梯提速。

### 4. 高分波形、彩色段落书签、4 拍倒数与多格式导出
- 高分 Canvas 实时绘制音频峰值波形、BPM 小节网格与可拖拽的 **`A` / `B` 循环滑块**。
- 支持 **彩色段落书签**（前奏 / 主歌 / 预副歌 / 副歌 / 舞段 / 桥段），点击段落一键循环并自动按曲目缓存在本地 `localStorage`。
- **纯本地自动测速 BPM & 全舞台大字视觉倒数（`4 · 3 · 2 · 1`）**：载入音视频或四轨分轨时自动在浏览器内存中计算能量起始通量 + 谐波自相关估算 BPM（`60..190 BPM`），带置信度徽章、一键「自动测速」与 `½×` / `2×` 倍频矫正，实时同步节拍器与波形小节网格。开启 4 拍倒数（`C`）后，舞镜正中叠加 3 米外依然清晰可读的超大号高对比 `4 · 3 · 2 · 1` 倒数数字、律动脉冲扩散环与 4 格拍子进度条，严格对齐 Web Audio 木鱼拍点并在第 1 拍无缝消失。
- **导出 A-B 区间分轨变速循环 WAV**：按当前选中的 A-B 区间、四轨推子混音比例以及当前倍速与锁定原调设置（Hann OLA 时间拉伸），直接在本地渲染导出可下载的 16-bit PCM `.wav` 伴奏。
- **练习时长日志 & 速度掌握追踪**：本地 `localStorage` 自动记录累计练习时长、完成循环遍数及每个段落攻克的最高倍速，并支持导出 CSV。
- **可安装离线桌面版（PWA）**：内置 Cache-First Service Worker（`sw.js`），点击顶栏「安装离线桌面版」即可断网独立运行。
- 支持导出/导入 **`.json` 练习存档**、**`.md` 动作提词单** 与 **`.csv` 段落表格**。

![LoopDeck 暖白瓷浅色主题与简体中文界面](./docs/assets/studio-alabaster-zh.png)

---

## 命令行工具（CLI）

零运行时依赖，支持 Node.js >= 20：

```bash
# 1. 在本机启动离线版 LoopDeck 工作台
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck serve --port 4173

# 2. 调用本机 FFmpeg + Demucs 将任意本地视频/歌曲离线拆分为四轨 WAV + 练习存档
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck stems ./dance.mp4 --out ./stems --model htdemucs
# 仅预览执行命令而不实际运行：
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck stems ./dance.mp4 --dry-run

# 3. 将内置四轨演示曲导出为真实 WAV 分轨包到本地目录
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck demo --out ./demo-stems --track urban-120

# 4. 初始化、导出提词单并打包便携离线练习包（附 SHA-256 校验清单）
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck session init ./dance.mp4 --bpm 120 --out session.json
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck session export ./session.json --format md --out cuesheet.md
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck session export ./session.json --format csv --out sections.csv
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck session bundle ./session.json --out ./practice-pack

# 5. 检测本机 Node / FFmpeg / Demucs 环境
npx -y --package https://github.com/xixihhhh/loopdeck/releases/download/v0.5.0/loopdeck-0.5.0.tgz loopdeck doctor
```

---

## 节拍网格与脚踏板

打开「循环」，选择 4 拍或 8 拍，把播放头移到重拍，点「当前位置设为首拍」，可按 10 毫秒微调。开启「A/B 吸附到节拍」后，拖动手柄或按 A、B 都会就近对齐。变速和缩放不会改变拍点位置。设置随练习会话保存，关闭网格会取消吸附。

展开波形下方的「脚踏板与翻页器」，点按键位，再按下键盘或已配对蓝牙翻页器的目标键。使用 MIDI 时先点「连接 MIDI」并授权，再点「学习」踏下 CC 或 Note-On 脚踏板。映射保存在本机，可恢复默认。浏览器不支持 MIDI 时仍能用键盘。默认按减号降速 5 个百分点，等号加速 5 个百分点，PageDown 跳到下一小节，跳出 B 点会退出循环。

## 键盘快捷键

| 按键 | 功能说明 |
| :--- | :--- |
| `Space` | 播放 / 暂停（开启预备拍时自动 4 拍倒数） |
| `M` | 一键切换水平镜像翻转（`L ⇄ R`） |
| `W` | 开关本地摄像头左右分屏动作对比 |
| `A` / `B` | 将当前播放头设为 A 点 / B 点 |
| `L` / `X` | 开关 A-B 循环 / 清除循环区间 |
| `R` | 立即跳回 A 点 |
| `[` / `]` | 逐帧后退 / 前进 1 帧 |
| `←` / `→` | 快退 2 秒 / 快进 2 秒 |
| `1` `2` `3` `4` | 静音 / 取消静音：人声、鼓组、贝斯、乐器 |
| `T` | 连续敲击点测 BPM |
| `K` / `C` | 开关节拍器声音 / 开关 4 拍预备倒数 |
| `S` | 将当前 A-B 区间保存为彩色段落书签 |
| `?` | 打开 / 关闭快捷键说明面板 |

---

## 开源协议

基于 [MIT License](./LICENSE) 开源 © 2026 xixihhhh
