-- =====================================================================
-- Jurix · Fase 0 · Núcleo multiempresa
-- Estudios (tenants), perfiles de usuario, membresías con rol,
-- funciones de autorización para RLS y auditoría de toda escritura.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- Esquema privado para funciones auxiliares: no se expone por la API.
create schema if not exists app;
grant usage on schema app to authenticated;

-- ---------------------------------------------------------------------
-- Utilidades comunes
-- ---------------------------------------------------------------------

-- Mantiene actualizado_en en cada UPDATE.
create or replace function app.tocar_actualizado_en()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

-- Rellena creado_por con el usuario autenticado si no viene informado.
create or replace function app.rellenar_creado_por()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.creado_por is null then
    new.creado_por := auth.uid();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Catálogo: departamentos de Bolivia (global, solo lectura)
-- ---------------------------------------------------------------------
create table public.departamentos (
  id      smallint primary key,
  codigo  text not null unique,   -- abreviatura usada en el CI (LP, SC, CB…)
  nombre  text not null unique
);

insert into public.departamentos (id, codigo, nombre) values
  (1, 'CH', 'Chuquisaca'),
  (2, 'LP', 'La Paz'),
  (3, 'CB', 'Cochabamba'),
  (4, 'OR', 'Oruro'),
  (5, 'PT', 'Potosí'),
  (6, 'TJ', 'Tarija'),
  (7, 'SC', 'Santa Cruz'),
  (8, 'BE', 'Beni'),
  (9, 'PD', 'Pando');

-- ---------------------------------------------------------------------
-- Estudios (tenant raíz)
-- ---------------------------------------------------------------------
create table public.estudios (
  id               uuid primary key default gen_random_uuid(),
  razon_social     text not null check (length(trim(razon_social)) > 0),
  nombre_comercial text,
  nit              text,
  departamento_id  smallint references public.departamentos (id),
  direccion        text,
  moneda_base      text not null default 'BOB' check (moneda_base in ('BOB', 'USD')),
  zona_horaria     text not null default 'America/La_Paz',
  configuracion    jsonb not null default '{}'::jsonb,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  creado_por       uuid references auth.users (id),
  eliminado_en     timestamptz
);

create trigger estudios_actualizado_en before update on public.estudios
  for each row execute function app.tocar_actualizado_en();

-- ---------------------------------------------------------------------
-- Perfiles: datos de la persona usuaria (1:1 con auth.users)
-- Una cuenta puede pertenecer a varios estudios.
-- ---------------------------------------------------------------------
create table public.perfiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  email           text not null,
  nombre_completo text,
  ci              text,
  telefono        text,
  ultimo_acceso   timestamptz,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);

create unique index perfiles_email_unico on public.perfiles (lower(email));

create trigger perfiles_actualizado_en before update on public.perfiles
  for each row execute function app.tocar_actualizado_en();

-- Crea el perfil cuando Supabase Auth registra una cuenta.
create or replace function app.crear_perfil_de_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (id, email, nombre_completo)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'nombre_completo', new.raw_user_meta_data ->> 'full_name')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger auth_usuario_creado after insert on auth.users
  for each row execute function app.crear_perfil_de_usuario();

-- ---------------------------------------------------------------------
-- Membresías: usuario ↔ estudio con rol
-- ---------------------------------------------------------------------
create table public.membresias (
  id              uuid primary key default gen_random_uuid(),
  estudio_id      uuid not null references public.estudios (id) on delete cascade,
  usuario_id      uuid not null references public.perfiles (id) on delete cascade,
  rol             text not null check (rol in ('administrador', 'socio', 'abogado', 'asistente', 'contador', 'notario')),
  permisos        jsonb not null default '{}'::jsonb,
  matricula_rpa   text,           -- matrícula del Registro Público de la Abogacía
  activo          boolean not null default true,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  creado_por      uuid references public.perfiles (id),
  unique (estudio_id, usuario_id)
);

create index membresias_usuario on public.membresias (usuario_id) where activo;

create trigger membresias_actualizado_en before update on public.membresias
  for each row execute function app.tocar_actualizado_en();
create trigger membresias_creado_por before insert on public.membresias
  for each row execute function app.rellenar_creado_por();

-- ---------------------------------------------------------------------
-- Funciones de autorización (security definer para evitar recursión RLS)
-- ---------------------------------------------------------------------

-- Estudios donde el usuario actual tiene membresía activa.
create or replace function app.mis_estudios()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.estudio_id
  from public.membresias m
  join public.estudios e on e.id = m.estudio_id and e.eliminado_en is null
  where m.usuario_id = auth.uid() and m.activo;
$$;

-- ¿El usuario actual es miembro activo del estudio?
create or replace function app.es_miembro(p_estudio uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.membresias m
    where m.estudio_id = p_estudio and m.usuario_id = auth.uid() and m.activo
  );
$$;

-- ¿El usuario actual tiene alguno de estos roles en el estudio?
create or replace function app.tiene_rol(p_estudio uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.membresias m
    where m.estudio_id = p_estudio and m.usuario_id = auth.uid() and m.activo
      and m.rol = any (p_roles)
  );
$$;

