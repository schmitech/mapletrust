import { Snowflake, Sun } from 'lucide-react'
import { useState } from 'react'
import { Button, useToast } from '../../../components/ui'
import { api } from '../../../lib/api'
import { maskAccount } from '../../../lib/format'
import type { Account, AdminAccountRow } from '../../../lib/types'
import { ReasonDialog } from './ReasonDialog'

/** Freeze / unfreeze action for one account, with reason + confirmation. */
export function AccountStatusButton({ account, onChanged }: { account: Account; onChanged: (row: AdminAccountRow) => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  if (account.status === 'closed') return <span className="text-[12.5px] text-slate-400">Closed</span>
  const freezing = account.status === 'active'
  const label = `${account.product_name} ${maskAccount(account.account_number)}`

  return (
    <>
      <Button
        size="sm"
        variant={freezing ? 'secondary' : 'success'}
        icon={freezing ? <Snowflake className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        onClick={() => setOpen(true)}
      >
        {freezing ? 'Freeze' : 'Unfreeze'}
      </Button>
      <ReasonDialog
        open={open}
        title={freezing ? 'Freeze account' : 'Unfreeze account'}
        confirmLabel={freezing ? 'Freeze account' : 'Unfreeze account'}
        tone={freezing ? 'danger' : 'success'}
        onCancel={() => setOpen(false)}
        onSubmit={async (reason) => {
          const row = await api.patch<AdminAccountRow>(`/admin/accounts/${account.id}/status`, { status: freezing ? 'frozen' : 'active', reason })
          setOpen(false)
          toast('success', `${label} is now ${row.status}.`)
          onChanged(row)
        }}
      >
        <p>
          {freezing ? (
            <>Freezing <strong>{label}</strong> blocks transfers and bill payments involving this account until it is unfrozen. The customer is notified.</>
          ) : (
            <>Unfreezing <strong>{label}</strong> restores normal transfers and bill payments. The customer is notified.</>
          )}
        </p>
      </ReasonDialog>
    </>
  )
}
