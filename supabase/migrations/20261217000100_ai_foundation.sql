-- P6.1: AI assistant foundation.
-- Conversations and messages are written only by server code with the service role
-- (no insert/update policies); owners and staff read them (policies from P1).

alter table public.ai_messages
  add constraint ai_messages_content_size check (char_length(content) between 1 and 20000),
  add constraint ai_messages_tool_name check (tool_name is null or tool_name ~ '^[a-z_]{1,64}$'),
  -- Token use of an assistant reply, for cost monitoring. Null for other rows.
  add column input_tokens integer check (input_tokens >= 0),
  add column output_tokens integer check (output_tokens >= 0),
  -- Which provider answered ('anthropic' or 'mock'), so test replies are never mistaken for real ones.
  add column provider text check (provider is null or provider in ('anthropic', 'mock'));

alter table public.ai_conversations
  add constraint ai_conversations_session_key check (session_key is null or session_key ~ '^[0-9a-f]{64}$');

-- Removes conversations not touched for p_days days (data minimisation). Service role only.
create or replace function public.purge_ai_conversations(p_days integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_days is null or p_days < 1 then
    raise exception 'invalid_days' using errcode = '22023';
  end if;
  delete from public.ai_conversations where updated_at < now() - make_interval(days => p_days);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.purge_ai_conversations(integer) from public, anon, authenticated;
grant execute on function public.purge_ai_conversations(integer) to service_role;

-- Keep updated_at moving when messages arrive, so purging uses the last activity.
create or replace function public.touch_ai_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ai_conversations set updated_at = now() where id = new.conversation_id;
  return new;
end;
$$;
revoke all on function public.touch_ai_conversation() from public, anon, authenticated;
create trigger ai_messages_touch_conversation after insert on public.ai_messages
  for each row execute function public.touch_ai_conversation();
