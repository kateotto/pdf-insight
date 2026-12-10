import { describe, expect, it, vi } from 'vitest'
import {
  ANALYSIS_STREAM_TYPE,
  analysisEventSchema,
} from '../src/lib/analysis.ts'
import worker from './index.ts'

const origin = 'http://localhost:5173'
const result = {
  document: {
    language: 'en',
    type: 'raport',
    title: 'Service report',
    date: null,
  },
  summary:
    'This report covers maintenance. One check was completed. The next check is pending.',
  keyPoints: [
    'Maintenance report',
    'One check completed',
    'Next check pending',
  ],
  entities: { organizations: [], people: [] },
  amounts: [],
  dates: [],
  keywords: [],
}
const env = {
  ALLOWED_ORIGIN: origin,
  ANALYSIS_RATE: { limit: async () => ({ success: true }) },
}

function request(requestOrigin = origin, body?: string) {
  return new Request('http://localhost:8787/analyze', {
    method: 'POST',
    headers: {
      Origin: requestOrigin,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body:
      body ??
      JSON.stringify({
        fileName: 'report.pdf',
        pages: 1,
        text: result.summary,
      }),
  })
}

function completion(content: unknown) {
  return Response.json({
    choices: [{ message: { content: JSON.stringify(content) } }],
  })
}

const modelResult = {
  ...result,
  summary: [
    'This report covers maintenance.',
    'One check was completed.',
    'The next check is pending.',
  ],
}

describe('API analizy', () => {
  it('ponawia niepoprawny wynik raz i uzupełnia metadane otrzymane z PDF', async () => {
    const upstream = vi
      .fn()
      .mockResolvedValueOnce(completion({ summary: 'Invalid' }))
      .mockResolvedValueOnce(completion(modelResult))
    const response = await worker.fetch(request(), {
      ...env,
      AI: { run: upstream },
    })
    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    expect(await response.json()).toEqual({
      ...result,
      document: { ...result.document, fileName: 'report.pdf', pages: 1 },
    })
    expect(upstream).toHaveBeenCalledTimes(2)
    const [model, { messages, response_format }, options] =
      upstream.mock.calls[0]
    expect(model).toBe('@cf/openai/gpt-oss-20b')
    expect(options.returnRawResponse).toBe(true)
    expect(response_format).toMatchObject({
      type: 'json_schema',
      json_schema: {
        strict: true,
        schema: {
          additionalProperties: false,
          properties: { summary: { type: 'array', minItems: 3, maxItems: 5 } },
          required: [
            'document',
            'summary',
            'keyPoints',
            'entities',
            'amounts',
            'dates',
            'keywords',
          ],
        },
      },
    })
    expect(messages[0].role).toBe('system')
    expect(messages[1]).toEqual({ role: 'user', content: result.summary })
  })

  it('zwraca błąd po drugiej niepoprawnej odpowiedzi', async () => {
    const upstream = vi
      .fn()
      .mockImplementation(() => Promise.resolve(completion({})))
    expect(
      (await worker.fetch(request(), { ...env, AI: { run: upstream } })).status,
    ).toBe(502)
    expect(upstream).toHaveBeenCalledTimes(2)
  })

  it('przerywa odczyt zawieszonej odpowiedzi modelu po upływie limitu', async () => {
    const deadline = new AbortController()
    const originalTimeout = AbortSignal.timeout
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation((ms) =>
        ms === 24_000 ? deadline.signal : originalTimeout(ms),
      )
    const cancel = vi.fn()
    let startReading: () => void = () => undefined
    const reading = new Promise<void>((resolve) => {
      startReading = resolve
    })
    const upstream = vi.fn().mockResolvedValue(
      new Response(
        new ReadableStream(
          {
            pull() {
              startReading()
            },
            cancel,
          },
          { highWaterMark: 0 },
        ),
      ),
    )

    try {
      const response = worker.fetch(request(), {
        ...env,
        AI: { run: upstream },
      })
      await reading
      deadline.abort(new DOMException('Timed out', 'TimeoutError'))
      expect((await response).status).toBe(504)
      expect(cancel).toHaveBeenCalledOnce()
      expect(upstream).toHaveBeenCalledOnce()
    } finally {
      timeout.mockRestore()
    }
  })

  it('ogranicza rozmiar odpowiedzi modelu i ponawia ją tylko raz', async () => {
    const upstream = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response('x'.repeat(256 * 1024 + 1))),
      )
    expect(
      (await worker.fetch(request(), { ...env, AI: { run: upstream } })).status,
    ).toBe(502)
    expect(upstream).toHaveBeenCalledTimes(2)
  })

  it('wysyła długi dokument w jednym zapytaniu i obsługuje odpowiedź opakowaną przez Cloudflare', async () => {
    const text =
      'Umowa serwisowa obejmuje instalację i przegląd urządzenia. '.repeat(
        650,
      ) + '🧾 Koniec.'
    const upstream = vi.fn().mockResolvedValue(
      Response.json({
        result: {
          choices: [{ message: { content: JSON.stringify(modelResult) } }],
        },
      }),
    )
    const input = request(
      origin,
      JSON.stringify({ fileName: 'report.pdf', pages: 12, text }),
    )
    const response = await worker.fetch(input, {
      ...env,
      AI: { run: upstream },
    })
    expect(response.status).toBe(200)
    expect(upstream).toHaveBeenCalledTimes(1)
    expect(upstream.mock.calls[0][1].messages[1].content).toBe(text)
  })

  it('po 413 dzieli tekst i łączy wyniki w strumieniu', async () => {
    const text =
      'Pierwsza część dotyczy zapłaty. '.repeat(25) +
      'Ostatnia część dotyczy terminu.'
    const amount = { value: 1230, currency: 'PLN', context: 'Zapłata' }
    const finalDate = { date: '2026-12-15', context: 'Termin płatności' }
    const upstream = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 413 }))
      .mockResolvedValueOnce(completion({ ...modelResult, amounts: [amount] }))
      .mockResolvedValueOnce(
        completion({ ...modelResult, amounts: [amount], dates: [finalDate] }),
      )
      .mockResolvedValueOnce(completion(modelResult))
    const input = request(
      origin,
      JSON.stringify({ fileName: 'report.pdf', pages: 4, text }),
    )
    input.headers.set('Accept', ANALYSIS_STREAM_TYPE)
    const response = await worker.fetch(input, {
      ...env,
      AI: { run: upstream },
    })
    expect(response.headers.get('Content-Type')).toBe(ANALYSIS_STREAM_TYPE)
    const messages = (await response.text())
      .trim()
      .split('\n')
      .map((line) => analysisEventSchema.parse(JSON.parse(line)))
    expect(messages.map((event) => event.kind)).toEqual([
      'progress',
      'progress',
      'progress',
      'result',
    ])
    expect(messages.at(-1)).toMatchObject({
      result: { document: { pages: 4 }, amounts: [amount], dates: [finalDate] },
    })
    const sent = upstream.mock.calls.map(
      ([, input]) => input.messages[1].content,
    )
    expect(sent[1] + sent[2]).toBe(text)
    expect(sent[3]).toContain('Part 2')
  })

  it.each([
    {
      code: 5035,
      upstreamStatus: 403,
      apiStatus: 503,
      message: 'Cloudflare odmówił dostępu',
    },
    {
      code: 3036,
      upstreamStatus: 429,
      apiStatus: 429,
      message: 'dzienny limit Workers AI Free',
    },
    {
      code: 3040,
      upstreamStatus: 429,
      apiStatus: 429,
      message: 'chwilowo niedostępne',
    },
  ])(
    'wyświetla przyczynę błędu Workers AI $code bez ponowienia',
    async ({ code, upstreamStatus, apiStatus, message }) => {
      const upstream = vi
        .fn()
        .mockResolvedValue(
          Response.json({ errors: [{ code }] }, { status: upstreamStatus }),
        )
      const response = await worker.fetch(request(), {
        ...env,
        AI: { run: upstream },
      })
      expect(response.status).toBe(apiStatus)
      expect((await response.json()).error).toContain(message)
      expect(upstream).toHaveBeenCalledTimes(1)
    },
  )

  it('odrzuca obce źródło, przekroczony limit, zbyt duże żądanie i brak powiązania AI', async () => {
    expect(
      (await worker.fetch(request('https://example.com'), env)).status,
    ).toBe(403)
    const limited = {
      ...env,
      ANALYSIS_RATE: { limit: async () => ({ success: false }) },
    }
    expect((await worker.fetch(request(), limited)).status).toBe(429)
    expect(
      (await worker.fetch(request(origin, ' '.repeat(750_001)), env)).status,
    ).toBe(413)
    expect((await worker.fetch(request(), env)).status).toBe(503)
  })

  it('zwraca czytelny błąd i nie uruchamia modelu, gdy limit jest niedostępny', async () => {
    const upstream = vi.fn()
    const response = await worker.fetch(request(), {
      ...env,
      AI: { run: upstream },
      ANALYSIS_RATE: {
        limit: async () => {
          throw new Error('Unavailable')
        },
      },
    })
    expect(response.status).toBe(503)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    expect(upstream).not.toHaveBeenCalled()
  })
})
