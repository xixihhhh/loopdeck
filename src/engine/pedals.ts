export const PEDAL_ACTIONS = ['play', 'restart', 'loop', 'mirror', 'slower', 'faster', 'next'] as const;
export type PedalAction = typeof PEDAL_ACTIONS[number];
export type PedalBindings = Record<PedalAction, { key?: string; midi?: string }>;

export function defaultBindings(): PedalBindings {
  return {
    play: { key: 'Space' }, restart: { key: 'KeyR' }, loop: { key: 'KeyL' },
    mirror: { key: 'KeyM' }, slower: { key: 'Minus' }, faster: { key: 'Equal' },
    next: { key: 'PageDown' },
  };
}

/** A physical switch can trigger only one action, but both inputs can share an action. */
export function bindPedal(bindings: PedalBindings, action: PedalAction, input: 'key' | 'midi', id: string): void {
  for (const other of PEDAL_ACTIONS) {
    if (bindings[other][input] === id) delete bindings[other][input];
  }
  bindings[action][input] = id;
}

export function readBindings(value: string | null): PedalBindings {
  try {
    const raw = JSON.parse(value ?? 'null');
    if (!raw || !PEDAL_ACTIONS.every(a => raw[a] && typeof raw[a] === 'object')) return defaultBindings();
    const result = defaultBindings();
    for (const action of PEDAL_ACTIONS) result[action] = {};
    for (const action of PEDAL_ACTIONS) {
      const { key, midi } = raw[action];
      if (typeof key === 'string' && /^[a-zA-Z0-9]{1,32}$/.test(key)) bindPedal(result, action, 'key', key);
      if (typeof midi === 'string' && /^(CC|Note) (1[0-6]|[1-9]):(12[0-7]|1[01]\d|\d\d?)$/.test(midi)) {
        bindPedal(result, action, 'midi', midi);
      }
    }
    return result;
  } catch {
    return defaultBindings();
  }
}

export function mappedAction(bindings: PedalBindings, input: 'key' | 'midi', id: string): PedalAction | undefined {
  return PEDAL_ACTIONS.find(action => bindings[action][input] === id);
}

export interface KeyPress {
  code: string;
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  repeat?: boolean;
}

export function editableTarget(target: { tagName?: string; isContentEditable?: boolean } | null): boolean {
  return !!target && (!!target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(target.tagName ?? ''));
}

export function pedalKey(event: KeyPress, target: Parameters<typeof editableTarget>[0]): string | null {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat || editableTarget(target)) return null;
  const code = event.code && event.code !== 'Unidentified' ? event.code
    : event.key === ' ' ? 'Space' : /^[a-z]$/i.test(event.key) ? 'Key' + event.key.toUpperCase() : event.key;
  if (!/^[a-zA-Z0-9]{1,32}$/.test(code) || /^(Escape|Tab|Unidentified|Shift|Control|Alt|Meta|CapsLock)/.test(code)) return null;
  return code;
}

/** Distinguish channels. Note-On velocity 0 and Note-Off release the switch. */
export function decodePedalMessage(data: ArrayLike<number>): { id: string; down: boolean } | null {
  if (data.length !== 3 || ![data[0], data[1], data[2]].every(Number.isInteger)
      || data[0] < 0 || data[0] > 255 || data[1] < 0 || data[1] > 127 || data[2] < 0 || data[2] > 127) return null;
  const status = data[0] & 0xf0;
  if (status !== 0xb0 && status !== 0x90 && status !== 0x80) return null;
  const channel = (data[0] & 0xf) + 1;
  return { id: `${status === 0xb0 ? 'CC' : 'Note'} ${channel}:${data[1]}`, down: status !== 0x80 && data[2] > 0 };
}

/** Ignore repeated nonzero CC values until the foot switch is released. */
export function pressedPedal(held: Set<string>, data: ArrayLike<number>): string | null {
  const message = decodePedalMessage(data);
  if (!message) return null;
  if (!message.down) { held.delete(message.id); return null; }
  if (held.has(message.id)) return null;
  held.add(message.id);
  return message.id;
}
