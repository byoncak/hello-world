import { Link, Outlet } from 'react-router-dom'

export default function Layout() {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 py-3">
          <Link to="/" className="flex items-center gap-2 w-fit">
            <span className="text-blue-600 font-bold text-xl">⚖</span>
            <span className="font-semibold text-gray-900 text-lg tracking-tight">CaseBrief</span>
          </Link>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
