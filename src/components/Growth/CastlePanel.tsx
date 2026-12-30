import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChartLineUp, Lightning, CalendarCheck, ArrowLeft, BookOpen, ShoppingBag, Wallet, X, CastleTurret, CheckCircle, MapPin, LockSimple, Coins } from '@phosphor-icons/react';
import { CastleScene, type CastleInspection } from './CastleScene';
import { CastlePartPreview } from './CastlePartPreview';
import {
  BLUEPRINT_PARTS, CASTLE_DISTRICTS, getBlueprintPrice, getBlueprintProgress,
  getBlueprintLockReason, getOwnedBlueprintIds, purchaseBlueprintPart, resolveBlueprintId, type BlueprintPart,
} from '../../utils/castleBlueprint';
import {
  balanceCents, claimMission, getMissionProgress, netWorthCents, recentLedgerEntries,
  remainingMonthlyExemptions, useExemption, type CastleEconomy,
} from '../../utils/castleEconomy';
import { formatDateKey } from '../../utils/gamification';
import { GuideTarget } from '../Common/GuideTarget';

const money = (cents: number) => `${cents < 0 ? '−' : ''}$${(Math.abs(cents) / 100).toFixed(2)}`;
type District = BlueprintPart['district'];
type Category = BlueprintPart['category'] | 'all';
type CastleDialog = 'store' | 'accountability' | 'ledger' | 'energy';
export type CastleOperation = (current: CastleEconomy) => CastleEconomy;
const categories: { id: Category; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'monument', label: 'Monuments' },
  { id: 'fortification', label: 'Fortifications' }, { id: 'decoration', label: 'Decorations' },
  { id: 'companion', label: 'Companions' },
];
const districtSizes = new Map(CASTLE_DISTRICTS.map(({number}) =>
  [number, BLUEPRINT_PARTS.filter(asset => asset.district === number).length]));
const fullCost = BLUEPRINT_PARTS.reduce((units, asset) => units + asset.goalUnits, 0);
const penaltyKinds = new Set(['goal-shortfall', 'missed-commitment', 'replacement-shortfall']);
const ledgerLabels = {
  'goal-shortfall': 'Daily goal shortfall',
  'earning': 'Earnings',
  'missed-commitment': 'Missed commitment',
  'replacement-shortfall': 'Replacement shortfall',
  'asset-purchase': 'Castle purchase',
};

