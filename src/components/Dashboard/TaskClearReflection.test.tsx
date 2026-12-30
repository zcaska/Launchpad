import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { TaskClearReflection } from './TaskClearReflection';

const markup = renderToStaticMarkup(<TaskClearReflection onClose={() => {}} onSubmit={() => {}} error="Work is still saved" />);
assert.match(markup, /role="alert"[^>]*>Work is still saved/);
const daily = renderToStaticMarkup(<TaskClearReflection mode="daily" onClose={() => {}} onSubmit={() => {}} />);
assert.match(daily, /Reflect on your day/);
assert.equal(daily.match(/aria-label="Question [1-3], 0 of 25 words"/g)?.length, 3);
assert.match(daily, /aria-current="step"/);
assert.match(daily, /0 of 3 complete/);
assert.match(markup, /Reflect on your work/);
assert.doesNotMatch(daily, /completed tasks will return to your queue/);
console.log('Reflection submission errors are visible and announced.');
