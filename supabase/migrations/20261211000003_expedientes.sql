-- =====================================================================
-- Jurix · Fase 1 · Expedientes
-- Catálogos judiciales (juzgados, fiscalías, etapas), expedientes con
-- NUREJ y número de caso fiscal, partes, equipo, línea de tiempo
-- (actuaciones), expedientes relacionados y notas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Catálogos globales (solo lectura para los estudios)
-- ---------------------------------------------------------------------
create table public.juzgados (
  id               uuid primary key default gen_random_uuid(),
  departamento_id  smallint not null references public.departamentos (id),
  municipio        text,
  instancia        text not null check (instancia in ('juzgado', 'tribunal_sentencia', 'sala_departamental', 'tsj', 'tcp', 'agroambiental')),
  tipo             text not null,   -- p. ej. Público Civil y Comercial, Instrucción Penal
  numero           smallint,
  nombre           text not null,
  direccion        text,
  activo           boolean not null default true
);
create index juzgados_departamento on public.juzgados (departamento_id) where activo;

create table public.fiscalias (
  id               uuid primary key default gen_random_uuid(),
  departamento_id  smallint not null references public.departamentos (id),
  nombre           text not null,
  division         text,
  activo           boolean not null default true
);

create table public.etapas_procesales (
  id       smallint primary key,
  materia  text not null,
  nombre   text not null,
  orden    smallint not null,
  unique (materia, orden)
);

-- Etapas base (a validar con abogados bolivianos antes del lanzamiento).
insert into public.etapas_procesales (id, materia, nombre, orden) values
  (101, 'civil', 'Demanda', 1),
  (102, 'civil', 'Contestación', 2),
  (103, 'civil', 'Audiencia preliminar', 3),
  (104, 'civil', 'Prueba', 4),
  (105, 'civil', 'Audiencia complementaria', 5),
  (106, 'civil', 'Sentencia', 6),
  (107, 'civil', 'Apelación', 7),
  (108, 'civil', 'Casación', 8),
  (109, 'civil', 'Ejecución', 9),
  (201, 'penal', 'Investigación preliminar', 1),
  (202, 'penal', 'Etapa preparatoria', 2),
  (203, 'penal', 'Acto conclusivo', 3),
  (204, 'penal', 'Juicio oral', 4),
  (205, 'penal', 'Sentencia', 5),
  (206, 'penal', 'Apelación restringida', 6),
  (207, 'penal', 'Casación', 7),
  (208, 'penal', 'Ejecución de sentencia', 8);

-- ---------------------------------------------------------------------
-- Expedientes
-- ---------------------------------------------------------------------
create table public.expedientes (
  id                  uuid primary key default gen_random_uuid(),
  estudio_id          uuid not null references public.estudios (id) on delete cascade,
  cliente_id          uuid not null,
  codigo_interno      text not null,   -- autogenerado: AAAA-NNNN
  titulo              text not null check (length(trim(titulo)) > 0),
  materia             text not null check (materia in ('civil', 'penal', 'familiar', 'laboral', 'comercial', 'administrativo', 'constitucional', 'agroambiental')),
  tipo_proceso        text,            -- p. ej. ordinario, ejecutivo, monitorio, acción penal pública
  rol_cliente         text check (rol_cliente in ('demandante', 'demandado', 'querellante', 'victima', 'imputado', 'tercero')),
  nurej               text,            -- Número Único de Registro Judicial
  numero_caso_fiscal  text,            -- caso penal en etapa preliminar/preparatoria
  juzgado_id          uuid references public.juzgados (id),
  fiscalia_id         uuid references public.fiscalias (id),
  etapa_procesal_id   smallint references public.etapas_procesales (id),
  estado              text not null default 'abierto' check (estado in ('abierto', 'suspendido', 'archivado', 'concluido')),
  responsable_id      uuid references public.perfiles (id),
  reservado           boolean not null default false,   -- solo equipo, responsable y socios
  cuantia             numeric(14, 2),
  moneda              text not null default 'BOB' check (moneda in ('BOB', 'USD')),
  fecha_inicio        date not null default current_date,
  fecha_cierre        date,
  resumen             text,
  metadatos           jsonb not null default '{}'::jsonb,
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz not null default now(),
  creado_por          uuid references public.perfiles (id),
  eliminado_en        timestamptz,
  unique (estudio_id, id),
  foreign key (estudio_id, cliente_id) references public.clientes (estudio_id, id),
  check (fecha_cierre is null or fecha_cierre >= fecha_inicio)
);

create unique index expedientes_codigo_unico on public.expedientes (estudio_id, codigo_interno);
create unique index expedientes_nurej_unico on public.expedientes (estudio_id, nurej)
  where nurej is not null and eliminado_en is null;
