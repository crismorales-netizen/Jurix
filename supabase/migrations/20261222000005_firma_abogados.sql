-- =====================================================================
-- Jurix · Gestión de la firma
-- 1. Visibilidad de expedientes por estudio: 'asignados' (cada abogado
--    ve solo sus casos; administradores y socios ven todo) o 'todos'.
-- 2. Invitaciones: alta de abogados que aún no tienen cuenta.
-- 3. Vista de avances de todos los expedientes para el panel de gerencia.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Visibilidad configurable
-- ---------------------------------------------------------------------
alter table public.estudios
  add column visibilidad_expedientes text not null default 'asignados'
    check (visibilidad_expedientes in ('asignados', 'todos'));

comment on column public.estudios.visibilidad_expedientes is
  'asignados: abogados y asistentes ven solo los expedientes donde son responsables, están en el equipo o los crearon; '
  'administradores y socios ven todo. todos: cualquier miembro ve los expedientes no reservados.';

-- Regla única de visibilidad, evaluada con los valores de la fila.
-- Recibe los campos en lugar del id para que sirva también en INSERT ... RETURNING.
create or replace function app.puede_ver_fila_expediente(
  p_estudio uuid,
  p_expediente uuid,
  p_reservado boolean,
  p_responsable uuid,
  p_creado_por uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.es_miembro(p_estudio)
     and (
       app.tiene_rol(p_estudio, array['administrador', 'socio'])
       or p_responsable = auth.uid()
       or p_creado_por = auth.uid()
       or exists (
         select 1 from public.expediente_equipo q
         where q.expediente_id = p_expediente and q.usuario_id = auth.uid()
       )
       or (
         not p_reservado
         and (
           (select e.visibilidad_expedientes = 'todos' from public.estudios e where e.id = p_estudio)
           -- el contador necesita ver los casos para facturar
           or app.tiene_rol(p_estudio, array['contador'])
         )
       )
     );
$$;

create or replace function app.puede_ver_expediente(p_expediente uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select app.puede_ver_fila_expediente(e.estudio_id, e.id, e.reservado, e.responsable_id, e.creado_por)
    from public.expedientes e
    where e.id = p_expediente
  ), false);
$$;

grant execute on function app.puede_ver_fila_expediente(uuid, uuid, boolean, uuid, uuid) to authenticated;

drop policy expedientes_lectura on public.expedientes;
create policy expedientes_lectura on public.expedientes
  for select to authenticated
  using (app.puede_ver_fila_expediente(estudio_id, id, reservado, responsable_id, creado_por));

-- Las notas de cliente (sin expediente) siguen visibles para todo el estudio;
-- las de expediente ya dependen de puede_ver_expediente().

-- ---------------------------------------------------------------------
-- 2. Invitaciones
-- ---------------------------------------------------------------------
create table public.invitaciones (
  id            uuid primary key default gen_random_uuid(),
  estudio_id    uuid not null references public.estudios (id) on delete cascade,
  email         text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  rol           text not null check (rol in ('administrador', 'socio', 'abogado', 'asistente', 'contador', 'notario')),
  matricula_rpa text,
  invitado_por  uuid references public.perfiles (id),
  creado_en     timestamptz not null default now(),
  aceptada_en   timestamptz,
  cancelada_en  timestamptz
);

create unique index invitaciones_pendiente_unica on public.invitaciones (estudio_id, lower(email))
  where aceptada_en is null and cancelada_en is null;

create trigger auditar_invitaciones after insert or update or delete on public.invitaciones
  for each row execute function app.auditar();

alter table public.invitaciones enable row level security;

create policy invitaciones_lectura on public.invitaciones
  for select to authenticated
  using (app.tiene_rol(estudio_id, array['administrador', 'socio']));
create policy invitaciones_cancelar on public.invitaciones
  for update to authenticated
  using (app.tiene_rol(estudio_id, array['administrador', 'socio']))
  with check (app.tiene_rol(estudio_id, array['administrador', 'socio']));

grant select, update on public.invitaciones to authenticated;
revoke all on public.invitaciones from anon;

