create unique index if not exists payments_utr_unique
on public.payments(utr)
where utr is not null;

create policy "payments own insert"
on public.payments for insert
with check (auth.uid() = user_id);
