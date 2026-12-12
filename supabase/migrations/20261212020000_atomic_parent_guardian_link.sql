-- Add a parent membership and link the existing account to its Rider atomically.
create or replace function public.link_existing_parent_to_student(
  p_community_id uuid,
  p_email text,
  p_student_id uuid,
  p_expected_parent_user_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_parent_user_id uuid;
begin
  select public.link_community_member(
    p_community_id,
    p_email,
    'parent'::public.member_role
  ) into v_parent_user_id;

  if p_expected_parent_user_id is not null
    and v_parent_user_id is distinct from p_expected_parent_user_id then
    raise exception using errcode = '23514', message = 'Invited account does not match the linked parent.';
  end if;

  perform public.add_student_guardian(
    p_community_id,
    p_student_id,
    v_parent_user_id
  );

  return v_parent_user_id;
end;
$$;

revoke all on function public.link_existing_parent_to_student(uuid, text, uuid, uuid) from public, anon;
grant execute on function public.link_existing_parent_to_student(uuid, text, uuid, uuid) to authenticated;
