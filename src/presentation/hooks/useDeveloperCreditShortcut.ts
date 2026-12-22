import { useCallback, useEffect, useRef, useState } from 'react'
import {
  advanceKeySequence,
  createInitialSequenceState,
  isEditableTarget,
  type SequenceTrackerState,
} from './developerCreditShortcut'

/**
 * Hook global untuk mendengarkan urutan shortcut:
 * ArrowUp -> ArrowRight -> ArrowLeft -> ArrowDown -> s -> p -> i
 */
export function useDeveloperCreditShortcut() {
  const [open, setOpen] = useState(false)
  const trackerRef = useRef<SequenceTrackerState>(createInitialSequenceState())

  const close = useCallback(() => {
    setOpen(false)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (open) {
        if (event.key === 'Escape') {
          event.preventDefault()
          setOpen(false)
        }
        return
      }

      if (isEditableTarget(event.target)) {
        trackerRef.current = createInitialSequenceState()
        return
      }

      const result = advanceKeySequence(
        trackerRef.current,
        {
          key: event.key,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          metaKey: event.metaKey,
          repeat: event.repeat,
        },
        Date.now(),
      )

      trackerRef.current = result.state

      if (result.matched) {
        setOpen(true)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return { open, close }
}
