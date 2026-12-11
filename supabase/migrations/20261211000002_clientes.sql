-- =====================================================================
-- Jurix · Fase 1 · Personas y clientes (CRM)
-- Toda persona (cliente, contraparte, testigo, juez…) es una fila de
-- personas; clientes agrega solo la relación comercial con el estudio.
-- Las claves foráneas entre tablas de negocio son compuestas
-- (estudio_id, id) para que una fila nunca apunte a otro estudio.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Personas naturales y jurídicas
-- ---------------------------------------------------------------------
create table public.personas (
  id                        uuid primary key default gen_random_uuid(),
  estudio_id                uuid not null references public.estudios (id) on delete cascade,
  tipo                      text not null check (tipo in ('natural', 'juridica')),

  -- Persona natural
  nombres                   text,
  apellido_paterno          text,
  apellido_materno          text,
  tipo_documento            text check (tipo_documento in ('CI', 'CE', 'pasaporte')),
  numero_documento          text,
  complemento               text,   -- complemento del CI cuando hay duplicados
  expedido_departamento_id  smallint references public.departamentos (id),
  fecha_nacimiento          date,
  estado_civil              text check (estado_civil in ('soltero', 'casado', 'divorciado', 'viudo', 'union_libre')),
  profesion                 text,
  nacionalidad              text default 'boliviana',

  -- Persona jurídica
  razon_social              text,
  nit                       text,
  matricula_seprec          text,
  tipo_societario           text check (tipo_societario in ('SRL', 'SA', 'unipersonal', 'sociedad_colectiva', 'comandita', 'asociacion', 'fundacion', 'otro')),

  -- Comunes
  email                     text,
  telefonos                 jsonb not null default '[]'::jsonb,   -- [{"tipo":"celular","numero":"+591 7..."}]
  direcciones               jsonb not null default '[]'::jsonb,   -- [{"tipo":"domicilio","texto":"...","departamento_id":2}]
  metadatos                 jsonb not null default '{}'::jsonb,

  -- Nombre para mostrar y buscar, calculado
  nombre_mostrar            text generated always as (
    case when tipo = 'juridica' then coalesce(razon_social, '')
         else trim(regexp_replace(coalesce(nombres, '') || ' ' || coalesce(apellido_paterno, '') || ' ' || coalesce(apellido_materno, ''), '\s+', ' ', 'g'))
    end
  ) stored,

  creado_en                 timestamptz not null default now(),
  actualizado_en            timestamptz not null default now(),
  creado_por                uuid references public.perfiles (id),
  eliminado_en              timestamptz,

  unique (estudio_id, id),
  constraint persona_natural_con_nombre check (
    tipo <> 'natural' or (nombres is not null and coalesce(apellido_paterno, apellido_materno) is not null)
  ),
  constraint persona_juridica_con_razon_social check (
    tipo <> 'juridica' or razon_social is not null
  ),
  constraint documento_completo check (
    (tipo_documento is null) = (numero_documento is null)
  )
);

create unique index personas_documento_unico
  on public.personas (estudio_id, tipo_documento, numero_documento, coalesce(complemento, ''))
  where numero_documento is not null and eliminado_en is null;
create unique index personas_nit_unico
  on public.personas (estudio_id, nit)
  where nit is not null and eliminado_en is null;
create index personas_nombre on public.personas (estudio_id, lower(nombre_mostrar));

create trigger personas_actualizado_en before update on public.personas
  for each row execute function app.tocar_actualizado_en();
create trigger personas_creado_por before insert on public.personas
  for each row execute function app.rellenar_creado_por();
create trigger auditar_personas after insert or update or delete on public.personas
  for each row execute function app.auditar();

-- ---------------------------------------------------------------------
-- Relaciones entre personas (representante legal, apoderado, cónyuge…)
-- ---------------------------------------------------------------------
create table public.persona_relaciones (
  id                  uuid primary key default gen_random_uuid(),
  estudio_id          uuid not null references public.estudios (id) on delete cascade,
  persona_origen_id   uuid not null,
  persona_destino_id  uuid not null,
  tipo                text not null check (tipo in ('representante_legal', 'apoderado', 'conyuge', 'socio', 'heredero', 'otro')),
  vigente_hasta       date,
  observaciones       text,
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz not null default now(),
  creado_por          uuid references public.perfiles (id),
  eliminado_en        timestamptz,
  foreign key (estudio_id, persona_origen_id) references public.personas (estudio_id, id),
  foreign key (estudio_id, persona_destino_id) references public.personas (estudio_id, id),
  check (persona_origen_id <> persona_destino_id)
);

create index persona_relaciones_origen on public.persona_relaciones (estudio_id, persona_origen_id);
create index persona_relaciones_destino on public.persona_relaciones (estudio_id, persona_destino_id);

create trigger persona_relaciones_actualizado_en before update on public.persona_relaciones
  for each row execute function app.tocar_actualizado_en();
