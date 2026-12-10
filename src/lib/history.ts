import { z } from 'zod'
import { analysisSchema } from './analysis'
import type { Analysis } from './analysis'

const databaseName = 'pdf-insight-history'
const storeName = 'analyses'
export const historyLimit = 5

const historyEntrySchema = z.strictObject({
  id: z.number().int().positive(),
  savedAt: z.iso.datetime(),
  result: analysisSchema,
})

export type HistoryEntry = z.infer<typeof historyEntrySchema>

function openHistory() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, {
        keyPath: 'id',
        autoIncrement: true,
      })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openHistory()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(storeName, mode)
      const request = run(transaction.objectStore(storeName))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    database.close()
  }
}

export async function readHistory(): Promise<HistoryEntry[]> {
  const records = await withStore('readonly', (store) => store.getAll())
  return records.reverse().flatMap((record: unknown) => {
    const parsed = historyEntrySchema.safeParse(record)
    return parsed.success ? [parsed.data] : []
  })
}

export async function saveToHistory(result: Analysis) {
  const id = await withStore('readwrite', (store) => {
    const added = store.add({ result, savedAt: new Date().toISOString() })
    const request = store.openCursor(null, 'prev')
    let remaining = historyLimit
    // The insert and removal of old records must commit together.
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      if (remaining > 0) remaining--
      else cursor.delete()
      cursor.continue()
    }
    return added
  })
  return z.number().int().positive().parse(id)
}

export async function clearHistory() {
  await withStore('readwrite', (store) => store.clear())
}
