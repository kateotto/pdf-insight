import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readPdf } from './pdf'

const { startPdf, createOcr } = vi.hoisted(() => ({
  startPdf: vi.fn(),
  createOcr: vi.fn(),
}))
vi.mock('pdfjs-dist', () => ({
  getDocument: startPdf,
  GlobalWorkerOptions: {},
}))
vi.mock('./ocr', () => ({ createPdfOcr: createOcr }))

function page(text: string, operators: number[] = []) {
  return {
    getTextContent: vi.fn().mockResolvedValue({
      items: text ? [{ str: text, hasEOL: true }] : [],
    }),
    getOperatorList: vi.fn().mockResolvedValue({ fnArray: operators }),
    cleanup: vi.fn(),
  }
}

function mockPdf(...pages: ReturnType<typeof page>[]) {
  const destroy = vi.fn().mockResolvedValue(undefined)
  startPdf.mockReturnValue({
    promise: Promise.resolve({
      numPages: pages.length,
      getPage: async (index: number) => pages[index - 1],
    }),
    destroy,
  })
  return destroy
}

const file = new File(['%PDF-1.7'], 'raport.pdf', { type: 'application/pdf' })

beforeEach(() => {
  startPdf.mockReset()
  createOcr.mockReset()
})

describe('odczyt tekstu PDF i OCR', () => {
  it('uruchamia OCR tylko dla stron bez tekstu z treścią do wyrenderowania', async () => {
    const textPage = page('Treść pierwszej strony.')
    const blankPage = page('')
    const scannedPage = page('', [1])
    const scannedPageTwo = page('', [1])
    const destroy = mockPdf(textPage, blankPage, scannedPage, scannedPageTwo)
    const recognize = vi
      .fn()
      .mockResolvedValueOnce('Wynik OCR strony trzeciej.')
      .mockResolvedValueOnce('Wynik OCR strony czwartej.')
    const close = vi.fn()
    createOcr.mockReturnValue({ recognize, close })
    const onOcrPage = vi.fn()

    await expect(
      readPdf(file, new AbortController().signal, onOcrPage),
    ).resolves.toEqual({
      fileName: 'raport.pdf',
      pages: 4,
      text: 'Treść pierwszej strony.\n\nWynik OCR strony trzeciej.\n\nWynik OCR strony czwartej.',
    })
    expect(textPage.getOperatorList).not.toHaveBeenCalled()
    expect(createOcr).toHaveBeenCalledOnce()
    expect(recognize.mock.calls).toEqual([[scannedPage], [scannedPageTwo]])
    expect(onOcrPage.mock.calls).toEqual([
      [3, 4],
      [4, 4],
    ])
    expect(close).toHaveBeenCalledOnce()
    expect(destroy).toHaveBeenCalledOnce()
  })

  it('zwraca czytelny błąd dla pustego PDF-a bez ładowania OCR', async () => {
    mockPdf(page(''))
    await expect(
      readPdf(file, new AbortController().signal, vi.fn()),
    ).rejects.toThrow('Nie znaleziono czytelnego tekstu w PDF.')
    expect(createOcr).not.toHaveBeenCalled()
  })
})
