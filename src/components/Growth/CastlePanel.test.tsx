import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { CastlePanel, CastleStore } from './CastlePanel';
import { CASTLE_CATALOG } from './castleCatalog';
import { BLUEPRINT_PARTS, purchaseBlueprintPart } from '../../utils/castleBlueprint';
import { activateEconomy, recordEarning, type CastleEconomy } from '../../utils/castleEconomy';

const day = '2026-11-10';
const base = activateEconomy(5000, day);
const render = (economy: CastleEconomy) => renderToStaticMarkup(
  <CastlePanel economy={economy} today={day} currentStreak={7} onChange={() => {}} />,
);
const renderStore = (economy: CastleEconomy) => renderToStaticMarkup(
  <CastleStore economy={economy} today={day} onBuy={() => {}} onSelect={() => {}} />,
);

test('opens with a castle view and a Store button, with the catalog closed', () => {
  const view = render(base);
  assert.match(view, /aria-label="Castle view"/);
  assert.doesNotMatch(view, /Castle building encouragement|data-expression="welcoming"/);
  assert.match(view, /aria-haspopup="dialog"[^>]*>.*? Store<\/button>/);
  assert.doesNotMatch(view, /<dialog|data-asset=|Financial summary|Daily summary/);
});

test('exposes XP progress and energy from the castle header', () => {
  const view = renderToStaticMarkup(
    <CastlePanel economy={base} today={day} onChange={() => {}} onEarlierGrowth={() => {}}
      energyContent={<p>Energy summary</p>} />,
  );
  assert.match(view, /<nav[^>]*class="cp-menu-panel"[^>]*inert=""[^>]*>.*?XP Progress.*?Energy/);
  assert.doesNotMatch(view, /View earlier XP progress/);
  assert.doesNotMatch(view, /Energy summary/);
});

test('browses five districts and filters the first district by category', () => {
  const empty = renderStore(base);
  assert.equal((empty.match(/data-asset="blueprint-v2-/g) ?? []).length, 30);
  assert.equal((empty.match(/role="tab"/g) ?? []).length, 5);
  for (const label of ['Monuments', 'Fortifications', 'Decorations', 'Companions', 'Construction preview']) {
    assert.ok(empty.includes(label), label);
  }
  assert.match(empty, /Need \$\d+\.\d{2}/);
  assert.match(empty, /Celestial Heights/);
  assert.match(empty, /cp-item-lore/);
});

test('funded players can build in the first district, and ownership projects into the scene', () => {
  const funded = recordEarning(base, 'grant', day, 1_000_000);
  const asset = BLUEPRINT_PARTS[1];
  assert.match(renderStore(funded), /data-state="available"/);
  const bought = purchaseBlueprintPart(funded, asset.id, day);
  assert.match(render(bought), /data-built-count="1"/);
  assert.match(renderStore(bought), /data-state="owned"/);
  assert.ok(renderStore(bought).includes(`aria-label="Select · ${asset.label}"`));
});

test('legacy investments represent owned castle pieces', () => {
  const legacy = render({ ...base, assets: [...CASTLE_CATALOG] });
  assert.match(legacy, /data-built-count="7"/);
});

test('returning to a located piece opens its district and respects construction locks', () => {
  const store = renderToStaticMarkup(
    <CastleStore economy={base} today={day} initialPiece="blueprint-v2-124" onBuy={() => {}} onSelect={() => {}} />,
  );
  assert.match(store, /aria-label="Castle district"/);
  assert.match(store, /aria-label="Piece category"/);
  assert.match(store, /Own 18 more assets in Royal Sanctuary/);
  assert.match(store, /data-state="locked" data-asset="blueprint-v2-124"[^>]*data-located="true"/);
  assert.match(store, /aria-label="Locate Solstice Tower on the castle"/);
  assert.equal((store.match(/data-asset="blueprint-v2-/g) ?? []).length, 20);
});

test('completed castles keep the full scene and the Store entry point', () => {
  const economy = {
    ...base,
    assets: BLUEPRINT_PARTS.map(part => ({ id: part.id, label: part.label, priceCents: 5000 * part.goalUnits })),
  };
  const full = render(economy);
  assert.match(full, /data-built-count="140"/);
  assert.match(full, / Store<\/button>/);
  const store = renderStore(economy);
  assert.equal((store.match(/<small>30\/30<\/small>/g) ?? []).length, 4);
  assert.match(store, /<small>20\/20<\/small>/);
  assert.match(store, /Celestial Heights \(20\/20\)/);
});
