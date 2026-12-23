-- Gestión de la firma: invitaciones, visibilidad por asignación y avances.

create schema prueba;
grant usage on schema prueba to authenticated;
create function prueba.afirmar(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALLÓ: %', p_msg; end if;
  raise notice 'ok: %', p_msg;
end; $$;
create function prueba.debe_fallar(p_sql text, p_msg text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then raise notice 'ok: % (%)', p_msg, sqlerrm; return; end;
  raise exception 'FALLÓ: se esperaba un error: %', p_msg;
end; $$;
grant execute on all functions in schema prueba to authenticated;

select id as estudio_a from public.estudios where razon_social = 'Quispe & Asociados' \gset
select c.id as cliente_a from public.clientes c join public.personas p on p.id = c.persona_id
  where p.numero_documento = '1234567' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

-- Ana (administradora) pasa el estudio al modo "asignados"
update public.estudios set visibilidad_expedientes = 'asignados' where id = :'estudio_a';

-- Alta de un abogado sin cuenta: queda invitado
select prueba.afirmar(public.invitar_miembro(:'estudio_a', 'Fer@A.bo', 'abogado', 'RPA-1234') = 'invitado',
  'invitar a alguien sin cuenta deja una invitación pendiente');
select prueba.afirmar(public.invitar_miembro(:'estudio_a', 'caro@a.bo', 'asistente') = 'agregado',
  'invitar a alguien con cuenta lo agrega directo');
select prueba.afirmar((select count(*) = 1 from public.invitaciones where aceptada_en is null),
  'la administradora ve las invitaciones pendientes');

reset role;
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000f', 'fer@a.bo', null, '{"nombre_completo":"Fer Vargas"}');
select prueba.afirmar(
  (select count(*) = 0 from public.membresias where usuario_id = '00000000-0000-0000-0000-00000000000f'),
  'sin confirmar el email, el invitado no entra al estudio');
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000000f';
select prueba.afirmar(
  (select rol = 'abogado' and matricula_rpa = 'RPA-1234' from public.membresias
   where usuario_id = '00000000-0000-0000-0000-00000000000f' and estudio_id = :'estudio_a'),
  'al registrarse, el invitado entra al estudio con su rol y matrícula');
select prueba.afirmar((select aceptada_en is not null from public.invitaciones where email = 'fer@a.bo'),
  'la invitación queda aceptada');

-- Un mismo cliente con un caso penal (Dani) y uno civil (Fer)
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
insert into public.expedientes (estudio_id, cliente_id, titulo, materia, responsable_id)
values (:'estudio_a', :'cliente_a', 'Juan Pérez – defensa penal', 'penal', '00000000-0000-0000-0000-00000000000d')
returning id as exp_penal \gset
insert into public.expedientes (estudio_id, cliente_id, titulo, materia, responsable_id)
values (:'estudio_a', :'cliente_a', 'Juan Pérez – división de bienes', 'civil', '00000000-0000-0000-0000-00000000000f')
returning id as exp_civil \gset

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select prueba.afirmar((select count(*) = 1 from public.expedientes where cliente_id = :'cliente_a' and id in (:'exp_penal', :'exp_civil')),
  'el abogado penal ve solo su caso del cliente');
select prueba.afirmar((select count(*) = 1 from public.expedientes where id = :'exp_penal'), 'el abogado penal ve su caso');
select prueba.afirmar((select count(*) = 1 from public.clientes where id = :'cliente_a'), 'el abogado ve la ficha del cliente');
select prueba.debe_fallar(
  format($$insert into public.actuaciones (estudio_id, expediente_id, tipo, descripcion) values (%L, %L, 'escrito', 'x')$$, :'estudio_a', :'exp_civil'),
  'el abogado no registra actuaciones en el caso de un colega');
select prueba.afirmar((select count(*) = 0 from public.invitaciones), 'un abogado no ve las invitaciones');
select prueba.debe_fallar(
  format($$select public.invitar_miembro(%L, 'x@a.bo', 'socio')$$, :'estudio_a'),
  'un abogado no puede dar de alta miembros');
insert into public.actuaciones (estudio_id, expediente_id, tipo, fecha, descripcion)
values (:'estudio_a', :'exp_penal', 'audiencia', current_date - 3, 'Audiencia de medidas cautelares');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
select prueba.afirmar((select count(*) = 1 from public.expedientes where id in (:'exp_penal', :'exp_civil')),
  'el abogado civil ve solo su caso del cliente');
select prueba.afirmar((select count(*) = 0 from public.actuaciones where expediente_id = :'exp_penal'),
  'el abogado civil no ve la línea de tiempo penal');

-- La gerencia ve el avance de toda la firma
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select prueba.afirmar(
  (select count(*) = 2 from public.avance_expedientes where id in (:'exp_penal', :'exp_civil')),
  'la administradora ve el avance de los dos casos');
select prueba.afirmar(
  (select ultima_actuacion_tipo = 'audiencia' and dias_sin_movimiento = 3 and responsable_nombre = 'Dani Flores'
   from public.avance_expedientes where id = :'exp_penal'),
  'el avance muestra la última actuación, los días sin movimiento y el responsable');

-- Asignar un segundo abogado a un caso
insert into public.expediente_equipo (estudio_id, expediente_id, usuario_id)
values (:'estudio_a', :'exp_civil', '00000000-0000-0000-0000-00000000000d');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select prueba.afirmar((select count(*) = 2 from public.expedientes where id in (:'exp_penal', :'exp_civil')),
  'al sumarse al equipo, el abogado ve también ese caso');
select prueba.afirmar((select count(*) = 1 from public.avance_expedientes where id = :'exp_civil'),
  'el avance de un abogado muestra solo sus casos');

-- La contadora sigue viendo los casos no reservados para facturar
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
select prueba.afirmar((select count(*) = 2 from public.expedientes where id in (:'exp_penal', :'exp_civil')),
  'la contadora ve los casos no reservados en modo asignados');

-- Volver a "todos" (configuración del estudio)
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update public.estudios set visibilidad_expedientes = 'todos' where id = :'estudio_a';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
select prueba.afirmar((select count(*) = 2 from public.expedientes where id in (:'exp_penal', :'exp_civil')),
  'en modo todos, cada abogado ve los casos no reservados de la firma');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
update public.estudios set visibilidad_expedientes = 'asignados' where id = :'estudio_a';
reset role;
select prueba.afirmar((select visibilidad_expedientes = 'todos' from public.estudios where id = :'estudio_a'),
  'solo la gerencia cambia la visibilidad');

reset role;
drop schema prueba cascade;
