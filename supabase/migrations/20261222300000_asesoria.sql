-- =====================================================================
-- Jurix · Asesoría de empresas
-- No todo es litigio: muchos abogados asesoran empresas (contratos,
-- acuerdos, RRHH). Un expediente ahora es de tipo 'judicial' o
-- 'asesoria', y comparte equipo, visibilidad, consultas, notas y
-- avances. Los documentos de asesoría tienen categoría, contraparte,
-- vencimiento y un ciclo de revisión con el cliente:
--   sin_revision → en_revision_cliente → aprobado | cambios_solicitados → firmado
-- El estado de revisión solo cambia mediante las funciones de abajo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tipo de expediente y materias de asesoría
-- ---------------------------------------------------------------------
alter table public.expedientes
  add column tipo text not null default 'judicial' check (tipo in ('judicial', 'asesoria'));

alter table public.expedientes drop constraint expedientes_materia_check;
alter table public.expedientes add constraint expedientes_materia_check check (materia in (
  'civil', 'penal', 'familiar', 'laboral', 'comercial', 'administrativo', 'constitucional', 'agroambiental',
  'corporativo', 'contractual', 'tributario', 'inmobiliario', 'propiedad_intelectual'));

-- Un asunto de asesoría no tiene datos judiciales.
alter table public.expedientes add constraint expedientes_asesoria_sin_datos_judiciales check (
  tipo = 'judicial'
  or (nurej is null and numero_caso_fiscal is null and juzgado_id is null and fiscalia_id is null and rol_cliente is null)
);

create index expedientes_tipo on public.expedientes (estudio_id, tipo) where eliminado_en is null;

-- ---------------------------------------------------------------------
-- 2. Documentos: categoría, contraparte, vencimiento y revisión
-- ---------------------------------------------------------------------
alter table public.expediente_documentos
  add column categoria text not null default 'otro' check (categoria in (
    'contrato', 'contrato_trabajo', 'acuerdo', 'convenio', 'reglamento_interno', 'politica',
    'acta', 'poder', 'memorandum', 'informe_legal', 'escrito', 'otro')),
  add column contraparte text,
  add column fecha_firma date,
  add column vence_en date,
  add column estado_revision text not null default 'sin_revision' check (estado_revision in (
    'sin_revision', 'en_revision_cliente', 'cambios_solicitados', 'aprobado', 'firmado')),
  add constraint documento_en_revision_visible check (estado_revision = 'sin_revision' or visible_cliente);

create index expediente_documentos_vencimiento on public.expediente_documentos (estudio_id, vence_en)
  where vence_en is not null and eliminado_en is null;

-- Nadie inserta un documento ya revisado: el estado nace en 'sin_revision'.
create or replace function app.documento_nace_sin_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.estado_revision := 'sin_revision';
  return new;
end;
$$;
create trigger expediente_documentos_sin_revision before insert on public.expediente_documentos
  for each row execute function app.documento_nace_sin_revision();

-- El estudio edita los datos descriptivos; estado_revision queda fuera del grant.
grant update (categoria, contraparte, fecha_firma, vence_en) on public.expediente_documentos to authenticated;

-- ---------------------------------------------------------------------
-- 3. Historial de revisiones
-- ---------------------------------------------------------------------
create table public.documento_revisiones (
  id            uuid primary key default gen_random_uuid(),
  estudio_id    uuid not null references public.estudios (id) on delete cascade,
  documento_id  uuid not null references public.expediente_documentos (id) on delete cascade,
  accion        text not null check (accion in ('enviado', 'aprobado', 'cambios_solicitados', 'firmado', 'reabierto')),
  comentario    text check (comentario is null or length(comentario) <= 5000),
  de_cliente    boolean not null,
  usuario_id    uuid not null references public.perfiles (id),
  creado_en     timestamptz not null default now()
);
create index documento_revisiones_documento on public.documento_revisiones (documento_id, creado_en);

create trigger auditar_documento_revisiones after insert or update or delete on public.documento_revisiones
  for each row execute function app.auditar();

alter table public.documento_revisiones enable row level security;
create policy documento_revisiones_lectura on public.documento_revisiones
  for select to authenticated
  using (exists (select 1 from public.expediente_documentos d where d.id = documento_id));
