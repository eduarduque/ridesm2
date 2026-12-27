import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, afterEach, describe, expect, it } from 'vitest'

// Runs the real SQL files in an in-process Postgres and checks what each kind of
// visitor can do. The stubs below stand in for what Supabase provides.
const SUPABASE_STUBS = `
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
  CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
  CREATE PUBLICATION supabase_realtime;
`
const DRIVER = '00000000-0000-0000-0000-000000000001'
const RIDER = '00000000-0000-0000-0000-000000000002'
const STRANGER = '00000000-0000-0000-0000-000000000003'
const RIDE = '00000000-0000-0000-0000-0000000000aa'

const sql = (file: string) => readFileSync(new URL(`../supabase/${file}`, import.meta.url), 'utf8')
let db: PGlite

async function as(user: string | null) {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '${user ?? ''}', false); SET ROLE ${user ? 'authenticated' : 'anon'};`)
}
const requestSeat = (who: string, status = 'pending') =>
  db.query(`INSERT INTO match_requests (ride_id, requester_id, status) VALUES ('${RIDE}', '${who}', '${status}')`)
const message = (from: string, to: string) =>
  db.query(`INSERT INTO messages (ride_id, sender_id, receiver_id, body) VALUES ('${RIDE}', '${from}', '${to}', 'hi')`)

beforeAll(async () => {
  db = new PGlite()
  await db.exec(SUPABASE_STUBS)
  await db.exec(sql('schema.sql'))
  await db.exec(sql('hardening.sql'))
  await db.exec(sql('hardening.sql')) // must be safe to run twice
  await db.exec(`
    INSERT INTO users (id, name, phone) VALUES
      ('${DRIVER}', 'Driver', '+15125550101'), ('${RIDER}', 'Rider', '+15125550102'), ('${STRANGER}', 'Stranger', '+15125550103');
    INSERT INTO rides (id, user_id, type, from_city, to_city, seats) VALUES
      ('${RIDE}', '${DRIVER}', 'offer', 'San Marcos', 'Austin', 2);
  `)
}, 60_000)

// Every test runs in a transaction that is thrown away
beforeEach(async () => { await db.exec('BEGIN') })
afterEach(async () => { await db.exec('ROLLBACK; RESET ROLE;') })

describe('phone numbers', () => {
  it('are hidden from signed-out visitors', async () => {
    await as(null)
    await expect(db.query('SELECT phone FROM users')).rejects.toThrow(/permission denied/)
  })
  it('do not stop visitors from seeing the feed', async () => {
    await as(null)
    const { rows } = await db.query('SELECT r.to_city, u.name FROM rides r JOIN users u ON u.id = r.user_id')
    expect(rows).toEqual([{ to_city: 'Austin', name: 'Driver' }])
  })
  it('are visible to members', async () => {
    await as(RIDER)
    expect((await db.query('SELECT phone FROM users')).rows).toHaveLength(3)
  })
})

describe('profiles', () => {
  it('can be created and edited by their owner', async () => {
    await as(RIDER)
    await db.query(`INSERT INTO users (id, name, phone) VALUES ('${RIDER}', 'New', '1')
      ON CONFLICT (id) DO UPDATE SET id = excluded.id, name = excluded.name, phone = excluded.phone`)
    expect((await db.query(`SELECT name FROM users WHERE id = '${RIDER}'`)).rows).toEqual([{ name: 'New' }])
  })
  it('cannot be edited by anyone else', async () => {
    await as(STRANGER)
    expect((await db.query(`UPDATE users SET name = 'x' WHERE id = '${RIDER}'`)).affectedRows).toBe(0)
  })
  it('do not let you set your own rating', async () => {
    await as(RIDER)
    await expect(db.query(`UPDATE users SET rating = 5 WHERE id = '${RIDER}'`)).rejects.toThrow(/permission denied/)
  })
})

describe('seat requests', () => {
  it('can be sent and then accepted by the driver', async () => {
    await as(RIDER)
    await requestSeat(RIDER)
    await as(DRIVER)
    expect((await db.query(`UPDATE match_requests SET status = 'accepted'`)).affectedRows).toBe(1)
  })
  it('cannot arrive already accepted', async () => {
    await as(RIDER)
    await expect(requestSeat(RIDER, 'accepted')).rejects.toThrow(/row-level security/)
  })
  it('cannot be accepted by the rider who sent them', async () => {
    await as(RIDER)
    await requestSeat(RIDER)
    expect((await db.query(`UPDATE match_requests SET status = 'accepted'`)).affectedRows).toBe(0)
  })
  it('cannot be sent to your own ride or in someone else\'s name', async () => {
    await as(DRIVER)
    await expect(requestSeat(DRIVER)).rejects.toThrow(/row-level security/)
    await db.exec('ROLLBACK; BEGIN')
    await as(STRANGER)
    await expect(requestSeat(RIDER)).rejects.toThrow(/row-level security/)
  })
})

describe('messages', () => {
  it('work both ways once a rider has asked for a seat', async () => {
    await as(RIDER)
    await requestSeat(RIDER)
    await message(RIDER, DRIVER)
    await as(DRIVER)
    await message(DRIVER, RIDER)
    expect((await db.query('SELECT 1 FROM messages')).rows).toHaveLength(2)
  })
  it('are blocked between people with no ride in common', async () => {
    await as(STRANGER)
    await expect(message(STRANGER, DRIVER)).rejects.toThrow(/row-level security/)
  })
  it('are private to the two people in the chat', async () => {
    await as(RIDER)
    await requestSeat(RIDER)
    await message(RIDER, DRIVER)
    await as(STRANGER)
    expect((await db.query('SELECT 1 FROM messages')).rows).toHaveLength(0)
  })
  it('can be marked as read but not rewritten', async () => {
    await as(RIDER)
    await requestSeat(RIDER)
    await message(RIDER, DRIVER)
    await as(DRIVER)
    expect((await db.query('UPDATE messages SET read_at = now()')).affectedRows).toBe(1)
    await expect(db.query(`UPDATE messages SET body = 'changed'`)).rejects.toThrow(/permission denied/)
  })
})
