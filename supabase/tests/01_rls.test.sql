-- Pruebas de aislamiento multiempresa, roles y auditoría.
-- Se ejecuta con scripts/test-db.sh. Cualquier fallo detiene la ejecución.

-- ---------------------------------------------------------------------
-- Utilidades de prueba
-- ---------------------------------------------------------------------
create schema prueba;
grant usage on schema prueba to authenticated, anon;

create function prueba.afirmar(p_cond boolean, p_msg text) returns void
language plpgsql as $$
begin
  if p_cond is distinct from true then
    raise exception 'FALLÓ: %', p_msg;
  end if;
  raise notice 'ok: %', p_msg;
end;
$$;

create function prueba.debe_fallar(p_sql text, p_msg text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok: % (%)', p_msg, sqlerrm;
    return;
  end;
  raise exception 'FALLÓ: se esperaba un error: %', p_msg;
end;
$$;

grant execute on all functions in schema prueba to authenticated, anon;
set client_min_messages = notice;

-- ---------------------------------------------------------------------
-- Usuarios: Ana (estudio A), Beto (estudio B), Caro (asistente en A),
-- Dani (abogado en A), Eva (contadora en A)
-- ---------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'ana@a.bo',  '{"nombre_completo":"Ana Quispe"}'),
  ('00000000-0000-0000-0000-00000000000b', 'beto@b.bo', '{"nombre_completo":"Beto Mamani"}'),
  ('00000000-0000-0000-0000-00000000000c', 'caro@a.bo', '{"nombre_completo":"Caro Rojas"}'),
  ('00000000-0000-0000-0000-00000000000d', 'dani@a.bo', '{"nombre_completo":"Dani Flores"}'),
  ('00000000-0000-0000-0000-00000000000e', 'eva@a.bo',  '{"nombre_completo":"Eva Choque"}');

select prueba.afirmar((select count(*) = 5 from public.perfiles), 'el registro en Auth crea perfiles');

-- ---------------------------------------------------------------------
-- Ana crea su estudio y datos
-- ---------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

select public.crear_estudio('Quispe & Asociados', '1020304050', 2::smallint) as estudio_a \gset
select prueba.afirmar(
  (select rol = 'administrador' from public.membresias where estudio_id = :'estudio_a'),
  'quien crea el estudio queda como administrador');

-- Estas pruebas usan el modo "todos"; el modo "asignados" se prueba en 04.
update public.estudios set visibilidad_expedientes = 'todos' where id = :'estudio_a';

select public.agregar_miembro(:'estudio_a', 'caro@a.bo', 'asistente');
select public.agregar_miembro(:'estudio_a', 'dani@a.bo', 'abogado');
select public.agregar_miembro(:'estudio_a', 'eva@a.bo', 'contador');

insert into public.personas (estudio_id, tipo, nombres, apellido_paterno, tipo_documento, numero_documento, expedido_departamento_id)
values (:'estudio_a', 'natural', 'Juan', 'Pérez', 'CI', '1234567', 2)
returning id as persona_a \gset

insert into public.clientes (estudio_id, persona_id) values (:'estudio_a', :'persona_a')
returning id as cliente_a \gset

insert into public.expedientes (estudio_id, cliente_id, titulo, materia, nurej, fecha_inicio)
values (:'estudio_a', :'cliente_a', 'Pérez c/ Constructora Illimani', 'civil', '20123456', '2026-03-01')
returning id as exp_a, codigo_interno \gset
select prueba.afirmar(:'codigo_interno' = '2026-0001', 'el código interno se asigna por estudio y año');

insert into public.expedientes (estudio_id, cliente_id, titulo, materia, reservado, fecha_inicio)
values (:'estudio_a', :'cliente_a', 'Caso reservado', 'penal', true, '2026-04-01')
returning id as exp_reservado, codigo_interno as codigo2 \gset
select prueba.afirmar(:'codigo2' = '2026-0002', 'el correlativo avanza');

select prueba.debe_fallar(
  format($$insert into public.expedientes (estudio_id, cliente_id, titulo, materia, nurej) values (%L, %L, 'x', 'civil', '20123456')$$, :'estudio_a', :'cliente_a'),
  'el NUREJ es único dentro del estudio');

insert into public.expediente_partes (estudio_id, expediente_id, persona_id, rol, es_cliente)
values (:'estudio_a', :'exp_a', :'persona_a', 'demandante', true);

insert into public.actuaciones (estudio_id, expediente_id, tipo, fecha, descripcion)
values (:'estudio_a', :'exp_a', 'escrito', '2026-03-01', 'Presentación de demanda');

select prueba.afirmar(
  (select count(*) = 1 from public.expedientes_listado where cliente_nombre = 'Juan Pérez' and id = :'exp_a'),
  'la vista de listado une cliente y respeta RLS');

-- ---------------------------------------------------------------------
-- Beto (otro estudio) no ve ni toca nada de A
-- ---------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select public.crear_estudio('Mamani Abogados') as estudio_b \gset

