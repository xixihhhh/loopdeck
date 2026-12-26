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
  clickTrack: string;
  countIn4: string;
  clickVol: string;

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
    snapshotFrame: 'Snap PNG',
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
    clickTrack: 'Click',
    countIn4: '4-Beat Count-In',
    clickVol: 'Click Vol',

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
      ['A / B', 'Set Loop Point A / Point B at playhead'],
      ['L / X', 'Toggle A-B Loop / Clear A-B Loop'],
      ['R', 'Jump playhead to Point A (or track start)'],
      ['[ / ]', 'Step backward / forward by 1 video frame'],
      ['← / →', 'Seek -2s / +2s'],
      ['1 / 2 / 3 / 4', 'Mute / Unmute Vocals, Drums, Bass, Instruments'],
      ['T', 'Tap Tempo BPM detector'],
      ['K / C', 'Toggle Metronome Click / 4-Beat Count-In'],
      ['S', 'Add Color-Coded Section at current A-B or playhead'],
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
    snapshotFrame: '截取动作帧',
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
    clickTrack: '节拍音',
    countIn4: '4 拍倒数起拍',
    clickVol: '节拍音量',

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
      ['A / B', '将当前位置设为循环 A 点 / B 点'],
      ['L / X', '开关 A-B 循环 / 清除 A-B 区间'],
      ['R', '立即跳回 A 点（或曲目开头）'],
      ['[ / ]', '逐帧后退 / 前进 1 帧'],
      ['← / →', '快退 2 秒 / 快进 2 秒'],
      ['1 / 2 / 3 / 4', '静音 / 取消静音：人声、鼓组、贝斯、乐器'],
      ['T', '连续敲击测算 BPM'],
      ['K / C', '开关节拍器声音 / 开关 4 拍预备倒数'],
      ['S', '将当前 A-B 区间保存为彩色段落书签'],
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
  },
};