create trigger persona_relaciones_creado_por before insert on public.persona_relaciones
  for each row execute function app.rellenar_creado_por();
create trigger auditar_persona_relaciones after insert or update or delete on public.persona_relaciones
  for each row execute function app.auditar();

-- ---------------------------------------------------------------------
-- Clientes: relación comercial (1:1 con personas dentro del estudio)
-- ---------------------------------------------------------------------
create table public.clientes (
  id                        uuid primary key default gen_random_uuid(),
  estudio_id                uuid not null references public.estudios (id) on delete cascade,
  persona_id                uuid not null,
  estado                    text not null default 'activo' check (estado in ('prospecto', 'activo', 'inactivo')),
  responsable_id            uuid references public.perfiles (id),
  origen                    text,   -- referido, web, redes, otro
  fecha_alta                date not null default current_date,
  nit_facturacion           text,
  razon_social_facturacion  text,
  metadatos                 jsonb not null default '{}'::jsonb,
  creado_en                 timestamptz not null default now(),
  actualizado_en            timestamptz not null default now(),
  creado_por                uuid references public.perfiles (id),
  eliminado_en              timestamptz,
  unique (estudio_id, id),
  foreign key (estudio_id, persona_id) references public.personas (estudio_id, id)
);

create unique index clientes_persona_unica on public.clientes (estudio_id, persona_id) where eliminado_en is null;
create index clientes_estado on public.clientes (estudio_id, estado) where eliminado_en is null;

create trigger clientes_actualizado_en before update on public.clientes
  for each row execute function app.tocar_actualizado_en();
create trigger clientes_creado_por before insert on public.clientes
  for each row execute function app.rellenar_creado_por();
create trigger auditar_clientes after insert or update or delete on public.clientes
  for each row execute function app.auditar();

-- ---------------------------------------------------------------------
-- Contadores correlativos por estudio (p. ej. código interno de expediente)
-- ---------------------------------------------------------------------
create table public.contadores (
  estudio_id  uuid not null references public.estudios (id) on delete cascade,
  clave       text not null,
  valor       bigint not null default 0,
  primary key (estudio_id, clave)
);

alter table public.contadores enable row level security;
-- Sin políticas: solo se usa desde funciones security definer.

create or replace function app.siguiente_numero(p_estudio uuid, p_clave text)
returns bigint
language sql
security definer
set search_path = ''
as $$
  insert into public.contadores as c (estudio_id, clave, valor)
  values (p_estudio, p_clave, 1)
  on conflict (estudio_id, clave) do update set valor = c.valor + 1
  returning valor;
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.personas           enable row level security;
alter table public.persona_relaciones enable row level security;
alter table public.clientes           enable row level security;

-- Patrón común: leer si es miembro; insertar/editar si su rol puede editar.
-- No hay política de DELETE: el borrado es lógico (eliminado_en).
create policy personas_lectura on public.personas
  for select to authenticated using (app.es_miembro(estudio_id));
create policy personas_alta on public.personas
  for insert to authenticated with check (app.puede_editar(estudio_id));
create policy personas_edicion on public.personas
  for update to authenticated
  using (app.puede_editar(estudio_id)) with check (app.puede_editar(estudio_id));

create policy persona_relaciones_lectura on public.persona_relaciones
  for select to authenticated using (app.es_miembro(estudio_id));
create policy persona_relaciones_alta on public.persona_relaciones
  for insert to authenticated with check (app.puede_editar(estudio_id));
create policy persona_relaciones_edicion on public.persona_relaciones
  for update to authenticated
  using (app.puede_editar(estudio_id)) with check (app.puede_editar(estudio_id));

create policy clientes_lectura on public.clientes
  for select to authenticated using (app.es_miembro(estudio_id));
create policy clientes_alta on public.clientes
  for insert to authenticated with check (app.puede_editar(estudio_id));
create policy clientes_edicion on public.clientes
  for update to authenticated
  using (app.puede_editar(estudio_id)) with check (app.puede_editar(estudio_id));

grant select, insert, update on public.personas, public.persona_relaciones, public.clientes to authenticated;
revoke all on public.personas, public.persona_relaciones, public.clientes, public.contadores from anon;
revoke all on public.contadores from authenticated;

-- ---------------------------------------------------------------------
-- Alta atómica de persona + cliente. security invoker: aplica RLS.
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
    numero_documento, complemento, expedido_departamento_id, fecha_nacimiento, estado_civil,
    profesion, nacionalidad, razon_social, nit, matricula_seprec, tipo_societario,
    email, telefonos, direcciones
  )
  select
    p_estudio_id, r.tipo, r.nombres, r.apellido_paterno, r.apellido_materno, r.tipo_documento,
    r.numero_documento, r.complemento, r.expedido_departamento_id, r.fecha_nacimiento, r.estado_civil,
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
