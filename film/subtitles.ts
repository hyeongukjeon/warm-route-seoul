/** Sentences too long for one subtitle: where the second part starts, and how many seconds into the sentence the voice gets there. */
const SPLITS: [string, number][] = [
  ['for the AWS Amplify', 1.86], ['for more than twelve', 2.01], ['but it takes her', 2.81], ['not the minute she', 2.82],
  ['kept the longest', 2.7], ['and I compared', 3.78], ['and so far it has', 3.88],
]

/** One sentence as subtitles: from, to, words. */
export function subtitles(line: string, from: number, to: number): [number, number, string][] {
  const split = SPLITS.find(([words]) => line.includes(words))
  if (!split) return [[from, to, line]]
  const at = line.indexOf(split[0])
  return [[from, from + split[1], line.slice(0, at).trim()], [from + split[1], to, line.slice(at)]]
}
