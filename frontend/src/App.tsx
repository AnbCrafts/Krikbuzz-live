import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { ToastProvider } from './components/ui/ToastProvider'
import { AuthProvider } from './context/AuthContext'
import { DEMO_MATCH_ID } from './lib/config'
import { LoginPage } from './pages/LoginPage'
import { MatchCentrePage } from './pages/MatchCentrePage'
import { MatchesPage } from './pages/MatchesPage'
import { SignupPage } from './pages/SignupPage'

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route
              path="/"
              element={<MatchCentrePage matchIdOverride={DEMO_MATCH_ID} />}
            />
            <Route path="/matches" element={<MatchesPage />} />
            <Route path="/matches/:id" element={<MatchCentrePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  )
}
