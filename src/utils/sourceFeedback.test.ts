import assert from 'node:assert/strict';
import { DEFAULT_INITIAL_PREFERENCES } from '../data/seedData';
import type { RecommendationCandidate } from '../types';
import { buildReadingLibraries, rankReadingSources } from './recommender';
import { normalizePersonalSources } from './personalSources';
import { availableReadingSources, loadSourceFeedback, markSourceFeedback, normalizeSourceFeedback, saveSourceFeedback, sourceKey, sourceUrlKey, type SourceFeedback } from './sourceFeedback';

const source = (id: string, url: string, category = 'Economics'): RecommendationCandidate => ({
  id, url, category, title: id, tags: [category], durationEstimateMinutes: 5,
  sourceType: 'curated_web', rationale: '', readingMode: 'light',
});
const original = 'https://example.com/read?article=42&utm_source=news&fbclid=abc#chapter-2';
assert.equal(sourceUrlKey(original), 'https://example.com/read?article=42#chapter-2');
assert.notEqual(sourceUrlKey(original), sourceUrlKey('https://example.com/read?article=43#chapter-2'));
assert.notEqual(sourceUrlKey(original), sourceUrlKey('https://example.com/read?article=42#chapter-3'));
assert.equal(sourceUrlKey('https://example.com/?b=2&a=1&UTM_campaign=mail'), 'https://example.com/?a=1&b=2');
const first = source('one', original);
const duplicate = source('two', 'https://example.com/read?utm_medium=social&article=42#chapter-2');
const other = source('three', 'https://other.example.com/');
for (const reason of ['hidden', 'broken', 'paywalled'] as const) {
  const previous: SourceFeedback[] = [];
  const feedback = markSourceFeedback(previous, first, reason, 123);
  assert.equal(previous.length, 0);
  assert.deepEqual(availableReadingSources([first, duplicate, other], feedback).map(item => item.id), ['three']);
  assert.equal(first.url, original, 'Comparison must not rewrite the original link');
  assert.equal(markSourceFeedback(feedback, duplicate, reason).length, 1);
  assert.equal(availableReadingSources([first, duplicate], feedback).length, 0, 'Exhausted pool cannot recycle marked sources');
  assert.equal(availableReadingSources([first, duplicate], feedback.filter(item => item.key !== sourceKey(first))).length, 2, 'Restore makes source eligible again');
}
const values = new Map<string, string>();
const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
const feedback = markSourceFeedback([], first, 'broken', 123);
assert.equal(saveSourceFeedback(storage, feedback), true);
assert.deepEqual(loadSourceFeedback(storage), feedback, 'Feedback survives a reload');
assert.deepEqual(loadSourceFeedback(storage, 'account-a'), []);
saveSourceFeedback(storage, feedback, 'account-a');
assert.deepEqual(loadSourceFeedback(storage, 'account-b'), [], 'Account scopes do not leak');
assert.deepEqual(loadSourceFeedback(storage, 'account-a'), feedback);
assert.deepEqual(normalizeSourceFeedback([null, {}, { ...feedback[0], reason: 'injected' }, feedback[0], feedback[0]]), feedback);
assert.deepEqual(loadSourceFeedback({ getItem: () => '{broken' }), []);
assert.equal(saveSourceFeedback({ setItem: () => { throw new Error('Quota'); } }, feedback), false);

const personal = (id: string, url: string) => ({ id, url, title: id, tags: [], durationEstimateMinutes: 5 });
const normalized = normalizePersonalSources([personal('a', original), personal('b', duplicate.url!)]);
assert.equal(normalized.length, 1);
assert.equal(normalized[0].url, original);
const libraries = buildReadingLibraries();
const curated = libraries.light[0];
const tracked = new URL(curated.url!); tracked.searchParams.set('utm_source', 'test');
assert.equal(buildReadingLibraries([personal('tracked', tracked.href)]).light.length, libraries.light.length, 'Tracking variants do not duplicate a curated source');

const previous = source('previous', 'https://publisher.example/one');
const samePublisher = source('same-publisher', 'https://publisher.example/two', 'Science');
const sameTopic = source('same-topic', 'https://elsewhere.example/two');
const different = source('different', 'https://fresh.example/three', 'Science');
const prefs = { ...DEFAULT_INITIAL_PREFERENCES, recentShown: [{ id: previous.id, timestamp: Date.now() }] };
for (let i = 0; i < 20; i++) {
  assert.equal(rankReadingSources([previous, samePublisher, sameTopic, different], prefs, 'morning')[0].id, different.id,
    'An unseen different publisher and topic wins regardless of exploration noise');
  assert.equal(rankReadingSources([samePublisher, sameTopic, different], prefs, 'morning', [previous, samePublisher, sameTopic, different])[0].id, different.id,
    'Diversity also considers the other reading mode');
}
assert.equal(rankReadingSources([sameTopic], prefs, 'morning')[0].id, sameTopic.id, 'Small pools still offer a valid source');
console.log('Source feedback persistence, privacy scopes, restoration, URL identity, and reading diversity passed.');
