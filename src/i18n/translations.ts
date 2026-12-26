import type { GridOverlayMode, Locale, SectionKind, StemId } from '../engine/types.js';
import type { MixerPresetId } from '../engine/audio-mixer-math.js';

export interface Translations {
  appName: string;
  appSubtitle: string;
  offlineBadge: string;
  queueBtn: string;
  importMediaBtn: string;
  importStemsBtn: string;
  exportBtn: string;
  shortcutsBtn: string;
  themeObsidian: string;
  themeAlabaster: string;
  installAppBtn: string;
  installedAppBtn: string;
  installGuideTitle: string;
  installGuideBody: string;
  webcamCompareBtn: string;
  webcamBadge: string;
  webcamMirrorBtn: string;
  webcamRetryBtn: string;
  webcamCloseBtn: string;
  webcamRequesting: string;
  webcamDeniedTitle: string;
  webcamDeniedDesc: string;
  webcamUnavailableTitle: string;
  webcamUnavailableDesc: string;
  exportAbWavShort: string;
  practiceLogBtn: string;
  practiceLogTitle: string;
  practiceLogDesc: string;
  practiceStatTime: string;
  practiceStatLoops: string;
  practiceStatPeak: string;
  practiceStatMastered: string;
  practiceSectionsHeading: string;
  practiceHistoryHeading: string;
  practiceEmpty: string;
  practiceExportCsv: string;
  practiceReset: string;
  toastLogExported: string;
  toastLogReset: string;

  // Stage toolbar
  mirrorFlip: string;
  zoomLabel: string;
  panLock: string;
  panUnlock: string;
  resetView: string;
  gridLabel: string;
  gridModes: Record<GridOverlayMode, string>;
  stepPrevFrame: string;
  stepNextFrame: string;
  snapshotFrame: string;
  dropHint: string;

  // Transport
  play: string;
  pause: string;
  jumpA: string;
  setA: string;
  setB: string;
  loopToggle: string;
  clearLoop: string;
  masterOut: string;
  loopCountLabel: string;

  // Mixer
  mixerTitle: string;
  modeStems: string;
  modeDsp: string;
  vocalSuppress: string;
  stems: Record<StemId, string>;
  presets: Record<MixerPresetId, string>;
  muteShort: string;
  soloShort: string;
  replaceStemTip: string;

  // Trainer
  trainerTitle: string;
  speedLabel: string;
  pitchLock: string;
  transposeLabel: string;
  stepUpTitle: string;
  stepUpOn: string;
  stepUpOff: string;
  stepUpStart: string;
  stepUpTarget: string;
  stepUpInc: string;
  stepUpRepeats: string;
  stepUpDone: string;

  // Metronome
  metronomeTitle: string;
  tapTempo: string;
  autoBpmBtn: string;
  bpmConfLabel: string;
  bpmHalfTip: string;
  bpmDoubleTip: string;
  clickTrack: string;
  countIn4: string;
  clickVol: string;
  countInOverlayKicker: string;
  countInOverlayGo: string;
  toastBpmDetected: string;
  toastBpmUnavailable: string;
  toastBpmOctave: string;

  // Timeline & Sections
  waveformTitle: string;
  addSection: string;
  loopSection: string;
  noLoopSpan: string;
  sectionKinds: Record<SectionKind, string>;
  sectionPromptLabel: string;
  sectionPromptNote: string;
  deleteSection: string;

  // Export menu
  exportSessionJson: string;
  exportAbWav: string;
  exportCueMd: string;
  exportCueCsv: string;
  importSessionJson: string;

  // Queue drawer
  queueTitle: string;
  queueDesc: string;
  queueDropMore: string;
  queueBuiltIn: string;
  queueLocal: string;
  queueActive: string;
  close: string;

  // Shortcuts modal
  shortcutsTitle: string;
  shortcutsItems: readonly [string, string][];

