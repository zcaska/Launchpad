import {
  generateCandidatePool,
  scoreCandidate,
  recordApproval,
  recordRejection,
  getRankedRecommendations,
  buildReadingLibraries,
  rankReadingSources,
  recordSuggestionShown,
  SUGGESTION_HISTORY_LIMIT,
} from './recommender';
import { DEFAULT_INITIAL_PREFERENCES } from '../data/seedData';
import { RecommendationCandidate } from '../types';

let failures = 0;

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ Assertion FAILED: ${message}`);
    failures++;
  } else {
    console.log(`✅ ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string) {
  if (actual !== expected) {
    console.error(`❌ Assertion FAILED: ${message} (expected ${expected}, got ${actual})`);
    failures++;
  } else {
    console.log(`✅ ${message}`);
  }
}

console.log('--- Testing recommender.ts ---');

{
  const prefs = {
    ...DEFAULT_INITIAL_PREFERENCES,
    categoryWeights: { Academia: 10000, Economics: 10000 },
    recentShown: [],
  };
  const libraries = buildReadingLibraries();
  const all = [...libraries.light, ...libraries.long];
  for (const [mode, sources] of Object.entries(libraries)) {
    const publishers = new Set(sources.map(source => new URL(source.url!).hostname.replace(/^www\./, '')));
    assert(publishers.size >= 120, `${mode} offers at least 120 distinct source domains (got ${publishers.size})`);
    assert(sources.every(source => source.title.trim() && !source.url?.includes('#') && source.durationEstimateMinutes > 0),
      `${mode} sources have a name, a usable reading estimate and a direct destination`);
  }
  assert(all.length <= SUGGESTION_HISTORY_LIMIT, 'History covers both built-in libraries');
  assertEqual(new Set(all.map(item => item.id)).size, all.length, 'Unique stable source IDs');
  assertEqual(new Set(all.map(item => item.url)).size, all.length, 'No duplicate destinations across libraries');
  assert(all.every(item => item.kind === 'web' && item.url?.startsWith('https://') && item.recurrence === 'ongoing'
    && item.description && item.category), 'Sources are ongoing collections with topic and description');
  assert(libraries.light.every(item => item.readingMode === 'light' && item.durationEstimateMinutes <= 5)
    && libraries.long.every(item => item.readingMode === 'long' && item.durationEstimateMinutes > 5),
    'Short and long sources are kept separate even under strong academic preferences');

  const first = libraries.light[0];
  const before = JSON.stringify(prefs);
  const rejected = recordRejection(prefs, first, 'morning');
  assert(rankReadingSources(libraries.light, rejected, 'morning')[libraries.light.length - 1].id === first.id,
    'Rejected sources are suppressed even for favourite subjects');
  recordApproval(prefs, first, 'morning');
  assertEqual(JSON.stringify(prefs), before, 'Feedback does not mutate previous time preferences');

  let history: typeof DEFAULT_INITIAL_PREFERENCES = prefs;
  const shown = new Set<string>();
  for (let i = 0; i < Math.max(libraries.light.length, libraries.long.length); i++) {
    for (const sources of [libraries.light, libraries.long]) {
      if (i >= sources.length) continue;
      const next = rankReadingSources(sources, history, 'morning')[0];
      shown.add(next.id);
      history = recordSuggestionShown(history, next.id);
    }
  }
  assertEqual(shown.size, all.length, 'Alternating modes visits all sources without repeats');
  for (const sources of [libraries.light, libraries.long]) {
    const recycled = rankReadingSources(sources, history, 'morning')[0];
    const lastTen = history.recentShown?.filter(item => sources.some(source => source.id === item.id)).slice(0, 10);
    assert(!lastTen?.some(entry => entry.id === recycled.id), 'After rotation older sources return first');
  }
  assertEqual(history.rejectionsCount, prefs.rejectionsCount, 'Browsing is neutral');
  const personal = buildReadingLibraries([5, 6].map(minutes => ({
    title: 'Personal', id: String(minutes), url: 'https://example.com/' + minutes, durationEstimateMinutes: minutes, tags: [],
  })));
  assert(personal.light.some(item => item.id === 'personal:5') && personal.long.some(item => item.id === 'personal:6'),
    'Personal source duration selects the library');
}

