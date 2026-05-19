'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSocketEvent, useSocketRoom } from '@/shared/hooks/useSocket.hook'
import type { AccountScoreUpdatedPayload } from '@/shared/types/socket.types'
import { useAccountDetail } from './hooks/useAccounts'
import type { Account } from './account.types'

// ---------------------------------------------------------------------------
// Context value
// ---------------------------------------------------------------------------

export interface AccountDetailContextValue {
  accountId: string
  account: Account | undefined
  isLoading: boolean
  isError: boolean
  refetch: () => void
}

const AccountDetailContext = createContext<AccountDetailContextValue | null>(null)

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

interface Props {
  accountId: string
  children: ReactNode
}

export function AccountDetailProvider({ accountId, children }: Props) {
  const queryClient = useQueryClient()
  const { data: account, isLoading, isError, refetch } = useAccountDetail(accountId)

  useSocketRoom(`account:${accountId}`)

  const handleScoreUpdate = useCallback(
    (payload: AccountScoreUpdatedPayload) => {
      if (payload.platform_author_id === accountId) {
        queryClient.invalidateQueries({ queryKey: ['account', accountId] })
        queryClient.invalidateQueries({ queryKey: ['account', accountId, 'score-history'] })
      }
    },
    [accountId, queryClient],
  )

  useSocketEvent('score_update', handleScoreUpdate)

  const value = useMemo<AccountDetailContextValue>(
    () => ({
      accountId,
      account,
      isLoading,
      isError,
      refetch,
    }),
    [accountId, account, isLoading, isError, refetch],
  )

  return (
    <AccountDetailContext.Provider value={value}>
      {children}
    </AccountDetailContext.Provider>
  )
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAccountDetailContext(): AccountDetailContextValue {
  const ctx = useContext(AccountDetailContext)
  if (!ctx) throw new Error('useAccountDetailContext must be used inside <AccountDetailProvider>')
  return ctx
}
