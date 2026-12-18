import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PetController } from './usePetController';
import { PetSprite } from './PetSprite';
import { ThoughtBubble } from './ThoughtBubble';
import { usePetMotion } from './usePetMotion';
import { getPetQuote } from './petQuotes';
import type { QuoteCategory } from './petQuotes';
import type { PetState, PetTier } from '../../utils/petState';
import { petEvolutionMessage, PET_EVOLUTION_REWARDS } from '../../utils/petEvolution';

// Launchpad Mascot Pet — coordinator container.
// Coordinates motion, thought bubbles, quotes, dragging, and pause states;
// visual graphics powered by the canonical floating-pebble mascot (Mascot.tsx & PetSprite.tsx).
//
// Visual spec (Launchpad Mascot Design Reference):
//   floating-pebble silhouette, body #FF7A3C, fins #FF9A6B,
//   diffuse highlight #FFD6B3, shadow #E05A20, adaptive eyes #1A1A1A, shine #FFFFFF.

export interface LaunchpadPetProps {
  dockInRail?: boolean;
  evolutionLevel?: number;
  controller: PetController;
  paused: boolean;
  onTogglePaused: () => void;
  tier: PetTier;
  castleMessage?: string;
}

const STATE_QUOTE_CATEGORY_MAP: Partial<Record<PetState, QuoteCategory>> = {
  happy: 'taskComplete',
  overwhelmed: 'overwhelmed',
  sad: 'inactivitySlump',
  'coffee-break': 'coffeeBreak',

  'welcome-back': 'welcomeBack',
  'celebration-streak': 'taskComplete',
};