-- Da de alta a un abogado o colaborador: si ya tiene cuenta se agrega al
-- estudio; si no, queda una invitación que se acepta sola al registrarse
-- con ese email. Devuelve 'agregado' o 'invitado'.
create or replace function public.invitar_miembro(
  p_estudio_id uuid,
  p_email text,
  p_rol text,
  p_matricula_rpa text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
  v_usuario uuid;
begin
  if not app.tiene_rol(p_estudio_id, array['administrador', 'socio']) then
    raise exception 'Solo administradores y socios pueden dar de alta miembros' using errcode = '42501';
  end if;

  select id into v_usuario from public.perfiles where lower(email) = v_email;

  if v_usuario is not null then
    insert into public.membresias (estudio_id, usuario_id, rol, matricula_rpa, creado_por)
    values (p_estudio_id, v_usuario, p_rol, nullif(trim(p_matricula_rpa), ''), auth.uid())
    on conflict (estudio_id, usuario_id) do update
      set rol = excluded.rol, activo = true,
          matricula_rpa = coalesce(excluded.matricula_rpa, public.membresias.matricula_rpa);
    return 'agregado';
  end if;

  insert into public.invitaciones (estudio_id, email, rol, matricula_rpa, invitado_por)
  values (p_estudio_id, v_email, p_rol, nullif(trim(p_matricula_rpa), ''), auth.uid())
  on conflict (estudio_id, lower(email)) where aceptada_en is null and cancelada_en is null
  do update set rol = excluded.rol, matricula_rpa = excluded.matricula_rpa;
  return 'invitado';
end;
$$;

revoke execute on function public.invitar_miembro(uuid, text, text, text) from public, anon;
grant execute on function public.invitar_miembro(uuid, text, text, text) to authenticated;

-- Acepta las invitaciones pendientes cuando la cuenta tiene el email
-- confirmado (al registrarse con confirmación ya hecha, o al confirmar).
-- Sin confirmación, cualquiera podría registrarse con el email invitado.
create or replace function app.aceptar_invitaciones()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is null or new.email is null then
    return null;
  end if;
  -- el perfil lo crea auth_usuario_creado; por si el orden de triggers cambia
  insert into public.perfiles (id, email) values (new.id, new.email) on conflict (id) do nothing;

  insert into public.membresias (estudio_id, usuario_id, rol, matricula_rpa, creado_por)
  select i.estudio_id, new.id, i.rol, i.matricula_rpa, i.invitado_por
  from public.invitaciones i
  where lower(i.email) = lower(new.email) and i.aceptada_en is null and i.cancelada_en is null
  on conflict (estudio_id, usuario_id) do nothing;

  update public.invitaciones
  set aceptada_en = now()
  where lower(email) = lower(new.email) and aceptada_en is null and cancelada_en is null;
  return null;
end;
$$;

create trigger zz_auth_aceptar_invitaciones
  after insert or update of email_confirmed_at on auth.users
  for each row execute function app.aceptar_invitaciones();

-- ---------------------------------------------------------------------
-- 3. Avance de expedientes (respeta RLS: cada quien ve lo que puede ver)
-- ---------------------------------------------------------------------
create view public.avance_expedientes
with (security_invoker = true)
as
select
  e.id, e.estudio_id, e.codigo_interno, e.titulo, e.materia, e.estado, e.reservado,
  e.fecha_inicio, e.responsable_id, e.cliente_id,
  p.nombre_mostrar                 as cliente_nombre,
  ep.nombre                        as etapa_nombre,
  r.nombre_completo                as responsable_nombre,
  r.email                          as responsable_email,
  (select count(*) from public.expediente_equipo q where q.expediente_id = e.id) as miembros_equipo,
  ua.fecha                         as ultima_actuacion_fecha,
  ua.tipo                          as ultima_actuacion_tipo,
  ua.descripcion                   as ultima_actuacion_descripcion,
  (select count(*) from public.actuaciones a
    where a.expediente_id = e.id and a.eliminado_en is null) as total_actuaciones,
  (current_date - coalesce(ua.fecha, e.fecha_inicio)) as dias_sin_movimiento
from public.expedientes e
join public.clientes c on c.id = e.cliente_id
join public.personas p on p.id = c.persona_id
left join public.etapas_procesales ep on ep.id = e.etapa_procesal_id
left join public.perfiles r on r.id = e.responsable_id
left join lateral (
  select a.fecha, a.tipo, a.descripcion
  from public.actuaciones a
  where a.expediente_id = e.id and a.eliminado_en is null
  order by a.fecha desc, a.creado_en desc
  limit 1
) ua on true
where e.eliminado_en is null;

grant select on public.avance_expedientes to authenticated;