-- Roles que pueden crear y editar datos de clientes y expedientes.
create or replace function app.puede_editar(p_estudio uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.tiene_rol(p_estudio, array['administrador', 'socio', 'abogado', 'asistente']);
$$;

grant execute on function app.mis_estudios(), app.es_miembro(uuid),
  app.tiene_rol(uuid, text[]), app.puede_editar(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Auditoría: solo inserción, escrita por trigger
-- ---------------------------------------------------------------------
create table public.auditoria (
  id           bigint generated always as identity primary key,
  estudio_id   uuid references public.estudios (id) on delete cascade,
  usuario_id   uuid,
  tabla        text not null,
  registro_id  uuid,
  accion       text not null check (accion in ('INSERT', 'UPDATE', 'DELETE')),
  antes        jsonb,
  despues      jsonb,
  ocurrido_en  timestamptz not null default now()
);

create index auditoria_estudio_fecha on public.auditoria (estudio_id, ocurrido_en desc);
create index auditoria_registro on public.auditoria (tabla, registro_id);

-- Trigger genérico. Lee estudio_id de la fila (o id, para la tabla estudios).
create or replace function app.auditar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila    jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_estudio uuid;
begin
  v_estudio := case
    when tg_table_name = 'estudios' then (v_fila ->> 'id')::uuid
    else (v_fila ->> 'estudio_id')::uuid
  end;

  insert into public.auditoria (estudio_id, usuario_id, tabla, registro_id, accion, antes, despues)
  values (
    v_estudio,
    auth.uid(),
    tg_table_name,
    (v_fila ->> 'id')::uuid,
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end;
$$;

create trigger auditar_estudios after insert or update or delete on public.estudios
  for each row execute function app.auditar();
create trigger auditar_membresias after insert or update or delete on public.membresias
  for each row execute function app.auditar();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.departamentos enable row level security;
alter table public.estudios      enable row level security;
alter table public.perfiles      enable row level security;
alter table public.membresias    enable row level security;
alter table public.auditoria     enable row level security;

-- Catálogo global: lectura para cualquier usuario autenticado.
create policy departamentos_lectura on public.departamentos
  for select to authenticated using (true);

-- Estudios: los miembros ven el suyo; administradores y socios lo editan.
-- La creación pasa por la función crear_estudio().
create policy estudios_lectura on public.estudios
  for select to authenticated
  using (id in (select app.mis_estudios()));
create policy estudios_edicion on public.estudios
  for update to authenticated
  using (app.tiene_rol(id, array['administrador', 'socio']))
  with check (app.tiene_rol(id, array['administrador', 'socio']));

-- Perfiles: cada quien ve el suyo y los de sus compañeros de estudio.
create policy perfiles_lectura on public.perfiles
  for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.membresias m
      where m.usuario_id = perfiles.id and m.estudio_id in (select app.mis_estudios())
    )
  );
create policy perfiles_edicion_propia on public.perfiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Membresías: los miembros ven las de su estudio; administradores y socios gestionan.
create policy membresias_lectura on public.membresias
  for select to authenticated
  using (estudio_id in (select app.mis_estudios()));
create policy membresias_gestion on public.membresias
  for update to authenticated
  using (app.tiene_rol(estudio_id, array['administrador', 'socio']))
  with check (app.tiene_rol(estudio_id, array['administrador', 'socio']));

-- Auditoría: solo administradores y socios la leen. Nadie escribe directo.
create policy auditoria_lectura on public.auditoria
  for select to authenticated
  using (app.tiene_rol(estudio_id, array['administrador', 'socio']));

grant select on public.departamentos to authenticated;
grant select, update on public.estudios to authenticated;
grant select, update on public.perfiles to authenticated;
grant select, update on public.membresias to authenticated;
grant select on public.auditoria to authenticated;
revoke all on public.departamentos, public.estudios, public.perfiles,
  public.membresias, public.auditoria from anon;

-- ---------------------------------------------------------------------
-- Operaciones de alta (RPC)
-- ---------------------------------------------------------------------

-- Crea un estudio y deja al usuario actual como administrador.
create or replace function public.crear_estudio(
  p_razon_social text,
  p_nit text default null,
  p_departamento_id smallint default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Se requiere iniciar sesión' using errcode = '42501';
  end if;

  insert into public.estudios (razon_social, nit, departamento_id, creado_por)
  values (p_razon_social, nullif(trim(p_nit), ''), p_departamento_id, auth.uid())
  returning id into v_id;

  insert into public.membresias (estudio_id, usuario_id, rol)
  values (v_id, auth.uid(), 'administrador');

  return v_id;
end;
$$;

-- Agrega a una persona ya registrada al estudio, por email.
create or replace function public.agregar_miembro(
  p_estudio_id uuid,
  p_email text,
  p_rol text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid;
  v_id uuid;
begin
  if not app.tiene_rol(p_estudio_id, array['administrador', 'socio']) then
    raise exception 'Solo administradores y socios pueden agregar miembros' using errcode = '42501';
  end if;

  select id into v_usuario from public.perfiles where lower(email) = lower(trim(p_email));
  if v_usuario is null then
    raise exception 'No existe una cuenta con el email %', p_email using errcode = 'P0002';
  end if;

  insert into public.membresias (estudio_id, usuario_id, rol)
  values (p_estudio_id, v_usuario, p_rol)
  on conflict (estudio_id, usuario_id) do update set rol = excluded.rol, activo = true
  returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function public.crear_estudio(text, text, smallint) from public, anon;
revoke execute on function public.agregar_miembro(uuid, text, text) from public, anon;
grant execute on function public.crear_estudio(text, text, smallint) to authenticated;
grant execute on function public.agregar_miembro(uuid, text, text) to authenticated;
