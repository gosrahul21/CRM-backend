import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './app/AuthContext'
import { ShopLayout } from './app/ShopLayout'
import { LoginPage } from './features/auth/LoginPage'
import { ShopsPage } from './features/shops/ShopsPage'
import { HomePage } from './features/home/HomePage'
import { NewBillPage } from './features/bill/NewBillPage'
import { StockPage } from './features/stock/StockPage'
import { CustomersPage } from './features/customers/CustomersPage'
import { MorePage } from './features/more/MorePage'
import { SalesHistoryPage } from './features/sales/SalesHistoryPage'
import { AssistantPage } from './features/assistant/AssistantPage'

function RequireAuth({ children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return children
}

function PublicOnly({ children }) {
  const { user } = useAuth()
  if (user) return <Navigate to="/shops" replace />
  return children
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnly>
              <LoginPage />
            </PublicOnly>
          }
        />
        <Route
          path="/shops"
          element={
            <RequireAuth>
              <ShopsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/shops/:shopId"
          element={
            <RequireAuth>
              <ShopLayout />
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="home" replace />} />
          <Route path="home" element={<HomePage />} />
          <Route path="bill" element={<NewBillPage />} />
          <Route path="stock" element={<StockPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="sales" element={<SalesHistoryPage />} />
          <Route path="assistant" element={<AssistantPage />} />
          <Route path="more" element={<MorePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/shops" replace />} />
      </Routes>
    </AuthProvider>
  )
}
