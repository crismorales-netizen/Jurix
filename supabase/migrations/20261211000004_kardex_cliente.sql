-- =====================================================================
-- Jurix · Kárdex del cliente
-- Foto, datos del documento de identidad y documentos propios del
-- cliente (copia digital del CI, NIT, poderes, testimonio de constitución…).
-- Los archivos van a un bucket privado de Supabase Storage con la ruta
--   {estudio_id}/{cliente_id}/{uuid}.{ext}
-- y las políticas de storage.objects usan el primer segmento (estudio).
-- =====================================================================

alter table public.personas
  add column foto_path text,
  add column documento_vence_en date;   -- vencimiento del CI / pasaporte

create table public.cliente_documentos (
  id              uuid primary key default gen_random_uuid(),
  estudio_id      uuid not null references public.estudios (id) on delete cascade,
  cliente_id      uuid not null,
  tipo            text not null check (tipo in (
                    'ci_anverso', 'ci_reverso', 'pasaporte', 'nit', 'poder',
                    'testimonio_constitucion', 'matricula_seprec', 'certificado_nacimiento',
                    'certificado_matrimonio', 'comprobante_domicilio', 'otro')),
  titulo          text,
  storage_path    text not null unique,
  mime            text not null,
  tamano_bytes    bigint not null check (tamano_bytes > 0),
  vence_en        date,
  creado_en       timestamptz not null default now(),
  creado_por      uuid references public.perfiles (id),
  eliminado_en    timestamptz,
  foreign key (estudio_id, cliente_id) references public.clientes (estudio_id, id),
  -- la ruta debe empezar por el estudio y el cliente dueños de la fila
  check (storage_path like estudio_id::text || '/' || cliente_id::text || '/%')
);

create index cliente_documentos_cliente on public.cliente_documentos (cliente_id) where eliminado_en is null;

create trigger cliente_documentos_creado_por before insert on public.cliente_documentos
  for each row execute function app.rellenar_creado_por();
create trigger auditar_cliente_documentos after insert or update or delete on public.cliente_documentos
  for each row execute function app.auditar();

alter table public.cliente_documentos enable row level security;

create policy cliente_documentos_lectura on public.cliente_documentos
  for select to authenticated using (app.es_miembro(estudio_id));
create policy cliente_documentos_alta on public.cliente_documentos
  for insert to authenticated with check (app.puede_editar(estudio_id));
create policy cliente_documentos_edicion on public.cliente_documentos
  for update to authenticated
  using (app.puede_editar(estudio_id)) with check (app.puede_editar(estudio_id));

grant select, insert, update on public.cliente_documentos to authenticated;
revoke all on public.cliente_documentos from anon;

-- ---------------------------------------------------------------------
-- Bucket privado y políticas de Storage
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kardex', 'kardex', false, 10485760,   -- 10 MB por archivo
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

-- Estudio dueño de un objeto según su ruta; null si la ruta no es válida.
create or replace function app.estudio_de_ruta(p_nombre text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(p_nombre, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(p_nombre, '/', 1)::uuid
  end;
$$;
grant execute on function app.estudio_de_ruta(text) to authenticated;

create policy kardex_lectura on storage.objects
  for select to authenticated
  using (bucket_id = 'kardex' and app.es_miembro(app.estudio_de_ruta(name)));
create policy kardex_alta on storage.objects
  for insert to authenticated
  with check (bucket_id = 'kardex' and app.puede_editar(app.estudio_de_ruta(name)));
create policy kardex_baja on storage.objects
  for delete to authenticated
  using (bucket_id = 'kardex' and app.puede_editar(app.estudio_de_ruta(name)));

-- ---------------------------------------------------------------------
-- crear_cliente() ahora acepta el vencimiento del documento de identidad
-- ---------------------------------------------------------------------
create or replace function public.crear_cliente(
  p_estudio_id uuid,
  p_persona jsonb,
  p_cliente jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_persona uuid;
  v_cliente uuid;
begin
  insert into public.personas (
    estudio_id, tipo, nombres, apellido_paterno, apellido_materno, tipo_documento,
    numero_documento, complemento, expedido_departamento_id, documento_vence_en, fecha_nacimiento, estado_civil,
    profesion, nacionalidad, razon_social, nit, matricula_seprec, tipo_societario,
    email, telefonos, direcciones
  )
  select
    p_estudio_id, r.tipo, r.nombres, r.apellido_paterno, r.apellido_materno, r.tipo_documento,
    r.numero_documento, r.complemento, r.expedido_departamento_id, r.documento_vence_en, r.fecha_nacimiento, r.estado_civil,
    r.profesion, coalesce(r.nacionalidad, 'boliviana'), r.razon_social, r.nit, r.matricula_seprec, r.tipo_societario,
    r.email, coalesce(r.telefonos, '[]'::jsonb), coalesce(r.direcciones, '[]'::jsonb)
  from jsonb_populate_record(null::public.personas, p_persona) r
  returning id into v_persona;

  insert into public.clientes (
    estudio_id, persona_id, estado, responsable_id, origen, nit_facturacion, razon_social_facturacion
  )
  select
    p_estudio_id, v_persona, coalesce(r.estado, 'activo'), r.responsable_id, r.origen,
    r.nit_facturacion, r.razon_social_facturacion
  from jsonb_populate_record(null::public.clientes, p_cliente) r
  returning id into v_cliente;

  return v_cliente;
end;
$$;

revoke execute on function public.crear_cliente(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.crear_cliente(uuid, jsonb, jsonb) to authenticated;