  // Toasts
  toastMirroredOn: string;
  toastMirroredOff: string;
  toastSessionExported: string;
  toastSessionImported: string;
  toastSessionError: string;
  toastWavExported: string;
  toastWavUnavailable: string;
  toastMdExported: string;
  toastCsvExported: string;
  toastSnapshotSaved: string;
  toastMediaLoaded: string;
  toastStemsLoaded: string;
  toastStepUpAdvanced: string;
  toastStepUpMastered: string;
  toastSectionAdded: string;

  // v0.3.0 Privacy Audit, Dropzone Format Prep Tip & Mobile Nav
  privacyShortPill: string;
  privacyTitle: string;
  privacyUploaded: string;
  privacyExternal: string;
  privacyObserverLabel: string;
  privacyObserverLive: string;
  privacyLocalLoads: string;
  privacyAirplaneTip: string;
  formatTipBtn: string;
  formatTipTitle: string;
  formatTipMovTitle: string;
  formatTipMovBody: string;
  formatTipPlatformsTitle: string;
  formatTipPlatformsBody: string;
  formatTipDemucsTitle: string;
  copyCmd: string;
  copiedCmd: string;
  mobileNavStage: string;
  mobileNavMixer: string;
  mobileNavTrainer: string;
  mobileNavLoop: string;
  webviewGuardText: string;
  webviewCopyLink: string;
  webviewCopiedLink: string;
  webviewDismiss: string;
  toastMediaPasted: string;
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    appName: 'LoopDeck',
    appSubtitle: 'Offline Dance Mirror & Stem Deck',
    offlineBadge: '100% LOCAL · ZERO UPLOAD',
    queueBtn: 'Queue',
    importMediaBtn: 'Open Video / Audio',
    importStemsBtn: 'Load 4 Stems',
    exportBtn: 'Export',
    shortcutsBtn: 'Keys',
    themeObsidian: 'Obsidian',
    themeAlabaster: 'Alabaster',
    installAppBtn: 'Install Offline App',
    installedAppBtn: 'Offline Ready',
    installGuideTitle: 'Install LoopDeck Offline Desktop App',
    installGuideBody:
      'Service Worker offline cache is active. Click the Install icon in Chrome/Edge address bar, or File → Add to Dock / Share → Add to Home Screen in Safari to practice 100% offline anytime.',
    webcamCompareBtn: 'Cam',
    webcamBadge: 'LOCAL CAM · ZERO UPLOAD',
    webcamMirrorBtn: 'Flip Cam',
    webcamRetryBtn: 'Retry Camera',
    webcamCloseBtn: 'Hide Cam',
    webcamRequesting: 'Requesting local camera access…',
    webcamDeniedTitle: 'Camera Permission Needed',
    webcamDeniedDesc:
      'Allow camera access in your browser bar for real-time side-by-side posture comparison. Video stays 100% local and is never uploaded.',
    webcamUnavailableTitle: 'No Local Camera Detected',
    webcamUnavailableDesc:
      'Connect a webcam or close other apps using your camera, then click Retry. You can continue practicing normally without a camera.',
    exportAbWavShort: 'A-B WAV',
    practiceLogBtn: 'Mastery Log',
    practiceLogTitle: 'Practice Session Log & Tempo Mastery',
    practiceLogDesc:
      'Automatically saved locally in your browser. Tracks practice duration, completed A-B loops, and peak mastered speed per section.',
    practiceStatTime: 'Practice Time',
    practiceStatLoops: 'Loops Completed',
    practiceStatPeak: 'Peak Speed',
    practiceStatMastered: '1.00× Mastered',
    practiceSectionsHeading: 'Section Tempo Mastery',
    practiceHistoryHeading: 'Recent Practice Sessions',
    practiceEmpty: 'Press Space to start practicing — completed loops and peak speeds appear here automatically.',
    practiceExportCsv: 'Export Log (.csv)',
    practiceReset: 'Reset Log',
    toastLogExported: 'Practice mastery log exported (.csv)',
    toastLogReset: 'Practice mastery log cleared',

