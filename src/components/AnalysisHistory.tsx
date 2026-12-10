import { historyLimit } from '../lib/history'
import type { HistoryEntry } from '../lib/history'

const dateFormatter = new Intl.DateTimeFormat('pl', {
  dateStyle: 'short',
  timeStyle: 'short',
})

interface Props {
  entries: HistoryEntry[]
  selectedId?: number
  busy: boolean
  clearing: boolean
  message: string
  onOpen: (entry: HistoryEntry) => void
  onClear: () => void
}

export function AnalysisHistory({
  entries,
  selectedId,
  busy,
  clearing,
  message,
  onOpen,
  onClear,
}: Props) {
  return (
    <section className="panel history-panel" aria-labelledby="history-title">
      <div className="history-header">
        <div>
          <h2 id="history-title">Historia analiz</h2>
          <p>
            Wyniki {historyLimit} ostatnich analiz są zapisywane w tej
            przeglądarce.
          </p>
        </div>
        {entries.length > 0 && (
          <button
            type="button"
            className="secondary-button"
            disabled={clearing}
            onClick={onClear}
          >
            {clearing ? 'Czyszczę historię…' : 'Wyczyść historię'}
          </button>
        )}
      </div>
      {entries.length > 0 ? (
        <ul className="history-list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                className="history-entry"
                aria-pressed={selectedId === entry.id}
                disabled={busy || clearing}
                onClick={() => onOpen(entry)}
              >
                <span>{entry.result.document.fileName}</span>
                <time dateTime={entry.savedAt}>
                  {dateFormatter.format(new Date(entry.savedAt))}
                </time>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="history-empty">Brak zapisanych analiz.</p>
      )}
      <div className="history-message" role="status">
        {message}
      </div>
    </section>
  )
}
