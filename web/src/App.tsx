import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { InstallProvider } from './components/InstallBanner'
import Home from './pages/Home'
import Settings from './pages/Settings'
import Share from './pages/Share'

export default function App() {
  return (
    <BrowserRouter>
      <InstallProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/share" element={<Share />} />
        </Routes>
      </InstallProvider>
    </BrowserRouter>
  )
}
