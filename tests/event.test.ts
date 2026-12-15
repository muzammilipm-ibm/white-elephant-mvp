import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  addGift,
  addParticipant,
  demoEvent,
  eligiblePlayers,
  emptyEvent,
  isComplete,
  removeGift,
  removeParticipant,
  selectPlayer,
  takeGift,
  validateState,
  type EventState,
} from '../src/features/event';
import { loadEvent, readBackup, saveEvent } from '../src/services/storage';
function setup(count = 4) {
  let s = emptyEvent();
  for (let i = 0; i < count; i++) {
    s = addParticipant(s, `Player ${i + 1}`);
    s = addGift(s, `Gift ${i + 1}`);
  }
  return s;
}
function open(s: EventState, playerIndex: number, giftIndex: number) {
  return takeGift(selectPlayer(s, s.participants[playerIndex].id), s.gifts[giftIndex].id);
}
describe('participant and gift registration', () => {
  it('starts empty and validates a complete demo', () => {
    expect(validateState(emptyEvent())).toBe(true);
    const s = demoEvent();
    expect(s.participants).toHaveLength(12);
    expect(s.gifts).toHaveLength(12);
    expect(validateState(s)).toBe(true);
  });
  it('trims names and rejects empty, long and case-insensitive duplicate participants', () => {
    const s = addParticipant(emptyEvent(), '  Alex  ');
    expect(s.participants[0].name).toBe('Alex');
    expect(() => addParticipant(s, 'alex')).toThrow('already');
    expect(() => addParticipant(s, '  ')).toThrow();
    expect(() => addParticipant(s, 'x'.repeat(61))).toThrow();
    expect(() => addGift(s, '')).toThrow();
    expect(() => addGift(s, 'x'.repeat(101))).toThrow();
  });
  it('allows removing setup entries but not live entries', () => {
    const s = setup();
    expect(removeParticipant(s, s.participants[0].id).participants).toHaveLength(3);
    expect(removeGift(s, s.gifts[0].id).gifts).toHaveLength(3);
    const live = open(s, 0, 0);
    expect(() => removeParticipant(live, live.participants[0].id)).toThrow();
    expect(() => removeGift(live, live.gifts[0].id)).toThrow();
  });
});
describe('gift exchange rules', () => {
  it('requires a selected giftless participant and a gift before beginning a turn', () => {
    const s = setup();
    expect(() => takeGift(s, s.gifts[0].id)).toThrow();
    expect(() => selectPlayer(s, 'unknown')).toThrow();
    expect(() => selectPlayer({ ...s, gifts: [] }, s.participants[0].id)).toThrow();
    const active = selectPlayer(s, s.participants[0].id);
    expect(() => selectPlayer(active, s.participants[1].id)).toThrow('Finish');
    expect(() => takeGift(active, 'unknown')).toThrow();
  });
  it('opening assigns exactly one gift, completes a turn, and removes the owner from eligibility', () => {
    const original = setup(),
      s = open(original, 0, 0);
    expect(s.gifts[0].ownerId).toBe(s.participants[0].id);
    expect(s.gifts[0].steals).toBe(0);
    expect(s.participants[0].turns).toBe(1);
    expect(s.activeId).toBeNull();
    expect(eligiblePlayers(s)).toHaveLength(3);
    expect(() => selectPlayer(s, s.participants[0].id)).toThrow('already');
    expect(original.gifts[0].ownerId).toBeNull();
    expect(validateState(s)).toBe(true);
  });
  it('steals atomically, gives the displaced owner the next turn, and disallows immediate steal-back', () => {
    let s = open(setup(), 0, 0);
    s = takeGift(selectPlayer(s, s.participants[1].id), s.gifts[0].id);
    expect(s.gifts[0].ownerId).toBe(s.participants[1].id);
    expect(s.gifts[0].steals).toBe(1);
    expect(s.activeId).toBe(s.participants[0].id);
    expect(s.blockedGiftId).toBe(s.gifts[0].id);
    expect(eligiblePlayers(s).map((p) => p.id)).toContain(s.participants[0].id);
    expect(() => takeGift(s, s.gifts[0].id)).toThrow('immediately');
    s = takeGift(s, s.gifts[1].id);
    expect(s.activeId).toBeNull();
    expect(s.blockedGiftId).toBeNull();
    expect(validateState(s)).toBe(true);
  });
  it('locks a gift on its third steal and rejects further transfers', () => {
    let s = open(setup(5), 0, 0);
    for (let i = 1; i <= 3; i++) {
      s = takeGift(selectPlayer(s, s.participants[i].id), s.gifts[0].id);
      s = takeGift(s, s.gifts[i].id);
    }
    expect(s.gifts[0].steals).toBe(3);
    s = selectPlayer(s, s.participants[4].id);
    expect(() => takeGift(s, s.gifts[0].id)).toThrow('locked');
    expect(validateState(s)).toBe(true);
  });
  it('cannot assign a second gift even if active state is tampered with', () => {
    const s = open(setup(), 0, 0);
    expect(() => takeGift({ ...s, activeId: s.participants[0].id }, s.gifts[1].id)).toThrow(
      'already holds',
    );
  });
  it('supports multi-person steal chains without duplicate ownership', () => {
    let s = open(setup(), 0, 0);
    s = open(s, 1, 1);
    s = takeGift(selectPlayer(s, s.participants[2].id), s.gifts[0].id);
    s = takeGift(s, s.gifts[1].id);
    expect(s.activeId).toBe(s.participants[1].id);
    s = takeGift(s, s.gifts[2].id);
    expect(s.activeId).toBeNull();
    expect(validateState(s)).toBe(true);
  });
  it.each([20, 50, 100])(
    'finishes an entire %i-person exchange with steals and valid invariants after every move',
    (count) => {
      let s = setup(count),
        moves = 0,
        seed = count;
      const random = (max: number) => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed % max;
      };
      while (!isComplete(s)) {
        if (!s.activeId) {
          const pool = eligiblePlayers(s);
          s = selectPlayer(s, pool[random(pool.length)].id);
        }
        const available = s.gifts.filter(
          (g) => g.steals < 3 && g.id !== s.blockedGiftId && g.ownerId !== s.activeId,
        );
        s = takeGift(s, available[random(available.length)].id);
        expect(validateState(s)).toBe(true);
        expect(++moves).toBeLessThanOrEqual(count * 4);
      }
      expect(eligiblePlayers(s)).toHaveLength(0);
      expect(new Set(s.gifts.map((g) => g.ownerId)).size).toBe(count);
      expect(s.gifts.every((g) => g.steals <= 3)).toBe(true);
      expect(s.activity.length).toBeLessThanOrEqual(150);
    },
  );
});
describe('backup and storage safety', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('round-trips live state through a JSON backup', () => {
    const s = open(setup(), 0, 0);
    expect(readBackup(JSON.stringify(s))).toEqual(s);
  });
  it.each([
    null,
    {},
    [],
    { version: 2 },
    { ...emptyEvent(), participants: [null] },
    { ...emptyEvent(), gifts: [null] },
    { ...emptyEvent(), activity: [null] },
  ])('rejects malformed structures safely: %j', (value) => {
    expect(validateState(value)).toBe(false);
  });
  it('rejects unknown owners, duplicate ownership, invalid steal counts and invalid active players', () => {
    const s = open(setup(), 0, 0);
    expect(validateState({ ...s, gifts: s.gifts.map((g) => ({ ...g, ownerId: 'unknown' })) })).toBe(
      false,
    );
    expect(
      validateState({ ...s, gifts: s.gifts.map((g) => ({ ...g, ownerId: s.participants[0].id })) }),
    ).toBe(false);
    expect(validateState({ ...s, gifts: [{ ...s.gifts[0], steals: 4 }] })).toBe(false);
    expect(validateState({ ...s, activeId: s.participants[0].id })).toBe(false);
    expect(validateState({ ...s, blockedGiftId: 'missing' })).toBe(false);
    expect(
      validateState({ ...s, activity: [{ id: '1', text: 'x', time: 'invalid', kind: 'info' }] }),
    ).toBe(false);
    expect(() => readBackup('x'.repeat(2_000_001))).toThrow('too large');
  });
  it('preserves malformed storage and enters recovery without throwing', () => {
    const storage = { getItem: vi.fn(() => '{broken'), setItem: vi.fn() };
    vi.stubGlobal('localStorage', storage);
    const loaded = loadEvent();
    expect(loaded.warning).toContain('not been overwritten');
    expect(loaded.state).toEqual(emptyEvent());
    expect(storage.setItem).not.toHaveBeenCalled();
  });
  it('loads and saves valid data and handles unavailable storage', () => {
    const state = setup();
    const storage = { getItem: vi.fn(() => JSON.stringify(state)), setItem: vi.fn() };
    vi.stubGlobal('localStorage', storage);
    expect(loadEvent().state).toEqual(state);
    saveEvent(state);
    expect(storage.setItem).toHaveBeenCalledWith('white-elephant.event.v1', JSON.stringify(state));
    storage.getItem.mockImplementation(() => {
      throw new Error('denied');
    });
    expect(loadEvent().warning).not.toBeNull();
  });
});
