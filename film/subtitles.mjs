/**
 * Writes the whole film's subtitles as SubRip, with the same splits as on screen.
 *   node film/subtitles.mjs <out.srt>
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { subtitles } from './subtitles.ts'

const cues = JSON.parse(readFileSync(new URL('./cues.json', import.meta.url), 'utf8'))
const says = cues.flatMap((c) => c.lines.flatMap(([from, to, line]) => subtitles(line, from, to)))
const time = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', ',')
writeFileSync(process.argv[2], says.map(([from, to, line], i) => {
  const until = Math.min(to + 0.6, (says[i + 1]?.[0] ?? 999) - 0.02)
  return `${i + 1}\n${time(from)} --> ${time(until)}\n${line}\n`
}).join('\n'))
console.log(says.length, 'subtitles, longest', Math.max(...says.map(([, , l]) => l.length)))
