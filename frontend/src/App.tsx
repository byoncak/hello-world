import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import ClientList from './pages/ClientList'
import NewClient from './pages/NewClient'
import ClientDetail from './pages/ClientDetail'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<ClientList />} />
          <Route path="clients/new" element={<NewClient />} />
          <Route path="clients/:id" element={<ClientDetail />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