export function CastleStore({ economy, today, onBuy, onSelect, initialPiece }: {
  economy: CastleEconomy;
  today: string;
  initialPiece?: string;
  onBuy: (assetId: string) => void;
  onSelect: (assetId: string) => void;
}) {
  const [district, setDistrict] = useState<District>(() => BLUEPRINT_PARTS.find(part => part.id === initialPiece)?.district ?? 1);
  const [category, setCategory] = useState<Category>('all');
  const [scope, setScope] = useState<'all' | 'available' | 'owned'>('all');
  const storeId = useId();
  const previousPiece = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!initialPiece) return;
    const frame = requestAnimationFrame(() => previousPiece.current?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [initialPiece]);
  const owned = getOwnedBlueprintIds(economy);
  const balance = balanceCents(economy);
  const catalog = BLUEPRINT_PARTS.map(asset => {
    const built = owned.has(asset.id);
    const lock = getBlueprintLockReason(economy, asset, today);
    const price = getBlueprintPrice(asset, economy);
    const state = built ? 'owned' : lock ? 'locked' : balance >= price ? 'available' : 'unaffordable';
    return { asset, built, lock, price, state };
  });
  const districtCounts = CASTLE_DISTRICTS.map(({ number }) => catalog.filter(item => item.asset.district === number && item.built).length);
  const items = catalog.filter(({ asset, state }) => asset.district === district &&
    (category === 'all' || asset.category === category) && (scope === 'all' || scope === state));
  const changeDistrict = (value: District) => {
    setDistrict(value);
    setCategory('all');
    setScope('all');
  };
  const districtLock = catalog.find(item => item.asset.district === district && item.lock)?.lock;

  return (
    <section className="cp-catalog" aria-label="Castle materials">
      <div className="cp-store-tabs" role="tablist" aria-orientation="vertical" aria-label="Castle districts">
        {CASTLE_DISTRICTS.map(({ number, label }, index) => (
          <button key={number} id={`${storeId}-district-${number}`} role="tab" type="button"
            aria-selected={district === number} aria-controls={`${storeId}-panel`} tabIndex={district === number ? 0 : -1}
            className="cp-tab" onClick={() => changeDistrict(number)} onKeyDown={event => {
              const count = CASTLE_DISTRICTS.length;
              const target = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (index + 1) % count
                : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (index + count - 1) % count
                : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : undefined;
              if (target === undefined) return;
              event.preventDefault();
              changeDistrict(CASTLE_DISTRICTS[target].number);
              event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[target]?.focus();
            }}>
            <span className="cp-chapter" aria-hidden="true">{['I','II','III','IV','V'][index]}</span>
            <span>{label}</span><small>{districtCounts[index]}/{districtSizes.get(number)}</small>
          </button>
        ))}
      </div>
      <div className="cp-stock">
        <div className="cp-stock-head">
          <h3>{CASTLE_DISTRICTS[district-1].label}</h3>
          <select className="cp-mobile-district" aria-label="Castle district" value={district} onChange={event => changeDistrict(Number(event.target.value) as District)}>
            {CASTLE_DISTRICTS.map(({number, label}, index) => (
              <option key={number} value={number}>{number}. {label} ({districtCounts[index]}/{districtSizes.get(number)})</option>
            ))}
          </select>
          <select className="cp-mobile-category" aria-label="Piece category" value={category} onChange={event => setCategory(event.target.value as Category)}>
            {categories.map(item => <option key={item.id} value={item.id}>{item.id === 'all' ? 'All types' : item.label}</option>)}
          </select>
          <select aria-label="Filter by availability" value={scope} onChange={event => setScope(event.target.value as typeof scope)}>
            <option value="all">All pieces</option>
            <option value="available">Can build now</option>
            <option value="owned">Owned</option>
          </select>
        </div>
        {districtLock && <p className="cp-lock"><LockSimple size={16} />{districtLock}</p>}
        <div className="cp-category-filter" role="group" aria-label="Asset categories">
          {categories.map(item => (
            <button key={item.id} type="button" className="cp-tab" aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.label}</button>
          ))}
        </div>
        <div className="cp-store-grid" key={district + category + scope} id={`${storeId}-panel`} role="tabpanel" aria-labelledby={`${storeId}-district-${district}`}>
          {items.map(({ asset, built, lock, price, state }) => {
            const companion = asset.category === 'companion';
            const action = built ? 'Select' : lock ? 'Locked'
              : state === 'unaffordable' ? `Need ${money(price - balance)}` : companion ? 'Adopt' : 'Buy';
            return (
              <article key={asset.id} data-state={state} data-asset={asset.id} className="cp-item-card"
                ref={asset.id === initialPiece ? previousPiece : undefined} data-located={asset.id === initialPiece || undefined}>
                <button type="button" className="cp-item-icon" aria-label={`Locate ${asset.label} on the castle`} title="Locate on castle" onClick={() => onSelect(asset.id)}>
                  <CastlePartPreview assetId={asset.id} label={asset.label} />
                  <MapPin size={16} aria-hidden="true"/>
                </button>
                <h3 className="cp-item-name">{asset.label}</h3>
                <p className="cp-item-lore">{asset.lore}</p>
                <div className="cp-item-price">{built ? <><CheckCircle size={16}/> Built</> : <><Coins size={16}/>{money(price)}</>}</div>
                <div className="cp-item-actions">
                  <button type="button" className="cp-btn cp-btn-emerald" disabled={!built && state !== 'available'}
                    aria-label={`${action} · ${asset.label}`} onClick={() => built ? onSelect(asset.id) : onBuy(asset.id)}>{action}</button>
                </div>
              </article>
            );
          })}
          {!items.length && <p className="cp-empty">No matching pieces in this district. <button type="button" onClick={() => changeDistrict(district)}>Clear filters</button></p>}
        </div>
      </div>
    </section>
  );
}

