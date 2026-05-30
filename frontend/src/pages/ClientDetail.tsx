import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import type { Client, SentLogEntry, NewNoteBody } from '../types'

type Tab = 'note' | 'log'

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function StatusBadge({ status }: { status: SentLogEntry['status'] }) {
  if (status === 'sent') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
        sent
      </span>
    )
  }
  if (status === 'no_updates') {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
        no updates
      </span>
    )
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
      skipped
    </span>
  )
}

function SentLogRow({ entry }: { entry: SentLogEntry }) {
  const [expanded, setExpanded] = useState(false)
  const truncated = entry.message.length > 100
  const displayText =
    truncated && !expanded ? entry.message.slice(0, 100) + '…' : entry.message

  return (
    <tr>
      <td className="px-6 py-4 text-sm text-gray-900 whitespace-nowrap">
        {formatDate(entry.sent_at)}
      </td>
      <td className="px-6 py-4 text-sm text-gray-600 whitespace-nowrap">{entry.period}</td>
      <td className="px-6 py-4 text-sm">
        <StatusBadge status={entry.status} />
      </td>
      <td className="px-6 py-4 text-sm text-gray-600 max-w-xs">
        <span
          onClick={() => truncated && setExpanded((e) => !e)}
          className={truncated ? 'cursor-pointer hover:text-gray-900' : ''}
        >
          {displayText}
        </span>
      </td>
    </tr>
  )
}

const NOTE_CATEGORIES: { value: NewNoteBody['category']; label: string }[] = [
  { value: 'filing', label: 'filing' },
  { value: 'client_contact', label: 'client contact' },
  { value: 'court_event', label: 'court event' },
  { value: 'internal', label: 'internal (staff only — not sent to client)' },
  { value: 'other', label: 'other' },
]

const CAPTURED_BY_KEY = 'casebrief_captured_by'

