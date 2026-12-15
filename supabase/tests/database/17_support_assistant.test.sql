-- P6.3 Help assistant: order ownership checks and conversation proofs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into public.orders (id, order_number, email, phone, shipping_address, subtotal_paise, total_paise, tax_inclusive, gst_rate_bp)
values ('fc000000-0000-0000-0000-000000000001', 'IK-2026-990001', 'Guest.Buyer@Example.com', '+919876543210',
        '{"city": "Pune", "pincode": "411001"}', 100000, 100000, true, 500);

select is(public.verify_order_contact('IK-2026-990001', 'guest.buyer@example.com'), 'fc000000-0000-0000-0000-000000000001'::uuid,
  'email matches in any letter case');
select is(public.verify_order_contact('IK-2026-990001', '98765 43210'), 'fc000000-0000-0000-0000-000000000001'::uuid,
  'phone matches by its last 10 digits, spaces allowed');
select is(public.verify_order_contact('IK-2026-990001', '+91-9876543210'), 'fc000000-0000-0000-0000-000000000001'::uuid,
  'phone matches with the country code');
select is(public.verify_order_contact('IK-2026-990001', 'someone@example.com'), null, 'another email does not match');
select is(public.verify_order_contact('IK-2026-990001', '43210'), null, 'a partial phone does not match');
select is(public.verify_order_contact('IK-2026-990002', 'guest.buyer@example.com'), null, 'another order number does not match');
select is(public.verify_order_contact('ik-2026-990001'' or 1=1 --', 'guest.buyer@example.com'), null, 'malformed order numbers are refused');

set local role authenticated;
select throws_ok($$ select public.verify_order_contact('IK-2026-990001', 'guest.buyer@example.com') $$, '42501', null,
  'customers cannot call the check directly (no guessing through the API)');
select is((select count(*)::int from public.ai_order_verifications), 0, 'customers cannot read conversation proofs');
reset role;
set local role anon;
select throws_ok($$ insert into public.ai_order_verifications (conversation_id, order_id) values (gen_random_uuid(), 'fc000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'visitors cannot write proofs');
reset role;

-- A ticket from the assistant keeps the chat; deleting the chat keeps the ticket.
insert into public.ai_conversations (id, session_key, kind) values ('fc100000-0000-0000-0000-000000000001', repeat('b', 64), 'support');
insert into public.support_tickets (id, email, category, description, created_via, conversation_id)
values ('fc200000-0000-0000-0000-000000000001', 'guest.buyer@example.com', 'order', 'Where is my parcel?', 'assistant', 'fc100000-0000-0000-0000-000000000001');
delete from public.ai_conversations where id = 'fc100000-0000-0000-0000-000000000001';
select is((select conversation_id from public.support_tickets where id = 'fc200000-0000-0000-0000-000000000001'), null,
  'tickets outlive purged conversations');

select * from finish();
rollback;
