import { describe, expect, it } from 'vitest'
import { analysisSchema, submissionSchema } from './analysis'

const example = {
  document: {
    fileName: 'umowa.pdf',
    pages: 2,
    language: 'pl',
    type: 'umowa',
    title: null,
    date: '2026-09-01',
  },
  summary:
    'Umowa dotyczy serwisu. Obowiązuje przez rok. Wynagrodzenie wynosi 500 PLN.',
  keyPoints: ['Serwis', 'Rok obowiązywania', 'Wynagrodzenie 500 PLN'],
  entities: { organizations: [], people: [] },
  amounts: [{ value: 500, currency: 'PLN', context: 'Wynagrodzenie' }],
  dates: [{ date: '2026-09-01', context: 'Data umowy' }],
  keywords: [],
}

describe('walidacja analizy', () => {
  it('akceptuje kompletny wynik z pustymi tablicami i bez tytułu', () => {
    expect(analysisSchema.parse(example)).toEqual(example)
  })

  it.each([
    { summary: 'Za krótkie podsumowanie.' },
    { summary: 'One. Two. Three. Four. Five. Six.' },
    { keyPoints: ['Tylko jeden punkt'] },
    { keywords: undefined },
    { amounts: [{ ...example.amounts[0], currency: 'ZZZ' }] },
    { dates: [{ ...example.dates[0], date: '2026-02-30' }] },
    { document: { ...example.document, language: 'zz' } },
    { document: { ...example.document, pages: 0 } },
  ])('odrzuca niepoprawne pola: %o', (overrides) => {
    expect(analysisSchema.safeParse({ ...example, ...overrides }).success).toBe(
      false,
    )
  })

  it('odrzuca plik bez odczytanej treści', () => {
    const body = { fileName: 'pusty.pdf', pages: 1, text: ' ' }
    expect(submissionSchema.safeParse(body).success).toBe(false)
  })
})
