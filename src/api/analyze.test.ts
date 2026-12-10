import { afterEach, describe, expect, it, vi } from 'vitest'
import { ANALYSIS_STREAM_TYPE } from '../lib/analysis'
import { analyzePdf } from './analyze'

const document = { fileName: 'raport.pdf', pages: 1, text: 'Treść raportu' }
const result = {
  document: {
    fileName: 'raport.pdf',
    pages: 1,
    language: 'pl',
    type: 'raport',
    title: null,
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

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('klient API analizy', () => {
  it('odczytuje zdarzenia rozdzielone między pakietami i waliduje końcowy wynik', async () => {
    const message = 'Łączę wyniki…'
    const body =
      JSON.stringify({ kind: 'progress', message }) +
      '\n' +
      JSON.stringify({ kind: 'result', result }) +
      '\n'
    const bytes = new TextEncoder().encode(body)
    const split = bytes.indexOf(0xc5) + 1
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, split))
        controller.enqueue(bytes.slice(split))
        controller.close()
      },
    })
    vi.stubEnv('VITE_API_URL', 'http://localhost:8787')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(stream, {
          headers: { 'Content-Type': ANALYSIS_STREAM_TYPE },
        }),
      ),
    )
    const progress = vi.fn()
    await expect(
      analyzePdf(document, new AbortController().signal, progress),
    ).resolves.toEqual(result)
    expect(progress).toHaveBeenCalledExactlyOnceWith(message)
  })

  it('zastępuje błąd składni strumienia czytelnym komunikatem', async () => {
    vi.stubEnv('VITE_API_URL', 'http://localhost:8787')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('{bad json}\n', {
          headers: { 'Content-Type': ANALYSIS_STREAM_TYPE },
        }),
      ),
    )
    await expect(
      analyzePdf(document, new AbortController().signal, vi.fn()),
    ).rejects.toThrow('Wynik analizy ma niepoprawny format.')
  })
})
