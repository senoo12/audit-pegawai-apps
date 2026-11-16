import type { AuthUser } from '../../domain/auth/authTypes'

/** Hanya nama dan peran dari context; email tidak ditampilkan. */
export default function UserBadge({ user }: { user: AuthUser }) {
  return (
    <div className="user-chip">
      <span className="user-name">{user.displayName}</span>
      <span className="user-role">{user.role}</span>
    </div>
  )
}
