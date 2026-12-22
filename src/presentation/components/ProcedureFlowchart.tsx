import type { ReactNode } from 'react'
import './ProcedureFlowchart.css'

export type FlowNodeTone =
  | 'slate'
  | 'amber'
  | 'sky'
  | 'indigo'
  | 'teal'
  | 'violet'
  | 'emerald'

export interface FlowNode {
  id: string
  badge: string
  title: string
  subtitle?: string
  meta?: string
  tone: FlowNodeTone
}

export interface FlowRejectNote {
  label: string
  description: string
}

interface ProcedureFlowchartProps {
  title: string
  summary: string
  description: string
  open: boolean
  onToggle: () => void
  controls?: ReactNode
  nodes: FlowNode[]
  rejectNote?: FlowRejectNote
  footnote?: string
}

function ConnectorArrow() {
  return (
    <span className="pflow__connector" aria-hidden="true">
      <svg width="24" height="14" viewBox="0 0 24 14" fill="none">
        <path
          d="M1 7H21M21 7L15.5 2M21 7L15.5 12"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}

function RejectBranchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M8 5L4 9L8 13M4 9H13C15.2091 9 17 10.7909 17 13C17 14.6569 15.6569 16 14 16H11"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function FlowIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="2" y="3" width="5" height="4" rx="1.2" stroke="currentColor" strokeWidth="1.6" />
      <rect x="13" y="3" width="5" height="4" rx="1.2" stroke="currentColor" strokeWidth="1.6" />
      <rect x="7.5" y="13" width="5" height="4" rx="1.2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7 5H13M10 5V13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export function ProcedureFlowchart({
  title,
  summary,
  description,
  open,
  onToggle,
  controls,
  nodes,
  rejectNote,
  footnote,
}: ProcedureFlowchartProps) {
  return (
    <section className={`pflow${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="pflow__toggle"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="pflow__toggle-left">
          <span className="pflow__icon-badge"><FlowIcon /></span>
          <span className="pflow__heading">
            <h2>{title}</h2>
            <span className="pflow__summary">{summary}</span>
          </span>
        </span>
        <span className="pflow__toggle-action">
          {open ? 'Sembunyikan alur' : 'Lihat flowchart'}
          <span className="pflow__chev" aria-hidden="true">{open ? '▴' : '▾'}</span>
        </span>
      </button>

      {open && (
        <div className="pflow__body">
          <div className="pflow__intro-row">
            <p className="pflow__desc">{description}</p>
            {controls && <div className="pflow__controls">{controls}</div>}
          </div>

          <ol className="pflow__track" aria-label={title}>
            {nodes.map((node, index) => (
              <li key={node.id} className="pflow__item">
                <div className={`pflow__node pflow__node--${node.tone}`}>
                  <div className="pflow__node-top">
                    <span className="pflow__badge">{node.badge}</span>
                    <span className="pflow__step-num">{String(index + 1).padStart(2, '0')}</span>
                  </div>
                  <strong className="pflow__node-title">{node.title}</strong>
                  {node.subtitle && <span className="pflow__node-sub">{node.subtitle}</span>}
                  {node.meta && <span className="pflow__node-meta">{node.meta}</span>}
                </div>
                {index < nodes.length - 1 && <ConnectorArrow />}
              </li>
            ))}
          </ol>

          {rejectNote && (
            <div className="pflow__reject" role="note">
              <span className="pflow__reject-pill">
                <RejectBranchIcon />
                <span>{rejectNote.label}</span>
              </span>
              <span className="pflow__reject-desc">{rejectNote.description}</span>
            </div>
          )}

          {footnote && <p className="pflow__footnote">{footnote}</p>}
        </div>
      )}
    </section>
  )
}
