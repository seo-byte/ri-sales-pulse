import { useState, useEffect } from 'react'
import { Users as UsersIcon, Loader2 } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { formatDateTime } from '@/lib/date'
import { EmptyState } from '@/components/shared/EmptyState'
import { SyncTimestamp } from '@/components/shared/SyncTimestamp'

interface User {
  id: string
  name: string
  email: string
  role: string
  is_active: number
  synced_at: string
}

export function UsersPage() {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch<{ users: User[] }>('/records/users')
      .then((data) => setUsers(data.users))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-(--muted-foreground)" />
      </div>
    )
  }

  const latestSync = users.length > 0 ? users[0].synced_at : null

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <UsersIcon className="h-5 w-5 text-(--muted-foreground)" />
        <div>
          <h2 className="text-xl font-semibold">Users</h2>
          <p className="text-sm text-(--muted-foreground)">
            {users.length} GHL sub-account user{users.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      {users.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="rounded-lg border border-(--border) bg-(--card) overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-(--border) bg-(--muted)">
                <th className="text-left text-xs font-medium text-(--muted-foreground) px-4 py-2">Name</th>
                <th className="text-left text-xs font-medium text-(--muted-foreground) px-4 py-2">Email</th>
                <th className="text-left text-xs font-medium text-(--muted-foreground) px-4 py-2">Role</th>
                <th className="text-left text-xs font-medium text-(--muted-foreground) px-4 py-2 w-20">Active</th>
                <th className="text-left text-xs font-medium text-(--muted-foreground) px-4 py-2">Synced At</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b border-(--border) last:border-0">
                  <td className="px-4 py-2.5 font-medium">{user.name}</td>
                  <td className="px-4 py-2.5 text-(--muted-foreground)">{user.email}</td>
                  <td className="px-4 py-2.5 capitalize">{user.role}</td>
                  <td className="px-4 py-2.5">
                    <span className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 rounded-full ${user.is_active ? 'bg-green-500' : 'bg-red-400'}`}
                      />
                      <span className="text-xs text-(--muted-foreground)">
                        {user.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-(--muted-foreground)">
                    {formatDateTime(user.synced_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SyncTimestamp timestamp={latestSync} />
    </div>
  )
}
