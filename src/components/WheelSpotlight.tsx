import { ArrowDown, ChevronRight, Gift, PartyPopper, Shuffle, Sparkles } from 'lucide-react';

interface WheelSpotlightProps {
  eligibleCount: number;
  activeName?: string;
  complete: boolean;
  spinning: boolean;
  previewName: string;
  mayPick: boolean;
  onSpin: () => void;
  onManualPick: () => void;
  onViewGifts: () => void;
}

export default function WheelSpotlight({
  eligibleCount,
  activeName,
  complete,
  spinning,
  previewName,
  mayPick,
  onSpin,
  onManualPick,
  onViewGifts,
}: WheelSpotlightProps) {
  return (
    <section
      className="panel next-player-panel wheel-spotlight"
      aria-label="Participant wheel"
      aria-busy={spinning}
    >
      <div className="wheel-intro">
        <div className="mini-panel-title">
          <h2>The next lucky one</h2>
          <span className="live-chip">LIVE</span>
        </div>
        <h2 className="wheel-headline">
          Big spins.
          <br />
          Bigger smiles<span>.</span>
        </h2>
        <p>One big wheel. A room full of possibilities. Let a little holiday luck take the lead.</p>
        <div className="wheel-eligible-count">
          <UsersDecoration />
          <strong>{eligibleCount}</strong>
          <span>
            people waiting
            <br />
            for a little joy
          </span>
        </div>
      </div>
      <div className="wheel-stage" aria-hidden="true">
        <div className="wheel-pointer" />
        <div className={`decorative-wheel ${spinning ? 'spinning' : ''}`}>
          <div className="wheel-lines" />
          <div className="wheel-center">
            <Gift size={64} strokeWidth={1.6} />
          </div>
          <span className="wheel-spark s1">✦</span>
          <span className="wheel-spark s2">✦</span>
          <span className="wheel-spark s3">✧</span>
          <span className="wheel-spark s4">✧</span>
        </div>
      </div>
      <div className="wheel-controls">
        <span className="eyebrow">
          <Sparkles size={14} />
          {spinning
            ? 'A LITTLE SUSPENSE…'
            : activeName
              ? 'THE SPOTLIGHT IS ON'
              : complete
                ? 'THAT’S A WRAP'
                : 'LET LUCK TAKE A TURN'}
        </span>
        <h3 aria-live="polite" aria-atomic="true">
          {spinning
            ? 'Who will it be?'
            : (activeName ?? (complete ? 'Joy, delivered.' : 'A spin away from a surprise'))}
        </h3>
        {spinning && (
          <div className="wheel-preview" aria-hidden="true">
            {previewName}
          </div>
        )}
        <p>
          {spinning
            ? 'Good gifts come to those who wait.'
            : activeName
              ? 'Your moment. Your move. Open a gift or steal a little joy.'
              : complete
                ? 'Everyone has a gift. Now that’s a happy ending.'
                : `${eligibleCount} participants in the running`}
        </p>
        <button
          className="button primary spin-button"
          disabled={!mayPick || spinning}
          onClick={onSpin}
        >
          {complete ? <PartyPopper size={20} /> : <Shuffle size={20} />}
          {spinning
            ? 'Spinning…'
            : activeName
              ? 'Turn in progress'
              : complete
                ? 'Exchange complete'
                : 'Spin the wheel'}
          <kbd>SPACE</kbd>
        </button>
        {(activeName || complete) && (
          <button className="button secondary view-gifts" onClick={onViewGifts}>
            {complete ? 'See all gifts' : 'Choose a gift'}
            <ArrowDown size={17} />
          </button>
        )}
        <button className="manual-pick" disabled={!mayPick || spinning} onClick={onManualPick}>
          Using the physical wheel?{' '}
          <span>
            Pick manually <ChevronRight size={12} />
          </span>
        </button>
      </div>
    </section>
  );
}
function UsersDecoration() {
  return (
    <span className="wheel-count-icon" aria-hidden="true">
      <PartyPopper size={24} />
    </span>
  );
}
