-- =====================================================================
-- Jurix · Portal del cliente
-- El cliente entra con su propia cuenta, ve todos sus casos (de uno o
-- varios estudios), hace consultas a los abogados del caso y carga
-- documentos.
--
-- El cliente NO es miembro del estudio: nunca lee expedientes, notas,
-- partes ni equipo directamente. Lo que ve sale de funciones que
-- devuelven solo las columnas permitidas. Del lado del estudio, los
-- permisos se apoyan en app.puede_ver_expediente() y
-- app.puede_editar_expediente(), así que siguen sus mismas reglas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Accesos: qué cuenta puede ver los casos de qué cliente
-- Una persona jurídica puede tener varios accesos (varios emails).
-- ---------------------------------------------------------------------
create table public.portal_accesos (
  id           uuid primary key default gen_random_uuid(),
  estudio_id   uuid not null references public.estudios (id) on delete cascade,
  cliente_id   uuid not null,
  email        text not null check (email = lower(trim(email)) and email like '%_@_%'),
  token_hash   text not null unique,   -- sha256 del token; el token no se guarda
  expira_en    timestamptz not null default now() + interval '14 days',
  usuario_id   uuid references public.perfiles (id) on delete cascade,
  aceptado_en  timestamptz,
  revocado_en  timestamptz,
  creado_en    timestamptz not null default now(),
  creado_por   uuid references public.perfiles (id),
  foreign key (estudio_id, cliente_id) references public.clientes (estudio_id, id),
  check ((usuario_id is null) = (aceptado_en is null))
);

create unique index portal_accesos_email_unico on public.portal_accesos (cliente_id, email) where revocado_en is null;
create index portal_accesos_usuario on public.portal_accesos (usuario_id) where revocado_en is null;

create trigger portal_accesos_creado_por before insert on public.portal_accesos
  for each row execute function app.rellenar_creado_por();
create trigger auditar_portal_accesos after insert or update or delete on public.portal_accesos
  for each row execute function app.auditar();

-- ¿El usuario actual es el cliente (con acceso vigente) de este expediente?
create or replace function app.es_cliente_de(p_expediente uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.expedientes e
    join public.clientes c on c.id = e.cliente_id and c.eliminado_en is null
    join public.estudios s on s.id = e.estudio_id and s.eliminado_en is null
    join public.portal_accesos a on a.cliente_id = e.cliente_id
    where e.id = p_expediente
      and e.eliminado_en is null
      and a.usuario_id = auth.uid()
      and a.revocado_en is null
  );