// 1. Candidate pool generation
{
  const pool = generateCandidatePool();
  assert(pool.length >= 130, `Candidate pool has at least 130 items (got ${pool.length})`);

  const hasHackerNews = pool.some((c) => c.url?.includes('news.ycombinator.com'));
  assert(hasHackerNews, 'Candidate pool includes Hacker News');

  const hasLobsters = pool.some((c) => c.url?.includes('lobste.rs'));
  assert(hasLobsters, 'Candidate pool includes Lobste.rs');

  const hasFinance = pool.some((c) => (c.category === 'Finance' || c.tags.includes('Finance')) && (c.url?.includes('bloomberg.com') || c.title.includes('Levine') || c.title.includes('Damodaran')));
  assert(hasFinance, 'Candidate pool includes top finance journals/memos (Matt Levine, Damodaran, FT)');

  const hasEconomics = pool.some((c) => (c.category === 'Economics' || c.tags.includes('Economics')) && (c.url?.includes('marginalrevolution.com') || c.url?.includes('voxeu.org') || c.url?.includes('nber.org')));
  assert(hasEconomics, 'Candidate pool includes economics research & analysis (Marginal Revolution, VoxEU, NBER)');

  const hasInvestigativeNews = pool.some((c) => (c.category === 'Journalism' || c.tags.includes('Journalism')) && (c.url?.includes('propublica.org') || c.url?.includes('reuters.com') || c.url?.includes('restofworld.org')));
  assert(hasInvestigativeNews, 'Candidate pool includes investigative journalism (ProPublica, Reuters, Rest of World)');

  const hasUniversityCourses = pool.some((c) => (c.category === 'Academia' || c.tags.includes('Courseware')) && (c.url?.includes('ocw.mit.edu') || c.url?.includes('oyc.yale.edu') || c.url?.includes('edx.org')));
  assert(hasUniversityCourses, 'Candidate pool includes university open courseware (MIT OCW, Yale, edX)');

  const hasPhilosophy = pool.some((c) => (c.category === 'Philosophy' || c.tags.includes('Philosophy')) && (c.url?.includes('plato.stanford.edu') || c.url?.includes('philosophybites.com') || c.url?.includes('dailynous.com')));
  assert(hasPhilosophy, 'Candidate pool includes philosophy & ethics (Stanford Encyclopedia, Philosophy Bites)');

  const hasLiterature = pool.some((c) => (c.category === 'Literature' || c.tags.includes('Literature')) && (c.url?.includes('theparisreview.org') || c.url?.includes('lithub.com') || c.url?.includes('fivebooks.com')));
  assert(hasLiterature, 'Candidate pool includes literature & book groups (Paris Review, LitHub, Five Books)');

  const hasPsychology = pool.some((c) => (c.category === 'Psychology' || c.tags.includes('Psychology')) && (c.url?.includes('psyche.co') || c.url?.includes('greatergood.berkeley.edu') || c.url?.includes('behavioralscientist.org')));
  assert(hasPsychology, 'Candidate pool includes psychology & human behavior (Psyche, Greater Good, Behavioral Scientist)');

  const hasResearchReports = pool.some((c) => (c.category === 'Research' || c.tags.includes('Reports')) && (c.url?.includes('pewresearch.org') || c.url?.includes('ourworldindata.org') || c.url?.includes('brookings.edu') || c.url?.includes('rand.org')));
  assert(hasResearchReports, 'Candidate pool includes macro research & reports (Pew, Our World in Data, Brookings, RAND)');

  const hasAudioFocus = pool.some((c) => c.category === 'Focus' && (c.tags.includes('Audio') || c.url?.includes('mynoise.net')));
  assert(hasAudioFocus, 'Candidate pool includes audio focus tools (myNoise / flow soundscapes)');

  const hasFrogSprint = pool.some((c) => c.title.toLowerCase().includes('frog'));
  assert(hasFrogSprint, 'Candidate pool includes "Eat the Frog" micro-sprint');

  const hasTwoMinuteSweep = pool.some((c) => c.title.toLowerCase().includes('2-minute'));
  assert(hasTwoMinuteSweep, 'Candidate pool includes 2-minute rule sprint');

  const hasSighHabit = pool.some((c) => c.id === 'sug-physiological-sigh');
  assert(hasSighHabit, 'Candidate pool includes physiological sigh reset');

  const hasBookHabit = pool.some((c) => c.title.toLowerCase().includes('book') && c.kind === 'habit');
  assert(hasBookHabit, 'Candidate pool includes offline physical book habit');

  const hasMailHabit = pool.some((c) => c.title.toLowerCase().includes('mail'));
  assert(hasMailHabit, 'Candidate pool includes mail habit');
}

