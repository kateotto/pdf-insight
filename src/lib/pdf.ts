import { MAX_FILE_BYTES, MAX_TEXT_LENGTH, pdfFileNameSchema } from './analysis'
import type { Submission } from './analysis'

class PdfError extends Error {}

export function validateFile(file: File) {
  if (!pdfFileNameSchema.safeParse(file.name).success)
    return 'Wybierz plik z rozszerzeniem .pdf i nazwą do 255 znaków.'
  if (file.size > MAX_FILE_BYTES) return 'Plik przekracza limit 10 MB.'
  if (file.size === 0) return 'Wybrany plik jest pusty.'
}

export async function readPdf(
  file: File,
  signal: AbortSignal,
): Promise<Submission> {
  signal.throwIfAborted()
  const validationError = validateFile(file)
  if (validationError) throw new PdfError(validationError)

  const header = await file.slice(0, 1024).text()
  if (!header.includes('%PDF-'))
    throw new PdfError('Plik nie jest poprawnym dokumentem PDF.')

  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }, data] =
    await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      file.arrayBuffer(),
    ])
  signal.throwIfAborted()
  GlobalWorkerOptions.workerSrc = workerUrl
  const assets = import.meta.env.BASE_URL + 'pdf-assets/'

  const loading = getDocument({
    data: new Uint8Array(data),
    cMapUrl: assets + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: assets + 'standard_fonts/',
    wasmUrl: assets + 'wasm/',
  })

  let destruction: Promise<void> | undefined
  const destroy = () =>
    (destruction ??= loading.destroy().catch(() => undefined))
  const onAbort = () => void destroy()
  signal.addEventListener('abort', onAbort, { once: true })

  try {
    const pdf = await loading.promise
    const sections: string[] = []
    let length = 0

    for (let index = 1; index <= pdf.numPages; index++) {
      signal.throwIfAborted()
      const page = await pdf.getPage(index)
      const content = await page.getTextContent()
      const text = content.items
        .map((item) =>
          'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '',
        )
        .join('')
        .trim()
      page.cleanup()

      if (text) {
        length += text.length + (sections.length ? 2 : 0)
        if (length > MAX_TEXT_LENGTH) {
          throw new PdfError(
            'Tekst przekracza 120 000 znaków. Podziel PDF na mniejsze pliki.',
          )
        }
        sections.push(text)
      }
    }

    if (!sections.length) {
      throw new PdfError(
        'PDF nie zawiera warstwy tekstowej. Wybierz dokument z zaznaczalnym tekstem.',
      )
    }

    return {
      fileName: file.name,
      pages: pdf.numPages,
      text: sections.join('\n\n'),
    }
  } catch (error) {
    signal.throwIfAborted()
    if (error instanceof PdfError) throw error
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new PdfError(
        'PDF jest chroniony hasłem. Wybierz odblokowaną kopię dokumentu.',
      )
    }
    throw new PdfError(
      'Nie udało się odczytać PDF. Sprawdź, czy plik otwiera się w czytniku.',
    )
  } finally {
    signal.removeEventListener('abort', onAbort)
    await destroy()
  }
}
