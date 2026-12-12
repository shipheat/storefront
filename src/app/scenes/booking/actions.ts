'use server'

import { accountBookings } from '@app/lib/flags'
import {
  searchAvailability as searchAvailabilityAction,
  joinWaitlist as joinWaitlistAction,
  cancelMyBooking as cancelMyBookingAction,
  cancelMySeries as cancelMySeriesAction,
  claimMyWaitlistOffer as claimMyWaitlistOfferAction,
  leaveMyWaitlist as leaveMyWaitlistAction,
  rescheduleMyBooking as rescheduleMyBookingAction,
  searchRescheduleSlots as searchRescheduleSlotsAction,
} from '@paakd/actions'

/** Each action has a fresh request; an open tab cannot retain an enabled flag. */
async function enabled(): Promise<boolean> {
  try {
    return await accountBookings()
  } catch {
    return false
  }
}

export async function searchAvailability(
  ...args: Parameters<typeof searchAvailabilityAction>
): Promise<Awaited<ReturnType<typeof searchAvailabilityAction>>> {
  if (!(await enabled())) return { ok: false, reason: 'failed' }
  return await searchAvailabilityAction(...args)
}

export async function joinWaitlist(
  ...args: Parameters<typeof joinWaitlistAction>
): Promise<Awaited<ReturnType<typeof joinWaitlistAction>>> {
  if (!(await enabled())) return { ok: false, reason: 'failed' }
  return await joinWaitlistAction(...args)
}

export async function cancelMyBooking(
  ...args: Parameters<typeof cancelMyBookingAction>
): Promise<Awaited<ReturnType<typeof cancelMyBookingAction>>> {
  if (!(await enabled())) return { ok: false, reason: 'failed' }
  return await cancelMyBookingAction(...args)
}

export async function cancelMySeries(
  ...args: Parameters<typeof cancelMySeriesAction>
): Promise<Awaited<ReturnType<typeof cancelMySeriesAction>>> {
  if (!(await enabled())) return { ok: false, reason: 'failed' }
  return await cancelMySeriesAction(...args)
}

export async function claimMyWaitlistOffer(
  ...args: Parameters<typeof claimMyWaitlistOfferAction>
): Promise<Awaited<ReturnType<typeof claimMyWaitlistOfferAction>>> {
  if (!(await enabled())) return { ok: false, reason: 'failed' }
  return await claimMyWaitlistOfferAction(...args)
}

export async function leaveMyWaitlist(
  ...args: Parameters<typeof leaveMyWaitlistAction>
): Promise<Awaited<ReturnType<typeof leaveMyWaitlistAction>>> {
  if (!(await enabled())) return { ok: false, reason: 'failed' }
  return await leaveMyWaitlistAction(...args)
}

export async function rescheduleMyBooking(
  ...args: Parameters<typeof rescheduleMyBookingAction>
): Promise<Awaited<ReturnType<typeof rescheduleMyBookingAction>>> {
  if (!(await enabled())) return { ok: false, reason: 'failed' }
  return await rescheduleMyBookingAction(...args)
}

export async function searchRescheduleSlots(
  ...args: Parameters<typeof searchRescheduleSlotsAction>
): Promise<Awaited<ReturnType<typeof searchRescheduleSlotsAction>>> {
  if (!(await enabled())) return { ok: false, reason: 'failed' }
  return await searchRescheduleSlotsAction(...args)
}
