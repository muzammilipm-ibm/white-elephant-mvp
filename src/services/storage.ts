import { emptyEvent, validateState, type EventState } from '../features/event';
const KEY = 'white-elephant.event.v1';
export function loadEvent(): { state: EventState; warning: string | null } {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { state: emptyEvent(), warning: null };
    const parsed: unknown = JSON.parse(raw);
    if (!validateState(parsed)) throw new Error('Invalid saved data');
    return { state: parsed, warning: null };
  } catch {
    return {
      state: emptyEvent(),
      warning:
        'Saved data could not be read. The original has not been overwritten. Import a backup or explicitly start a new event.',
    };
  }
}
export function saveEvent(s: EventState) {
  localStorage.setItem(KEY, JSON.stringify(s));
}
export function readBackup(raw: string): EventState {
  if (raw.length > 2_000_000) throw new Error('Backup is too large (maximum 2 MB).');
  const parsed: unknown = JSON.parse(raw);
  if (!validateState(parsed))
    throw new Error('This file is not a valid White Elephant event backup.');
  return parsed;
}
export function exportEvent(state: EventState) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `white-elephant-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