$$;
revoke execute on function app.es_cliente_de(uuid) from public;
grant execute on function app.es_cliente_de(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Qué actuaciones ve el cliente. Las existentes quedan ocultas hasta que
-- el estudio decida mostrarlas.
-- ---------------------------------------------------------------------
alter table public.actuaciones
  add column visible_cliente boolean not null default false;

-- ---------------------------------------------------------------------
-- Consultas del cliente sobre un caso
-- ---------------------------------------------------------------------
create table public.consultas (
  id              uuid primary key default gen_random_uuid(),
  estudio_id      uuid not null references public.estudios (id) on delete cascade,
  expediente_id   uuid not null,
  asunto          text not null check (length(trim(asunto)) between 1 and 200),
  -- pendiente: espera al estudio · respondida: contestó el estudio
  estado          text not null default 'pendiente' check (estado in ('pendiente', 'respondida', 'cerrada')),
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  creado_por      uuid references public.perfiles (id),
  unique (estudio_id, id),
  foreign key (estudio_id, expediente_id) references public.expedientes (estudio_id, id) on delete cascade
);
create index consultas_expediente on public.consultas (expediente_id, actualizado_en desc);
create index consultas_pendientes on public.consultas (estudio_id, actualizado_en) where estado = 'pendiente';

create table public.consulta_mensajes (
  id           uuid primary key default gen_random_uuid(),
  estudio_id   uuid not null references public.estudios (id) on delete cascade,
  consulta_id  uuid not null,
  autor_id     uuid not null references public.perfiles (id),
  de_cliente   boolean not null,
  contenido    text not null check (length(trim(contenido)) between 1 and 5000),
  creado_en    timestamptz not null default clock_timestamp(),
  foreign key (estudio_id, consulta_id) references public.consultas (estudio_id, id) on delete cascade
);
create index consulta_mensajes_consulta on public.consulta_mensajes (consulta_id, creado_en);

create trigger consultas_actualizado_en before update on public.consultas
  for each row execute function app.tocar_actualizado_en();
create trigger auditar_consultas after insert or update or delete on public.consultas
  for each row execute function app.auditar();
create trigger auditar_consulta_mensajes after insert or update or delete on public.consulta_mensajes
  for each row execute function app.auditar();

-- ---------------------------------------------------------------------
-- Documentos del expediente (del cliente o del estudio)
-- Ruta en Storage: {estudio_id}/{expediente_id}/{uuid}.{ext}
-- ---------------------------------------------------------------------
create table public.expediente_documentos (
  id               uuid primary key default gen_random_uuid(),
  estudio_id       uuid not null references public.estudios (id) on delete cascade,
  expediente_id    uuid not null,
  titulo           text not null check (length(trim(titulo)) between 1 and 300),
  storage_path     text not null unique,
  mime             text not null,
  tamano_bytes     bigint not null check (tamano_bytes > 0),
  de_cliente       boolean not null default false,
  visible_cliente  boolean not null default false,
  creado_en        timestamptz not null default now(),
  creado_por       uuid references public.perfiles (id),
  eliminado_en     timestamptz,
  foreign key (estudio_id, expediente_id) references public.expedientes (estudio_id, id) on delete cascade,
  check (storage_path like estudio_id::text || '/' || expediente_id::text || '/%'),
  -- lo que sube el cliente siempre es visible para el cliente
  check (visible_cliente or not de_cliente)
);
create index expediente_documentos_expediente on public.expediente_documentos (expediente_id, creado_en desc) where eliminado_en is null;

create trigger expediente_documentos_creado_por before insert on public.expediente_documentos
  for each row execute function app.rellenar_creado_por();
create trigger auditar_expediente_documentos after insert or update or delete on public.expediente_documentos
  for each row execute function app.auditar();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.portal_accesos        enable row level security;
alter table public.consultas             enable row level security;
alter table public.consulta_mensajes     enable row level security;
alter table public.expediente_documentos enable row level security;

-- Accesos: los gestiona quien puede editar y ver a ese cliente (la
-- subconsulta aplica la RLS de clientes). El cliente ve los suyos.
create policy portal_accesos_lectura on public.portal_accesos
  for select to authenticated
  using (usuario_id = auth.uid() or exists (select 1 from public.clientes c where c.id = cliente_id));
create policy portal_accesos_alta on public.portal_accesos
  for insert to authenticated
  with check (app.puede_editar(estudio_id) and exists (select 1 from public.clientes c where c.id = cliente_id));
create policy portal_accesos_edicion on public.portal_accesos
  for update to authenticated
  using (app.puede_editar(estudio_id) and exists (select 1 from public.clientes c where c.id = cliente_id))
  with check (app.puede_editar(estudio_id));

-- Sin token_hash en la lectura, y sin poder fijar usuario_id a mano.
revoke all on public.portal_accesos from anon, authenticated;
grant select (id, estudio_id, cliente_id, email, expira_en, usuario_id, aceptado_en, revocado_en, creado_en, creado_por)
  on public.portal_accesos to authenticated;
grant insert (estudio_id, cliente_id, email, token_hash) on public.portal_accesos to authenticated;
grant update (token_hash, expira_en, revocado_en) on public.portal_accesos to authenticated;

-- Consultas y mensajes: solo lectura directa para el estudio; toda escritura
-- pasa por funciones, y el cliente lee con consultas_de_expediente().
create policy consultas_lectura on public.consultas
  for select to authenticated using (app.puede_ver_expediente(expediente_id));
create policy consulta_mensajes_lectura on public.consulta_mensajes
  for select to authenticated
  using (exists (select 1 from public.consultas q where q.id = consulta_id));
revoke all on public.consultas, public.consulta_mensajes from anon, authenticated;
grant select on public.consultas, public.consulta_mensajes to authenticated;

create policy expediente_documentos_lectura on public.expediente_documentos
  for select to authenticated
  using (
    app.puede_ver_expediente(expediente_id)
    or (visible_cliente and eliminado_en is null and app.es_cliente_de(expediente_id))
  );
create policy expediente_documentos_alta_estudio on public.expediente_documentos
  for insert to authenticated
  with check (not de_cliente and creado_por = auth.uid() and app.puede_editar_expediente(expediente_id));
create policy expediente_documentos_alta_cliente on public.expediente_documentos
  for insert to authenticated
  with check (de_cliente and creado_por = auth.uid() and app.es_cliente_de(expediente_id));
create policy expediente_documentos_edicion on public.expediente_documentos
  for update to authenticated
  using (app.puede_editar_expediente(expediente_id)) with check (app.puede_editar_expediente(expediente_id));
revoke all on public.expediente_documentos from anon, authenticated;
grant select, insert on public.expediente_documentos to authenticated;
grant update (titulo, visible_cliente, eliminado_en) on public.expediente_documentos to authenticated;

-- ---------------------------------------------------------------------
-- Storage: bucket privado de documentos de expedientes
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'expedientes', 'expedientes', false, 10485760,   -- 10 MB por archivo
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
on conflict (id) do nothing;

-- Expediente dueño de un objeto según su ruta; null si la ruta no es válida.
create or replace function app.expediente_de_ruta(p_nombre text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(p_nombre, '/', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(p_nombre, '/', 2)::uuid
  end;
$$;
grant execute on function app.expediente_de_ruta(text) to authenticated;

-- Un archivo se lee si se puede leer su ficha. No hay política de borrado:
-- quitar un documento es lógico y el archivo se conserva.
create policy expedientes_archivos_lectura on storage.objects
  for select to authenticated
  using (
    bucket_id = 'expedientes'
    and exists (select 1 from public.expediente_documentos d where d.storage_path = objects.name)
  );
create policy expedientes_archivos_alta on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'expedientes'
    and (
      app.puede_editar_expediente(app.expediente_de_ruta(name))
      or app.es_cliente_de(app.expediente_de_ruta(name))
    )
  );

-- ---------------------------------------------------------------------
-- Invitación al portal
-- ---------------------------------------------------------------------

-- Crea (o renueva) la invitación y devuelve el token del enlace una sola vez.
-- security invoker: aplica la RLS de clientes y de portal_accesos.
create or replace function public.invitar_al_portal(p_cliente_id uuid, p_email text)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_token   text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_hash    text := encode(sha256(convert_to(v_token, 'UTF8')), 'hex');
  v_email   text := lower(trim(p_email));
  v_estudio uuid;
  v_acceso  uuid;
  v_usuario uuid;
begin
  select estudio_id into v_estudio from public.clientes where id = p_cliente_id and eliminado_en is null;
  if v_estudio is null or not app.puede_editar(v_estudio) then
    raise exception 'No tienes permiso para invitar a este cliente' using errcode = '42501';
  end if;

  select id, usuario_id into v_acceso, v_usuario
  from public.portal_accesos
  where cliente_id = p_cliente_id and email = v_email and revocado_en is null;

  if v_usuario is not null then
    raise exception 'Ese email ya tiene acceso al portal' using errcode = 'P0001';
  elsif v_acceso is not null then
    update public.portal_accesos
    set token_hash = v_hash, expira_en = now() + interval '14 days'
    where id = v_acceso;
  else
    insert into public.portal_accesos (estudio_id, cliente_id, email, token_hash)
    values (v_estudio, p_cliente_id, v_email, v_hash);
  end if;
  return v_token;
end;
$$;

-- El cliente acepta con su cuenta. Exige el token y que el email confirmado
-- de la cuenta sea el invitado: un enlace reenviado no sirve a otra persona.
create or replace function public.aceptar_invitacion_portal(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_acceso public.portal_accesos;
  v_email  text;
begin
  select lower(email) into v_email from auth.users
  where id = auth.uid() and email_confirmed_at is not null;
  if v_email is null then
    raise exception 'Confirma tu email antes de aceptar la invitación' using errcode = 'P0001';
  end if;

  select * into v_acceso from public.portal_accesos
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  for update;

  if v_acceso.id is null or v_acceso.revocado_en is not null then
    raise exception 'La invitación no es válida' using errcode = 'P0001';
  end if;
  if v_acceso.usuario_id = auth.uid() then
    return;
  end if;
  if v_acceso.usuario_id is not null or v_acceso.expira_en < now() then
    raise exception 'La invitación ya se usó o venció. Pide una nueva a tu abogado' using errcode = 'P0001';
  end if;
  if v_acceso.email <> v_email then
    raise exception 'La invitación es para otro email' using errcode = 'P0001';
  end if;

  update public.portal_accesos
  set usuario_id = auth.uid(), aceptado_en = now()
  where id = v_acceso.id;
end;
$$;

-- ---------------------------------------------------------------------
-- Lo que ve el cliente
-- ---------------------------------------------------------------------

-- Todos los casos del usuario como cliente (o uno, si se indica).
create or replace function public.portal_mis_casos(p_expediente_id uuid default null)
returns table (
  id uuid, estudio_id uuid, estudio_nombre text, cliente_nombre text, codigo_interno text,
  titulo text, materia text, tipo_proceso text, estado text, nurej text, numero_caso_fiscal text,
  juzgado_nombre text, etapa_nombre text, fecha_inicio date, abogados text[],
  ultima_novedad date, consultas_respondidas bigint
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
    (select count(*) from public.consultas q where q.expediente_id = e.id and q.estado = 'respondida')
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

create or replace function public.portal_actuaciones(p_expediente_id uuid)
returns table (id uuid, tipo text, fecha date, descripcion text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.tipo, a.fecha, a.descripcion
  from public.actuaciones a
  where a.expediente_id = p_expediente_id
    and a.visible_cliente and a.eliminado_en is null
    and app.es_cliente_de(p_expediente_id)
  order by a.fecha desc, a.creado_en desc;
$$;

-- ---------------------------------------------------------------------
-- Consultas: misma lectura para el cliente y el estudio. Incluye el
-- nombre del autor, que ninguna de las dos partes puede leer en perfiles.
-- ---------------------------------------------------------------------
create or replace function public.consultas_de_expediente(p_expediente_id uuid)
returns table (id uuid, asunto text, estado text, creado_en timestamptz, mensajes jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select q.id, q.asunto, q.estado, q.creado_en,
    (select jsonb_agg(jsonb_build_object(
        'id', m.id, 'de_cliente', m.de_cliente, 'contenido', m.contenido,
        'creado_en', m.creado_en, 'autor', f.nombre_completo) order by m.creado_en)
     from public.consulta_mensajes m
     join public.perfiles f on f.id = m.autor_id
     where m.consulta_id = q.id)
  from public.consultas q
  where q.expediente_id = p_expediente_id
    and (app.puede_ver_expediente(p_expediente_id) or app.es_cliente_de(p_expediente_id))
  order by q.actualizado_en desc;
$$;

create or replace function public.crear_consulta(p_expediente_id uuid, p_asunto text, p_mensaje text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_estudio uuid;
begin
  if not app.es_cliente_de(p_expediente_id) then
    raise exception 'No tienes acceso a este caso' using errcode = '42501';
  end if;
  select estudio_id into v_estudio from public.expedientes where id = p_expediente_id;
  insert into public.consultas (estudio_id, expediente_id, asunto, creado_por)
  values (v_estudio, p_expediente_id, trim(p_asunto), auth.uid())
  returning id into v_id;
  insert into public.consulta_mensajes (estudio_id, consulta_id, autor_id, de_cliente, contenido)
  values (v_estudio, v_id, auth.uid(), true, trim(p_mensaje));
  return v_id;
end;
$$;

-- Mensaje en una consulta. Si escribe el estudio queda respondida; si
-- escribe el cliente vuelve a pendiente (también si estaba cerrada).
create or replace function public.responder_consulta(p_consulta_id uuid, p_mensaje text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_consulta public.consultas;
  v_de_cliente boolean;
begin
  select * into v_consulta from public.consultas where id = p_consulta_id for update;
  if app.puede_editar_expediente(v_consulta.expediente_id) then
    v_de_cliente := false;
  elsif app.es_cliente_de(v_consulta.expediente_id) then
    v_de_cliente := true;
  else
    raise exception 'No tienes acceso a esta consulta' using errcode = '42501';
  end if;
  insert into public.consulta_mensajes (estudio_id, consulta_id, autor_id, de_cliente, contenido)
  values (v_consulta.estudio_id, v_consulta.id, auth.uid(), v_de_cliente, trim(p_mensaje));
  update public.consultas
  set estado = case when v_de_cliente then 'pendiente' else 'respondida' end
  where id = v_consulta.id;
end;
$$;

create or replace function public.cerrar_consulta(p_consulta_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.consultas set estado = 'cerrada'
  where id = p_consulta_id and app.puede_editar_expediente(expediente_id);
  if not found then
    raise exception 'No tienes acceso a esta consulta' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function
  public.invitar_al_portal(uuid, text), public.aceptar_invitacion_portal(text),
  public.portal_mis_casos(uuid), public.portal_actuaciones(uuid),
  public.consultas_de_expediente(uuid), public.crear_consulta(uuid, text, text),
  public.responder_consulta(uuid, text), public.cerrar_consulta(uuid)
from public, anon;
grant execute on function
  public.invitar_al_portal(uuid, text), public.aceptar_invitacion_portal(text),
  public.portal_mis_casos(uuid), public.portal_actuaciones(uuid),
  public.consultas_de_expediente(uuid), public.crear_consulta(uuid, text, text),
  public.responder_consulta(uuid, text), public.cerrar_consulta(uuid)
to authenticated;
