import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  Expand,
  Gift as GiftIcon,
  LayoutDashboard,
  LockKeyhole,
  Maximize2,
  PartyPopper,
  Plus,
  RotateCcw,
  Settings2,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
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
  STEAL_LIMIT,
  takeGift,
  type EventState,
  type Gift,
} from './features/event';
import { exportEvent, loadEvent, readBackup, saveEvent } from './services/storage';

type View = 'dashboard' | 'participants' | 'gifts';
type Modal =
  | 'participant'
  | 'gift'
  | 'rules'
  | 'settings'
  | 'picker'
  | 'wheel'
  | 'demo'
  | 'reset'
  | 'import'
  | null;
const initial = loadEvent();
const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
const colors = [
  'party-red',
  'party-green',
  'party-blue',
  'party-white',
  'party-holly',
  'party-frost',
];
const emojis = ['🎁', '☕', '🪴', '🎧', '🧣', '🌶️', '🎲', '🕯️', '💡', '🥤', '📚', '🍫'];
function Avatar({
  name,
  index = 0,
  small = false,
}: {
  name: string;
  index?: number;
  small?: boolean;
}) {
  return (
    <span className={`avatar ${colors[index % colors.length]} ${small ? 'small' : ''}`}>
      {initials(name)}
    </span>
  );
}
function ModalFrame({
  title,
  description,
  children,
  close,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        const elements = ref.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input, select, [tabindex="0"]',
        );
        if (!elements?.length) return;
        const first = elements[0],
          last = elements[elements.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first || document.activeElement === ref.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus();
    };
  }, [close]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <button className="icon-button close-modal" onClick={close} aria-label="Close dialog">
          <X size={20} />
        </button>
        <div className="modal-symbol">
          <GiftIcon size={24} />
        </div>
        <h2 id="modal-title">{title}</h2>
        {description && <p className="modal-description">{description}</p>}
        {children}
      </div>
    </div>
  );
}
export default function App() {
  const [state, setState] = useState<EventState>(initial.state);
  const [view, setView] = useState<View>('dashboard');
  const [modal, setModal] = useState<Modal>(null);
  const [storageBlocked, setStorageBlocked] = useState(Boolean(initial.warning));
  const [notice, setNotice] = useState(initial.warning ?? '');
  const [saveStatus, setSaveStatus] = useState('Saved on this device');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🎁');
  const [formError, setFormError] = useState('');
  const [pendingImport, setPendingImport] = useState<EventState | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [wheelName, setWheelName] = useState('Who’s feeling lucky?');
  const [muted, setMuted] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [previousState, setPreviousState] = useState<EventState | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stateRef = useRef(state);
  const spinningRef = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  stateRef.current = state;
  const eligible = eligiblePlayers(state);
  const active = state.participants.find((p) => p.id === state.activeId);
  const opened = state.gifts.filter((g) => g.ownerId !== null).length;
  const locked = state.gifts.filter((g) => g.steals >= STEAL_LIMIT).length;
  const totalSteals = state.gifts.reduce((sum, g) => sum + g.steals, 0);
  const complete = isComplete(state);
  const closeModal = useCallback(() => {
    if (!spinningRef.current) setModal(null);
  }, []);
  const openModal = (next: Modal) => {
    setFormError('');
    setName('');
    setEmoji('🎁');
    setModal(next);
  };

  useEffect(() => {
    if (storageBlocked) return;
    try {
      saveEvent(state);
      setSaveStatus('Saved on this device');
    } catch {
      setSaveStatus('Not saved — export a backup');
      setNotice('Browser storage is unavailable or full. Export a backup to protect your event.');
    }
  }, [state, storageBlocked]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );
  useEffect(() => {
    const handler = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);
  function change(update: (s: EventState) => EventState) {
    if (storageBlocked) {
      setNotice(
        'Load a demo, start fresh, or import a valid backup before editing. Your unreadable saved data is being preserved.',
      );
      return;
    }
    try {
      const next = update(stateRef.current);
      setPreviousState(stateRef.current);
      stateRef.current = next;
      setState(next);
      setNotice('');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    }
  }
  function replace(next: EventState) {
    setState(next);
    stateRef.current = next;
    setPreviousState(null);
    setStorageBlocked(false);
    setNotice('');
    setModal(null);
    setFilter('all');
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setNotice(
        'Fullscreen is unavailable in this browser. Try your browser’s fullscreen control (F11).',
      );
    }
  }
  function celebrate() {
    if (muted) return;
    try {
      const ctx = new AudioContext();
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const oscillator = ctx.createOscillator(),
          gain = ctx.createGain();
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.frequency.value = freq;
        gain.gain.setValueAtTime(0.04, ctx.currentTime + i * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.1 + 0.4);
        oscillator.start(ctx.currentTime + i * 0.1);
        oscillator.stop(ctx.currentTime + i * 0.1 + 0.4);
      });
      setTimeout(() => {
        void ctx.close();
      }, 1000);
    } catch {
      /* Audio is optional. */
    }
  }
  function spin() {
    const current = stateRef.current;
    if (spinningRef.current || current.activeId || isComplete(current) || storageBlocked) return;
    const pool = eligiblePlayers(current);
    if (!pool.length || !current.gifts.some((g) => !g.ownerId || g.steals < STEAL_LIMIT)) {
      setNotice('Add participants and available gifts before spinning.');
      return;
    }
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const winner = pool[Math.floor((random[0] / 4294967296) * pool.length)];
    spinningRef.current = true;
    setSpinning(true);
    setModal('wheel');
    for (let i = 0; i < 23; i++)
      timers.current.push(
        setTimeout(() => setWheelName(pool[i % pool.length].name), i * 65 + i * i * 2),
      );
    timers.current.push(
      setTimeout(() => {
        setWheelName(winner.name);
        spinningRef.current = false;
        setSpinning(false);
        change((s) => selectPlayer(s, winner.id));
        celebrate();
      }, 2700),
    );
  }
  const spinRef = useRef(spin);
  spinRef.current = spin;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || modal) return;
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, button, [contenteditable="true"]')) return;
      e.preventDefault();
      spinRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modal]);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (storageBlocked) {
      setFormError('Start a new event or restore a backup before adding entries.');
      return;
    }
    try {
      const next =
        modal === 'participant' ? addParticipant(state, name) : addGift(state, name, emoji);
      setPreviousState(state);
      setState(next);
      setModal(null);
      setNotice('');
    } catch (e) {
      setFormError((e as Error).message);
    }
  }
  const visibleGifts = state.gifts.filter(
    (g) =>
      (filter === 'all' ||
        (filter === 'wrapped' && !g.ownerId) ||
        (filter === 'opened' && g.ownerId && g.steals < STEAL_LIMIT) ||
        (filter === 'locked' && g.steals >= STEAL_LIMIT)) &&
      g.name.toLowerCase().includes(search.toLowerCase()),
  );
  const mayPick =
    !active && eligible.length > 0 && state.gifts.length > 0 && !complete && !storageBlocked;
  function giftCard(gift: Gift, index: number) {
    const ownerIndex = state.participants.findIndex((p) => p.id === gift.ownerId);
    const owner = state.participants[ownerIndex];
    const isLocked = gift.steals >= STEAL_LIMIT;
    const blocked = gift.id === state.blockedGiftId;
    return (
      <article
        className={`gift-card ${isLocked ? 'is-locked' : ''} ${owner ? 'is-opened' : 'is-wrapped'}`}
        key={gift.id}
      >
        <div className="gift-card-top">
          <span className="gift-number">
            GIFT {String(state.gifts.indexOf(gift) + 1).padStart(2, '0')}
          </span>
          <span className={`status-pill ${isLocked ? 'locked' : owner ? 'opened' : 'wrapped'}`}>
            {isLocked ? <LockKeyhole size={10} /> : <span className="status-dot" />}
            {isLocked ? 'Locked' : owner ? 'In play' : 'Wrapped'}
          </span>
        </div>
        <div className={`gift-art art-${index % 6}`}>
          <div className="art-halo" />
          <span>{gift.emoji}</span>
          {isLocked && (
            <div className="art-lock">
              <LockKeyhole size={15} />
            </div>
          )}
        </div>
        <h3>{gift.name}</h3>
        <div className="gift-owner">
          {owner ? (
            <>
              <Avatar name={owner.name} index={ownerIndex} small />
              <span>{owner.name}</span>
            </>
          ) : (
            <>
              <span className="empty-owner">
                <GiftIcon size={12} />
              </span>
              <span>Waiting to be unwrapped</span>
            </>
          )}
        </div>
        <div className="gift-card-bottom">
          <span className="steal-markers">
            {[0, 1, 2].map((i) => (
              <span key={i} className={i < gift.steals ? 'used' : ''} />
            ))}
            <span className="steal-count">
              {gift.steals}/{STEAL_LIMIT} steals
            </span>
          </span>
          {active ? (
            <button
              className="gift-action"
              disabled={isLocked || blocked || gift.ownerId === active.id}
              onClick={() => change((s) => takeGift(s, gift.id))}
            >
              {isLocked ? (
                <LockKeyhole size={13} />
              ) : blocked ? (
                'No steal-back'
              ) : owner ? (
                <>
                  Steal <Zap size={12} />
                </>
              ) : (
                <>
                  Open <ArrowRight size={13} />
                </>
              )}
            </button>
          ) : isLocked ? (
            <LockKeyhole size={13} className="muted" />
          ) : (
            <span className="gift-ready">{owner ? 'Steal a little joy' : 'A surprise awaits'}</span>
          )}
        </div>
      </article>
    );
  }
  return (
    <div className={`app-shell ${fullscreen ? 'tv-mode' : ''}`}>
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setView('dashboard');
          }}
          aria-label="White Elephant home"
        >
          <span className="brand-icon">
            <GiftIcon size={25} strokeWidth={1.7} />
          </span>
          <span>
            white
            <span className="brand-second">
              elephant<span className="brand-period">.</span>
            </span>
          </span>
        </a>
        <div className="workspace-label">LET THE GOOD GIFTS ROLL</div>
        <nav aria-label="Main navigation">
          <button
            className={view === 'dashboard' ? 'nav-item selected' : 'nav-item'}
            onClick={() => {
              setView('dashboard');
              setSearch('');
            }}
          >
            <LayoutDashboard size={18} />
            Live dashboard
            <span className="nav-live" />
          </button>
          <button
            className={view === 'participants' ? 'nav-item selected' : 'nav-item'}
            onClick={() => {
              setView('participants');
              setSearch('');
            }}
          >
            <Users size={18} />
            Participants<span className="nav-count">{state.participants.length}</span>
          </button>
          <button
            className={view === 'gifts' ? 'nav-item selected' : 'nav-item'}
            onClick={() => {
              setView('gifts');
              setSearch('');
            }}
          >
            <GiftIcon size={18} />
            Gift collection<span className="nav-count">{state.gifts.length}</span>
          </button>
        </nav>
        <div className="sidebar-divider" />
        <div className="sidebar-section-label">EVENT TOOLS</div>
        <button className="nav-item" onClick={() => openModal('rules')}>
          <ShieldCheck size={18} />
          How to play
          <ChevronRight className="nav-end" size={14} />
        </button>
        <button className="nav-item" onClick={() => openModal('settings')}>
          <Settings2 size={18} />
          Event settings
        </button>
        <div className="sidebar-bottom">
          <div className="holiday-card">
            <span className="holiday-spark">✳</span>
            <span className="holiday-small-spark">✧</span>
            <p>
              A little stealing.
              <br />A lot of holiday spirit.
            </p>
            <span>Make it a December to remember.</span>
            <div className="holiday-line" />
          </div>
          <button className="nav-item help" onClick={() => openModal('rules')}>
            <CircleHelp size={17} />
            Host’s little helper
            <ArrowRight size={14} />
          </button>
          <div className="sidebar-footer">
            <span className="online-dot" /> Local-first. Party-ready.
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            Your workspace
            <ChevronRight size={13} />
            <span>
              {view === 'dashboard'
                ? 'Live dashboard'
                : view === 'participants'
                  ? 'Participants'
                  : 'Gift collection'}
            </span>
          </div>
          <div className="topbar-actions">
            <span className="event-date">DEC 15, 2026</span>
            <span className="topbar-separator" />
            <button
              className="icon-button"
              title={muted ? 'Enable celebration sound' : 'Mute sound'}
              aria-label={muted ? 'Enable celebration sound' : 'Mute sound'}
              onClick={() => setMuted(!muted)}
            >
              {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <button
              className="icon-button"
              title="Toggle fullscreen"
              aria-label="Toggle fullscreen"
              onClick={toggleFullscreen}
            >
              <Expand size={17} />
            </button>
            <span className="host-avatar">H</span>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span className="tiny-star">✳</span> OFFICE HOLIDAY PARTY. GOOD GIFTS. GREAT
                COMPANY.
              </div>
              <h1>
                {view === 'dashboard' ? (
                  <>
                    Let the gifting begin<span className="heading-dot">.</span>
                  </>
                ) : view === 'participants' ? (
                  <>
                    The merry little crew<span className="heading-dot">.</span>
                  </>
                ) : (
                  <>
                    A whole lot of possibility<span className="heading-dot">.</span>
                  </>
                )}
              </h1>
              <p>
                {view === 'dashboard'
                  ? 'The gifts are wrapped. The stakes are low. The fun is very real.'
                  : view === 'participants'
                    ? 'Everyone brings a gift. Everyone leaves with a story.'
                    : 'Track every surprise, steal, and very lucky new owner.'}
              </p>
            </div>
            <div className="heading-actions">
              <button
                className="button secondary"
                onClick={() => {
                  exportEvent(state);
                  setNotice('Backup exported. Keep it somewhere safe!');
                }}
              >
                <ArrowDownToLine size={15} />
                Export backup
              </button>
              <button
                className="button primary"
                onClick={() => openModal(view === 'gifts' ? 'gift' : 'participant')}
              >
                <Plus size={16} />
                {view === 'gifts' ? 'Add gift' : 'Add participant'}
              </button>
            </div>
          </div>
          {notice && (
            <div className={`notice ${storageBlocked ? 'warning' : ''}`} role="status">
              <CircleHelp size={16} />
              <span>{notice}</span>
              <button
                className="icon-button"
                aria-label="Dismiss notification"
                onClick={() => setNotice('')}
              >
                <X size={15} />
              </button>
            </div>
          )}
          <section className="stats-grid" aria-label="Event statistics">
            {[
              {
                label: 'PARTICIPANTS',
                value: state.participants.length,
                icon: Users,
                color: 'party-red',
                note: `${eligible.length} waiting for a gift`,
              },
              {
                label: 'GIFTS IN THE MIX',
                value: state.gifts.length,
                icon: GiftIcon,
                color: 'party-blue',
                note: `${state.gifts.length - opened} still under wraps`,
              },
              {
                label: 'GIFTS STOLEN',
                value: totalSteals,
                icon: Zap,
                color: 'party-green',
                note: 'It’s all in the holiday spirit',
              },
              {
                label: 'LOCKED & LOVED',
                value: locked,
                icon: LockKeyhole,
                color: 'party-white',
                note: `Safe after ${STEAL_LIMIT} steals`,
              },
            ].map(({ label, value, icon: Icon, color, note }) => (
              <div className="stat-card" key={label}>
                <div className="stat-top">
                  <span>{label}</span>
                  <span className={`stat-icon ${color}`}>
                    <Icon size={17} />
                  </span>
                </div>
                <strong>{String(value).padStart(2, '0')}</strong>
                <p>{note}</p>
              </div>
            ))}
          </section>
          {view === 'participants' ? (
            <section className="panel management-panel">
              <div className="section-heading">
                <div>
                  <h2>
                    The guest list <span className="count-chip">{state.participants.length}</span>
                  </h2>
                  <p>A good exchange starts with good company.</p>
                </div>
                <input
                  className="search-input"
                  aria-label="Search participants"
                  placeholder="Find a participant…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {state.participants.length ? (
                <div className="participant-grid">
                  {state.participants
                    .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
                    .map((p) => {
                      const idx = state.participants.indexOf(p),
                        gift = state.gifts.find((g) => g.ownerId === p.id);
                      return (
                        <div className="participant-row" key={p.id}>
                          <Avatar name={p.name} index={idx} />
                          <div>
                            <strong>{p.name}</strong>
                            <p>
                              {gift
                                ? `${gift.emoji} ${gift.name}`
                                : p.id === state.activeId
                                  ? 'Taking a turn'
                                  : 'Waiting for a gift'}
                            </p>
                          </div>
                          {!state.started && (
                            <button
                              className="icon-button remove-person"
                              aria-label={`Remove ${p.name}`}
                              onClick={() => change((s) => removeParticipant(s, p.id))}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                          {gift && <Check size={16} className="mint-text" />}
                        </div>
                      );
                    })}
                </div>
              ) : (
                <EmptyState
                  icon={<Users size={30} />}
                  title="Good company starts here"
                  description="Add your colleagues one at a time, or load a demo to get a feel for the festivities."
                  action="Add first participant"
                  onAction={() => openModal('participant')}
                />
              )}
            </section>
          ) : (
            <div className={view === 'dashboard' ? 'dashboard-columns' : 'collection-columns'}>
              <div className="board-column">
                {view === 'dashboard' && (
                  <section
                    className={`turn-banner ${complete ? 'completed' : active ? 'has-active-player' : ''}`}
                  >
                    <div className="turn-illustration">
                      {complete ? (
                        <PartyPopper size={36} />
                      ) : (
                        <GiftIcon size={37} strokeWidth={1.4} />
                      )}
                      <Sparkles size={17} className="turn-spark" />
                    </div>
                    <div className="turn-copy">
                      <div className="turn-eyebrow">
                        <span className="online-dot" />
                        {complete
                          ? 'THAT’S A WRAP'
                          : active
                            ? 'THE SPOTLIGHT IS ON'
                            : 'READY WHEN YOU ARE'}
                      </div>
                      <h2>
                        {complete
                          ? 'Everyone’s got a little joy.'
                          : active
                            ? `${active.name}, you’re up!`
                            : state.started
                              ? 'Who’s up next?'
                              : 'A little mystery. A little mischief.'}
                      </h2>
                      <p>
                        {complete
                          ? 'The exchange is complete. Export a backup of the memories.'
                          : active
                            ? state.blockedGiftId
                              ? 'Your gift was stolen! Open a new one or steal a different gift.'
                              : 'Unwrap something new, or steal something you love.'
                            : 'Spin to pick your next player, or let the physical wheel decide.'}
                      </p>
                    </div>
                    {!complete && (
                      <button
                        className="button banner-button"
                        disabled={!mayPick || spinning}
                        onClick={spin}
                      >
                        <Shuffle size={16} />
                        {active ? 'Turn in progress' : 'Pick next player'}
                        {!active && <ArrowRight size={15} />}
                      </button>
                    )}
                    {complete && <span className="complete-stars">✦</span>}
                  </section>
                )}
                <section className="gift-section">
                  <div className="section-heading">
                    <div>
                      <h2>
                        {view === 'gifts' ? 'The gift collection' : 'The gift board'}{' '}
                        <span className="count-chip">{state.gifts.length}</span>
                      </h2>
                      <p>Finders keepers. Until someone steals it.</p>
                    </div>
                    <button className="text-button" onClick={() => openModal('gift')}>
                      <Plus size={15} />
                      Add gift
                    </button>
                  </div>
                  <div className="board-toolbar">
                    <div className="filter-tabs" aria-label="Filter gifts">
                      {[
                        ['all', 'All gifts', state.gifts.length],
                        ['wrapped', 'Wrapped', state.gifts.length - opened],
                        ['opened', 'In play', opened - locked],
                        ['locked', 'Locked', locked],
                      ].map(([key, label, count]) => (
                        <button
                          key={key}
                          className={filter === key ? 'active' : ''}
                          onClick={() => setFilter(String(key))}
                        >
                          {label}
                          <span>{count}</span>
                        </button>
                      ))}
                    </div>
                    {view === 'gifts' ? (
                      <input
                        className="search-input gift-search"
                        aria-label="Search gifts"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Find a gift…"
                      />
                    ) : (
                      <button
                        className="icon-button"
                        onClick={() => {
                          setView('gifts');
                          setSearch('');
                        }}
                        aria-label="Expand gift collection"
                      >
                        <Maximize2 size={15} />
                      </button>
                    )}
                  </div>
                  {visibleGifts.length ? (
                    <div className="gift-grid">
                      {visibleGifts.map((g, i) => (
                        <div key={g.id} className="gift-wrapper">
                          {giftCard(g, i)}
                          {view === 'gifts' && !state.started && (
                            <button
                              className="remove-gift"
                              onClick={() => change((s) => removeGift(s, g.id))}
                            >
                              <Trash2 size={12} /> Remove gift
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : state.gifts.length ? (
                    <EmptyState
                      icon={<GiftIcon size={28} />}
                      title="No gifts in this corner"
                      description="Try another filter, or add something wonderful to the mix."
                      action="Show all gifts"
                      onAction={() => {
                        setFilter('all');
                        setSearch('');
                      }}
                    />
                  ) : (
                    <EmptyState
                      icon={<GiftIcon size={32} />}
                      title="Big surprises start small"
                      description="Add the wrapped gifts, invite your people, and let a little friendly chaos unfold."
                      action="Add your first gift"
                      onAction={() => openModal('gift')}
                      secondary={
                        <button className="text-button" onClick={() => openModal('demo')}>
                          <Sparkles size={14} />
                          Or take a peek with demo data
                        </button>
                      }
                    />
                  )}
                </section>
              </div>
              {view === 'dashboard' && (
                <aside className="right-column">
                  <section className="panel next-player-panel">
                    <div className="mini-panel-title">
                      <h2>The next lucky one</h2>
                      <span className="live-chip">LIVE</span>
                    </div>
                    <div className="wheel-stage">
                      <div className="wheel-pointer" />
                      <div className={`decorative-wheel ${spinning ? 'spinning' : ''}`}>
                        <div className="wheel-lines" />
                        <div className="wheel-center">
                          <GiftIcon size={25} strokeWidth={1.7} />
                        </div>
                        <span className="wheel-spark s1">✦</span>
                        <span className="wheel-spark s2">✦</span>
                        <span className="wheel-spark s3">✧</span>
                      </div>
                    </div>
                    <h3>
                      {active
                        ? active.name
                        : complete
                          ? 'Joy, delivered.'
                          : 'A spin away from a surprise'}
                    </h3>
                    <p>
                      {active
                        ? 'Your moment. Your move.'
                        : `${eligible.length} participants in the running`}
                    </p>
                    <button
                      className="button primary spin-button"
                      disabled={!mayPick || spinning}
                      onClick={spin}
                    >
                      <Shuffle size={16} />
                      {active
                        ? 'Finish current turn'
                        : complete
                          ? 'Exchange complete'
                          : 'Spin the wheel'}
                      <kbd>SPACE</kbd>
                    </button>
                    <button
                      className="manual-pick"
                      disabled={!mayPick}
                      onClick={() => openModal('picker')}
                    >
                      Using the physical wheel?{' '}
                      <span>
                        Pick manually <ChevronRight size={12} />
                      </span>
                    </button>
                  </section>
                  <section className="panel activity-panel">
                    <div className="mini-panel-title">
                      <h2>A little play-by-play</h2>
                      <Clock3 size={15} />
                    </div>
                    {state.activity.length ? (
                      <div className="activity-list">
                        {state.activity.slice(0, 5).map((a) => (
                          <div className="activity-item" key={a.id}>
                            <span className={`activity-icon ${a.kind}`}>
                              {a.kind === 'steal' ? (
                                <Zap size={13} />
                              ) : a.kind === 'open' ? (
                                <GiftIcon size={13} />
                              ) : (
                                <Users size={13} />
                              )}
                            </span>
                            <div>
                              <p>{a.text}</p>
                              <time dateTime={a.time}>
                                {new Date(a.time).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </time>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="activity-empty">
                        <span className="activity-empty-icon">
                          <Sparkles size={21} />
                        </span>
                        <p>
                          Every great exchange
                          <br />
                          starts with a first gift.
                        </p>
                        <span>The good stuff will show up here.</span>
                      </div>
                    )}
                    {previousState && (
                      <button
                        className="undo-button"
                        onClick={() => {
                          setState(previousState);
                          stateRef.current = previousState;
                          setPreviousState(null);
                        }}
                      >
                        <RotateCcw size={12} />
                        Undo last action
                      </button>
                    )}
                  </section>
                  <div className="rule-note">
                    <ShieldCheck size={18} />
                    <p>
                      <strong>Three steals. Then it’s a keeper.</strong>
                      <span>Locked gifts are off the market. Choose wisely.</span>
                    </p>
                    <button
                      className="icon-button"
                      aria-label="Read game rules"
                      onClick={() => openModal('rules')}
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </aside>
              )}
            </div>
          )}
          <footer className="page-footer">
            <span>
              <span
                className={`online-dot ${saveStatus.startsWith('Not') || storageBlocked ? 'unsaved' : ''}`}
              />
              {storageBlocked ? 'Recovery mode — original data preserved' : saveStatus}
            </span>
            <span>
              Made for a little holiday chaos <span className="footer-star">✳</span>
            </span>
            <button onClick={() => openModal('rules')}>
              The house rules <ArrowRight size={12} />
            </button>
          </footer>
        </main>
      </div>
      <input
        hidden
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        aria-label="Import event backup"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) {
            try {
              if (file.size > 2_000_000) throw new Error('Backup is too large (maximum 2 MB).');
              const next = readBackup(await file.text());
              setPendingImport(next);
              openModal('import');
            } catch (err) {
              setNotice(err instanceof Error ? err.message : 'Could not read backup.');
            }
          }
          e.target.value = '';
        }}
      />
      {modal && (
        <ModalFrame
          title={
            modal === 'participant'
              ? 'Make room for one more.'
              : modal === 'gift'
                ? 'Add a little mystery.'
                : modal === 'rules'
                  ? 'A few friendly house rules.'
                  : modal === 'settings'
                    ? 'Behind the festivities.'
                    : modal === 'picker'
                      ? 'And the next player is…'
                      : modal === 'wheel'
                        ? spinning
                          ? 'Let fate do its thing.'
                          : 'Your moment has arrived.'
                        : modal === 'demo'
                          ? 'Take it for a festive spin?'
                          : modal === 'import'
                            ? 'Restore this exchange?'
                            : 'A fresh start?'
          }
          description={
            modal === 'participant'
              ? 'Add a name to the merry little crew.'
              : modal === 'gift'
                ? 'Give it a fun name. Keep the real surprise under wraps.'
                : modal === 'rules'
                  ? 'Big holiday spirit. Just a few small boundaries.'
                  : undefined
          }
          close={closeModal}
        >
          {(modal === 'participant' || modal === 'gift') && (
            <form onSubmit={submit}>
              <label className="form-label" htmlFor="entry-name">
                {modal === 'participant' ? 'Participant name' : 'Gift name'}
              </label>
              <input
                id="entry-name"
                autoFocus
                maxLength={modal === 'participant' ? 60 : 100}
                placeholder={
                  modal === 'participant' ? 'e.g. Alex Morgan' : 'e.g. The morning ritual'
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              {modal === 'gift' && (
                <>
                  <label className="form-label">Pick a little personality</label>
                  <div className="emoji-picker">
                    {emojis.map((item) => (
                      <button
                        type="button"
                        key={item}
                        aria-label={`Choose ${item}`}
                        aria-pressed={emoji === item}
                        className={emoji === item ? 'chosen' : ''}
                        onClick={() => setEmoji(item)}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {formError && (
                <p className="form-error" role="alert">
                  {formError}
                </p>
              )}
              <button className="button primary full-width" type="submit">
                <Plus size={16} />
                {modal === 'participant' ? 'Add participant' : 'Add gift'}
              </button>
            </form>
          )}
          {modal === 'rules' && (
            <>
              <ol className="rules-list">
                <li>
                  <span>01</span>
                  <div>
                    <strong>One person. One gift.</strong>
                    <p>Pick the next giftless player with the wheel, or select them manually.</p>
                  </div>
                </li>
                <li>
                  <span>02</span>
                  <div>
                    <strong>Unwrap it. Or swipe it.</strong>
                    <p>
                      On your turn, open a wrapped gift or steal an unlocked gift from someone else.
                    </p>
                  </div>
                </li>
                <li>
                  <span>03</span>
                  <div>
                    <strong>Stolen from? You’re up.</strong>
                    <p>The displaced player goes next. No immediate stealing back the same gift.</p>
                  </div>
                </li>
                <li>
                  <span>04</span>
                  <div>
                    <strong>Third steal’s the charm.</strong>
                    <p>A gift locks after three steals. It stays with its lucky owner.</p>
                  </div>
                </li>
              </ol>
              <div className="modal-note">
                The exchange ends when everyone has a gift. No final first-player swap. You can add
                more people or gifts during play; removal is setup-only.
              </div>
              <button className="button primary full-width" onClick={closeModal}>
                Let’s make some memories <ArrowRight size={15} />
              </button>
            </>
          )}
          {modal === 'settings' && (
            <div className="settings-list">
              <div className="settings-summary">
                <GiftIcon size={20} />
                <div>
                  <strong>{state.name}</strong>
                  <p>December 15, 2026 · Local event</p>
                </div>
              </div>
              <button
                onClick={() => {
                  exportEvent(state);
                  setModal(null);
                }}
              >
                <ArrowDownToLine size={18} />
                <span>
                  <strong>Export backup</strong>
                  <small>Download all participants, gifts, and progress</small>
                </span>
                <ChevronRight size={16} />
              </button>
              <button
                onClick={() => {
                  setModal(null);
                  fileRef.current?.click();
                }}
              >
                <ArrowUpFromLine size={18} />
                <span>
                  <strong>Restore a backup</strong>
                  <small>Continue from a saved JSON file</small>
                </span>
                <ChevronRight size={16} />
              </button>
              <button onClick={() => openModal('demo')}>
                <Sparkles size={18} />
                <span>
                  <strong>Load demo event</strong>
                  <small>Meet 12 people and their mysterious gifts</small>
                </span>
                <ChevronRight size={16} />
              </button>
              <button className="danger-text" onClick={() => openModal('reset')}>
                <RotateCcw size={18} />
                <span>
                  <strong>Start a fresh event</strong>
                  <small>Clear this device’s event data</small>
                </span>
                <ChevronRight size={16} />
              </button>
              <div className="modal-note">
                <ShieldCheck size={16} />
                No accounts. No server. This event stays in this browser. Export a backup to move
                devices or protect your progress.
              </div>
            </div>
          )}
          {modal === 'picker' && (
            <>
              <p className="modal-description">Choose the name selected by your physical wheel.</p>
              <div className="picker-list">
                {eligible.map((p, i) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      change((s) => selectPlayer(s, p.id));
                      setModal(null);
                    }}
                  >
                    <Avatar name={p.name} index={i} />
                    <strong>{p.name}</strong>
                    <ArrowRight size={16} />
                  </button>
                ))}
              </div>
            </>
          )}
          {modal === 'wheel' && (
            <div className="wheel-result">
              <div className={`result-orbit ${spinning ? 'is-spinning' : ''}`}>
                <Shuffle size={40} />
              </div>
              <span className="eyebrow">
                {spinning ? 'A LITTLE SUSPENSE…' : 'THE NEXT LUCKY ONE'}
              </span>
              <h3 aria-live="polite">{wheelName}</h3>
              <p>
                {spinning
                  ? 'Good gifts come to those who wait.'
                  : 'Open something new. Or steal something good.'}
              </p>
              <button
                className="button primary full-width"
                disabled={spinning}
                onClick={closeModal}
              >
                {spinning ? 'Choosing your next player…' : 'Let’s see those gifts'}
                {!spinning && <ArrowRight size={16} />}
              </button>
            </div>
          )}
          {(modal === 'demo' || modal === 'reset' || modal === 'import') && (
            <div className="confirm-content">
              <p>
                {modal === 'demo'
                  ? 'Load 12 participants and 12 gifts to explore the exchange. This replaces your current event.'
                  : modal === 'import'
                    ? `Restore ${pendingImport?.participants.length} participants and ${pendingImport?.gifts.length} gifts. This replaces your current event.`
                    : 'This removes all participants, gifts, and event progress from this browser.'}
              </p>
              <div className="modal-note">
                A little safety first: export your current event before replacing it.
              </div>
              <button className="button secondary full-width" onClick={() => exportEvent(state)}>
                <ArrowDownToLine size={16} />
                Export current event
              </button>
              <div className="confirm-actions">
                <button className="button secondary" onClick={closeModal}>
                  Keep current event
                </button>
                <button
                  className="button primary"
                  onClick={() =>
                    replace(
                      modal === 'demo'
                        ? demoEvent()
                        : modal === 'import' && pendingImport
                          ? pendingImport
                          : emptyEvent(),
                    )
                  }
                >
                  {modal === 'demo'
                    ? 'Load demo'
                    : modal === 'import'
                      ? 'Restore backup'
                      : 'Start fresh'}
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          )}
        </ModalFrame>
      )}
    </div>
  );
}
function EmptyState({
  icon,
  title,
  description,
  action,
  onAction,
  secondary,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action: string;
  onAction: () => void;
  secondary?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-state-icon">
        {icon}
        <span>✧</span>
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      <button className="button primary" onClick={onAction}>
        <Plus size={15} />
        {action}
      </button>
      {secondary}
    </div>
  );
}