export function CastlePanel({
  economy, today, currentStreak = 0, onBack, onEarlierGrowth, onChange,
  onDailyReview, treasuryRequest = 0, onTreasuryOpened, energyContent,
}: {
  economy: CastleEconomy;
  today: string;
  currentStreak?: number;
  onBack?: () => void;
  onEarlierGrowth?: () => void;
  onChange: (operation: CastleOperation, onFailure: (message: string) => void) => void;
  onDailyReview?: () => void;
  treasuryRequest?: number;
  onTreasuryOpened?: () => void;
  energyContent?: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const [error, setError] = useState('');
  const [selectedPiece, setSelectedPiece] = useState<string>();
  const [inspection, setInspection] = useState<CastleInspection>();
  const [activeDialog, setActiveDialog] = useState<CastleDialog | null>(null);
  const [exemptionDay, setExemptionDay] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();
  const sceneRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (treasuryRequest > 0) {
      setActiveDialog('accountability');
      onTreasuryOpened?.();
    }
  }, [treasuryRequest, onTreasuryOpened]);

  useEffect(() => {
    if (!menuOpen) return;
    const outside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menuOpen]);

  const owned = useMemo(() => getOwnedBlueprintIds(economy), [economy]);
  const ownedIds = useMemo(() => [...owned], [owned]);
  const progress = getBlueprintProgress(economy, today);
  const total = BLUEPRINT_PARTS.length;
  const originalComplete = BLUEPRINT_PARTS.every(part => part.district === 5 || owned.has(part.id));
  const completion = Math.round(progress.ownedCount / total * 100);
  const balance = balanceCents(economy);
  const castleValue = economy.assets.reduce((sum, asset) => sum + asset.priceCents, 0);
  const netWorth = netWorthCents(economy);
  const historicalAssets = economy.assets.filter(asset => resolveBlueprintId(asset.id) !== asset.id);
  const goal = economy.goalChanges.filter(change => change.effectiveOn <= today).at(-1)?.amountCents ?? economy.goalCents;
  const todayEntries = economy.ledger.filter(entry => entry.date === today);
  const earned = todayEntries.filter(entry => entry.kind === 'earning').reduce((sum, entry) => sum + entry.amountCents, 0);
  const penalties = todayEntries.filter(entry => penaltyKinds.has(entry.kind)).reduce((sum, entry) => sum - entry.amountCents, 0);
  const todayIsOpen = today >= economy.activatedOn && !todayEntries.some(entry => entry.kind === 'goal-shortfall');
  const exempt = economy.exemptDays.includes(today);
  const exemptions = remainingMonthlyExemptions(economy, today);
  const mission = economy.missions.find(item => item.date === today);
  const missionProgress = mission && getMissionProgress(economy, mission);
  const recentLedger = activeDialog === 'ledger'
    ? recentLedgerEntries(economy, today).slice().reverse().sort((a, b) => b.date.localeCompare(a.date))
    : [];

  useEffect(() => {
    if (activeDialog && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [activeDialog]);

  const openDialog = (next: CastleDialog) => {
    setError('');
    setActiveDialog(next);
  };
  const closeDialog = () => dialog.current?.close();
  const changeToday = (operation: CastleOperation) => {
    setError('');
    onChange(current => {
      if (today !== formatDateKey(new Date())) throw new Error('The day has changed. Please wait for today’s view to update.');
      return operation(current);
    }, setError);
  };
  const inspect = (assetId: string) => {
    setInspection(previous => ({ assetId, request: (previous?.request ?? 0) + 1 }));
    closeDialog();
    sceneRef.current?.focus({ preventScroll: true });
  };
  const buy = (id: string) => {
    const operation = (current: CastleEconomy) => {
      if (today !== formatDateKey(new Date())) throw new Error('The day has changed. Please wait for today’s view to update.');
      return purchaseBlueprintPart(current, id, today);
    };
    try {
      operation(economy);
      setError('');
      onChange(operation, setError);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not complete this purchase.');
    }
  };

  const storeButton = (
    <button type="button" className="cp-btn cp-store-trigger" aria-haspopup="dialog" onClick={() => openDialog('store')}>
      <ShoppingBag size={18} aria-hidden="true" /> Store
    </button>
  );

  return (
    <section className="castle-panel" aria-label="Your castle">
      <header className="cp-header">
        <div className="cp-title-row">
          {onBack && (
            <GuideTarget id="header.brand" hoverLabel="Dashboard">
              <button type="button" className="cp-btn" onClick={onBack} aria-label="Back to dashboard">
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
            </GuideTarget>
          )}
          <div className="cp-title-group">
            <h1 className="cp-title">My Castle</h1>
            <div className="cp-build-count" aria-live="polite">
              <span>{progress.ownedCount} of {total} built</span>
              <span className="cp-mini-meter"><span style={{width:`${completion}%`}} /></span>
            </div>
          </div>
        </div>
        <div className="cp-menu" ref={menuRef} onBlur={event => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) setMenuOpen(false);
        }}>
          <button ref={menuButton} type="button" className="cp-menu-toggle"
            aria-label={menuOpen ? 'Close castle menu' : 'Open castle menu'}
            aria-expanded={menuOpen} aria-controls={menuId}
            onClick={() => setMenuOpen(value => !value)}>
            <span className="cp-menu-icon" aria-hidden="true"><span /><span /><span /></span>
          </button>
          <nav id={menuId} className="cp-menu-panel" aria-label="Castle actions" inert={!menuOpen}
            data-open={menuOpen} onClick={event => {
              if ((event.target as HTMLElement).closest('button')) { setMenuOpen(false); menuButton.current?.focus(); }
            }}>
            <GuideTarget id="castle.store" hoverLabel="Construction store">{storeButton}</GuideTarget>
            {onEarlierGrowth && <button type="button" className="cp-btn" onClick={onEarlierGrowth}><ChartLineUp size={18} aria-hidden="true" /> XP Progress</button>}
            {energyContent && <button type="button" className="cp-btn" aria-haspopup="dialog" onClick={() => openDialog('energy')}><Lightning size={18} aria-hidden="true" /> Energy</button>}
            <button type="button" className="cp-btn" aria-haspopup="dialog" onClick={() => openDialog('accountability')}><Wallet size={18} aria-hidden="true" /> Accountability</button>
            <button type="button" className="cp-btn" aria-haspopup="dialog" onClick={() => openDialog('ledger')}><BookOpen size={18} aria-hidden="true" /> Ledger</button>
            {onDailyReview && <GuideTarget id="castle.reflection" hoverLabel="Daily review"><button type="button" className="cp-btn" onClick={onDailyReview}><CalendarCheck size={18} aria-hidden="true" /> Daily review</button></GuideTarget>}
          </nav>
        </div>
      </header>

      <div className="cp-hero-scene" ref={sceneRef} tabIndex={-1} role="region" aria-label="Castle view">
        <GuideTarget id="castle.hero" className="cp-scene-target">
          <CastleScene ownedIds={ownedIds} inspection={inspection} onSelection={setSelectedPiece} />
        </GuideTarget>
      </div>

      {activeDialog && (
        <dialog ref={dialog} className="cp-dialog" data-panel={activeDialog} aria-labelledby={dialogTitleId}
          onClose={() => { setActiveDialog(null); setExemptionDay(undefined); }}>
          <header className="cp-dialog-header">
            <div>
              <h2 id={dialogTitleId}>
                {activeDialog === 'store' ? <CastleTurret /> : activeDialog === 'ledger' ? <BookOpen /> : activeDialog === 'accountability' ? <Wallet /> : null}{activeDialog === 'store' ? 'Construction store' : activeDialog === 'ledger' ? 'Ledger' : activeDialog === 'energy' ? 'Energy' : 'Accountability'}</h2>
              {activeDialog === 'store' && <p className="cp-muted">Available <strong className="cp-money-cash">{money(balance)}</strong> &middot; {progress.ownedCount} of {total} built</p>}
            </div>
            <button type="button" className="cp-btn cp-close" onClick={closeDialog} aria-label="Close window"><X size={20} /></button>
          </header>
          {error && <p role="alert" className="cp-error">{error}</p>}
          <div className="cp-dialog-body">
            {activeDialog === 'energy' && energyContent}
            {activeDialog === 'store' && (
              <CastleStore economy={economy} today={today} initialPiece={selectedPiece} onBuy={buy} onSelect={inspect} />
            )}
            {activeDialog === 'accountability' && <>
              <div className="cp-metrics-bar">
                <GuideTarget id="castle.finances" hoverLabel="Castle Treasury" className="w-full">
                  <div className="cp-financial" aria-label={progress.complete ? 'Castle Portfolio' : 'Financial summary'}>
                    <div className="cp-fin-item"><span className="cp-fin-label">Cash</span><span className="cp-fin-value cp-money-cash">{money(balance)}</span></div>
                    <div className="cp-fin-item"><span className="cp-fin-label">Castle</span><span className="cp-fin-value cp-money-castle">{money(castleValue)}</span></div>
                    <div className="cp-fin-item"><span className="cp-fin-label">Net worth</span><span className="cp-fin-value cp-money-net">{money(netWorth)}</span></div>
                  </div>
                </GuideTarget>
                <GuideTarget id="castle.dailyStrip" hoverLabel="Daily momentum" className="w-full">
                  <div className="cp-daily-strip" aria-label="Daily summary">
                    <div className="cp-strip-item"><div className="cp-strip-label">Daily Goal</div><div className="cp-strip-value">{money(Math.min(goal, earned))} / {money(goal)}</div><div className="cp-strip-sub">{earned >= goal ? 'Goal reached' : `${money(goal - earned)} to go`}</div></div>
                    <div className="cp-strip-item"><div className="cp-strip-label">Streak</div><div className="cp-strip-value">{currentStreak}</div><div className="cp-strip-sub">{currentStreak === 1 ? 'day' : 'days'}</div></div>
                    <div className="cp-strip-item"><div className="cp-strip-label">Today’s Earnings</div><div className="cp-strip-value cp-green">{money(earned)}</div><div className="cp-strip-sub">Credited today</div></div>
                    <div className="cp-strip-item"><div className="cp-strip-label">Penalties</div><div className="cp-strip-value cp-red">{money(penalties)}</div><div className="cp-strip-sub">Deductions today</div></div>
                    <div className="cp-strip-item"><div className="cp-strip-label">Debt</div><div className="cp-strip-value">{money(Math.max(0, -balance))}</div><div className="cp-strip-sub">{balance < 0 ? 'Negative balance' : 'No debt'}</div></div>
                  </div>
                </GuideTarget>
              </div>
              <section className="cp-card cp-blueprint-progress" aria-label="Castle progress details">
                <h3>{progress.complete ? 'Castle Complete' : 'Castle Progress'}</h3>
                {originalComplete && <p className="cp-founders"><CastleTurret size={20}/> Original stronghold complete &middot; 120 pieces</p>}
                <div className="cp-journey-counts"><strong>{progress.qualifyingDays} discipline days</strong><strong>{progress.ownedCount}/{total} elements</strong></div>
                <div className="cp-progress-bar" role="progressbar" aria-label="Castle progress" aria-valuemax={total} aria-valuenow={progress.ownedCount}><span style={{ width: `${completion}%` }} /></div>
                <details className="cp-progress-details">
                  <summary>How progress works</summary>
                  <p>Build in any order within an open district. Owning 18 assets in a district opens the next one.</p>
                  <p>The full blueprint costs {money(economy.goalCents * fullCost)}, or {fullCost} times your starting daily goal of {money(economy.goalCents)}.</p>
                </details>
              </section>
              <section className="cp-card cp-work" aria-label="Daily exemptions">
                <h3>Daily exemptions</h3>
                <p className="cp-muted" aria-live="polite">{exempt ? 'Today is exempt. Today’s penalties are waived, and you can still earn.' : 'An exemption waives today’s missed commitments and goal shortfall.'} {exemptions} of 3 left this month.</p>
                {!exempt && todayIsOpen && exemptions > 0 && (exemptionDay === today ? (
                  <div className="cp-commit-controls" role="group" aria-label="Confirm today's exemption">
                    <button type="button" className="cp-btn cp-btn-emerald" onClick={() => changeToday(current => useExemption(current, today, today))}>Use one exemption today</button>
                    <button type="button" className="cp-btn" onClick={() => setExemptionDay(undefined)}>Cancel</button>
                  </div>
                ) : <button type="button" className="cp-btn cp-work-action" onClick={() => setExemptionDay(today)}>Exempt today</button>)}
              </section>
              {mission && missionProgress && (
                <section className="cp-card cp-work" aria-label="Optional mission">
                  <h3>Optional mission</h3>
                  <p className="cp-muted">Reflect on at least {mission.requiredTasks} commitments earning {money(mission.targetCents)} total today to unlock a {money(mission.bonusCents)} bonus.</p>
                  <p aria-live="polite">{mission.claimed ? `Claimed ${money(mission.bonusCents)}` : `${missionProgress.taskCount} of ${mission.requiredTasks} commitments · ${money(missionProgress.valueCents)} of ${money(mission.targetCents)}`}</p>
                  {!mission.claimed && <button type="button" className="cp-btn cp-btn-emerald cp-work-action" disabled={!todayIsOpen || !missionProgress.ready} onClick={() => changeToday(current => claimMission(current, mission.id, today))}>Claim {money(mission.bonusCents)}</button>}
                </section>
              )}
            </>}
            {activeDialog === 'ledger' && <>
              <div className="cp-balance"><span>Current balance</span><strong>{money(balance)}</strong></div>
              <h3 className="cp-ledger-heading">Last 30 days</h3>
              {recentLedger.length ? <ul className="cp-work-list cp-ledger">
                {recentLedger.map(entry => <li key={entry.id}><time dateTime={entry.date}>{entry.date}</time><span>{entry.kind === 'asset-purchase'
                  ? economy.assets.find(asset => entry.id === 'asset:' + asset.id)?.label ?? ledgerLabels[entry.kind]
                  : ledgerLabels[entry.kind]}</span><strong className={entry.amountCents < 0 ? 'cp-red' : 'cp-green'}>{money(entry.amountCents)}</strong></li>)}
              </ul> : <p className="cp-muted">No entries in the past month.</p>}
              {historicalAssets.length > 0 && (
                <details><summary>Historical assets ({historicalAssets.length})</summary>
                  <ul className="cp-work-list">{historicalAssets.map(asset => {
                    const current = BLUEPRINT_PARTS.find(part => part.id === resolveBlueprintId(asset.id));
                    return <li key={asset.id}><span>{asset.label}{current && <small className="cp-historical-match">{current.label} in the current castle</small>}</span><strong>{money(asset.priceCents)}</strong></li>;
                  })}</ul>
                </details>
              )}
            </>}
          </div>
        </dialog>
      )}
    </section>
  );
}
