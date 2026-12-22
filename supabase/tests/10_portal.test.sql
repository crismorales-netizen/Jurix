-- Portal del cliente: invitación, casos visibles, consultas y documentos.
-- Usa los datos de 01 a 03 (las utilidades de prueba se recrean aquí).

create schema prueba;
grant usage on schema prueba to authenticated, anon;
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
grant execute on all functions in schema prueba to authenticated, anon;

-- Juan es el cliente; Iván es un tercero; Nora no confirmó su email.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'Juan@correo.bo', now(), '{"nombre_completo":"Juan Pérez"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'ivan@correo.bo', now(), '{"nombre_completo":"Iván Soto"}'),
  ('00000000-0000-0000-0000-0000000000f3', 'nora@correo.bo', null,  '{"nombre_completo":"Nora Paz"}');

select id as estudio_a from public.estudios where razon_social = 'Quispe & Asociados' \gset
select id as estudio_b from public.estudios where razon_social = 'Mamani Abogados' \gset
select c.id as cliente_a, p.id as persona_a from public.clientes c join public.personas p on p.id = c.persona_id
  where p.numero_documento = '1234567' \gset
select c.id as cliente_b from public.clientes c where c.estudio_id = :'estudio_b' \gset
select id as exp_a from public.expedientes where nurej = '20123456' \gset
select id as exp_r from public.expedientes where titulo = 'Caso reservado' \gset
select id as exp_j from public.expedientes where titulo like 'Constructora Illimani%' \gset
select count(*) as casos_juan from public.expedientes where cliente_id = :'cliente_a' and eliminado_en is null \gset

-- ---------------------------------------------------------------------
-- Invitación
-- ---------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
select prueba.debe_fallar(format($$select public.invitar_al_portal(%L, 'x@y.bo')$$, :'cliente_a'),
  'la contadora no invita clientes');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select prueba.debe_fallar(format($$select public.invitar_al_portal(%L, 'x@y.bo')$$, :'cliente_a'),
  'otro estudio no invita a clientes ajenos');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select public.invitar_al_portal(:'cliente_a', ' JUAN@correo.bo ') as token_viejo \gset
select public.invitar_al_portal(:'cliente_a', 'juan@correo.bo') as token \gset
select prueba.afirmar((select count(*) = 1 from public.portal_accesos), 'reinvitar renueva la misma invitación');
select prueba.debe_fallar('select token_hash from public.portal_accesos', 'nadie lee el hash del token');
select prueba.debe_fallar(
  $$update public.portal_accesos set usuario_id = '00000000-0000-0000-0000-0000000000f2', aceptado_en = now()$$,
  'el estudio no puede asignar la cuenta a mano');
select public.invitar_al_portal(:'cliente_a', 'nora@correo.bo') as token_nora \gset

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', false);
select prueba.debe_fallar(format('select public.aceptar_invitacion_portal(%L)', :'token'),
  'un enlace reenviado no sirve a otra cuenta');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f3', false);
select prueba.debe_fallar(format('select public.aceptar_invitacion_portal(%L)', :'token_nora'),
  'no se acepta con un email sin confirmar');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select prueba.afirmar((select count(*) = 0 from public.portal_mis_casos()), 'antes de aceptar no ve casos');
select prueba.debe_fallar(format('select public.aceptar_invitacion_portal(%L)', :'token_viejo'),
  'el enlace anterior deja de servir');
select public.aceptar_invitacion_portal(:'token');
select public.aceptar_invitacion_portal(:'token');

reset role;
update public.portal_accesos set expira_en = now() - interval '1 day' where email = 'nora@correo.bo';
update auth.users set email_confirmed_at = now() where email = 'nora@correo.bo';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f3', false);
select prueba.debe_fallar(format('select public.aceptar_invitacion_portal(%L)', :'token_nora'), 'una invitación vencida no sirve');

