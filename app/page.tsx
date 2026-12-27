import { createClient } from '@/lib/supabase/server'
import FeedClient from '@/components/FeedClient'
import type { RideWithUser } from '@/lib/types'
import { MEMBER_POSTER, PUBLIC_POSTER } from '@/lib/rides'
import { todayISO } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export default async function FeedPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()

  const now = new Date()
  const cutoffIsNow = new Date(now.getTime() - 45 * 60 * 1000).toISOString()
  const todayStr = todayISO(now)

  const { data: rides } = await supabase
    .from('rides')
    .select(`*, ${user ? MEMBER_POSTER : PUBLIC_POSTER}`)
    .in('status', ['open', 'filling'])
    .or(`is_now.eq.false,created_at.gte.${cutoffIsNow}`)
    .or(`is_now.eq.true,depart_date.is.null,depart_date.gte.${todayStr}`)
    .order('created_at', { ascending: false })
    .limit(100)

  return (
    <FeedClient
      initialRides={(rides ?? []) as unknown as RideWithUser[]}
      userId={user?.id ?? null}
    />
  )
}
