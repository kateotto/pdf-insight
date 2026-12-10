import { useRef, useState } from 'react'

interface Props {
  file?: File
  busy: boolean
  onSelect: (files: File[]) => void
  onAnalyze: () => void
  onCancel: () => void
}

export function PdfUpload({
  file,
  busy,
  onSelect,
  onAnalyze,
  onCancel,
}: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  return (
    <section className="panel upload-panel" aria-labelledby="upload-title">
      <h2 id="upload-title">Dokument</h2>
      <div
        className={dragging ? 'drop-zone dragging' : 'drop-zone'}
        onDragOver={(event) => {
          event.preventDefault()
          event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
          setDragging(!busy)
        }}
        onDragLeave={(event) => {
          if (
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          )
            return
          setDragging(false)
        }}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          onSelect(Array.from(event.dataTransfer.files))
        }}
      >
        <span className="file-icon" aria-hidden="true">
          PDF
        </span>
        <p className="drop-label">
          {file ? file.name : 'Przeciągnij tu plik PDF'}
        </p>
        <p className="file-hint" id="file-hint">
          {file
            ? new Intl.NumberFormat('pl', {
                style: 'unit',
                unit: 'megabyte',
                maximumFractionDigits: 2,
              }).format(file.size / 1_000_000)
            : 'PDF z tekstem lub skan. Do 10 MB.'}
        </p>
        <input
          ref={input}
          type="file"
          accept=".pdf,application/pdf"
          hidden
          onChange={(event) => {
            onSelect(Array.from(event.currentTarget.files ?? []))
            event.currentTarget.value = ''
          }}
        />
        <button
          className="secondary-button"
          type="button"
          aria-describedby="file-hint"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {file ? 'Zmień plik' : 'Wybierz plik'}
        </button>
      </div>
      <p className="privacy" id="analysis-privacy">
        Po uruchomieniu analizy tekst dokumentu zostanie wysłany do Cloudflare
        Workers AI. Używaj plików, które możesz udostępnić tej usłudze.
      </p>
      <button
        type="button"
        className="primary-button"
        aria-describedby="analysis-privacy"
        disabled={!file}
        onClick={busy ? onCancel : onAnalyze}
      >
        {busy ? 'Anuluj analizę' : 'Analizuj dokument'}
      </button>
    </section>
  )
}