// 2. Candidate scoring
{
  const testCandidate: RecommendationCandidate = {
    id: 'test-1',
    title: 'Test Web Candidate',
    url: 'https://example.com',
    kind: 'web',
    category: 'Reading',
    tags: ['Reading', 'Essays'],
    durationEstimateMinutes: 15,
    sourceType: 'curated_web',
    rationale: 'Test rationale',
  };

  const initialScore = scoreCandidate(testCandidate, DEFAULT_INITIAL_PREFERENCES, 'evening');
  assert(initialScore > 0, 'Candidate receives positive baseline score');

  // Candidate with matching preference gets higher score
  const boostedPrefs = {
    ...DEFAULT_INITIAL_PREFERENCES,
    tagWeights: {
      ...DEFAULT_INITIAL_PREFERENCES.tagWeights,
      Reading: 10,
    },
  };
  const boostedScore = scoreCandidate(testCandidate, boostedPrefs, 'evening');
  assert(boostedScore > initialScore, 'Tag weight boost elevates candidate score');

  // Candidate with recent rejection gets severe penalty
  const rejectedPrefs = {
    ...DEFAULT_INITIAL_PREFERENCES,
    recentRejections: [{ id: 'test-1', timestamp: Date.now() }],
  };
  const rejectedScore = scoreCandidate(testCandidate, rejectedPrefs, 'evening');
  assert(rejectedScore < 0, 'Recently rejected candidate receives severe penalty');
}

// 3. Record approval
{
  const testCandidate: RecommendationCandidate = {
    id: 'test-approve',
    title: 'Approved Candidate',
    url: 'https://longform.org',
    kind: 'web',
    category: 'Reading',
    tags: ['Reading', 'Essays'],
    durationEstimateMinutes: 20,
    sourceType: 'curated_web',
    rationale: 'Test',
  };

  const nextPrefs = recordApproval(DEFAULT_INITIAL_PREFERENCES, testCandidate, 'evening');
  assertEqual(nextPrefs.approvalsCount, DEFAULT_INITIAL_PREFERENCES.approvalsCount + 1, 'Increments approvalsCount');
  assert((nextPrefs.tagWeights['Reading'] || 0) >= (DEFAULT_INITIAL_PREFERENCES.tagWeights['Reading'] || 0), 'Boosts tag weight for Reading');
}

// 4. Record rejection
{
  const testCandidate: RecommendationCandidate = {
    id: 'test-reject',
    title: 'Rejected Candidate',
    kind: 'habit',
    category: 'Offline',
    tags: ['Offline'],
    durationEstimateMinutes: 10,
    sourceType: 'habit_idea',
    rationale: 'Test',
  };

  const nextPrefs = recordRejection(DEFAULT_INITIAL_PREFERENCES, testCandidate, 'morning');
  assertEqual(nextPrefs.rejectionsCount, DEFAULT_INITIAL_PREFERENCES.rejectionsCount + 1, 'Increments rejectionsCount');
  assert(nextPrefs.recentRejections.some((r) => r.id === 'test-reject'), 'Adds candidate to recentRejections');
}

