import {
  ANALYSIS_STREAM_TYPE,
  analysisEventSchema,
  analysisSchema,
  MAX_ANALYSIS_MS,
} from '../lib/analysis'
import type { Submission } from '../lib/analysis'

const invalidResponse = 'Wynik analizy ma niepoprawny format. Spróbuj ponownie.'
// A merged result can contain more data than an individual model response.
const maxEventLength = 256 * 1024

async function readAnalysis(
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
  onProgress: (message: string) => void,
) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  let completed = false
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done)
        throw new Error(
          'Połączenie z API zakończyło się przed otrzymaniem wyniku.',
        )
      const lines = (pending + value).split('\n')
      pending = lines.pop() ?? ''
      if (pending.length > maxEventLength) throw new Error(invalidResponse)
      for (const line of lines) {
        if (line.length > maxEventLength) throw new Error(invalidResponse)
        const event = analysisEventSchema.safeParse(JSON.parse(line))
        if (!event.success) throw new Error(invalidResponse)
        if (event.data.kind === 'error') throw new Error(event.data.message)
        if (event.data.kind === 'result') {
          completed = true
          return event.data.result
        }
        onProgress(event.data.message)
      }
    }
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new Error(invalidResponse, { cause: error })
    throw error
  } finally {
    if (!completed) void reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}

export async function analyzePdf(
  document: Submission,
  signal: AbortSignal,
  onProgress: (message: string) => void,
) {
  const baseUrl =
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV ? 'http://localhost:8787' : '')
  if (!baseUrl) throw new Error('Adres API nie został skonfigurowany.')

  const timeout = AbortSignal.timeout(MAX_ANALYSIS_MS)
  const requestSignal = AbortSignal.any([signal, timeout])
  try {
    return await requestAnalysis(baseUrl, document, requestSignal, onProgress)
  } catch (error) {
    signal.throwIfAborted()
    if (timeout.aborted)
      throw new Error('Analiza trwała zbyt długo. Spróbuj ponownie.', {
        cause: error,
      })
    if (error instanceof TypeError) {
      throw new Error(
        'Nie udało się połączyć z API. Sprawdź połączenie i spróbuj ponownie.',
        { cause: error },
      )
    }
    throw error
  }
}

async function requestAnalysis(
  baseUrl: string,
  document: Submission,
  signal: AbortSignal,
  onProgress: (message: string) => void,
) {
  const response = await fetch(baseUrl.replace(/\/$/, '') + '/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: ANALYSIS_STREAM_TYPE,
    },
    body: JSON.stringify(document),
    signal,
  })

  if (
    response.ok &&
    response.body &&
    response.headers
      .get('Content-Type')
      ?.split(';', 1)[0]
      .trim()
      .toLowerCase() === ANALYSIS_STREAM_TYPE
  ) {
    return readAnalysis(response.body, onProgress)
  }

  const body: unknown = await response.json().catch(() => {
    signal.throwIfAborted()
    return null
  })
  if (!response.ok) {
    if (
      body &&
      typeof body === 'object' &&
      'error' in body &&
      typeof body.error === 'string'
    ) {
      throw new Error(body.error)
    }
    throw new Error('API zwróciło błąd. Spróbuj ponownie.')
  }

  const parsed = analysisSchema.safeParse(body)
  if (!parsed.success) throw new Error(invalidResponse)
  return parsed.data
}
