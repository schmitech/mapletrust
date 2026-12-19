import { useEffect, useId, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ConfirmDialog, Field, Textarea } from '../../../components/ui'
import { ApiError, errorMessage } from '../../../lib/api'

/** Confirmation dialog that requires an audit reason (3–200 characters). */
export function ReasonDialog({ open, title, confirmLabel, tone, children, onCancel, onSubmit }: {
  open: boolean
  title: string
  confirmLabel: string
  tone: 'primary' | 'danger' | 'success'
  children: ReactNode
  onCancel: () => void
  /** Performs the request; throwing keeps the dialog open with the error shown. */
  onSubmit: (reason: string) => Promise<void>
}) {
  const id = useId()
  const [reason, setReason] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setReason('')
      setFieldError(undefined)
      setError(null)
    }
  }, [open])

  const submit = async () => {
    const value = reason.trim()
    if (value.length < 3) return setFieldError('Enter a reason of at least 3 characters.')
    if (value.length > 200) return setFieldError('Keep the reason to 200 characters or fewer.')
    setFieldError(undefined)
    setError(null)
    setBusy(true)
    try {
      await onSubmit(value)
    } catch (err) {
      const fe = err instanceof ApiError ? err.fieldErrors().reason : undefined
      if (fe) setFieldError(fe)
      else setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  // Portalled so table-cell styles (alignment, nowrap) of the trigger don't leak in.
  return createPortal(
    <ConfirmDialog open={open} title={title} confirmLabel={confirmLabel} tone={tone} loading={busy} error={error} onCancel={onCancel} onConfirm={submit}>
      {children}
      <Field label="Reason" htmlFor={id} required error={fieldError} hint="Recorded in the audit log. 3–200 characters.">
        <Textarea
          id={id}
          rows={3}
          maxLength={200}
          value={reason}
          invalid={!!fieldError}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Suspected unauthorized access reported by customer"
        />
      </Field>
    </ConfirmDialog>,
    document.body,
  )
}
