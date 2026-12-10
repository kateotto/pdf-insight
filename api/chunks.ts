import type { Analysis } from '../src/lib/analysis.ts'

export function splitInHalf(text: string) {
  const middle = Math.floor(text.length / 2)
  const word = text.lastIndexOf(' ', middle)
  let cut = word > middle * 0.8 ? word + 1 : middle
  if (/[\uD800-\uDBFF]/.test(text[cut - 1])) cut--
  return [text.slice(0, cut), text.slice(cut)]
}

export function collectNotes(parts: Analysis[]) {
  const allowance = Math.floor(12_000 / parts.length)
  return parts
    .map(({ document, summary, keyPoints }, index) => {
      const note = [
        [document.title, document.type, document.language, document.date]
          .filter(Boolean)
          .join(' | '),
        summary,
        ...keyPoints,
      ].join('\n')
      const end = /[\uD800-\uDBFF]/.test(note[allowance - 1])
        ? allowance - 1
        : allowance
      return `Part ${index + 1}\n${note.slice(0, end)}`
    })
    .join('\n\n')
}

function distinct<T>(items: T[], key: (item: T) => string, max: number) {
  const seen = new Set<string>()
  return items
    .filter((item) => {
      const id = key(item).normalize('NFC').trim().toLowerCase()
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
    .slice(0, max)
}

export function mergeFacts(overview: Analysis, parts: Analysis[]): Analysis {
  return {
    ...overview,
    entities: {
      organizations: distinct(
        parts.flatMap(({ entities }) => entities.organizations),
        (name) => name,
        100,
      ),
      people: distinct(
        parts.flatMap(({ entities }) => entities.people),
        (name) => name,
        100,
      ),
    },
    amounts: distinct(
      parts.flatMap((part) => part.amounts),
      ({ value, currency, context }) =>
        JSON.stringify([value, currency, context]),
      100,
    ),
    dates: distinct(
      parts.flatMap((part) => part.dates),
      ({ date, context }) => JSON.stringify([date, context]),
      100,
    ),
    keywords: distinct(
      parts.flatMap((part) => part.keywords),
      (keyword) => keyword,
      50,
    ),
  }
}
