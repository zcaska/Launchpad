import assert from 'node:assert/strict';
import { calendarExport } from './calendarExport';
import type { FixedBlock } from './types';

const block: FixedBlock = {
  id: 'block-1',
  title: 'Review, plan; ship\\it\nsoon',
  date: '2026-12-30',
  start: 1380,
  end: 1440,
};

const output = calendarExport([block], new Date('2026-12-29T18:00:00.123Z'));
assert.ok(output.endsWith('\r\n'));
assert.ok(!/(^|[^\r])\n/.test(output));
assert.match(output, /DTSTAMP:20261229T180000Z/);
assert.match(output, /DTSTART:\d{8}T\d{6}Z/);
assert.match(output, /DTEND:\d{8}T\d{6}Z/);
assert.match(output, /SUMMARY:Review\\, plan\\; ship\\\\it\\nsoon/);
assert.match(output, /TRIGGER:-PT10M/);
assert.equal((output.match(/BEGIN:VALARM/g) ?? []).length, 1);
const midnight = new Date(2026, 11, 31).toISOString().replace(/[-:]/g, '').replace('.000Z', 'Z');
assert.ok(output.includes('DTEND:' + midnight));
const changed = calendarExport([{...block, title:'New title', start:1320}], new Date());
assert.equal(output.match(/UID:.+/)?.[0], changed.match(/UID:.+/)?.[0]);

const long = calendarExport([{ ...block, title: '雪'.repeat(80) }], new Date('2026-12-29T18:00:00Z'));
for (const line of long.split('\r\n')) {
  assert.ok(new TextEncoder().encode(line).length <= 75, `Line exceeds 75 octets: ${line.length}`);
}
assert.match(long, /\r\n /);
assert.equal(
  calendarExport([], new Date('2026-12-29T18:00:00Z')),
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Levier//Planning Calendar//EN',
    'CALSCALE:GREGORIAN',
    'END:VCALENDAR',
    '',
  ].join('\r\n'),
);

console.log('calendar export tests passed');
