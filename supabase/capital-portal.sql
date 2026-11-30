insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'capital-documents',
  'capital-documents',
  false,
  20971520,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.capital_applications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  business_type text not null check (char_length(business_type) <= 100),
  funding_need text not null check (char_length(funding_need) <= 200),
  amount text not null check (char_length(amount) <= 100),
  company text not null,
  representative text not null,
  phone text not null,
  note text not null default '' check (char_length(note) <= 3000),
  status text not null default 'received' check (status in ('draft', 'received', 'reviewing', 'contacted', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  draft_step integer not null default 0 check (draft_step between 0 and 3)
);

alter table public.capital_applications
  add column if not exists tax_code text,
  add column if not exists industry text,
  add column if not exists founded_year integer,
  add column if not exists business_address text,
  add column if not exists website text,
  add column if not exists loan_purpose text,
  add column if not exists loan_term text,
  add column if not exists collateral_status text,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists draft_step integer not null default 0;

alter table public.capital_applications
  drop constraint if exists capital_applications_status_check;
alter table public.capital_applications
  add constraint capital_applications_status_check
  check (status in ('draft', 'received', 'reviewing', 'contacted', 'closed'));
alter table public.capital_applications
  drop constraint if exists capital_applications_company_check;
alter table public.capital_applications
  add constraint capital_applications_company_check
  check (status = 'draft' or char_length(company) between 1 and 200);
alter table public.capital_applications
  drop constraint if exists capital_applications_representative_check;
alter table public.capital_applications
  add constraint capital_applications_representative_check
  check (status = 'draft' or char_length(representative) between 1 and 200);
alter table public.capital_applications
  drop constraint if exists capital_applications_phone_check;
alter table public.capital_applications
  add constraint capital_applications_phone_check
  check (status = 'draft' or char_length(phone) between 1 and 40);
alter table public.capital_applications
  drop constraint if exists capital_applications_draft_step_check;
alter table public.capital_applications
  add constraint capital_applications_draft_step_check
  check (draft_step between 0 and 3);

create table if not exists public.capital_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.capital_applications(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  document_type text not null,
  file_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null check (char_length(mime_type) <= 120),
  file_size bigint not null check (file_size between 1 and 20971520),
  created_at timestamptz not null default now()
);

alter table public.capital_documents
  add column if not exists document_type text not null default 'other';
alter table public.capital_documents alter column document_type drop default;
alter table public.capital_documents
  drop constraint if exists capital_documents_document_type_check;
alter table public.capital_documents
  add constraint capital_documents_document_type_check
  check (document_type in ('legal', 'financial', 'operational', 'collateral', 'other'));

create index if not exists capital_applications_owner_created_idx
  on public.capital_applications (owner_id, created_at desc);
create index if not exists capital_documents_application_idx
  on public.capital_documents (application_id);

revoke all on public.capital_applications, public.capital_documents from anon, authenticated;
grant select, insert, update on public.capital_applications to authenticated;
grant select, insert on public.capital_documents to authenticated;

alter table public.capital_applications enable row level security;
alter table public.capital_documents enable row level security;

drop policy if exists "Businesses create their own applications" on public.capital_applications;
create policy "Businesses create their own applications"
  on public.capital_applications for insert to authenticated
  with check (owner_id = (select auth.uid()) and status = 'draft');

drop policy if exists "Businesses read their own applications" on public.capital_applications;
create policy "Businesses read their own applications"
  on public.capital_applications for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Businesses update their own drafts" on public.capital_applications;
create policy "Businesses update their own drafts"
  on public.capital_applications for update to authenticated
  using (owner_id = (select auth.uid()) and status = 'draft')
  with check (owner_id = (select auth.uid()) and status = 'draft');

create or replace function public.submit_capital_application(application_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.capital_applications application
    where application.id = application_id
      and application.owner_id = (select auth.uid())
      and application.status = 'draft'
      and nullif(btrim(application.business_type), '') is not null
      and nullif(btrim(application.funding_need), '') is not null
      and nullif(btrim(application.amount), '') is not null
      and nullif(btrim(application.company), '') is not null
      and nullif(btrim(application.representative), '') is not null
      and nullif(btrim(application.phone), '') is not null
      and nullif(btrim(application.tax_code), '') is not null
      and nullif(btrim(application.industry), '') is not null
      and application.founded_year is not null
      and nullif(btrim(application.business_address), '') is not null
      and nullif(btrim(application.loan_purpose), '') is not null
      and nullif(btrim(application.loan_term), '') is not null
      and nullif(btrim(application.collateral_status), '') is not null
      and exists (
        select 1
        from public.capital_documents document
        where document.application_id = application.id
          and document.owner_id = application.owner_id
      )
  ) then
    raise exception 'Application is not an owned complete draft';
  end if;

  update public.capital_applications
  set status = 'received',
      updated_at = now()
  where id = application_id
    and owner_id = (select auth.uid())
    and status = 'draft';
end;
$$;

revoke all on function public.submit_capital_application(uuid) from public, anon;
grant execute on function public.submit_capital_application(uuid) to authenticated;

drop policy if exists "Businesses create documents for their applications" on public.capital_documents;
create policy "Businesses create documents for their applications"
  on public.capital_documents for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and document_type in ('legal', 'financial', 'operational', 'collateral')
    and file_path like (select auth.uid())::text || '/' || application_id::text || '/' || document_type || '/%'
    and exists (
      select 1
      from public.capital_applications application
      where application.id::text = capital_documents.application_id::text
        and application.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Businesses read their own document records" on public.capital_documents;
create policy "Businesses read their own document records"
  on public.capital_documents for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Businesses upload documents to their private folder" on storage.objects;
create policy "Businesses upload documents to their private folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'capital-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[3] in ('legal', 'financial', 'operational', 'collateral')
    and exists (
      select 1
      from public.capital_applications application
      where application.id::text = (storage.foldername(name))[2]
        and application.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Businesses read documents from their private folder" on storage.objects;
create policy "Businesses read documents from their private folder"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'capital-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[3] in ('legal', 'financial', 'operational', 'collateral')
    and exists (
      select 1
      from public.capital_applications application
      where application.id::text = (storage.foldername(name))[2]
        and application.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Businesses clean up unrecorded private uploads" on storage.objects;
create policy "Businesses clean up unrecorded private uploads"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'capital-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (storage.foldername(name))[3] in ('legal', 'financial', 'operational', 'collateral')
    and exists (
      select 1
      from public.capital_applications application
      where application.id::text = (storage.foldername(name))[2]
        and application.owner_id = (select auth.uid())
    )
    and not exists (
      select 1
      from public.capital_documents document
      where document.file_path = storage.objects.name
        and document.owner_id = (select auth.uid())
    )
  );