export default function ClientDetail() {
  const { id } = useParams<{ id: string }>()
  const [client, setClient] = useState<Client | null>(null)
  const [sentLog, setSentLog] = useState<SentLogEntry[]>([])
  const [loadingClient, setLoadingClient] = useState(true)
  const [loadingLog, setLoadingLog] = useState(true)
  const [clientError, setClientError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('note')

  // Add Note form state
  const [category, setCategory] = useState<NewNoteBody['category']>('filing')
  const [noteBody, setNoteBody] = useState('')
  const [capturedBy, setCapturedBy] = useState(
    () => localStorage.getItem(CAPTURED_BY_KEY) ?? ''
  )
  const [noteErrors, setNoteErrors] = useState<{ noteBody?: string; capturedBy?: string }>({})
  const [submitting, setSubmitting] = useState(false)
  const [successBullet, setSuccessBullet] = useState<string | null>(null)
  const [noteError, setNoteError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    api.clients
      .list()
      .then((clients) => {
        const found = clients.find((c) => c.client_id === id) ?? null
        setClient(found)
        if (!found) setClientError('Client not found.')
        setLoadingClient(false)
      })
      .catch((err: unknown) => {
        setClientError(err instanceof Error ? err.message : 'Failed to load client')
        setLoadingClient(false)
      })

    api.clients
      .sentLog(id)
      .then((log) => {
        setSentLog(log)
        setLoadingLog(false)
      })
      .catch(() => {
        // Non-fatal: show empty log
        setLoadingLog(false)
      })
  }, [id])

  function handleCapturedByChange(value: string) {
    setCapturedBy(value)
    localStorage.setItem(CAPTURED_BY_KEY, value)
    if (noteErrors.capturedBy) {
      setNoteErrors((prev) => ({ ...prev, capturedBy: undefined }))
    }
  }

  function validateNote(): { noteBody?: string; capturedBy?: string } {
    const errs: { noteBody?: string; capturedBy?: string } = {}
    if (!noteBody.trim() || noteBody.trim().length < 5) {
      errs.noteBody = 'Note must be at least 5 characters.'
    }
    if (!capturedBy.trim()) {
      errs.capturedBy = 'Your name is required.'
    }
    return errs
  }

  async function handleNoteSubmit(e: React.FormEvent) {
    e.preventDefault()
    const errs = validateNote()
    if (Object.keys(errs).length > 0) {
      setNoteErrors(errs)
      return
    }
    if (!id) return
    setSubmitting(true)
    setSuccessBullet(null)
    setNoteError(null)
    try {
      const result = await api.clients.addNote(id, {
        category,
        note_body: noteBody,
        captured_by: capturedBy,
      })
      setSuccessBullet(result.bullet)
      setNoteBody('')
      setNoteErrors({})
    } catch (err: unknown) {
      setNoteError(err instanceof Error ? err.message : 'Failed to save note')
    } finally {
      setSubmitting(false)
    }
  }

  if (loadingClient) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    )
  }

  if (clientError || !client) {
    return (
      <div>
        <Link
          to="/"
          className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 mb-6"
        >
          ← All clients
        </Link>
        <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {clientError ?? 'Client not found.'}
        </div>
      </div>
    )
  }

  const sortedLog = [...sentLog].sort(
    (a, b) => new Date(b.sent_at).getTime() - new Date(a.sent_at).getTime()
  )

  return (
    <div>
      <Link
        to="/"
        className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 mb-6"
      >
        ← All clients
      </Link>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        {/* Card header */}
        <div className="px-6 py-5 border-b border-gray-200">
          <h1 className="text-2xl font-semibold text-gray-900 mb-2">{client.name}</h1>
          <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded bg-gray-100 text-gray-700 font-mono text-xs">
              {client.client_id}
            </span>
            <span>{client.email}</span>
            <span>{client.phone_e164}</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200 px-6">
          <button
            onClick={() => setTab('note')}
            className={`py-3 px-1 mr-6 text-sm font-medium border-b-2 transition-colors ${
              tab === 'note'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            Add Note
          </button>
          <button
            onClick={() => setTab('log')}
            className={`py-3 px-1 text-sm font-medium border-b-2 transition-colors ${
              tab === 'log'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {loadingLog ? 'Sent Log' : `Sent Log (${sentLog.length})`}
          </button>
        </div>

        {/* Tab content */}
        <div className="p-6">
          {tab === 'note' && (
            <form onSubmit={handleNoteSubmit} noValidate className="space-y-5 max-w-lg">
              {successBullet && (
                <div className="px-4 py-3 bg-green-50 border border-green-200 rounded-md text-sm text-green-800">
                  <span className="font-medium">Saved:</span> {successBullet}
                </div>
              )}
              {noteError && (
                <div className="px-4 py-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
                  {noteError}
                </div>
              )}

              <div>
                <label
                  htmlFor="category"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Category
                </label>
                <select
                  id="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as NewNoteBody['category'])}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  {NOTE_CATEGORIES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="note_body"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Note
                </label>
                <textarea
                  id="note_body"
                  value={noteBody}
                  onChange={(e) => {
                    setNoteBody(e.target.value)
                    if (noteErrors.noteBody) {
                      setNoteErrors((prev) => ({ ...prev, noteBody: undefined }))
                    }
                  }}
                  rows={4}
                  placeholder="What happened?"
                  className={`w-full px-3 py-2 border rounded-md text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-y ${
                    noteErrors.noteBody ? 'border-red-400' : 'border-gray-300'
                  }`}
                />
                {noteErrors.noteBody && (
                  <p className="mt-1 text-xs text-red-600">{noteErrors.noteBody}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="captured_by"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Your name
                </label>
                <input
                  id="captured_by"
                  type="text"
                  value={capturedBy}
                  onChange={(e) => handleCapturedByChange(e.target.value)}
                  className={`w-full px-3 py-2 border rounded-md text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                    noteErrors.capturedBy ? 'border-red-400' : 'border-gray-300'
                  }`}
                  placeholder="Your name"
                />
                {noteErrors.capturedBy && (
                  <p className="mt-1 text-xs text-red-600">{noteErrors.capturedBy}</p>
                )}
              </div>

              <div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium rounded-md transition-colors"
                >
                  {submitting ? 'Saving…' : 'Save Note'}
                </button>
              </div>
            </form>
          )}

          {tab === 'log' && (
            <div>
              {loadingLog ? (
                <div className="flex items-center justify-center py-10">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
                </div>
              ) : sortedLog.length === 0 ? (
                <p className="text-sm text-gray-500 py-4">
                  No messages sent yet for this client.
                </p>
              ) : (
                <div className="overflow-x-auto -mx-6">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap">
                          Date
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Period
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Status
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Message
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {sortedLog.map((entry, idx) => (
                        <SentLogRow key={`${entry.sent_at}-${idx}`} entry={entry} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
