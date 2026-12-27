import {
  PEDAL_ACTIONS, bindPedal, defaultBindings, editableTarget, mappedAction,
  pedalKey, pressedPedal, readBindings, type PedalAction,
} from '../engine/pedals.js';
import type { Locale } from '../engine/types.js';

const STORE = 'loopdeck.pedals.v1';
const labels: Record<Locale, Record<PedalAction, string>> = {
  en: { play: 'Play / pause', restart: 'Back to A', loop: 'Toggle loop', mirror: 'Mirror', slower: 'Speed −5%', faster: 'Speed +5%', next: 'Next bar' },
  zh: { play: '播放 / 暂停', restart: '跳回 A 点', loop: '开关循环', mirror: '镜像', slower: '降速 5%', faster: '加速 5%', next: '下一小节' },
};

function savedBindings() {
  try { return readBindings(localStorage.getItem(STORE)); } catch { return defaultBindings(); }
}

export class PedalPanel {
  private bindings = savedBindings();
  private learning: { action: PedalAction; input: 'key' | 'midi' } | null = null;
  private access?: MIDIAccess;
  private buttons = new Map<HTMLButtonElement, { action: PedalAction; input: 'key' | 'midi' }>();
  private inputs = new Set<MIDIInput>();
  private denied = false;
  private connecting = false;
  private locale: Locale = 'en';

  constructor(private dispatch: (action: PedalAction) => void) {}

  mount(host: HTMLElement, locale: Locale) {
    this.locale = locale;
    this.learning = null;
    this.buttons.clear();
    const zh = locale === 'zh';
    host.innerHTML = `
      <summary>${zh ? '脚踏板与翻页器' : 'Pedals & page turners'}</summary>
      <div class="pedal-actions">
        <button class="hw-btn" id="connect-midi" type="button">${zh ? '连接 MIDI' : 'Connect MIDI'}</button>
        <span id="midi-status" role="status"></span>
        <button class="hw-btn" id="reset-pedals" type="button">${zh ? '恢复默认' : 'Reset bindings'}</button>
      </div>
      <div class="pedal-grid">
        <span>${zh ? '操作' : 'Action'}</span><span>${zh ? '键盘 / 翻页器' : 'Key / page turner'}</span><span>MIDI</span>
      </div>`;
    const grid = host.querySelector('.pedal-grid')!;
    for (const action of PEDAL_ACTIONS) {
      const label = document.createElement('span');
      label.textContent = labels[locale][action];
      grid.append(label);
      for (const input of ['key', 'midi'] as const) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'hw-btn mono';
        button.dataset.binding = action + '-' + input;
        button.addEventListener('click', () => {
          this.learning = this.learning?.action === action && this.learning.input === input ? null : { action, input };
          button.blur();
          this.refresh();
        });
        this.buttons.set(button, { action, input });
        grid.append(button);
      }
    }
    host.querySelector('#connect-midi')?.addEventListener('click', () => void this.connect());
    host.querySelector('#reset-pedals')?.addEventListener('click', () => {
      this.bindings = defaultBindings();
      this.save();
    });
    host.ontoggle = () => { if (!host.hasAttribute('open')) this.cancel(); };
    this.refresh();
  }

  private refresh() {
    const zh = this.locale === 'zh';
    const connect = document.getElementById('connect-midi') as HTMLButtonElement | null;
    const status = document.getElementById('midi-status');
    if (!connect || !status) return;
    const supported = typeof navigator.requestMIDIAccess === 'function';
    connect.disabled = !supported || this.connecting || !!this.access;
    status.textContent = !supported ? (zh ? '浏览器不支持 MIDI，可用翻页器' : 'MIDI unavailable. Use a keyboard or page turner.')
      : this.denied ? (zh ? 'MIDI 未授权，可重试或用翻页器' : 'MIDI unavailable. Retry or use a page turner.')
      : this.connecting ? (zh ? '等待授权' : 'Waiting for permission')
      : this.access ? (zh ? `已连接 ${this.inputs.size} 个输入` : `Connected inputs · ${this.inputs.size}`)
      : (zh ? '点按键位后按下新键' : 'Select a binding, then press a key.');
    this.buttons.forEach(({ action, input }, button) => {
      const armed = this.learning?.action === action && this.learning.input === input;
      const text = armed ? (zh ? '请按下…' : 'Press now…') : this.bindings[action][input] ?? (zh ? '学习' : 'Learn');
      button.textContent = text;
      button.disabled = input === 'midi' && !this.inputs.size;
      button.setAttribute('aria-label', labels[this.locale][action] + ' · ' + (input === 'midi' ? 'MIDI' : zh ? '按键' : 'Key') + ' · ' + text);
      button.setAttribute('aria-pressed', String(armed));
      button.classList.toggle('hw-btn-active', armed);
    });
    document.querySelectorAll<HTMLElement>('[data-pedal-hint]').forEach(el => {
      if (!el.dataset.pedalHint) return;
      const key = this.bindings[el.dataset.pedalHint as PedalAction]?.key;
      el.textContent = key?.replace(/^Key/, '') ?? '—';
    });
  }

  private async connect() {
    if (this.access || this.connecting || typeof navigator.requestMIDIAccess !== 'function') return;
    this.connecting = true;
    this.denied = false;
    this.refresh();
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = () => this.syncInputs();
      this.syncInputs();
    } catch {
      this.denied = true;
    } finally {
      this.connecting = false;
      this.refresh();
    }
  }

  private syncInputs() {
    const active = new Set<MIDIInput>();
    this.access?.inputs.forEach(input => {
      if (input.state === 'disconnected') return;
      active.add(input);
      if (this.inputs.has(input)) return;
      const held = new Set<string>();
      input.onmidimessage = event => {
        const id = event.data && pressedPedal(held, event.data);
        if (id && !editableTarget(document.activeElement as HTMLElement | null) && !document.querySelector('.modal-backdrop.open')) {
          this.accept('midi', id);
        }
      };
    });
    for (const input of this.inputs) if (!active.has(input)) input.onmidimessage = null;
    this.inputs = active;
    if (!active.size && this.learning?.input === 'midi') this.learning = null;
    this.refresh();
  }

  private save() {
    try { localStorage.setItem(STORE, JSON.stringify(this.bindings)); } catch { /* Session only. */ }
    this.cancel();
  }

  cancel() {
    this.learning = null;
    this.refresh();
  }

  private accept(input: 'key' | 'midi', id: string): boolean {
    if (this.learning) {
      if (this.learning.input === input) {
        bindPedal(this.bindings, this.learning.action, input, id);
        this.save();
      }
      return true;
    }
    const action = mappedAction(this.bindings, input, id);
    if (!action) return false;
    this.dispatch(action);
    return true;
  }

  handleKey(event: KeyboardEvent): boolean {
    const target = event.target as HTMLElement | null;
    const id = pedalKey(event, target);
    if (!id) return false;
    if (!this.learning && (id === 'Enter' || id === 'Space') && target?.closest?.('button,summary,a')) return false;
    return this.accept('key', id);
  }
}
