export class BodyLimitError extends Error {}

export async function readJson(
  body: ReadableStream<Uint8Array<ArrayBuffer>> | null,
  maxBytes: number,
  signal: AbortSignal,
): Promise<unknown> {
  signal.throwIfAborted()
  if (!body) throw new SyntaxError('Brak treści żądania.')

  const reader = body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const cancel = () => reader.cancel().catch(() => undefined)
  const onAbort = () => void cancel()
  signal.addEventListener('abort', onAbort, { once: true })
  let bytes = 0
  let text = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      signal.throwIfAborted()
      if (done) return JSON.parse(text + decoder.decode())
      bytes += value.byteLength
      if (bytes > maxBytes)
        throw new BodyLimitError('Przekroczono limit rozmiaru.')
      text += decoder.decode(value, { stream: true })
    }
  } catch (error) {
    // Cancel without waiting for the producer to finish releasing its resources.
    void cancel()
    throw error
  } finally {
    signal.removeEventListener('abort', onAbort)
    reader.releaseLock()
  }
}
