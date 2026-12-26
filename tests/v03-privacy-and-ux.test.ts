import { describe, expect, it } from 'vitest';
import {
  detectInitialLocale,
  formatAuditBytes,
  isExternalResourceUrl,
  LOOPDECK_STEMS_NPX_CMD,
  summarizePrivacyAudit,
} from '../src/engine/privacy-audit.js';
import { TRANSLATIONS } from '../src/i18n/translations.js';

describe('LoopDeck v0.3.0 language detection, zero-upload audit & format prep UX', () => {
  it('resolves language order: URL ?lang > localStorage > navigator.language', () => {
    expect(detectInitialLocale('?lang=zh', 'en', 'en-US')).toBe('zh');
    expect(detectInitialLocale('?lang=en', 'zh', 'zh-CN')).toBe('en');
    expect(detectInitialLocale('', 'zh', 'en-US')).toBe('zh');
    expect(detectInitialLocale('', 'en', 'zh-CN')).toBe('en');
    expect(detectInitialLocale('', null, 'zh-CN')).toBe('zh');
    expect(detectInitialLocale('', undefined, 'zh-HK')).toBe('zh');
    expect(detectInitialLocale('', null, 'en-GB')).toBe('en');
    expect(detectInitialLocale('', null, 'ko-KR')).toBe('en');
  });

  it('audits resource entries cleanly and reports 0 B uploaded & 0 external requests locally', () => {
    const origin = 'https://xixihhhh.github.io';
    expect(isExternalResourceUrl('https://xixihhhh.github.io/loopdeck/index.html', origin)).toBe(false);
    expect(isExternalResourceUrl('blob:https://xixihhhh.github.io/audio-1', origin)).toBe(false);
    expect(isExternalResourceUrl('data:audio/wav;base64,UklGR', origin)).toBe(false);
    expect(isExternalResourceUrl('https://api.example.com/upload', origin)).toBe(true);

    const summary = summarizePrivacyAudit(
      [
        { name: 'https://xixihhhh.github.io/loopdeck/studio-assets/index.js' },
        { name: 'blob:https://xixihhhh.github.io/demo-track' },
      ],
      origin,
    );
    expect(summary.uploadedBytes).toBe(0);
    expect(summary.externalRequests).toBe(0);
    expect(summary.localRequests).toBe(2);
    expect(formatAuditBytes(summary.uploadedBytes)).toBe('0 B');
    expect(formatAuditBytes(2048)).toBe('2.0 KB');
  });

  it('ships runnable GitHub Release tarball URL in dropzone Demucs prep command and complete bilingual copy', () => {
    expect(LOOPDECK_STEMS_NPX_CMD).toContain(
      'https://github.com/xixihhhh/loopdeck/releases/download/v0.3.0/loopdeck-0.3.0.tgz',
    );
    expect(LOOPDECK_STEMS_NPX_CMD).toContain('loopdeck stems');

    expect(TRANSLATIONS.en.formatTipMovBody).toContain('ffmpeg');
    expect(TRANSLATIONS.zh.formatTipMovBody).toContain('ffmpeg');
    expect(TRANSLATIONS.en.formatTipPlatformsBody).toContain('Bilibili');
    expect(TRANSLATIONS.zh.formatTipPlatformsBody).toContain('B站');
    expect(TRANSLATIONS.en.privacyAirplaneTip).toContain('Airplane Mode');
    expect(TRANSLATIONS.zh.privacyAirplaneTip).toContain('飞行模式');
  });
});
