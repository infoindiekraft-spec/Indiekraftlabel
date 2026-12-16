-- P7.4 Email outbox: what gets queued, the sender's claim/finish cycle, newsletter double opt-in.
begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

insert into auth.users (id, email, aud, role) values
  ('fe000000-0000-0000-0000-000000000001', 'mail-customer@example.com', 'authenticated', 'authenticated'),
  ('fe000000-0000-0000-0000-000000000002', 'mail-staff@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values ('fe000000-0000-0000-0000-000000000002', 'staff');
insert into public.orders (id, order_number, email, phone, shipping_address, subtotal_paise, total_paise, tax_inclusive, gst_rate_bp)
values
  ('fe100000-0000-0000-0000-000000000001', 'IK-2026-990001', 'buyer@example.com', '+919876543210', '{"city": "Pune", "pincode": "411001"}', 100000, 100000, true, 500),
  ('fe100000-0000-0000-0000-000000000002', 'IK-2026-990002', 'buyer2@example.com', '+919876543211', '{"city": "Pune", "pincode": "411001"}', 100000, 100000, true, 500);

create function pg_temp.mail(p_kind text, p_ref uuid) returns text language sql security definer as $$
  select status from public.email_outbox where kind = p_kind and ref_id = p_ref
$$;
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

-- Orders -------------------------------------------------------------------------------------
select is((select count(*)::int from public.email_outbox where ref_id = 'fe100000-0000-0000-0000-000000000001'), 0, 'placing an order queues nothing');
update public.orders set status = 'confirmed' where id = 'fe100000-0000-0000-0000-000000000001';
select is(pg_temp.mail('order_confirmed', 'fe100000-0000-0000-0000-000000000001'), 'queued', 'payment confirmation queues the order email');
select is((select recipient::text from public.email_outbox where kind = 'order_confirmed' and ref_id = 'fe100000-0000-0000-0000-000000000001'), 'buyer@example.com', 'it goes to the order email');
update public.orders set status = 'processing' where id = 'fe100000-0000-0000-0000-000000000001';
update public.orders set status = 'packed' where id = 'fe100000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.email_outbox where ref_id = 'fe100000-0000-0000-0000-000000000001'), 1, 'processing and packing send nothing');
update public.orders set status = 'shipped' where id = 'fe100000-0000-0000-0000-000000000001';
select is(pg_temp.mail('order_shipped', 'fe100000-0000-0000-0000-000000000001'), 'queued', 'shipping queues an email');
update public.orders set status = 'delivered' where id = 'fe100000-0000-0000-0000-000000000001';
select is(pg_temp.mail('order_shipped', 'fe100000-0000-0000-0000-000000000001'), 'skipped', 'an unsent shipped email is dropped once the order is delivered');
select is(pg_temp.mail('order_delivered', 'fe100000-0000-0000-0000-000000000001'), 'queued', 'the delivered email is queued');

-- An already-sent milestone stays sent; each milestone is queued once.
update public.orders set status = 'confirmed' where id = 'fe100000-0000-0000-0000-000000000002';
update public.email_outbox set status = 'sent' where ref_id = 'fe100000-0000-0000-0000-000000000002';
update public.orders set status = 'processing' where id = 'fe100000-0000-0000-0000-000000000002';
update public.orders set status = 'packed' where id = 'fe100000-0000-0000-0000-000000000002';
update public.orders set status = 'shipped' where id = 'fe100000-0000-0000-0000-000000000002';
update public.email_outbox set status = 'sent' where kind = 'order_shipped' and ref_id = 'fe100000-0000-0000-0000-000000000002';
update public.orders set status = 'out_for_delivery' where id = 'fe100000-0000-0000-0000-000000000002';
select is(pg_temp.mail('order_shipped', 'fe100000-0000-0000-0000-000000000002'), 'sent', 'a sent email is never marked superseded');
select is(public.enqueue_email('order_confirmed', 'fe100000-0000-0000-0000-000000000002', 'buyer2@example.com'), false, 'the same email is not queued twice');

-- Support ------------------------------------------------------------------------------------
insert into public.support_tickets (id, email, category, subject, description)
values ('fe200000-0000-0000-0000-000000000001', 'helpme@example.com', 'other', 'Sizing', 'Which size?');
select is(pg_temp.mail('ticket_received', 'fe200000-0000-0000-0000-000000000001'), 'queued', 'a new ticket queues a receipt');
insert into public.support_messages (id, ticket_id, author, body) values
  ('fe300000-0000-0000-0000-000000000001', 'fe200000-0000-0000-0000-000000000001', 'customer', 'Which size?'),
  ('fe300000-0000-0000-0000-000000000002', 'fe200000-0000-0000-0000-000000000001', 'assistant', 'Let me check'),
  ('fe300000-0000-0000-0000-000000000003', 'fe200000-0000-0000-0000-000000000001', 'agent', 'Go one size up.');
select is((select count(*)::int from public.email_outbox where kind = 'ticket_reply' and ref_id in ('fe300000-0000-0000-0000-000000000001', 'fe300000-0000-0000-0000-000000000002', 'fe300000-0000-0000-0000-000000000003')), 1, 'only staff replies are emailed');
select is((select recipient::text from public.email_outbox where kind = 'ticket_reply' and ref_id = 'fe300000-0000-0000-0000-000000000003'), 'helpme@example.com', 'the reply goes to the ticket email');

-- Newsletter ---------------------------------------------------------------------------------
select is(public.newsletter_signup('News@Example.com', 'homepage'), 'queued', 'a new sign-up queues a confirmation');
select is(public.newsletter_signup('news@example.com', 'homepage'), 'recent', 'signing up again straight away sends nothing more');
select is((select count(*)::int from public.newsletter_subscribers where email = 'news@example.com' and confirmed_at is null), 1, 'the subscriber waits for confirmation');
update public.newsletter_subscribers
   set confirm_token_hash = repeat('a', 64), unsubscribe_token_hash = repeat('b', 64), tokens_issued_at = now()
 where email = 'news@example.com';
select is(public.newsletter_confirm(repeat('c', 64)), 'invalid', 'an unknown confirm link is refused');
select is(public.newsletter_confirm(repeat('a', 64)), 'confirmed', 'the confirm link confirms');
select is(public.newsletter_confirm(repeat('a', 64)), 'confirmed', 'clicking it again is harmless');
select is(public.newsletter_signup('news@example.com', 'footer'), 'subscribed', 'a confirmed subscriber is not emailed again');
select is(public.newsletter_unsubscribe(repeat('b', 64)), 'unsubscribed', 'the unsubscribe link works');
select is(public.newsletter_confirm(repeat('a', 64)), 'unsubscribed', 'an old confirm link cannot re-subscribe');
alter table public.email_outbox disable trigger email_outbox_set_updated_at;
update public.email_outbox set status = 'sent', updated_at = now() - interval '1 hour' where kind = 'newsletter_confirm';
alter table public.email_outbox enable trigger email_outbox_set_updated_at;
select is(public.newsletter_signup('news@example.com', 'footer'), 'queued', 'coming back after unsubscribing asks for confirmation again');
select is((select confirmed_at from public.newsletter_subscribers where email = 'news@example.com'), null, 'and the old confirmation no longer counts');
update public.newsletter_subscribers set tokens_issued_at = now() - interval '8 days', confirm_token_hash = repeat('d', 64) where email = 'news@example.com';
select is(public.newsletter_confirm(repeat('d', 64)), 'expired', 'confirm links expire after 7 days');

-- Sending cycle ------------------------------------------------------------------------------
update public.email_outbox set status = 'sent' where status = 'queued';
insert into public.email_outbox (id, kind, ref_id, recipient) values
  ('fe400000-0000-0000-0000-000000000001', 'ticket_received', gen_random_uuid(), 'a@example.com'),
  ('fe400000-0000-0000-0000-000000000002', 'ticket_received', gen_random_uuid(), 'b@example.com');
insert into public.email_outbox (id, kind, ref_id, recipient, created_at) values
  ('fe400000-0000-0000-0000-000000000003', 'ticket_received', gen_random_uuid(), 'old@example.com', now() - interval '3 days');
select is((select count(*)::int from public.claim_emails(10)), 2, 'the sender claims the emails that are due');
select is((select status from public.email_outbox where id = 'fe400000-0000-0000-0000-000000000003'), 'skipped', 'emails older than two days are dropped');
select is((select count(*)::int from public.claim_emails(10)), 0, 'claimed emails are not handed out twice');
select public.finish_email('fe400000-0000-0000-0000-000000000001', 'sent', 'resend-id-1', false);
select is((select status || '/' || provider_id || '/' || (sent_at is not null)::text from public.email_outbox where id = 'fe400000-0000-0000-0000-000000000001'),
  'sent/resend-id-1/true', 'a sent email records the provider id');
select public.finish_email('fe400000-0000-0000-0000-000000000002', 'retry', null, false, 'rate_limited');
select ok((select status = 'queued' and next_attempt_at > now() from public.email_outbox where id = 'fe400000-0000-0000-0000-000000000002'), 'a temporary failure waits before trying again');
update public.email_outbox set status = 'sending', attempts = 5 where id = 'fe400000-0000-0000-0000-000000000002';
select public.finish_email('fe400000-0000-0000-0000-000000000002', 'retry', null, false, 'unavailable');
select is((select status from public.email_outbox where id = 'fe400000-0000-0000-0000-000000000002'), 'failed', 'it gives up after five attempts');

-- Access -------------------------------------------------------------------------------------
select pg_temp.act_as('fe000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.email_outbox), 0, 'customers cannot read the outbox');
select throws_ok($$ select public.claim_emails(5) $$, '42501', null, 'customers cannot claim emails');
select throws_ok($$ select public.newsletter_signup('x@example.com', 'x') $$, '42501', null, 'sign-up goes through the server only');
reset role;
select pg_temp.act_as('fe000000-0000-0000-0000-000000000002');
select ok((select count(*) from public.email_outbox) > 0, 'staff can see what was sent');
reset role;

select * from finish();
rollback;