-- ---------------------------------------------------------------------
-- Casos: ve todos los suyos y nada más
-- ---------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update public.actuaciones set visible_cliente = true where descripcion = 'Presentación de demanda';
insert into public.actuaciones (estudio_id, expediente_id, tipo, descripcion)
values (:'estudio_a', :'exp_a', 'otro', 'Estrategia interna');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select prueba.afirmar(
  (select count(*) = :casos_juan and bool_or(id = :'exp_a') and bool_or(id = :'exp_r') and not bool_or(id = :'exp_j')
     and count(distinct materia) >= 2 from public.portal_mis_casos()),
  'el cliente ve todos sus casos, civil y penal, y ninguno ajeno');
select prueba.afirmar((select count(*) = 0 from public.portal_mis_casos(:'exp_j')), 'no abre el caso de otro cliente');
select prueba.afirmar(
  (select count(*) = 1 and min(descripcion) = 'Presentación de demanda' from public.portal_actuaciones(:'exp_a')),
  'solo ve las actuaciones marcadas como visibles');
select prueba.afirmar((select count(*) = 0 from public.portal_actuaciones(:'exp_j')), 'no ve actuaciones de otro cliente');
select prueba.afirmar(
  (select count(*) = 0 from public.expedientes) and (select count(*) = 0 from public.notas)
  and (select count(*) = 0 from public.actuaciones) and (select count(*) = 0 from public.personas)
  and (select count(*) = 0 from public.expediente_equipo) and (select count(*) = 0 from public.expediente_partes)
  and (select count(*) = 0 from public.clientes) and (select count(*) = 0 from public.cliente_documentos)
  and (select count(*) = 0 from public.estudios),
  'el cliente no lee las tablas internas del estudio');

-- ---------------------------------------------------------------------
-- Consultas
-- ---------------------------------------------------------------------
select public.crear_consulta(:'exp_a', 'Audiencia', '¿Cuándo es la audiencia?') as consulta \gset
select public.crear_consulta(:'exp_r', 'Caso penal', '¿Qué sigue?') as consulta_r \gset
select prueba.debe_fallar(format($$select public.crear_consulta(%L, 'x', 'x')$$, :'exp_j'), 'no consulta sobre casos ajenos');
select prueba.debe_fallar(format($$select public.crear_consulta(%L, 'x', '  ')$$, :'exp_a'), 'no se envían consultas vacías');
select prueba.debe_fallar(format($$select public.cerrar_consulta(%L)$$, :'consulta'), 'el cliente no cierra consultas');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', false);
select prueba.debe_fallar(format($$select public.responder_consulta(%L, 'x')$$, :'consulta'), 'un tercero no escribe en la consulta');
select prueba.afirmar((select count(*) = 0 from public.consultas_de_expediente(:'exp_a')), 'un tercero no lee la consulta');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select prueba.afirmar(
  (select count(*) = 0 from public.consultas) and (select count(*) = 0 from public.consulta_mensajes)
  and (select count(*) = 0 from public.portal_accesos), 'otro estudio no ve consultas ni accesos');

-- Dani (abogado) está fuera del equipo del reservado
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select prueba.afirmar((select count(*) = 0 from public.consultas where id = :'consulta_r'),
  'la consulta de un caso reservado solo la ve su equipo');
select prueba.debe_fallar(format($$select public.responder_consulta(%L, 'x')$$, :'consulta_r'),
  'ni la responde quien está fuera del equipo');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select public.responder_consulta(:'consulta', 'El 15 de enero.');
select prueba.afirmar((select estado = 'respondida' from public.consultas where id = :'consulta'), 'al contestar el estudio queda respondida');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select prueba.afirmar(
  (select jsonb_array_length(mensajes) = 2 and mensajes -> 1 ->> 'autor' = 'Ana Quispe' and not (mensajes -> 1 ->> 'de_cliente')::boolean
   from public.consultas_de_expediente(:'exp_a')), 'el cliente ve la respuesta y quién respondió');
select public.responder_consulta(:'consulta', 'Gracias, ¿debo asistir?');
select prueba.debe_fallar(
  format($$insert into public.consulta_mensajes (estudio_id, consulta_id, autor_id, de_cliente, contenido) values (%L, %L, auth.uid(), false, 'falso')$$, :'estudio_a', :'consulta'),
  'el cliente no puede hacerse pasar por el estudio');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select prueba.afirmar((select estado = 'pendiente' from public.consultas where id = :'consulta'), 'si el cliente repregunta vuelve a pendiente');

