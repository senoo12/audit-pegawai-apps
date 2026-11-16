import type { ReactNode } from 'react'
import './AppSidebar.css'

export interface SidebarItem<K extends string> {
  key: K
  label: string
  icon: ReactNode
}

export interface SidebarSection<K extends string> {
  /** Judul grup (huruf kapital kecil); kosong = tanpa judul. */
  title?: string
  items: SidebarItem<K>[]
}

interface AppSidebarProps<K extends string> {
  sections: SidebarSection<K>[]
  active: K
  onSelect: (key: K) => void
}

/** Navigasi kiri. Item yang tidak boleh diakses role tidak dikirim ke sini. */
export function AppSidebar<K extends string>({ sections, active, onSelect }: AppSidebarProps<K>) {
  return (
    <nav className="app-sidebar" aria-label="Navigasi utama">
      {sections
        .filter((section) => section.items.length > 0)
        .map((section, index) => (
          <div className="app-sidebar__section" key={section.title ?? `section-${index}`}>
            {section.title && <div className="app-sidebar__title">{section.title}</div>}
            <ul>
              {section.items.map((item) => (
                <li key={item.key}>
                  <button
                    type="button"
                    className={`app-sidebar__item${item.key === active ? ' is-active' : ''}`}
                    aria-current={item.key === active ? 'page' : undefined}
                    onClick={() => onSelect(item.key)}
                  >
                    <span className="app-sidebar__icon" aria-hidden="true">{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </nav>
  )
}

/* ---------- Ikon garis sederhana (inline SVG, tanpa dependensi) ---------- */

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const SidebarIcons = {
  team: (
    <Svg>
      <circle cx="12" cy="7.5" r="3" />
      <path d="M6.5 19c.5-3 2.7-4.8 5.5-4.8s5 1.8 5.5 4.8" />
      <circle cx="5" cy="10" r="2.2" />
      <circle cx="19" cy="10" r="2.2" />
      <path d="M1.8 17.5c.3-1.8 1.5-3 3.2-3.2M22.2 17.5c-.3-1.8-1.5-3-3.2-3.2" />
    </Svg>
  ),
  calendar: (
    <Svg>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </Svg>
  ),
  users: (
    <Svg>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5" />
      <path d="M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2" />
    </Svg>
  ),
  folder: (
    <Svg>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </Svg>
  ),
  fileText: (
    <Svg>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </Svg>
  ),
  grid: (
    <Svg>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 10h16M4 15h16M10 4v16" />
    </Svg>
  ),
  userCog: (
    <Svg>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5 1.2 0 2.3.3 3.2.7" />
      <circle cx="18" cy="17" r="2.2" />
      <path d="M18 13.3v1.5M18 19.2v1.5M14.3 17h1.5M20.2 17h1.5" />
    </Svg>
  ),
  shield: (
    <Svg>
      <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" />
      <path d="M9 12l2 2 4-4" />
    </Svg>
  ),
}
