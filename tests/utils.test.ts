import { describe, expect, it } from 'vitest'
import { groupByTime, stars, todayISO, tomorrowISO } from '../lib/utils'
import type { RideWithUser } from '../lib/types'

describe('dates follow Texas time', () => {
  it('stays on the same day in the evening, when UTC has already moved on', () => {
    const ninePmInTexas = new Date('2026-07-02T02:00:00Z')
    expect(todayISO(ninePmInTexas)).toBe('2026-07-01')
    expect(tomorrowISO(ninePmInTexas)).toBe('2026-07-02')
  })

  it('handles winter time and the end of the year', () => {
    const elevenPmInTexas = new Date('2027-01-01T05:00:00Z')
    expect(todayISO(elevenPmInTexas)).toBe('2026-12-31')
    expect(tomorrowISO(elevenPmInTexas)).toBe('2027-01-01')
  })

  it('does not skip a day when the clocks change', () => {
    expect(tomorrowISO(new Date('2026-03-08T05:30:00Z'))).toBe('2026-03-08')
    expect(tomorrowISO(new Date('2026-11-01T04:30:00Z'))).toBe('2026-11-01')
  })
})

it('groups rides that leave at the same time', () => {
  const ride = (id: string, time: string) =>
    ({ id, is_now: false, depart_date: '2030-05-01', depart_time_start: time }) as RideWithUser
  const groups = groupByTime([ride('a', '08:00'), ride('b', '08:00'), ride('c', '09:00')])
  expect(groups.map((g) => g.rides.map((r) => r.id))).toEqual([['a', 'b'], ['c']])
})

it('always shows five stars', () => {
  expect(stars(4.4)).toBe('★★★★☆')
  expect(stars(5)).toBe('★★★★★')
})
