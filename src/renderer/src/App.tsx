import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AppShell } from '@/components/layout/AppShell'
import { DashboardPage } from '@/pages/DashboardPage'
import { PipelinesPage } from '@/pages/records/PipelinesPage'
import { StagesPage } from '@/pages/records/StagesPage'
import { OpportunitiesPage } from '@/pages/records/OpportunitiesPage'
import { UsersPage } from '@/pages/records/UsersPage'
import { ContactsPage } from '@/pages/records/ContactsPage'
import { MessagesPage } from '@/pages/records/MessagesPage'
import { PulseLogPage } from '@/pages/records/PulseLogPage'
import { LogsPage } from '@/pages/LogsPage'

export function App() {
  return (
    <HashRouter>
      <AppShell>
        <Routes>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/records/pipelines" element={<PipelinesPage />} />
          <Route path="/records/stages" element={<StagesPage />} />
          <Route path="/records/opportunities" element={<OpportunitiesPage />} />
          <Route path="/records/users" element={<UsersPage />} />
          <Route path="/records/contacts" element={<ContactsPage />} />
          <Route path="/records/messages" element={<MessagesPage />} />
          <Route path="/records/pulse-log" element={<PulseLogPage />} />
          <Route path="/logs" element={<LogsPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AppShell>
    </HashRouter>
  )
}
