import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Analysis } from '../lib/analysis'
import { AnalysisResult } from './AnalysisResult'

const result: Analysis = {
  document: {
    fileName: 'raport.pdf',
    pages: 1,
    title: null,
    language: 'pl',
    type: 'raport',
    date: null,
  },
  summary:
    'Raport dotyczy serwisu. Przeprowadzono kontrolę. Wynik zapisano w protokole.',
  keyPoints: ['Serwis', 'Kontrola', 'Protokół'],
  entities: { organizations: [], people: [] },
  amounts: [],
  dates: [],
  keywords: [],
}

describe('Dane z dokumentu', () => {
  it('ukrywa pustą sekcję i zachowuje puste pola w podglądzie JSON', () => {
    const markup = renderToStaticMarkup(<AnalysisResult result={result} />)

    expect(markup).not.toContain('Dane z dokumentu')
    expect(markup).toContain('&quot;organizations&quot;: []')
    expect(markup).toContain('&quot;people&quot;: []')
    expect(markup).toContain('&quot;amounts&quot;: []')
    expect(markup).toContain('&quot;dates&quot;: []')
    expect(markup).toContain('&quot;keywords&quot;: []')
  })

  it('wyświetla tylko pola z danymi, w tym kwotę o wartości zero', () => {
    const markup = renderToStaticMarkup(
      <AnalysisResult
        result={{
          ...result,
          amounts: [{ value: 0, currency: 'PLN', context: 'Opłata' }],
        }}
      />,
    )

    expect(markup).toContain('Dane z dokumentu')
    expect(markup).toContain('<dt>Kwoty</dt>')
    expect(markup).toContain('0 PLN')
    expect(markup).not.toMatch(
      /<dt>(Organizacje|Osoby|Daty|Słowa kluczowe)<\/dt>/,
    )
    expect(markup).not.toContain('Brak danych')
  })
})