-- sin políticas de escritura: solo las funciones de abajo escriben
revoke all on public.documento_revisiones from anon, authenticated;
grant select on public.documento_revisiones to authenticated;

-- Acciones del estudio: enviar a revisión, marcar firmado o reabrir.
create or replace function public.cambiar_revision_documento(
  p_documento_id uuid,
  p_accion text,
  p_comentario text default null,
  p_fecha_firma date default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.expediente_documentos;
  v_estado text;
begin
  select * into d from public.expediente_documentos
  where id = p_documento_id and eliminado_en is null
  for update;
  if d.id is null or not app.puede_editar_expediente(d.expediente_id) then
    raise exception 'Documento no encontrado o sin permiso' using errcode = '42501';
  end if;
  if d.de_cliente then
    raise exception 'Los documentos subidos por el cliente no pasan por revisión' using errcode = '22023';
  end if;

  v_estado := case p_accion
    when 'enviado' then 'en_revision_cliente'
    when 'firmado' then 'firmado'
    when 'reabierto' then 'sin_revision'
  end;
  if v_estado is null then
    raise exception 'Acción no válida: %', p_accion using errcode = '22023';
  end if;
  if p_accion = 'enviado' and d.estado_revision not in ('sin_revision', 'cambios_solicitados') then
    raise exception 'Este documento ya está en revisión o aprobado' using errcode = '22023';
  end if;
  if p_accion = 'reabierto' and d.estado_revision = 'sin_revision' then
    raise exception 'El documento no está en revisión' using errcode = '22023';
  end if;

  update public.expediente_documentos
  set estado_revision = v_estado,
      -- para revisar, el cliente tiene que verlo
      visible_cliente = case when p_accion = 'enviado' then true else visible_cliente end,
      fecha_firma = case when p_accion = 'firmado' then coalesce(p_fecha_firma, current_date) else fecha_firma end
  where id = d.id;

  insert into public.documento_revisiones (estudio_id, documento_id, accion, comentario, de_cliente, usuario_id)
  values (d.estudio_id, d.id, p_accion, nullif(trim(p_comentario), ''), false, auth.uid());
  return v_estado;
end;
$$;

-- Acción del cliente desde el portal: aprobar o pedir cambios.
create or replace function public.revisar_documento(
  p_documento_id uuid,
  p_decision text,
  p_comentario text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.expediente_documentos;
  v_comentario text := nullif(trim(p_comentario), '');
begin
  select * into d from public.expediente_documentos
  where id = p_documento_id and eliminado_en is null and visible_cliente
  for update;
  if d.id is null or not app.es_cliente_de(d.expediente_id) then
    raise exception 'Documento no encontrado' using errcode = '42501';
  end if;
  if d.estado_revision <> 'en_revision_cliente' then
    raise exception 'Este documento no está esperando tu revisión' using errcode = '22023';
  end if;
  if p_decision not in ('aprobado', 'cambios_solicitados') then
    raise exception 'Decisión no válida' using errcode = '22023';
  end if;
  if p_decision = 'cambios_solicitados' and v_comentario is null then
    raise exception 'Indica qué cambios necesitas' using errcode = '22023';
  end if;

  update public.expediente_documentos set estado_revision = p_decision where id = d.id;
  insert into public.documento_revisiones (estudio_id, documento_id, accion, comentario, de_cliente, usuario_id)
  values (d.estudio_id, d.id, p_decision, v_comentario, true, auth.uid());
  return p_decision;
end;
$$;

-- Historial de revisiones de un caso, con el nombre del autor, para el
-- estudio y para el cliente (este solo ve documentos compartidos).
create or replace function public.revisiones_de_expediente(p_expediente_id uuid)
returns table (id uuid, documento_id uuid, accion text, comentario text, de_cliente boolean, autor text, creado_en timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.documento_id, r.accion, r.comentario, r.de_cliente,
         coalesce(f.nombre_completo, f.email), r.creado_en
  from public.documento_revisiones r
  join public.expediente_documentos d on d.id = r.documento_id and d.eliminado_en is null
  left join public.perfiles f on f.id = r.usuario_id
  where d.expediente_id = p_expediente_id
    and (
      app.puede_ver_expediente(p_expediente_id)
      or (d.visible_cliente and app.es_cliente_de(p_expediente_id))
    )
  order by r.creado_en;
$$;

revoke execute on function public.cambiar_revision_documento(uuid, text, text, date),
  public.revisar_documento(uuid, text, text), public.revisiones_de_expediente(uuid) from public, anon;
grant execute on function public.cambiar_revision_documento(uuid, text, text, date),
  public.revisar_documento(uuid, text, text), public.revisiones_de_expediente(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Vistas y portal con el tipo de expediente
-- ---------------------------------------------------------------------
create or replace view public.expedientes_listado
with (security_invoker = true)
as
select
  e.id, e.estudio_id, e.codigo_interno, e.titulo, e.materia, e.estado, e.nurej,
  e.numero_caso_fiscal, e.reservado, e.fecha_inicio, e.actualizado_en, e.cliente_id,
  p.nombre_mostrar as cliente_nombre,
  j.nombre as juzgado_nombre,
  ep.nombre as etapa_nombre,
  r.nombre_completo as responsable_nombre,
  e.tipo
from public.expedientes e
join public.clientes c on c.id = e.cliente_id
join public.personas p on p.id = c.persona_id
left join public.juzgados j on j.id = e.juzgado_id
left join public.etapas_procesales ep on ep.id = e.etapa_procesal_id
left join public.perfiles r on r.id = e.responsable_id
where e.eliminado_en is null;

create or replace view public.avance_expedientes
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
  (current_date - coalesce(ua.fecha, e.fecha_inicio)) as dias_sin_movimiento,
  e.tipo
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

drop function public.portal_mis_casos(uuid);
create function public.portal_mis_casos(p_expediente_id uuid default null)
returns table (
  id uuid, estudio_id uuid, estudio_nombre text, cliente_nombre text, codigo_interno text,
  titulo text, materia text, tipo_proceso text, estado text, nurej text, numero_caso_fiscal text,
  juzgado_nombre text, etapa_nombre text, fecha_inicio date, abogados text[],
  ultima_novedad date, consultas_respondidas bigint, tipo text,
  documentos_por_revisar bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.id, e.estudio_id, coalesce(s.nombre_comercial, s.razon_social), p.nombre_mostrar, e.codigo_interno,
    e.titulo, e.materia, e.tipo_proceso, e.estado, e.nurej, e.numero_caso_fiscal,
    j.nombre, et.nombre, e.fecha_inicio,
    -- responsable primero; solo personas que siguen activas en el estudio
    array(
      select f.nombre_completo
      from public.membresias m
      join public.perfiles f on f.id = m.usuario_id
      where m.estudio_id = e.estudio_id and m.activo and f.nombre_completo is not null
        and (
          m.usuario_id = e.responsable_id
          or exists (select 1 from public.expediente_equipo q where q.expediente_id = e.id and q.usuario_id = m.usuario_id)
        )
      order by (m.usuario_id = e.responsable_id) desc nulls last, f.nombre_completo
    ),
    (select max(a.fecha) from public.actuaciones a
      where a.expediente_id = e.id and a.visible_cliente and a.eliminado_en is null),
    (select count(*) from public.consultas q where q.expediente_id = e.id and q.estado = 'respondida'),
    e.tipo,
    (select count(*) from public.expediente_documentos d
      where d.expediente_id = e.id and d.visible_cliente and d.eliminado_en is null
        and d.estado_revision = 'en_revision_cliente')
  from public.expedientes e
  join public.estudios s on s.id = e.estudio_id
  join public.clientes c on c.id = e.cliente_id
  join public.personas p on p.id = c.persona_id
  left join public.juzgados j on j.id = e.juzgado_id
  left join public.etapas_procesales et on et.id = e.etapa_procesal_id
  where (p_expediente_id is null or e.id = p_expediente_id)
    and app.es_cliente_de(e.id)
    -- acota por índice antes de evaluar es_cliente_de() fila por fila
    and e.cliente_id in (select a.cliente_id from public.portal_accesos a where a.usuario_id = auth.uid())
  order by (e.estado = 'abierto') desc, e.fecha_inicio desc;
$$;
revoke execute on function public.portal_mis_casos(uuid) from public, anon;
grant execute on function public.portal_mis_casos(uuid) to authenticated;
