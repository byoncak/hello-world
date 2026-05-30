import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import type { Client, Frequency } from '../types'

export default function ClientList() {
  const navigate = useNavigate()
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.clients
      .list()
      .then((data) => {
        setClients(data)
        setLoading(false)
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Failed to load clients')
        setLoading(false)
      })
  }, [])

  function handleFrequencyChange(client: Client, value: Frequency) {
    const previous = client.frequency
    setClients((prev) =>
      prev.map((c) => (c.client_id === client.client_id ? { ...c, frequency: value } : c))
    )
    api.clients.update(client.client_id, { frequency: value }).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Update failed')
      setClients((prev) =>
        prev.map((c) =>
          c.client_id === client.client_id ? { ...c, frequency: previous } : c
        )
      )
    })
  }

  function handleActiveChange(client: Client, checked: boolean) {
    const previous = client.active
    setClients((prev) =>
      prev.map((c) => (c.client_id === client.client_id ? { ...c, active: checked } : c))
    )
    api.clients.update(client.client_id, { active: checked }).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Update failed')
      setClients((prev) =>
        prev.map((c) =>
          c.client_id === client.client_id ? { ...c, active: previous } : c
        )
      )
    })
  }

  function formatLastContacted(value: string | null): string {
    if (!value) return '—'
    const d = new Date(value)
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Clients</h1>
        <button
          onClick={() => navigate('/clients/new')}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md transition-colors"
        >
          Add Client
        </button>
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Name
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Phone
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Frequency
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Active
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Last Contacted
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {clients.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-gray-500">
                  No clients yet. Add one to get started.
                </td>
              </tr>
            ) : (
              clients.map((client) => {
                const textClass = client.active ? 'text-gray-900' : 'text-gray-400'
                return (
                  <tr
                    key={client.client_id}
                    onClick={() => navigate(`/clients/${client.client_id}`)}
                    className="cursor-pointer hover:bg-gray-50 transition-colors"
                  >
                    <td className={`px-6 py-4 text-sm font-medium ${textClass}`}>
                      {client.name}
                    </td>
                    <td className={`px-6 py-4 text-sm ${textClass}`}>{client.phone_e164}</td>
                    <td
                      className="px-6 py-4 text-sm"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={client.frequency}
                        onChange={(e) =>
                          handleFrequencyChange(client, e.target.value as Frequency)
                        }
                        className={`text-sm border border-gray-300 rounded px-2 py-1 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 ${textClass}`}
                      >
                        <option value="weekly">weekly</option>
                        <option value="biweekly">biweekly</option>
                        <option value="paused">paused</option>
                      </select>
                    </td>
                    <td
                      className="px-6 py-4 text-sm"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={client.active}
                        onChange={(e) => handleActiveChange(client, e.target.checked)}
                        className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 cursor-pointer"
                      />
                    </td>
                    <td className={`px-6 py-4 text-sm ${textClass}`}>
                      {formatLastContacted(client.last_contacted)}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
