import { Navigate, Route, Routes } from 'react-router'
import Layout from './components/Layout.jsx'
import RequireAuth from './components/RequireAuth.jsx'
import LoginPage from './pages/LoginPage.jsx'
import SurgePage from './pages/SurgePage.jsx'
import DicePage from './pages/DicePage.jsx'
import FairnessPage from './pages/FairnessPage.jsx'
import WalletPage from './pages/WalletPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'

export default function App () {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/surge" replace />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="surge" element={<SurgePage />} />
        <Route path="fairness" element={<FairnessPage />} />
        <Route path="dice" element={<RequireAuth><DicePage /></RequireAuth>} />
        <Route path="wallet" element={<RequireAuth><WalletPage /></RequireAuth>} />
        <Route path="admin" element={<RequireAuth admin><AdminPage /></RequireAuth>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