create index expedientes_cliente on public.expedientes (estudio_id, cliente_id);
create index expedientes_estado on public.expedientes (estudio_id, estado) where eliminado_en is null;
create index expedientes_caso_fiscal on public.expedientes (estudio_id, numero_caso_fiscal) where numero_caso_fiscal is not null;

-- Asigna el código interno correlativo por estudio y año.
create or replace function app.asignar_codigo_expediente()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_anio text := to_char(coalesce(new.fecha_inicio, current_date), 'YYYY');
begin
  if new.codigo_interno is null or trim(new.codigo_interno) = '' then
    new.codigo_interno := v_anio || '-' ||
      lpad(app.siguiente_numero(new.estudio_id, 'expediente-' || v_anio)::text, 4, '0');
  end if;
  new.nurej := nullif(trim(new.nurej), '');
  new.numero_caso_fiscal := nullif(trim(new.numero_caso_fiscal), '');
  return new;
end;
$$;

create trigger expedientes_codigo before insert on public.expedientes
  for each row execute function app.asignar_codigo_expediente();
create trigger expedientes_actualizado_en before update on public.expedientes
  for each row execute function app.tocar_actualizado_en();
create trigger expedientes_creado_por before insert on public.expedientes
  for each row execute function app.rellenar_creado_por();
create trigger auditar_expedientes after insert or update or delete on public.expedientes
  for each row execute function app.auditar();

-- ---------------------------------------------------------------------
-- Equipo del expediente (base de los permisos finos)
-- ---------------------------------------------------------------------
create table public.expediente_equipo (
  id              uuid primary key default gen_random_uuid(),
  estudio_id      uuid not null references public.estudios (id) on delete cascade,
  expediente_id   uuid not null,
  usuario_id      uuid not null references public.perfiles (id),
  rol             text not null default 'colaborador' check (rol in ('responsable', 'colaborador', 'pasante')),
  creado_en       timestamptz not null default now(),
  creado_por      uuid references public.perfiles (id),
  foreign key (estudio_id, expediente_id) references public.expedientes (estudio_id, id) on delete cascade,
  unique (expediente_id, usuario_id)
);

create trigger expediente_equipo_creado_por before insert on public.expediente_equipo
  for each row execute function app.rellenar_creado_por();
create trigger auditar_expediente_equipo after insert or update or delete on public.expediente_equipo
  for each row execute function app.auditar();

-- ¿El usuario actual puede ver este expediente?
-- Miembro del estudio y, si es reservado: socio/administrador, responsable o en el equipo.
create or replace function app.puede_ver_expediente(p_expediente uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.expedientes e
    where e.id = p_expediente
      and app.es_miembro(e.estudio_id)
      and (
        not e.reservado
        or e.responsable_id = auth.uid()
        or e.creado_por = auth.uid()
        or app.tiene_rol(e.estudio_id, array['administrador', 'socio'])
        or exists (
          select 1 from public.expediente_equipo q
          where q.expediente_id = e.id and q.usuario_id = auth.uid()
        )
      )
  );
$$;

