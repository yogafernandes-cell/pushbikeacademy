-- Grant table-level privileges to `authenticated` on all newly added tables
-- (required because initial schema revoked default grants on schema public).

do $$
begin
  if to_regclass('public.cash_transactions') is not null then
    revoke all on public.cash_transactions from anon;
    grant select, insert, update, delete on public.cash_transactions to authenticated;
  end if;

  if to_regclass('public.platform_audit_logs') is not null then
    revoke all on public.platform_audit_logs from anon;
    grant select, insert on public.platform_audit_logs to authenticated;
  end if;

  if to_regclass('public.platform_subscription_payments') is not null then
    revoke all on public.platform_subscription_payments from anon;
    grant select, insert, update, delete on public.platform_subscription_payments to authenticated;
  end if;

  if to_regclass('public.platform_announcements') is not null then
    revoke all on public.platform_announcements from anon;
    grant select, insert, update, delete on public.platform_announcements to authenticated;
  end if;

  if to_regclass('public.community_inventory') is not null then
    revoke all on public.community_inventory from anon;
    grant select, insert, update, delete on public.community_inventory to authenticated;
  end if;

  if to_regclass('public.inventory_loans') is not null then
    revoke all on public.inventory_loans from anon;
    grant select, insert, update, delete on public.inventory_loans to authenticated;
  end if;

  if to_regclass('public.race_events') is not null then
    revoke all on public.race_events from anon;
    grant select, insert, update, delete on public.race_events to authenticated;
  end if;
end
$$;
