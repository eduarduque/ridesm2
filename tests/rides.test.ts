import { describe, expect, it } from 'vitest'
import { acceptRequest, adjustSeats } from '../lib/rides'

describe('acceptRequest', () => {
  it('takes the seats and keeps the ride open for more riders', () => {
    expect(acceptRequest({ seats: 3, status: 'open' }, 2)).toEqual({ seats: 1, status: 'filling' })
  })
  it('closes the ride when the last seat goes', () => {
    expect(acceptRequest({ seats: 2, status: 'filling' }, 2)).toEqual({ seats: 0, status: 'matched' })
  })
  it('refuses to overbook', () => {
    expect(acceptRequest({ seats: 1, status: 'open' }, 2)).toBeNull()
  })
  it('refuses rides that are no longer running', () => {
    expect(acceptRequest({ seats: 3, status: 'cancelled' }, 1)).toBeNull()
  })
})

describe('adjustSeats', () => {
  it('reopens a full ride when a seat is added', () => {
    expect(adjustSeats({ seats: 0, status: 'matched' }, 1)).toEqual({ seats: 1, status: 'filling' })
  })
  it('stays between 0 and 8', () => {
    expect(adjustSeats({ seats: 0, status: 'matched' }, -1).seats).toBe(0)
    expect(adjustSeats({ seats: 8, status: 'open' }, 1).seats).toBe(8)
  })
})
