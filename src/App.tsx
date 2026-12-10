import { useEffect, useRef, useState } from 'react'
import { analyzePdf } from './api/analyze'
import { AnalysisHistory } from './components/AnalysisHistory'
import { AnalysisResult } from './components/AnalysisResult'
import { PdfUpload } from './components/PdfUpload'
import type { Analysis, Submission } from './lib/analysis'
import { clearHistory, readHistory, saveToHistory } from './lib/history'
import type { HistoryEntry } from './lib/history'
import { readPdf, validateFile } from './lib/pdf'

type Status =
  | { kind: 'idle' }
  | { kind: 'canceled' }
  | { kind: 'loading'; message: string }
  | { kind: 'error'; message: string; canRetry: boolean }
  | { kind: 'success'; result: Analysis; historyId?: number }

export default function App() {
  const [file, setFile] = useState<File>()
  const [submission, setSubmission] = useState<Submission>()
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [historyMessage, setHistoryMessage] = useState('')
  const [clearingHistory, setClearingHistory] = useState(false)
  const activeAnalysis = useRef<AbortController>(null)
  const historyRequests = useRef(0)
  const resultTitle = useRef<HTMLHeadingElement>(null)
  const busy = status.kind === 'loading'

  useEffect(() => () => activeAnalysis.current?.abort(), [])

  useEffect(() => {
    const request = ++historyRequests.current
    let active = true
    void readHistory().then(
      (entries) => {
        if (active && historyRequests.current === request) setHistory(entries)
      },
      () => {
        if (active && historyRequests.current === request)
          setHistoryMessage(
            'Historia analiz jest niedostępna w tej przeglądarce.',
          )
      },
    )
    return () => {
      active = false
    }
  }, [])

  async function rememberAnalysis(result: Analysis) {
    const request = ++historyRequests.current
    try {
      const id = await saveToHistory(result)
      const entries = await readHistory()
      if (historyRequests.current !== request) return
      setHistory(entries)
      setHistoryMessage('')
      setStatus((current) =>
        current.kind === 'success' && current.result === result
          ? { ...current, historyId: id }
          : current,
      )
    } catch {
      if (historyRequests.current === request)
        setHistoryMessage('Nie udało się zapisać wyniku w historii.')
    }
  }

  function openAnalysis(entry: HistoryEntry) {
    if (activeAnalysis.current) return
    setStatus({ kind: 'success', result: entry.result, historyId: entry.id })
    resultTitle.current?.focus()
  }

  async function removeHistory() {
    const request = ++historyRequests.current
    setClearingHistory(true)
    try {
      await clearHistory()
      if (historyRequests.current === request) {
        setHistory([])
        setHistoryMessage('Historia została wyczyszczona.')
      }
    } catch {
      if (historyRequests.current === request)
        setHistoryMessage('Nie udało się wyczyścić historii.')
    } finally {
      setClearingHistory(false)
    }
  }

  function selectFiles(files: File[]) {
    if (activeAnalysis.current || files.length === 0) return

    const [selected] = files
    const error =
      files.length > 1
        ? 'Wybierz jeden dokument naraz.'
        : validateFile(selected)
    setSubmission(undefined)
    setFile(error ? undefined : selected)
    setStatus(
      error
        ? { kind: 'error', message: error, canRetry: false }
        : { kind: 'idle' },
    )
  }

  async function runAnalysis() {
    if (!file || activeAnalysis.current) return
    const controller = new AbortController()
    activeAnalysis.current = controller
    const showProgress = (message: string) => {
      if (activeAnalysis.current === controller) {
        setStatus({ kind: 'loading', message })
      }
    }

    let document = submission
    try {
      if (!document) {
        showProgress('Odczytuję tekst dokumentu…')
        document = await readPdf(file, controller.signal, (page, pages) => {
          showProgress(`Rozpoznaję tekst ze skanu. Strona ${page} z ${pages}…`)
        })
        controller.signal.throwIfAborted()
        setSubmission(document)
      }

      showProgress('Tworzę podsumowanie i porządkuję dane…')
      const result = await analyzePdf(document, controller.signal, showProgress)
      controller.signal.throwIfAborted()
      setStatus({ kind: 'success', result })
      void rememberAnalysis(result)
    } catch (error) {
      if (controller.signal.aborted) return
      setStatus({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Nie udało się przeanalizować dokumentu.',
        canRetry: Boolean(document),
      })
    } finally {
      if (activeAnalysis.current === controller) activeAnalysis.current = null
    }
  }

  function cancelAnalysis() {
    activeAnalysis.current?.abort()
    activeAnalysis.current = null
    setStatus({ kind: 'canceled' })
  }

  return (
    <>
      <header className="top-bar">
        <div className="frame brand">
          <span className="brand-mark" aria-hidden="true">
            P
          </span>
          PDF Insight
        </div>
      </header>

      <main className="frame">
        <div className="intro">
          <h1>Przeanalizuj dokument PDF</h1>
          <p>
            Uzyskaj krótkie podsumowanie i pobierz uporządkowane dane jako JSON.
          </p>
        </div>

        <div className="workspace">
          <PdfUpload
            file={file}
            busy={busy}
            onSelect={selectFiles}
            onAnalyze={runAnalysis}
            onCancel={cancelAnalysis}
          />
          <section
            className="panel result-panel"
            aria-labelledby="result-title"
          >
            <h2 id="result-title" ref={resultTitle} tabIndex={-1}>
              Wynik analizy
            </h2>
            <div aria-live="polite" className="announcement">
              {status.kind === 'loading' && status.message}
              {status.kind === 'success' && 'Analiza gotowa.'}
              {status.kind === 'canceled' && 'Analiza anulowana.'}
            </div>
            {(status.kind === 'idle' || status.kind === 'canceled') && (
              <div className="empty">
                <span className="empty-icon" aria-hidden="true">
                  ≡
                </span>
                <p>
                  {status.kind === 'canceled'
                    ? 'Analiza anulowana.'
                    : file
                      ? 'Uruchom analizę, aby zobaczyć wynik.'
                      : 'Dodaj PDF, aby rozpocząć analizę.'}
                </p>
              </div>
            )}
            {status.kind === 'loading' && (
              <div className="empty">
                <span className="spinner" aria-hidden="true" />
                <p aria-hidden="true">{status.message}</p>
              </div>
            )}
            {status.kind === 'error' && (
              <div className="error-box" role="alert">
                <p>{status.message}</p>
                {status.canRetry && (
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={runAnalysis}
                  >
                    Spróbuj ponownie
                  </button>
                )}
              </div>
            )}
            {status.kind === 'success' && (
              <AnalysisResult result={status.result} />
            )}
          </section>
          <AnalysisHistory
            entries={history}
            selectedId={
              status.kind === 'success' ? status.historyId : undefined
            }
            busy={busy}
            clearing={clearingHistory}
            message={historyMessage}
            onOpen={openAnalysis}
            onClear={removeHistory}
          />
        </div>
      </main>
    </>
  )
}
