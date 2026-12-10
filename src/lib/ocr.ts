import type { PDFPageProxy } from 'pdfjs-dist'
import { createWorker, OEM, PSM } from 'tesseract.js'
import type { Worker } from 'tesseract.js'

const maxPageEdge = 2400
const pageTimeoutMs = 60_000

function openWorker() {
  const assets = import.meta.env.BASE_URL + 'ocr/'
  return new Promise<Worker>((resolve, reject) => {
    void createWorker(['pol', 'eng'], OEM.LSTM_ONLY, {
      workerPath: assets + 'worker.min.js',
      workerBlobURL: false,
      corePath: assets + 'core',
      langPath: assets + 'lang',
      cachePath: 'pdf-insight-ocr-v1',
      // Some language-loading errors reach this callback before createWorker settles.
      errorHandler: reject,
    }).then(resolve, reject)
  })
}

export function createPdfOcr(signal: AbortSignal) {
  let worker: Promise<Worker> | undefined
  let ready: Promise<Worker> | undefined

  function close() {
    if (worker) {
      void worker.then((engine) => engine.terminate()).catch(() => undefined)
    }
  }

  async function recognize(page: PDFPageProxy) {
    signal.throwIfAborted()
    const deadline = AbortSignal.any([
      signal,
      AbortSignal.timeout(pageTimeoutMs),
    ])
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({
      scale: Math.min(3, maxPageEdge / Math.max(base.width, base.height)),
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.ceil(viewport.width))
    canvas.height = Math.max(1, Math.ceil(viewport.height))
    const rendering = page.render({ canvas, viewport, background: '#ffffff' })
    let rendered = false
    const renderDone = rendering.promise.then(() => {
      rendered = true
    })

    let onAbort: () => void = () => undefined
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => reject(deadline.reason)
      deadline.addEventListener('abort', onAbort, { once: true })
    })

    try {
      worker ??= openWorker()
      ready ??= worker.then(async (engine) => {
        await engine.setParameters({ tessedit_pageseg_mode: PSM.AUTO })
        return engine
      })
      const [, engine] = await Promise.race([
        Promise.all([renderDone, ready]),
        aborted,
      ])
      deadline.throwIfAborted()
      const { data } = await Promise.race([engine.recognize(canvas), aborted])
      return data.text.trim()
    } finally {
      deadline.removeEventListener('abort', onAbort)
      if (!rendered) rendering.cancel()
      // Release the rendered page before allocating the next canvas.
      canvas.width = 0
      canvas.height = 0
    }
  }

  return { recognize, close }
}