-- ---------------------------------------------------------------------
-- Documentos
-- ---------------------------------------------------------------------
insert into storage.objects (bucket_id, name) values
  ('expedientes', :'estudio_a' || '/' || :'exp_a' || '/interno.pdf'),
  ('expedientes', :'estudio_a' || '/' || :'exp_a' || '/memorial.pdf');
insert into public.expediente_documentos (estudio_id, expediente_id, titulo, storage_path, mime, tamano_bytes, visible_cliente) values
  (:'estudio_a', :'exp_a', 'Análisis interno', :'estudio_a' || '/' || :'exp_a' || '/interno.pdf', 'application/pdf', 10, false),
  (:'estudio_a', :'exp_a', 'Memorial', :'estudio_a' || '/' || :'exp_a' || '/memorial.pdf', 'application/pdf', 10, true);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select prueba.afirmar(
  (select count(*) = 1 and min(titulo) = 'Memorial' from public.expediente_documentos)
  and (select count(*) = 1 from storage.objects),
  'el cliente ve solo los documentos compartidos, ficha y archivo');

insert into storage.objects (bucket_id, name) values ('expedientes', :'estudio_a' || '/' || :'exp_a' || '/recibo.jpg');
insert into public.expediente_documentos (estudio_id, expediente_id, titulo, storage_path, mime, tamano_bytes, de_cliente, visible_cliente)
values (:'estudio_a', :'exp_a', 'Recibo', :'estudio_a' || '/' || :'exp_a' || '/recibo.jpg', 'image/jpeg', 10, true, true);
select prueba.afirmar((select count(*) = 2 from storage.objects), 'el cliente carga un documento y lo ve');
select prueba.debe_fallar(
  format($$insert into public.expediente_documentos (estudio_id, expediente_id, titulo, storage_path, mime, tamano_bytes, visible_cliente) values (%L, %L, 'x', %L, 'application/pdf', 10, true)$$,
    :'estudio_a', :'exp_a', :'estudio_a' || '/' || :'exp_a' || '/falso.pdf'),
  'el cliente no puede registrar un documento como si fuera del estudio');
select prueba.debe_fallar(
  format($$insert into storage.objects (bucket_id, name) values ('expedientes', %L)$$, :'estudio_a' || '/' || :'exp_j' || '/x.pdf'),
  'el cliente no sube archivos al caso de otro');
select prueba.debe_fallar(
  format($$insert into storage.objects (bucket_id, name) values ('kardex', %L)$$, :'estudio_a' || '/' || :'cliente_a' || '/x.pdf'),
  'el cliente no escribe en el kárdex');
update public.expediente_documentos set eliminado_en = now();
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select prueba.afirmar((select count(*) = 3 from public.expediente_documentos where eliminado_en is null),
  'el estudio ve lo que cargó el cliente y el cliente no puede quitar documentos');

-- ---------------------------------------------------------------------
-- Un mismo cliente con dos estudios, y revocar el acceso
-- ---------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
insert into public.expedientes (estudio_id, cliente_id, titulo, materia) values (:'estudio_b', :'cliente_b', 'Caso en B', 'laboral');
select public.invitar_al_portal(:'cliente_b', 'juan@correo.bo') as token_b \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select public.aceptar_invitacion_portal(:'token_b');
select prueba.afirmar((select count(*) = :casos_juan + 1 and count(distinct estudio_id) = 2 from public.portal_mis_casos()),
  'reúne sus casos de distintos estudios');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
update public.portal_accesos set revocado_en = now() where cliente_id = :'cliente_a' and email = 'juan@correo.bo';
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select prueba.afirmar(
  (select count(*) = 1 from public.portal_mis_casos()) and (select count(*) = 0 from public.expediente_documentos)
  and (select count(*) = 0 from public.consultas_de_expediente(:'exp_a')) and (select count(*) = 0 from storage.objects),
  'al revocar deja de ver casos, consultas y documentos de ese estudio');

reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select prueba.debe_fallar('select * from public.portal_mis_casos()', 'anon no usa el portal');
reset role;
drop schema prueba cascade;
