-- RideSM access rules, part 2. Run after schema.sql. Safe to run more than once.
--
-- schema.sql decides which ROWS people can reach. This file limits which COLUMNS they
-- can read or change, and closes these gaps:
--   * anyone with the public API key could read every phone number
--   * members could set their own rating and ride count
--   * members could create a request that was already accepted
--   * members could message people they had no ride in common with
--   * the receiver of a message could rewrite its text
--
-- Deploy the matching app version first: older versions ask for the phone column
-- while signed out, and that query fails once this has run.

ALTER TABLE public.match_requests ADD COLUMN IF NOT EXISTS seats_requested INTEGER NOT NULL DEFAULT 1;

-- users: phone numbers are for signed-in members only
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.users FROM anon;
GRANT SELECT (id, name, rating, ride_count, created_at) ON public.users TO anon;

-- users: rating and ride_count are not self-service (id is needed by the app's upsert)
REVOKE INSERT, UPDATE ON public.users FROM authenticated;
GRANT INSERT (id, name, phone, agreed_terms_at) ON public.users TO authenticated;
GRANT UPDATE (id, name, phone, agreed_terms_at) ON public.users TO authenticated;

-- match_requests: start as pending, never on your own ride; only the status can change
DROP POLICY IF EXISTS "match_requests_insert" ON public.match_requests;
CREATE POLICY "match_requests_insert" ON public.match_requests FOR INSERT
  WITH CHECK (
    auth.uid() = requester_id
    AND status = 'pending'
    AND seats_requested BETWEEN 1 AND 8
    AND auth.uid() NOT IN (SELECT user_id FROM public.rides WHERE id = ride_id)
  );
REVOKE UPDATE ON public.match_requests FROM authenticated;
GRANT UPDATE (status) ON public.match_requests TO authenticated;

-- messages: only between a ride's owner and someone who asked to join that ride
DROP POLICY IF EXISTS "messages_insert" ON public.messages;
CREATE POLICY "messages_insert" ON public.messages FOR INSERT
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1
      FROM public.rides r
      JOIN public.match_requests m ON m.ride_id = r.id
      WHERE r.id = messages.ride_id
        AND (
          (r.user_id = messages.sender_id AND m.requester_id = messages.receiver_id)
          OR (r.user_id = messages.receiver_id AND m.requester_id = messages.sender_id)
        )
    )
  );

-- messages: marking as read is the only allowed edit
REVOKE UPDATE ON public.messages FROM authenticated;
GRANT UPDATE (read_at) ON public.messages TO authenticated;
