export interface Participant {
  id: string;
  name: string;
  turns: number;
}
export interface Gift {
  id: string;
  name: string;
  emoji: string;
  ownerId: string | null;
  steals: number;
}
export interface Activity {
  id: string;
  text: string;
  time: string;
  kind: 'open' | 'steal' | 'info';
}
export interface EventState {
  version: 1;
  name: string;
  participants: Participant[];
  gifts: Gift[];
  activeId: string | null;
  blockedGiftId: string | null;
  started: boolean;
  activity: Activity[];
}
export const STEAL_LIMIT = 3;
export const uid = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
        n.toString(16).padStart(2, '0'),
      ).join('');
export function emptyEvent(): EventState {
  return {
    version: 1,
    name: 'The office gift exchange',
    participants: [],
    gifts: [],
    activeId: null,
    blockedGiftId: null,
    started: false,
    activity: [],
  };
}
export const eligiblePlayers = (s: EventState) =>
  s.participants.filter((p) => !s.gifts.some((g) => g.ownerId === p.id));
export const isComplete = (s: EventState) =>
  s.started && s.participants.length > 0 && eligiblePlayers(s).length === 0;
function log(s: EventState, text: string, kind: Activity['kind'] = 'info'): EventState {
  return {
    ...s,
    activity: [{ id: uid(), text, time: new Date().toISOString(), kind }, ...s.activity].slice(
      0,
      150,
    ),
  };
}
export function addParticipant(s: EventState, raw: string): EventState {
  if (s.participants.length >= 1000) throw new Error('An event supports up to 1,000 participants.');
  const name = raw.trim();
  if (!name || name.length > 60) throw new Error('Enter a name between 1 and 60 characters.');
  if (s.participants.some((p) => p.name.toLocaleLowerCase() === name.toLocaleLowerCase()))
    throw new Error('That participant is already on the list.');
  return { ...s, participants: [...s.participants, { id: uid(), name, turns: 0 }] };
}
export function addGift(s: EventState, raw: string, emoji = '🎁'): EventState {
  if (s.gifts.length >= 1000) throw new Error('An event supports up to 1,000 gifts.');
  const name = raw.trim();
  if (!name || name.length > 100)
    throw new Error('Enter a gift name between 1 and 100 characters.');
  return { ...s, gifts: [...s.gifts, { id: uid(), name, emoji, ownerId: null, steals: 0 }] };
}
export function selectPlayer(s: EventState, id: string): EventState {
  if (s.activeId) throw new Error('Finish the current turn before selecting someone else.');
  const p = eligiblePlayers(s).find((p) => p.id === id);
  if (!p) throw new Error('This participant already has a gift.');
  if (
    !s.gifts.some((g) => g.ownerId === null || (g.steals < STEAL_LIMIT && g.id !== s.blockedGiftId))
  )
    throw new Error('Add another gift before starting a turn.');
  return log({ ...s, activeId: id, started: true }, `${p.name} is up next.`);
}
export function takeGift(s: EventState, giftId: string): EventState {
  const player = s.participants.find((p) => p.id === s.activeId);
  const gift = s.gifts.find((g) => g.id === giftId);
  if (!player || !gift) throw new Error('Select a participant and a valid gift first.');
  if (s.gifts.some((g) => g.ownerId === player.id))
    throw new Error('This participant already holds a gift.');
  if (gift.steals >= STEAL_LIMIT) throw new Error('This gift is locked and cannot be stolen.');
  if (gift.id === s.blockedGiftId)
    throw new Error('You cannot immediately steal back the same gift.');
  const previous = s.participants.find((p) => p.id === gift.ownerId);
  const steal = gift.ownerId !== null;
  const next: EventState = {
    ...s,
    gifts: s.gifts.map((g) =>
      g.id === giftId ? { ...g, ownerId: player.id, steals: g.steals + (steal ? 1 : 0) } : g,
    ),
    participants: s.participants.map((p) =>
      p.id === player.id ? { ...p, turns: p.turns + 1 } : p,
    ),
    activeId: previous?.id ?? null,
    blockedGiftId: steal ? gift.id : null,
  };
  return log(
    next,
    steal
      ? `${player.name} stole ${gift.name} from ${previous!.name}.`
      : `${player.name} opened ${gift.name}.`,
    steal ? 'steal' : 'open',
  );
}
export function removeParticipant(s: EventState, id: string): EventState {
  if (s.started) throw new Error('Participants can only be removed before the exchange starts.');
  return { ...s, participants: s.participants.filter((p) => p.id !== id) };
}
export function removeGift(s: EventState, id: string): EventState {
  if (s.started) throw new Error('Gifts can only be removed before the exchange starts.');
  return { ...s, gifts: s.gifts.filter((g) => g.id !== id) };
}
export function validateState(value: unknown): value is EventState {
  if (!value || typeof value !== 'object') return false;
  const s = value as EventState;
  if (
    s.version !== 1 ||
    typeof s.name !== 'string' ||
    s.name.length > 120 ||
    typeof s.started !== 'boolean'
  )
    return false;
  if (!Array.isArray(s.participants) || !Array.isArray(s.gifts) || !Array.isArray(s.activity))
    return false;
  if (s.participants.length > 1000 || s.gifts.length > 1000 || s.activity.length > 150)
    return false;
  if (
    !s.participants.every(
      (p) =>
        p &&
        typeof p.id === 'string' &&
        p.id.length > 0 &&
        p.id.length <= 128 &&
        typeof p.name === 'string' &&
        p.name.trim().length > 0 &&
        p.name.length <= 60 &&
        Number.isInteger(p.turns) &&
        p.turns >= 0,
    )
  )
    return false;
  const ids = new Set(s.participants.map((p) => p.id));
  if (
    ids.size !== s.participants.length ||
    new Set(s.participants.map((p) => p.name.toLowerCase())).size !== ids.size
  )
    return false;
  if (
    !s.gifts.every(
      (g) =>
        g &&
        typeof g.id === 'string' &&
        g.id.length > 0 &&
        g.id.length <= 128 &&
        typeof g.name === 'string' &&
        g.name.trim().length > 0 &&
        g.name.length <= 100 &&
        typeof g.emoji === 'string' &&
        g.emoji.length <= 20 &&
        Number.isInteger(g.steals) &&
        g.steals >= 0 &&
        g.steals <= STEAL_LIMIT &&
        (g.ownerId === null || ids.has(g.ownerId)) &&
        (g.ownerId !== null || g.steals === 0),
    )
  )
    return false;
  if (new Set(s.gifts.map((g) => g.id)).size !== s.gifts.length) return false;
  const owners = s.gifts.flatMap((g) => (g.ownerId ? [g.ownerId] : []));
  if (new Set(owners).size !== owners.length) return false;
  if (s.activeId !== null && (!ids.has(s.activeId) || owners.includes(s.activeId))) return false;
  if (
    s.blockedGiftId !== null &&
    (!s.gifts.some((g) => g.id === s.blockedGiftId && g.ownerId !== null && g.steals > 0) ||
      !s.activeId)
  )
    return false;
  if (!s.started && (s.activeId !== null || owners.length > 0)) return false;
  return s.activity.every(
    (a) =>
      a &&
      typeof a.id === 'string' &&
      typeof a.text === 'string' &&
      a.text.length <= 500 &&
      typeof a.time === 'string' &&
      Number.isFinite(Date.parse(a.time)) &&
      ['open', 'steal', 'info'].includes(a.kind),
  );
}
export function demoEvent(): EventState {
  let s = emptyEvent();
  for (const name of [
    'Alex Morgan',
    'Jamie Chen',
    'Sam Taylor',
    'Jordan Lee',
    'Riley Patel',
    'Casey Wilson',
    'Avery Brooks',
    'Morgan Davis',
    'Quinn Miller',
    'Drew Thomas',
    'Taylor Kim',
    'Charlie Brown',
  ])
    s = addParticipant(s, name);
  for (const [name, emoji] of [
    ['The morning ritual', '☕'],
    ['A little green friend', '🪴'],
    ['Sound investment', '🎧'],
    ['Cozy season kit', '🧣'],
    ['The hot stuff', '🌶️'],
    ['Game night, sorted', '🎲'],
    ['Good vibes only', '🕯️'],
    ['Desk’s best friend', '💡'],
    ['Sip happens', '🥤'],
    ['Page turner', '📚'],
    ['Sweet surprise', '🍫'],
    ['Mystery box', '🎁'],
  ])
    s = addGift(s, name, emoji);
  return s;
}