    mirrorFlip: 'Mirror',
    zoomLabel: 'Zoom',
    panLock: 'Pan Locked',
    panUnlock: 'Drag Pan',
    resetView: 'Reset',
    gridLabel: 'Grid',
    gridModes: {
      off: 'Off',
      axis: 'Axis',
      thirds: '3×3',
      floor: 'Target',
    },
    stepPrevFrame: '-1f',
    stepNextFrame: '+1f',
    snapshotFrame: 'PNG',
    dropHint: 'Drop MP4 / WebM / MOV / MP3 / WAV anywhere — 100% in browser RAM',

    play: 'Play',
    pause: 'Pause',
    jumpA: 'Go A',
    setA: 'Set A',
    setB: 'Set B',
    loopToggle: 'A-B Loop',
    clearLoop: 'Clear',
    masterOut: 'Master',
    loopCountLabel: 'LOOP',

    mixerTitle: '4-Fader Stem / DSP Mixer',
    modeStems: '4-Stem Sync',
    modeDsp: 'Instant DSP',
    vocalSuppress: 'Center Cancel',
    stems: {
      vocals: 'Vocals',
      drums: 'Drums',
      bass: 'Bass',
      instruments: 'Inst',
    },
    presets: {
      full: 'Full Mix',
      karaoke: 'Vocal Out',
      rhythm: 'Drums+Bass',
      acappella: 'Acappella',
      instrumental: 'Inst Focus',
    },
    muteShort: 'M',
    soloShort: 'S',
    replaceStemTip: 'Click to load custom WAV/MP3 stem',

    trainerTitle: 'Speed, Key & Step-Up Trainer',
    speedLabel: 'Speed',
    pitchLock: 'Pitch Lock',
    transposeLabel: 'Transpose',
    stepUpTitle: 'Auto Step-Up Ramp',
    stepUpOn: 'Active',
    stepUpOff: 'Off',
    stepUpStart: 'Start',
    stepUpTarget: 'Target',
    stepUpInc: 'Step',
    stepUpRepeats: 'Loops',
    stepUpDone: 'Target Mastered',

    metronomeTitle: 'Metronome & 4-Beat Count-In',
    tapTempo: 'Tap',
    autoBpmBtn: 'Auto BPM',
    bpmConfLabel: 'CONF',
    bpmHalfTip: 'Half-time octave (½× BPM)',
    bpmDoubleTip: 'Double-time octave (2× BPM)',
    clickTrack: 'Click',
    countIn4: '4-Beat Count-In',
    clickVol: 'Click Vol',
    countInOverlayKicker: 'COUNT-IN · GET IN POSITION',
    countInOverlayGo: 'DROP ON BEAT 1',
    toastBpmDetected: 'Auto BPM detected:',
    toastBpmUnavailable: 'Load audio/video or demo track to auto-detect BPM',
    toastBpmOctave: 'Octave tempo adjusted to',

    waveformTitle: 'Waveform, Sections & A-B Loop',
    addSection: '+ Section',
    loopSection: 'Loop',
    noLoopSpan: 'Drag A / B handles or click a section to loop',
    sectionKinds: {
      intro: 'Intro',
      verse: 'Verse',
      'pre-chorus': 'Pre-Chorus',
      chorus: 'Chorus',
      'dance-break': 'Dance Break',
      bridge: 'Bridge',
    },
    sectionPromptLabel: 'Section name',
    sectionPromptNote: 'Choreography / practice note',
    deleteSection: 'Delete section',

    exportSessionJson: 'Session Backup (.json)',
    exportAbWav: 'Render A-B Mixdown (.wav)',
    exportCueMd: 'Practice Cue Sheet (.md)',
    exportCueCsv: 'Section Table (.csv)',
    importSessionJson: 'Import Session (.json)',

