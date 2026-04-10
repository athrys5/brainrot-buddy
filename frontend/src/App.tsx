import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom'
import { ImportPage } from './pages/ImportPage'
import { DashboardPage } from './pages/DashboardPage'
import { SettingsPage } from './pages/SettingsPage'

function Nav() {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `px-4 py-2 rounded-md text-sm font-medium transition ${
      isActive ? 'bg-purple-600 text-white' : 'text-gray-300 hover:bg-gray-800'
    }`

  return (
    <nav className="flex items-center gap-2 px-6 py-4 border-b border-gray-800">
      <span className="text-lg font-semibold mr-4">Brainrot Buddy</span>
      <NavLink to="/import" className={linkClass}>Import</NavLink>
      <NavLink to="/dashboard" className={linkClass}>Dashboard</NavLink>
      <NavLink to="/settings" className={linkClass}>Settings</NavLink>
    </nav>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-full flex flex-col">
        <Nav />
        <main className="flex-1 p-6 max-w-6xl mx-auto w-full">
          <Routes>
            <Route path="/" element={<Navigate to="/import" replace />} />
            <Route path="/import" element={<ImportPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