create or replace function app.puede_editar_expediente(p_expediente uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.puede_ver_expediente(p_expediente)
     and exists (
       select 1 from public.expedientes e
       where e.id = p_expediente and app.puede_editar(e.estudio_id)
     );
$$;

grant execute on function app.puede_ver_expediente(uuid), app.puede_editar_expediente(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Partes del expediente
-- ---------------------------------------------------------------------
create table public.expediente_partes (
  id              uuid primary key default gen_random_uuid(),
  estudio_id      uuid not null references public.estudios (id) on delete cascade,
  expediente_id   uuid not null,
  persona_id      uuid not null,
  rol             text not null check (rol in ('demandante', 'demandado', 'querellante', 'victima', 'imputado', 'testigo', 'perito', 'tercero', 'abogado_contrario', 'juez', 'fiscal')),
  es_cliente      boolean not null default false,
  observaciones   text,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  creado_por      uuid references public.perfiles (id),
  eliminado_en    timestamptz,
  foreign key (estudio_id, expediente_id) references public.expedientes (estudio_id, id) on delete cascade,
  foreign key (estudio_id, persona_id) references public.personas (estudio_id, id)
);

create unique index expediente_partes_unica on public.expediente_partes (expediente_id, persona_id, rol)
  where eliminado_en is null;
create index expediente_partes_persona on public.expediente_partes (estudio_id, persona_id);

create trigger expediente_partes_actualizado_en before update on public.expediente_partes
  for each row execute function app.tocar_actualizado_en();
create trigger expediente_partes_creado_por before insert on public.expediente_partes
  for each row execute function app.rellenar_creado_por();
create trigger auditar_expediente_partes after insert or update or delete on public.expediente_partes
  for each row execute function app.auditar();

-- Al crear un expediente, el cliente queda registrado como parte con su rol.
create or replace function app.registrar_cliente_como_parte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.rol_cliente is not null then
    insert into public.expediente_partes (estudio_id, expediente_id, persona_id, rol, es_cliente, creado_por)
    select new.estudio_id, new.id, c.persona_id, new.rol_cliente, true, new.creado_por
    from public.clientes c
    where c.id = new.cliente_id and c.estudio_id = new.estudio_id;
  end if;
  return null;
end;
$$;

create trigger expedientes_cliente_parte after insert on public.expedientes
  for each row execute function app.registrar_cliente_como_parte();

-- ---------------------------------------------------------------------
-- Actuaciones: línea de tiempo del caso
-- ---------------------------------------------------------------------
create table public.actuaciones (
  id                  uuid primary key default gen_random_uuid(),
  estudio_id          uuid not null references public.estudios (id) on delete cascade,
  expediente_id       uuid not null,
  tipo                text not null check (tipo in ('escrito', 'decreto', 'auto', 'sentencia', 'notificacion', 'audiencia', 'diligencia', 'resolucion_fiscal', 'otro')),
  fecha               date not null default current_date,
  descripcion         text not null check (length(trim(descripcion)) > 0),
  fecha_notificacion  date,
  genera_plazo        boolean not null default false,   -- el motor de plazos (fase 2) lo usará
  metadatos           jsonb not null default '{}'::jsonb,
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz not null default now(),
  creado_por          uuid references public.perfiles (id),
  eliminado_en        timestamptz,
  foreign key (estudio_id, expediente_id) references public.expedientes (estudio_id, id) on delete cascade
);

create index actuaciones_linea_tiempo on public.actuaciones (expediente_id, fecha desc, creado_en desc);

create trigger actuaciones_actualizado_en before update on public.actuaciones
  for each row execute function app.tocar_actualizado_en();
create trigger actuaciones_creado_por before insert on public.actuaciones
  for each row execute function app.rellenar_creado_por();
create trigger auditar_actuaciones after insert or update or delete on public.actuaciones
  for each row execute function app.auditar();

-- ---------------------------------------------------------------------
-- Expedientes relacionados (incidente, apelación, acumulado, conexo)
-- ---------------------------------------------------------------------
create table public.expedientes_relacionados (
  id              uuid primary key default gen_random_uuid(),
  estudio_id      uuid not null references public.estudios (id) on delete cascade,
  expediente_id   uuid not null,
  relacionado_id  uuid not null,
  tipo            text not null check (tipo in ('incidente', 'apelacion', 'acumulado', 'conexo')),
  creado_en       timestamptz not null default now(),
  creado_por      uuid references public.perfiles (id),
  foreign key (estudio_id, expediente_id) references public.expedientes (estudio_id, id) on delete cascade,
  foreign key (estudio_id, relacionado_id) references public.expedientes (estudio_id, id) on delete cascade,
  check (expediente_id <> relacionado_id),
  unique (expediente_id, relacionado_id)
);

create trigger expedientes_relacionados_creado_por before insert on public.expedientes_relacionados
  for each row execute function app.rellenar_creado_por();

-- ---------------------------------------------------------------------
-- Notas de cliente o expediente (privada = solo autor y socios)
-- ---------------------------------------------------------------------
create table public.notas (
  id              uuid primary key default gen_random_uuid(),
  estudio_id      uuid not null references public.estudios (id) on delete cascade,
  cliente_id      uuid,
  expediente_id   uuid,
  autor_id        uuid not null default auth.uid() references public.perfiles (id),
  contenido       text not null check (length(trim(contenido)) > 0),
  privada         boolean not null default false,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  eliminado_en    timestamptz,
  foreign key (estudio_id, cliente_id) references public.clientes (estudio_id, id),
  foreign key (estudio_id, expediente_id) references public.expedientes (estudio_id, id) on delete cascade,
  check ((cliente_id is null) <> (expediente_id is null))
);

create index notas_cliente on public.notas (cliente_id) where cliente_id is not null;
create index notas_expediente on public.notas (expediente_id) where expediente_id is not null;

create trigger notas_actualizado_en before update on public.notas
  for each row execute function app.tocar_actualizado_en();
create trigger auditar_notas after insert or update or delete on public.notas
  for each row execute function app.auditar();

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.juzgados                 enable row level security;
alter table public.fiscalias                enable row level security;
alter table public.etapas_procesales        enable row level security;
alter table public.expedientes              enable row level security;
alter table public.expediente_equipo        enable row level security;
alter table public.expediente_partes        enable row level security;
alter table public.actuaciones              enable row level security;
alter table public.expedientes_relacionados enable row level security;
alter table public.notas                    enable row level security;

create policy juzgados_lectura on public.juzgados for select to authenticated using (true);
create policy fiscalias_lectura on public.fiscalias for select to authenticated using (true);
create policy etapas_lectura on public.etapas_procesales for select to authenticated using (true);

-- Expedientes
create policy expedientes_lectura on public.expedientes
  for select to authenticated
  using (
    app.es_miembro(estudio_id)
    and (
      not reservado
      or responsable_id = auth.uid()
      or creado_por = auth.uid()
      or app.tiene_rol(estudio_id, array['administrador', 'socio'])
      or exists (select 1 from public.expediente_equipo q where q.expediente_id = expedientes.id and q.usuario_id = auth.uid())
    )
  );
create policy expedientes_alta on public.expedientes
  for insert to authenticated with check (app.puede_editar(estudio_id));
create policy expedientes_edicion on public.expedientes
  for update to authenticated
  using (app.puede_editar_expediente(id))
  with check (app.puede_editar(estudio_id));

-- Tablas hijas: heredan la visibilidad del expediente
create policy equipo_lectura on public.expediente_equipo
  for select to authenticated using (app.puede_ver_expediente(expediente_id));
create policy equipo_alta on public.expediente_equipo
  for insert to authenticated with check (app.puede_editar_expediente(expediente_id));
create policy equipo_baja on public.expediente_equipo
  for delete to authenticated using (app.puede_editar_expediente(expediente_id));

create policy partes_lectura on public.expediente_partes
  for select to authenticated using (app.puede_ver_expediente(expediente_id));
create policy partes_alta on public.expediente_partes
  for insert to authenticated with check (app.puede_editar_expediente(expediente_id));
create policy partes_edicion on public.expediente_partes
  for update to authenticated
  using (app.puede_editar_expediente(expediente_id)) with check (app.puede_editar_expediente(expediente_id));

create policy actuaciones_lectura on public.actuaciones
  for select to authenticated using (app.puede_ver_expediente(expediente_id));
create policy actuaciones_alta on public.actuaciones
  for insert to authenticated with check (app.puede_editar_expediente(expediente_id));
create policy actuaciones_edicion on public.actuaciones
  for update to authenticated
  using (app.puede_editar_expediente(expediente_id)) with check (app.puede_editar_expediente(expediente_id));

create policy relacionados_lectura on public.expedientes_relacionados
  for select to authenticated using (app.puede_ver_expediente(expediente_id));
create policy relacionados_alta on public.expedientes_relacionados
  for insert to authenticated
  with check (app.puede_editar_expediente(expediente_id) and app.puede_ver_expediente(relacionado_id));
create policy relacionados_baja on public.expedientes_relacionados
  for delete to authenticated using (app.puede_editar_expediente(expediente_id));

-- Notas: visibles según cliente/expediente; las privadas solo para autor y socios
create policy notas_lectura on public.notas
  for select to authenticated
  using (
    app.es_miembro(estudio_id)
    and (expediente_id is null or app.puede_ver_expediente(expediente_id))
    and (not privada or autor_id = auth.uid() or app.tiene_rol(estudio_id, array['administrador', 'socio']))
  );
create policy notas_alta on public.notas
  for insert to authenticated
  with check (
    autor_id = auth.uid()
    and app.puede_editar(estudio_id)
    and (expediente_id is null or app.puede_ver_expediente(expediente_id))
  );
create policy notas_edicion_autor on public.notas
  for update to authenticated
  using (autor_id = auth.uid()) with check (autor_id = auth.uid());

grant select on public.juzgados, public.fiscalias, public.etapas_procesales to authenticated;
grant select, insert, update on public.expedientes, public.expediente_partes,
  public.actuaciones, public.notas to authenticated;
grant select, insert, delete on public.expediente_equipo, public.expedientes_relacionados to authenticated;
revoke all on public.juzgados, public.fiscalias, public.etapas_procesales, public.expedientes,
  public.expediente_equipo, public.expediente_partes, public.actuaciones,
  public.expedientes_relacionados, public.notas from anon;

-- ---------------------------------------------------------------------
-- Vista de búsqueda de expedientes (respeta RLS con security_invoker)
-- ---------------------------------------------------------------------
create view public.expedientes_listado
with (security_invoker = true)
as
select
  e.id, e.estudio_id, e.codigo_interno, e.titulo, e.materia, e.estado, e.nurej,
  e.numero_caso_fiscal, e.reservado, e.fecha_inicio, e.actualizado_en, e.cliente_id,
  p.nombre_mostrar as cliente_nombre,
  j.nombre as juzgado_nombre,
  ep.nombre as etapa_nombre,
  r.nombre_completo as responsable_nombre
from public.expedientes e
join public.clientes c on c.id = e.cliente_id
join public.personas p on p.id = c.persona_id
left join public.juzgados j on j.id = e.juzgado_id
left join public.etapas_procesales ep on ep.id = e.etapa_procesal_id
left join public.perfiles r on r.id = e.responsable_id
where e.eliminado_en is null;

grant select on public.expedientes_listado to authenticated;