    queueTitle: 'Practice Queue & Tracks',
    queueDesc: 'Drop multiple local MP4/WebM/MP3/WAV files to switch seamlessly. Bookmarks & speeds auto-save locally.',
    queueDropMore: '+ Add Local Files to Queue',
    queueBuiltIn: 'Built-in 4-Stem Demo',
    queueLocal: 'Local File',
    queueActive: 'On Deck',
    close: 'Close',

    shortcutsTitle: 'Keyboard Shortcuts',
    shortcutsItems: [
      ['Space', 'Play / Pause (with 4-beat count-in if enabled)'],
      ['M', 'Toggle Horizontal Dance Mirror Flip'],
      ['W', 'Toggle Side-by-Side Local Webcam Mirror Compare'],
      ['A / B', 'Set Loop Point A / Point B at playhead'],
      ['L / X', 'Toggle A-B Loop / Clear A-B Loop'],
      ['R', 'Jump playhead to Point A (or track start)'],
      ['[ / ]', 'Step backward / forward by 1 video frame'],
      ['← / →', 'Seek -2s / +2s'],
      ['1 / 2 / 3 / 4', 'Mute / Unmute Vocals, Drums, Bass, Instruments'],
      ['T', 'Tap Tempo BPM detector'],
      ['K / C', 'Toggle Metronome Click / 4-Beat Count-In'],
      ['S', 'Add Color-Coded Section at current A-B or playhead'],
      ['Ctrl+V / ⌘V', 'Paste local audio/video, 4 stems, or .json session'],
      ['?', 'Open / Close Keyboard Shortcuts'],
    ],

    toastMirroredOn: 'Mirror Flip enabled (L ⇄ R)',
    toastMirroredOff: 'Original orientation restored',
    toastSessionExported: 'Practice session exported (.json)',
    toastSessionImported: 'Practice session restored from JSON',
    toastSessionError: 'Could not import session: ',
    toastWavExported: 'Rendered A-B stem mixdown (.wav)',
    toastWavUnavailable: 'Load 4-Stem Demo or separated WAV stems to render mixdown',
    toastMdExported: 'Practice cue sheet exported (.md)',
    toastCsvExported: 'Section bookmarks exported (.csv)',
    toastSnapshotSaved: 'Stage frame snapshot saved (.png)',
    toastMediaLoaded: 'Loaded local media in Instant DSP mode',
    toastStemsLoaded: 'Loaded multi-stem tracks in 4-Stem Sync mode',
    toastStepUpAdvanced: 'Step-Up Trainer advanced to',
    toastStepUpMastered: 'Target tempo mastered!',
    toastSectionAdded: 'Added section bookmark',

