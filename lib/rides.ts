import type { Ride, RideStatus } from './types'

export const MAX_SEATS = 8

/** Columns of the poster that anyone may see. */
export const PUBLIC_POSTER = 'users(id, name, rating)'
/** Signed-in riders also get the phone number, for the Message and Call buttons. */
export const MEMBER_POSTER = 'users(id, name, rating, phone)'

type SeatState = Pick<Ride, 'seats' | 'status'>

/** Seats left after accepting a request, or null if the ride can't fit it. */
export function acceptRequest(ride: SeatState, requested: number): SeatState | null {
  if (requested < 1 || requested > ride.seats) return null
  if (ride.status !== 'open' && ride.status !== 'filling') return null
  const seats = ride.seats - requested
  return { seats, status: seats === 0 ? 'matched' : 'filling' }
}

/** Manual +/- on the driver's own post. Adding a seat reopens a full ride. */
export function adjustSeats(ride: SeatState, delta: number): SeatState {
  const seats = Math.min(MAX_SEATS, Math.max(0, ride.seats + delta))
  let status: RideStatus = ride.status
  if (seats === 0) status = 'matched'
  else if (ride.status === 'matched') status = 'filling'
  return { seats, status }
}
