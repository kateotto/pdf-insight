import { MAX_FILE_BYTES, MAX_TEXT_LENGTH, pdfFileNameSchema } from './analysis'
import type { Submission } from './analysis'
import type { createPdfOcr } from './ocr'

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
  onOcrPage: (page: number, pages: number) => void,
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
  const hasText = (text: string) => /[\p{L}\p{N}]/u.test(text)
  let ocr: ReturnType<typeof createPdfOcr> | undefined

  try {
    const pdf = await loading.promise
    const sections: string[] = []
    let length = 0

    for (let index = 1; index <= pdf.numPages; index++) {
      signal.throwIfAborted()
      const page = await pdf.getPage(index)
      const content = await page.getTextContent()
      let text = content.items
        .map((item) =>
          'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '',
        )
        .join('')
        .trim()
      if (!hasText(text)) {
        // A blank page has nothing to recognize.
        const operators = await page.getOperatorList()
        if (operators.fnArray.length > 0) {
          onOcrPage(index, pdf.numPages)
          try {
            ocr ??= (await import('./ocr')).createPdfOcr(signal)
            text = await ocr.recognize(page)
          } catch (error) {
            signal.throwIfAborted()
            throw new PdfError(
              `Nie udało się rozpoznać tekstu na stronie ${index}. Spróbuj ponownie lub wybierz wyraźniejszy skan.`,
              { cause: error },
            )
          }
        }
      }
      page.cleanup()

      if (hasText(text)) {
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
        'Nie znaleziono czytelnego tekstu w PDF. Wybierz dokument z tekstem lub wyraźny skan.',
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
    ocr?.close()
    await destroy()
  }
}
