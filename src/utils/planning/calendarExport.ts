import type { FixedBlock } from './types';

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const result: string[] = [];
  let current = '';
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      result.push(current);
      current = ' ';
      bytes = 1;
    }
    current += character;
    bytes += size;
  }
  result.push(current);
  return result.join('\r\n');
}

function utcStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function localDateTime(dateKey: string, minutes: number): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  const result = new Date(year, month - 1, day, 0, minutes, 0, 0);
  if (!Number.isFinite(result.getTime())) throw new RangeError(`Invalid block date: ${dateKey}`);
  return result;
}

/** Export fixed planning blocks as a standalone RFC 5545 calendar. */
export function calendarExport(blocks: FixedBlock[], now: Date): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Levier//Planning Calendar//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const block of blocks) {
    const start = localDateTime(block.date, block.start);
    const end = localDateTime(block.date, block.end);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(block.id)}@levier.local`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART:${utcStamp(start)}`,
      `DTEND:${utcStamp(end)}`,
      `SUMMARY:${escapeText(block.title)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:-PT10M',
      `DESCRIPTION:${escapeText(block.title)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