    privacyShortPill: '0 B Local',
    privacyTitle: 'Live Zero-Upload Privacy Audit',
    privacyUploaded: 'Uploaded Bytes:',
    privacyExternal: 'External Requests:',
    privacyObserverLabel: 'Monitor',
    privacyObserverLive: 'PerformanceObserver Live',
    privacyLocalLoads: 'Local Origin Assets',
    privacyAirplaneTip:
      'Verification tip: Turn on Airplane Mode or disconnect Wi-Fi before dropping your dance videos — Mirror Flip, 4-fader DSP/Stems & A-B WAV export work 100% locally.',
    formatTipBtn: 'Format & Stem Prep Tip',
    formatTipTitle: 'Video Format & Local Prep Tip',
    formatTipMovTitle: 'iPhone .MOV / Local Videos',
    formatTipMovBody:
      'MP4 (H.264/AAC), WebM, H.264 .MOV, MP3, WAV, M4A, FLAC & OGG play directly in browser RAM. If an iPhone HEVC .mov shows black video in Chrome, transcode locally: ffmpeg -i input.mov -c:v libx264 -c:a aac practice.mp4',
    formatTipPlatformsTitle: 'Bilibili / YouTube Local MP4 & WAV',
    formatTipPlatformsBody:
      'Drop any locally saved Bilibili or YouTube MP4/WebM/WAV practice clip directly onto this stage — zero upload, instant Mirror Flip (M) & zero-wait Vocal Out DSP.',
    formatTipDemucsTitle: 'Optional 4-Stem Separation (Local Demucs CLI)',
    copyCmd: 'Copy',
    copiedCmd: 'Copied',
    mobileNavStage: 'Stage',
    mobileNavMixer: 'Mixer',
    mobileNavTrainer: 'Tempo',
    mobileNavLoop: 'Loop',
    webviewGuardText:
      'In-app browser detected — open in Safari / Chrome for offline install & smooth downloads.',
    webviewCopyLink: 'Copy Link',
    webviewCopiedLink: 'Link Copied',
    webviewDismiss: 'Dismiss',
    toastMediaPasted: 'Loaded pasted media from clipboard',
  },
  zh: {
    appName: 'LoopDeck · 扒练台',
    appSubtitle: '离线镜像扒舞 & 四轨分轨练习台',
    offlineBadge: '100% 本地运行 · 零云端上传',
    queueBtn: '练习队列',
    importMediaBtn: '打开视频 / 音频',
    importStemsBtn: '导入四轨分轨',
    exportBtn: '导出',
    shortcutsBtn: '快捷键',
    themeObsidian: '曜石黑',
    themeAlabaster: '暖白瓷',
    installAppBtn: '安装离线桌面版',
    installedAppBtn: '已离线就绪',
    installGuideTitle: '安装 LoopDeck 离线桌面版',
    installGuideBody:
      '离线缓存引擎（Service Worker）已启用。Chrome / Edge 点击地址栏右侧安装图标即可安装；Safari 选择「文件 → 添加到程序坞」或「分享 → 添加到主屏幕」，断网也可随时开练。',
    webcamCompareBtn: '镜头对比',
    webcamBadge: '本地镜像镜头 · 零上传',
    webcamMirrorBtn: '翻转镜头',
    webcamRetryBtn: '重试打开',
    webcamCloseBtn: '关闭镜头',
    webcamRequesting: '正在请求本地摄像头权限…',
    webcamDeniedTitle: '需要摄像头访问权限',
    webcamDeniedDesc:
      '请在浏览器地址栏允许摄像头权限以开启左右分屏动作对比。画面仅在本地实时显示，绝不上传网络。',
    webcamUnavailableTitle: '未检测到本地摄像头',
    webcamUnavailableDesc:
      '请连接摄像头或关闭占用摄像头的其他应用后点击重试，也可继续正常使用镜像扒舞台。',
    exportAbWavShort: '导出 A-B 音频',
    practiceLogBtn: '练习记录',
    practiceLogTitle: '练习时长日志 & 速度掌握追踪',
    practiceLogDesc:
      '全部数据自动保存在本地浏览器，实时记录练习时长、完成循环次数与每个段落已攻克的最高速度。',
    practiceStatTime: '累计练习时长',
    practiceStatLoops: '完成循环遍数',
    practiceStatPeak: '最高攻克倍速',
    practiceStatMastered: '已达原速段落',
    practiceSectionsHeading: '各段落速度掌握度',
    practiceHistoryHeading: '近期练习流水',
    practiceEmpty: '按 Space 开始练习，完成 A-B 循环与最高倍速将自动记录在此。',
    practiceExportCsv: '导出记录 (.csv)',
    practiceReset: '清空记录',
    toastLogExported: '已导出练习记录 (.csv)',
    toastLogReset: '已清空本地练习记录',

    mirrorFlip: '镜像翻转',
    zoomLabel: '缩放',
    panLock: '已锁定平移',
    panUnlock: '拖动平移',
    resetView: '复位',
    gridLabel: '辅助线',
    gridModes: {
      off: '关闭',
      axis: '中轴',
      thirds: '九宫格',
      floor: '靶心',
    },
    stepPrevFrame: '上一帧',
    stepNextFrame: '下一帧',
    snapshotFrame: '截帧',
    dropHint: '拖入任意本地 MP4 / WebM / MOV / MP3 / WAV — 全程浏览器内存处理',

    play: '播放',
    pause: '暂停',
    jumpA: '回 A 点',
    setA: '设 A 点',
    setB: '设 B 点',
    loopToggle: 'A-B 循环',
    clearLoop: '清除',
    masterOut: '总输出',
    loopCountLabel: '循环',

    mixerTitle: '四轨分轨 / 实时 DSP 混音台',
    modeStems: '四轨精确同步',
    modeDsp: '零等待 DSP',
    vocalSuppress: '中置消人声',
    stems: {
      vocals: '人声',
      drums: '鼓组',
      bass: '贝斯',
      instruments: '乐器',
    },
    presets: {
      full: '全轨平衡',
      karaoke: '消人声伴奏',
      rhythm: '纯节奏底鼓',
      acappella: '纯人声清唱',
      instrumental: '突出乐器',
    },
    muteShort: '静',
    soloShort: '独',
    replaceStemTip: '点击替换该分轨本地 WAV/MP3',

    trainerTitle: '变速不变调 · 移调 · 自动递增',
    speedLabel: '速度',
    pitchLock: '锁定原调',
    transposeLabel: '升降半音',
    stepUpTitle: '自动提速阶梯训练',
    stepUpOn: '已开启',
    stepUpOff: '关闭',
    stepUpStart: '起始',
    stepUpTarget: '目标',
    stepUpInc: '递增',
    stepUpRepeats: '每阶遍数',
    stepUpDone: '目标速度达成',

    metronomeTitle: '节拍器 & 4 拍预备倒数',
    tapTempo: '点测 BPM',
    autoBpmBtn: '自动测速',
    bpmConfLabel: '置信度',
    bpmHalfTip: '半速倍频矫正 (½× BPM)',
    bpmDoubleTip: '双倍速倍频矫正 (2× BPM)',
    clickTrack: '节拍音',
    countIn4: '4 拍倒数起拍',
    clickVol: '节拍音量',
    countInOverlayKicker: '4 拍预备倒数 · 准备起舞',
    countInOverlayGo: '第 1 拍准时起跳',
    toastBpmDetected: '自动测速完成：',
    toastBpmUnavailable: '请先载入音频/视频或演示曲以自动测速',
    toastBpmOctave: '已倍频矫正 BPM 至',

    waveformTitle: '高分波形 · 段落标记 · A-B 循环',
    addSection: '+ 标记段落',
    loopSection: '循环此段',
    noLoopSpan: '拖动 A / B 滑块或点击下方段落即可开启循环',
    sectionKinds: {
      intro: '前奏',
      verse: '主歌',
      'pre-chorus': '预副歌',
      chorus: '副歌',
      'dance-break': '舞段',
      bridge: '桥段',
    },
    sectionPromptLabel: '段落名称',
    sectionPromptNote: '动作要点 / 练习笔记',
    deleteSection: '删除段落',

    exportSessionJson: '导出练习存档 (.json)',
    exportAbWav: '导出 A-B 混音音频 (.wav)',
    exportCueMd: '导出动作提词单 (.md)',
    exportCueCsv: '导出段落表格 (.csv)',
    importSessionJson: '导入练习存档 (.json)',

    queueTitle: '本地练习队列',
    queueDesc: '支持批量拖入多个本地视频/音频文件一键切换，每首曲目的段落与变速自动保存于本地浏览器。',
    queueDropMore: '+ 添加本地文件到队列',
    queueBuiltIn: '内置四轨演示曲',
    queueLocal: '本地文件',
    queueActive: '当前播放',
    close: '关闭',

    shortcutsTitle: '键盘快捷键',
    shortcutsItems: [
      ['Space', '播放 / 暂停（开启预备拍时自动 4 拍倒数）'],
      ['M', '一键切换水平镜像翻转'],
      ['W', '开关本地摄像头左右分屏动作对比'],
      ['A / B', '将当前位置设为循环 A 点 / B 点'],
      ['L / X', '开关 A-B 循环 / 清除 A-B 区间'],
      ['R', '立即跳回 A 点（或曲目开头）'],
      ['[ / ]', '逐帧后退 / 前进 1 帧'],
      ['← / →', '快退 2 秒 / 快进 2 秒'],
      ['1 / 2 / 3 / 4', '静音 / 取消静音：人声、鼓组、贝斯、乐器'],
      ['T', '连续敲击测算 BPM'],
      ['K / C', '开关节拍器声音 / 开关 4 拍预备倒数'],
      ['S', '将当前 A-B 区间保存为彩色段落书签'],
      ['Ctrl+V / ⌘V', '直接粘贴本地音视频、四轨分轨或 .json 存档'],
      ['?', '打开 / 关闭快捷键面板'],
    ],

    toastMirroredOn: '镜像翻转已开启（L ⇄ R）',
    toastMirroredOff: '已恢复原始画面方向',
    toastSessionExported: '已导出练习存档（.json）',
    toastSessionImported: '已从 JSON 恢复练习存档',
    toastSessionError: '存档导入失败：',
    toastWavExported: '已导出当前 A-B 分轨混音（.wav）',
    toastWavUnavailable: '请在内置四轨演示或导入四轨分轨后导出混音 WAV',
    toastMdExported: '已导出 Markdown 练习提词单',
    toastCsvExported: '已导出 CSV 段落清单',
    toastSnapshotSaved: '已保存当前动作定格画面（.png）',
    toastMediaLoaded: '已载入本地音视频（零等待 DSP 模式）',
    toastStemsLoaded: '已载入多轨分轨（四轨精确同步模式）',
    toastStepUpAdvanced: '自动提速阶梯已升至',
    toastStepUpMastered: '恭喜！目标速度已达成',
    toastSectionAdded: '已添加彩色段落标记',

    privacyShortPill: '0 B 零上传',
    privacyTitle: '实时零上传隐私审计',
    privacyUploaded: '已上传字节:',
    privacyExternal: '外部请求:',
    privacyObserverLabel: '审计引擎',
    privacyObserverLive: 'PerformanceObserver 实时监测',
    privacyLocalLoads: '同源本地资源',
    privacyAirplaneTip:
      '验证小贴士：拖入排练视频前可先断开 Wi-Fi 或开启飞行模式，镜像翻转、四轨混音、变速不变调与 A-B WAV 导出照常 100% 离线运行。',
    formatTipBtn: '格式与四轨预处理指南',
    formatTipTitle: '本地视频格式 & 四轨预处理贴士',
    formatTipMovTitle: 'iPhone .MOV / 本地音视频',
    formatTipMovBody:
      '支持直接拖入本地 MP4 (H.264/AAC)、WebM、H.264 .MOV 及 MP3/WAV/M4A/FLAC/OGG。若 iPhone HEVC 编码 .mov 在 Chrome 中无画面，可在本地一行转码：ffmpeg -i input.mov -c:v libx264 -c:a aac practice.mp4',
    formatTipPlatformsTitle: 'B站 / YouTube 本地 MP4 & WAV',
    formatTipPlatformsBody:
      '将本地保存好的 B站 / YouTube 练习视频（MP4/WebM）或音频（WAV/MP3）直接拖入舞台即可秒开镜像扒舞与零等待消人声，全程本地内存运行零上传。',
    formatTipDemucsTitle: '可选：本机 Demucs 离线拆四轨命令',
    copyCmd: '复制',
    copiedCmd: '已复制',
    mobileNavStage: '舞镜',
    mobileNavMixer: '四轨',
    mobileNavTrainer: '变速',
    mobileNavLoop: '波形',
    webviewGuardText:
      '当前处于应用内浏览器，建议点击右上角「在默认浏览器打开」以获得完整离线安装与导出体验。',
    webviewCopyLink: '复制链接',
    webviewCopiedLink: '已复制链接',
    webviewDismiss: '关闭',
    toastMediaPasted: '已从剪贴板载入本地音视频',
  },
};