function LaunchpadPetComponent({
  dockInRail = false,
  controller,
  paused,
  onTogglePaused,
  tier,
  evolutionLevel = 1,
  castleMessage,
}: LaunchpadPetProps) {
  const state: PetState = controller.state;
  // The user's explicit request for a living, animated companion uses the
  // existing in-app pause control. Pausing still freezes every motion layer.
  const reducedMotion = paused;

  // Hovering/petting reaction: a quick wiggle and a heart.
  const [petted, setPetted] = useState(false);
  const petTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onPet = useCallback(() => {
    setPetted(true);
    if (petTimerRef.current) clearTimeout(petTimerRef.current);
    petTimerRef.current = setTimeout(() => setPetted(false), 1000);
  }, []);

  useEffect(() => () => {
    if (petTimerRef.current) clearTimeout(petTimerRef.current);
  }, []);

  // Quotes & thought bubble display
  const [quote, setQuote] = useState<string | null>(null);
  const [quoteVisible, setQuoteVisible] = useState(false);

  const onDismissQuote = useCallback(() => {
    setQuoteVisible(false);
  }, []);

  const previousCastleMessage = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (castleMessage && castleMessage !== previousCastleMessage.current) {
      setQuote(castleMessage);
      setQuoteVisible(true);
    } else if (!castleMessage && previousCastleMessage.current) {
      setQuoteVisible(false);
    }
    previousCastleMessage.current = castleMessage;
  }, [castleMessage]);

  // Motion controller: owns position, dragging, roaming flight, and bubble placement
  // Keep Today's controls clear until the user explicitly moves the companion.
  const [moved, setMoved] = useState(false);
  useEffect(() => { setMoved(false); }, [dockInRail]);
  const docked = dockInRail && !moved;
  const motion = usePetMotion({
    roaming: state === 'roaming',
    paused,
    reducedMotion,
    resting: docked || state === 'happy' || state === 'celebration-streak' || state === 'sleeping' || state === 'sad',
  });
  useEffect(() => { if (motion.isDragging) setMoved(true); }, [motion.isDragging]);

  // Single click: pet reaction, joyful wiggle, heart emote, and thought bubble
  const handlePetClick = useCallback(() => {
    if (motion.justDragged) return;
    onPet();
    const quoteCat: QuoteCategory = STATE_QUOTE_CATEGORY_MAP[state] || 'companionship';
    setQuote(`${getPetQuote(quoteCat)} ${petEvolutionMessage(evolutionLevel)}`);
    setQuoteVisible(true);
  }, [motion.justDragged, onPet, state, evolutionLevel]);

  const previousLevel = useRef(evolutionLevel);
  const levelUpUntil = useRef(0);
  useEffect(() => {
    if (evolutionLevel > previousLevel.current) {
      levelUpUntil.current = Date.now() + 4500;
      setQuote(`We reached level ${evolutionLevel} together! ${PET_EVOLUTION_REWARDS[evolutionLevel - 1]} unlocked.`);
      setQuoteVisible(true);
    }
    previousLevel.current = evolutionLevel;
  }, [evolutionLevel]);

  // Double click: deliberately pause / resume motion
  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    onTogglePaused();
    setQuote(
      paused
        ? "Yay, unpaused! Let's get to work ✨"
        : "Taking a quick breather! (double-click to wake me)"
    );
    setQuoteVisible(true);
  }, [onTogglePaused, paused]);

  const prevStateRef = useRef<PetState>(state);
  useEffect(() => {
    if (prevStateRef.current !== state) {
      prevStateRef.current = state;
      const cat = STATE_QUOTE_CATEGORY_MAP[state];
      if (cat && Date.now() >= levelUpUntil.current) {
        setQuote(getPetQuote(cat));
        setQuoteVisible(true);
      }
    }
  }, [state]);

  // Dynamic fin-side thought bubble placement:
  // When pet is on right side of screen -> thought box appears on its left fin side.
  // When pet is on left side of screen -> thought box appears on its right fin side.
  const isRightSideOfScreen =
    !docked && (typeof window !== 'undefined' ? motion.pos.x >= window.innerWidth / 2 : true);
  const finSidePlacement: 'left' | 'right' = isRightSideOfScreen ? 'left' : 'right';

  const petStatusMessage = useMemo(() => {
    if (paused) return 'Ema: taking a pause (double-click to resume)';
    switch (state) {
      case 'happy':
        return 'Ema: One more done. Tiny drumroll!';
      case 'celebration-streak':
        return 'Ema: A whole streak! Time for a victory wiggle.';
      case 'thinking':
        return 'Ema: Pondering from my corner.';
      case 'overwhelmed':
        return 'Ema: One small piece at a time.';
      case 'coffee-break':
        return 'Ema: Taking a quiet mug break.';
      case 'sleeping':
        return 'Ema: I found a warm spot for a nap.';
      case 'sad':
        return 'Ema: I’ll keep you company.';
      case 'curious':
        return 'Ema: Ooh, what are we working on?';
      case 'welcome-back':
        return 'Ema: Welcome back. I’ve been minding the pencils.';
      case 'roaming':
        return 'Ema: Taking the scenic route.';
      default:
        return 'Ema: Keeping you company (click to pet, drag to move, double-click to pause)';
    }
  }, [paused, state]);

  return (
    <div
      className="fixed top-0 left-0 z-40 pointer-events-none select-none"
      style={{
        transform: docked && !motion.isDragging
          ? 'translate3d(2px, calc(100dvh - 91px), 0)'
          : `translate3d(${motion.pos.x}px, ${motion.pos.y}px, 0)`,
        transition:
          paused || docked || motion.isDragging || !motion.isFlying
            ? undefined
            : `transform ${motion.durationMs}ms cubic-bezier(0.4, 0, 0.2, 1)`,
      }}
      data-testid="launchpad-pet"
    >
      <div className="relative">
        <ThoughtBubble
          quote={quote}
          visible={quoteVisible}
          onDismiss={onDismissQuote}
          placement={finSidePlacement}
        />
        <button
          type="button"
          {...motion.handlers}
          onClick={handlePetClick}
          onDoubleClick={handleDoubleClick}
          onPointerEnter={onPet}
          className={`lp-pet pointer-events-auto block transition-opacity touch-none focus-visible:outline-2 focus-visible:outline-serene-primary dark:focus-visible:outline-serene-primary-dark ${
            motion.isDragging ? 'cursor-grabbing opacity-90' : 'cursor-grab opacity-95 hover:opacity-100'
          }`}
          style={{
            transform: 'translate3d(0, 0, 0)',
            ...(tier === 'streak-master'
              ? { filter: 'drop-shadow(0 0 6px rgba(245,158,11,.6))' }
              : undefined),
          }}
          aria-label={`Launchpad pet, ${state}. Level ${evolutionLevel}. ${paused ? 'Movement paused' : 'Moving'}. Click to pet, drag to move, double-click to ${paused ? 'resume' : 'pause'} movement`}
          title={`${petStatusMessage}\n${petEvolutionMessage(evolutionLevel)}`}
          aria-pressed={paused}
        >
          <PetSprite
            evolutionLevel={evolutionLevel}
            celebrationSequence={controller.celebrationSequence}
            onCelebrationSettled={controller.settleCelebration}
            paused={paused}
            state={state}
            tier={tier}
            facing={motion.facing}
            isFlying={motion.isFlying}
            isDragging={motion.isDragging}
            isSippingCoffee={state === 'coffee-break'}
            reducedMotion={reducedMotion}
            petted={petted}
          />
        </button>
      </div>
    </div>
  );
}

export const LaunchpadPet = memo(LaunchpadPetComponent);
export default LaunchpadPet;