// 5. Ranking
{
  const pool = generateCandidatePool();
  const ranked = getRankedRecommendations(pool, DEFAULT_INITIAL_PREFERENCES, 'morning', 1);
  assertEqual(ranked.length, 1, 'Returns top recommendation');
  assert(Boolean(ranked[0].title), 'Ranked candidate has a valid title');
}

// Rotation survives serialization, does not teach a dislike, and works for exhausted small pools.
{
  const pool = generateCandidatePool().slice(0, 3);
  const now = Date.now();
  let prefs = recordSuggestionShown(DEFAULT_INITIAL_PREFERENCES, pool[0].id, now - 1000);
  prefs = recordSuggestionShown(prefs, pool[1].id, now);
  prefs = JSON.parse(JSON.stringify(prefs));
  assertEqual(getRankedRecommendations(pool, prefs)[0].id, pool[2].id, 'Unseen candidate wins after reloading display history');
  prefs = recordSuggestionShown(prefs, pool[2].id, now + 1);
  assertEqual(getRankedRecommendations(pool, prefs)[0].id, pool[0].id, 'Exhausted pool recycles least recently shown item');
  assertEqual(prefs.rejectionsCount, DEFAULT_INITIAL_PREFERENCES.rejectionsCount, 'Display tracking does not count as rejection');
  prefs = recordSuggestionShown(prefs, pool[0].id, now + 2);
  assertEqual(prefs.recentShown?.filter(item => item.id === pool[0].id).length, 1, 'Display history deduplicates repeated items');
  for (let i = 0; i < SUGGESTION_HISTORY_LIMIT + 1; i++) prefs = recordSuggestionShown(prefs, `history-${i}`);
  assertEqual(prefs.recentShown?.length, SUGGESTION_HISTORY_LIMIT, 'Display history remains bounded');
  const boosted = { ...DEFAULT_INITIAL_PREFERENCES, categoryWeights: { [pool[0].category || '']: 10000 }, recentShown: [{ id: pool[0].id, timestamp: now }] };
  assert(getRankedRecommendations(pool, boosted)[0].id !== pool[0].id, 'Strong learned weight cannot immediately repeat a shown item');
}

{
  const oneTime: RecommendationCandidate = { ...generateCandidatePool()[0], id: 'bounded-test', recurrence: 'one-time' };
  const ongoing: RecommendationCandidate = { ...oneTime, id: 'ongoing-test', recurrence: 'ongoing' };
  const completed = { [oneTime.id]: 123, [ongoing.id]: 123 };
  const ranked = getRankedRecommendations([oneTime, ongoing], DEFAULT_INITIAL_PREFERENCES, 'morning', 10, completed);
  assert(!ranked.some(item => item.id === oneTime.id), 'Completed bounded experience stays out of recommendations');
  assert(ranked.some(item => item.id === ongoing.id), 'Ongoing resource remains repeatable');
  assertEqual(getRankedRecommendations([oneTime], DEFAULT_INITIAL_PREFERENCES, 'morning', 1, {})[0].id, oneTime.id, 'Marking unfinished restores bounded experience');
  assertEqual(getRankedRecommendations([oneTime], DEFAULT_INITIAL_PREFERENCES, 'morning', 1, completed).length, 0, 'Completed experiences do not recycle when pool exhausted');
}

console.log('------------------------------------');
if (failures === 0) {
  console.log('🎉 ALL RECOMMENDER TESTS PASSED SUCCESSFULLY!');
  process.exit(0);
} else {
  console.error(`💥 ${failures} assertion(s) failed.`);
  process.exit(1);
}
