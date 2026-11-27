-- =====================================================================
-- Carat 克拉岛 · 阶段 6：后台「重设密码」直接生效（写入云端账号）
-- 用法：SQL Editor → New query → 贴上整份 → Run（可重复执行）
-- =====================================================================
create or replace function public.admin_reset_password(p_target uuid, p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin('user.pwreset') then raise exception 'NO_PERMISSION'; end if;
  if p_password is null or char_length(p_password) < 6 then raise exception 'BAD_PASSWORD'; end if;
  -- 只有 Super Admin 能改其他 Super Admin 的密码
  if p_target <> auth.uid() and exists (select 1 from public.admin_accounts where user_id = p_target and 'super' = any(roles)) and not public.is_admin() then
    raise exception 'NO_PERMISSION';
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_target;
end $$;
revoke execute on function public.admin_reset_password(uuid, text) from public, anon;
grant execute on function public.admin_reset_password(uuid, text) to authenticated;
