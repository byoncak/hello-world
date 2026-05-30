import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import type { NewClientBody } from '../types'

interface FormErrors {
  name?: string
  email?: string
  phone_e164?: string
  frequency?: string
}

export default function NewClient() {
  const navigate = useNavigate()
  const [form, setForm] = useState<NewClientBody>({
    name: '',
    email: '',
    phone_e164: '',
    frequency: 'weekly',
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  function validate(): FormErrors {
    const errs: FormErrors = {}
    if (!form.name.trim()) {
      errs.name = 'Full name is required.'
    }
    if (!form.email.trim()) {
      errs.email = 'Email is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errs.email = 'Enter a valid email address.'
    }
    if (!form.phone_e164.trim()) {
      errs.phone_e164 = 'Phone number is required.'
    } else if (!/^\+\d{10,15}$/.test(form.phone_e164)) {
      errs.phone_e164 = 'Phone must be in E.164 format (e.g. +13035550001).'
    }
    return errs
  }

  function handleChange(field: keyof NewClientBody, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      await api.clients.create(form)
      navigate('/')
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create client')
      setSubmitting(false)
    }
  }

  return (
    <div>
      <Link to="/" className="inline-flex items-center text-sm text-blue-600 hover:text-blue-700 mb-6">
        ← All clients
      </Link>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 max-w-lg">
        <h1 className="text-xl font-semibold text-gray-900 mb-6">Add Client</h1>

        {submitError && (
          <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
            {submitError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
              Full Name
            </label>
            <input
              id="name"
              type="text"
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              className={`w-full px-3 py-2 border rounded-md text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                errors.name ? 'border-red-400' : 'border-gray-300'
              }`}
              placeholder="Jane Smith"
            />
            {errors.name && (
              <p className="mt-1 text-xs text-red-600">{errors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={form.email}
              onChange={(e) => handleChange('email', e.target.value)}
              className={`w-full px-3 py-2 border rounded-md text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                errors.email ? 'border-red-400' : 'border-gray-300'
              }`}
              placeholder="jane@example.com"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-red-600">{errors.email}</p>
            )}
          </div>

          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
              Phone E.164
            </label>
            <input
              id="phone"
              type="tel"
              value={form.phone_e164}
              onChange={(e) => handleChange('phone_e164', e.target.value)}
              className={`w-full px-3 py-2 border rounded-md text-sm text-gray-900 focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                errors.phone_e164 ? 'border-red-400' : 'border-gray-300'
              }`}
              placeholder="+13035550001"
            />
            {errors.phone_e164 && (
              <p className="mt-1 text-xs text-red-600">{errors.phone_e164}</p>
            )}
          </div>

          <div>
            <label htmlFor="frequency" className="block text-sm font-medium text-gray-700 mb-1">
              Frequency
            </label>
            <select
              id="frequency"
              value={form.frequency}
              onChange={(e) => handleChange('frequency', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="weekly">weekly</option>
              <option value="biweekly">biweekly</option>
            </select>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium rounded-md transition-colors"
            >
              {submitting ? 'Creating…' : 'Create Client'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
