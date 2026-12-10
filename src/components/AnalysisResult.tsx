import { useState } from 'react'
import type { Analysis } from '../lib/analysis'

const amountFormatter = new Intl.NumberFormat('pl', {
  maximumSignificantDigits: 21,
})

export function AnalysisResult({ result }: { result: Analysis }) {
  const [showJson, setShowJson] = useState(false)
  const {
    document: metadata,
    summary,
    keyPoints,
    entities: { organizations, people },
    amounts,
    dates,
    keywords,
  } = result
  const json = JSON.stringify(result, null, 2)
  const hasFacts = [organizations, people, amounts, dates, keywords].some(
    (items) => items.length > 0,
  )

  function download() {
    const blob = new Blob([json + '\n'], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = metadata.fileName.replace(/\.pdf$/i, '') + '.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="analysis">
      <div className="document-header">
        <h3 lang={metadata.title ? metadata.language : undefined}>
          {metadata.title ?? metadata.fileName}
        </h3>
        <p>
          {metadata.type} · {metadata.language.toUpperCase()} · Strony:{' '}
          {metadata.pages}
        </p>
        {metadata.date && (
          <p>
            Data dokumentu:{' '}
            <time dateTime={metadata.date}>{metadata.date}</time>
          </p>
        )}
      </div>
      <div className="result-actions">
        <button
          type="button"
          className="secondary-button"
          aria-expanded={showJson}
          aria-controls="result-json"
          onClick={() => setShowJson(!showJson)}
        >
          {showJson ? 'Ukryj JSON' : 'Pokaż JSON'}
        </button>
        <button type="button" className="primary-button" onClick={download}>
          Pobierz JSON
        </button>
      </div>
      <pre
        className="json"
        id="result-json"
        hidden={!showJson}
        tabIndex={0}
        aria-label="Podgląd JSON"
      >
        {json}
      </pre>
      <div className="result-section">
        <h4>Podsumowanie</h4>
        <p lang={metadata.language}>{summary}</p>
        <h4>Najważniejsze informacje</h4>
        <ul lang={metadata.language}>
          {keyPoints.map((point, index) => (
            <li key={index}>{point}</li>
          ))}
        </ul>
      </div>
      {hasFacts && (
        <div className="result-section">
          <h4>Dane z dokumentu</h4>
          <dl className="facts">
            {organizations.length > 0 && (
              <>
                <dt>Organizacje</dt>
                <dd lang={metadata.language}>{organizations.join(', ')}</dd>
              </>
            )}
            {people.length > 0 && (
              <>
                <dt>Osoby</dt>
                <dd lang={metadata.language}>{people.join(', ')}</dd>
              </>
            )}
            {amounts.length > 0 && (
              <>
                <dt>Kwoty</dt>
                <dd>
                  <ul>
                    {amounts.map(({ value, currency, context }, index) => (
                      <li key={index}>
                        {amountFormatter.format(value)} {currency} ·{' '}
                        <span lang={metadata.language}>{context}</span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </>
            )}
            {dates.length > 0 && (
              <>
                <dt>Daty</dt>
                <dd>
                  <ul>
                    {dates.map(({ date, context }, index) => (
                      <li key={index}>
                        <time dateTime={date}>{date}</time> ·{' '}
                        <span lang={metadata.language}>{context}</span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </>
            )}
            {keywords.length > 0 && (
              <>
                <dt>Słowa kluczowe</dt>
                <dd lang={metadata.language}>{keywords.join(', ')}</dd>
              </>
            )}
          </dl>
        </div>
      )}
    </div>
  )
}