select prueba.afirmar((select count(*) = 0 from public.personas), 'otro estudio no ve personas ajenas');
select prueba.afirmar((select count(*) = 0 from public.clientes), 'otro estudio no ve clientes ajenos');
select prueba.afirmar((select count(*) = 0 from public.expedientes), 'otro estudio no ve expedientes ajenos');
select prueba.afirmar((select count(*) = 0 from public.actuaciones), 'otro estudio no ve actuaciones ajenas');
select prueba.afirmar((select count(*) = 1 from public.estudios), 'cada quien ve solo sus estudios');
select prueba.afirmar((select count(*) = 0 from public.auditoria where estudio_id = :'estudio_a'), 'otro estudio no ve la auditoría ajena');

select prueba.debe_fallar(
  format($$insert into public.personas (estudio_id, tipo, razon_social) values (%L, 'juridica', 'Intrusa SRL')$$, :'estudio_a'),
  'no se puede insertar en un estudio ajeno');

select prueba.debe_fallar(
  format($$select public.agregar_miembro(%L, 'beto@b.bo', 'socio')$$, :'estudio_a'),
  'no se puede autoagregar a un estudio ajeno');

update public.expedientes set titulo = 'hackeado' where id = :'exp_a';
-- La actualización no afecta filas invisibles; se verifica más abajo como Ana.

insert into public.personas (estudio_id, tipo, razon_social) values (:'estudio_b', 'juridica', 'Cliente B SA')
returning id as persona_b \gset
insert into public.clientes (estudio_id, persona_id) values (:'estudio_b', :'persona_b') returning id as cliente_b \gset

select prueba.debe_fallar(
  format($$insert into public.expedientes (estudio_id, cliente_id, titulo, materia) values (%L, %L, 'x', 'civil')$$, :'estudio_b', :'cliente_a'),
  'la FK compuesta impide apuntar a un cliente de otro estudio');

select prueba.debe_fallar(
  format($$insert into public.expediente_partes (estudio_id, expediente_id, persona_id, rol) values (%L, %L, %L, 'tercero')$$, :'estudio_a', :'exp_a', :'persona_b'),
  'no se pueden agregar partes a un expediente ajeno');

-- ---------------------------------------------------------------------
-- Caro (asistente): ve lo normal, no lo reservado hasta entrar al equipo
-- ---------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select prueba.afirmar((select count(*) = 1 from public.expedientes), 'la asistente ve solo expedientes no reservados');
select prueba.afirmar((select count(*) = 0 from public.auditoria), 'la asistente no ve la auditoría');

insert into public.notas (estudio_id, expediente_id, contenido, privada)
values (:'estudio_a', :'exp_a', 'Nota privada de Caro', true);
insert into public.notas (estudio_id, expediente_id, contenido)
values (:'estudio_a', :'exp_a', 'Nota compartida');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into public.expediente_equipo (estudio_id, expediente_id, usuario_id)
values (:'estudio_a', :'exp_reservado', '00000000-0000-0000-0000-00000000000c');
select prueba.afirmar((select count(*) = 2 from public.notas), 'la administradora ve notas privadas ajenas');
select prueba.afirmar((select titulo = 'Pérez c/ Constructora Illimani' from public.expedientes where id = :'exp_a'),
  'otro estudio no pudo modificar el expediente');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
select prueba.afirmar((select count(*) = 2 from public.expedientes), 'al entrar al equipo ve el reservado');

-- ---------------------------------------------------------------------
-- Dani (abogado): no ve la nota privada de Caro ni el reservado
-- ---------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select prueba.afirmar((select count(*) = 1 from public.notas), 'una nota privada solo la ven autor y socios');
select prueba.afirmar((select count(*) = 1 from public.expedientes), 'el abogado fuera del equipo no ve el reservado');
select prueba.debe_fallar(
  format($$insert into public.actuaciones (estudio_id, expediente_id, tipo, descripcion) values (%L, %L, 'escrito', 'x')$$, :'estudio_a', :'exp_reservado'),
  'no se escriben actuaciones en un reservado ajeno');

-- ---------------------------------------------------------------------
-- Eva (contadora): lee pero no edita clientes ni expedientes
-- ---------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
select prueba.afirmar((select count(*) = 1 from public.clientes), 'la contadora lee clientes');
select prueba.debe_fallar(
  format($$insert into public.personas (estudio_id, tipo, razon_social) values (%L, 'juridica', 'X SRL')$$, :'estudio_a'),
  'la contadora no crea personas');

-- ---------------------------------------------------------------------
-- Anónimo: sin acceso
-- ---------------------------------------------------------------------
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select prueba.debe_fallar('select * from public.expedientes', 'anon no lee expedientes');
select prueba.debe_fallar($$select public.crear_estudio('X')$$, 'anon no crea estudios');

-- ---------------------------------------------------------------------
-- Auditoría
-- ---------------------------------------------------------------------
reset role;
select prueba.afirmar(
  (select count(*) >= 2 from public.auditoria where tabla = 'expedientes' and estudio_id = :'estudio_a' and accion = 'INSERT'
     and usuario_id = '00000000-0000-0000-0000-00000000000a'),
  'la auditoría registra autor y estudio de cada alta');
select prueba.afirmar(
  (select count(*) = 0 from public.auditoria where tabla = 'expedientes' and accion = 'UPDATE' and registro_id = :'exp_a'),
  'el intento de edición ajena no dejó cambios');

