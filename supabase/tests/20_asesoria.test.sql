-- Asesoría de empresas: asuntos no judiciales y revisión de documentos por el cliente.
-- Usa los datos de 01 a 10 (Juan, f1, tiene acceso al portal del cliente A).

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

select id as estudio_a from public.estudios where razon_social = 'Quispe & Asociados' \gset
select c.id as cliente_a from public.clientes c join public.personas p on p.id = c.persona_id
  where p.numero_documento = '1234567' \gset
-- 10_portal revoca el acceso de Juan al final: se lo damos de nuevo.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select public.invitar_al_portal(:'cliente_a', 'juan@correo.bo') as token \gset
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select public.aceptar_invitacion_portal(:'token');
reset role;
select prueba.afirmar(
  (select count(*) = 1 from public.portal_accesos where cliente_id = :'cliente_a'
     and usuario_id = '00000000-0000-0000-0000-0000000000f1' and revocado_en is null),
  'Juan tiene acceso vigente al portal');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

-- Asunto de asesoría (RRHH) para el mismo cliente, a cargo de Fer
insert into public.expedientes (estudio_id, cliente_id, tipo, titulo, materia, responsable_id)
values (:'estudio_a', :'cliente_a', 'asesoria', 'Asesoría laboral – contratos del personal', 'laboral',
        '00000000-0000-0000-0000-00000000000f')
returning id as exp_ase \gset
select prueba.afirmar((select tipo = 'asesoria' from public.expedientes_listado where id = :'exp_ase'),
  'el listado distingue asesoría de juicios');

select prueba.debe_fallar(
  format($$insert into public.expedientes (estudio_id, cliente_id, tipo, titulo, materia, nurej) values (%L, %L, 'asesoria', 'x', 'corporativo', '999')$$,
    :'estudio_a', :'cliente_a'),
  'un asunto de asesoría no lleva NUREJ');

-- Documento: nace sin revisión aunque se intente insertarlo aprobado
insert into public.expediente_documentos (estudio_id, expediente_id, titulo, storage_path, mime, tamano_bytes,
  categoria, contraparte, vence_en, estado_revision, creado_por)
values (:'estudio_a', :'exp_ase', 'Contrato de trabajo – María Choque', :'estudio_a' || '/' || :'exp_ase' || '/c1.pdf',
  'application/pdf', 2000, 'contrato_trabajo', 'María Choque', current_date + 20, 'aprobado',
  '00000000-0000-0000-0000-00000000000a')
returning id as doc \gset
select prueba.afirmar((select estado_revision = 'sin_revision' and not visible_cliente from public.expediente_documentos where id = :'doc'),
  'un documento nuevo siempre nace sin revisión');
select prueba.debe_fallar(
  format($$update public.expediente_documentos set estado_revision = 'aprobado' where id = %L$$, :'doc'),
  'el estudio no puede marcar un documento como aprobado por el cliente');

-- El cliente todavía no lo ve
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select prueba.afirmar((select count(*) = 0 from public.expediente_documentos where id = :'doc'),
  'el cliente no ve el borrador');
select prueba.debe_fallar(format($$select public.revisar_documento(%L, 'aprobado')$$, :'doc'),
  'el cliente no aprueba lo que no se le envió');
select prueba.afirmar(
  (select tipo = 'asesoria' from public.portal_mis_casos(:'exp_ase')),
  'el portal muestra el asunto como asesoría');

-- Fer lo envía a revisión (Dani, abogado sin asignación, no puede)
reset role;
update public.estudios set visibilidad_expedientes = 'asignados' where id = :'estudio_a';
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000d', false);
select prueba.debe_fallar(format($$select public.cambiar_revision_documento(%L, 'enviado')$$, :'doc'),
  'un abogado no asignado no envía documentos a revisión');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
select prueba.afirmar(public.cambiar_revision_documento(:'doc', 'enviado', 'Revise la cláusula de horario') = 'en_revision_cliente',
  'el abogado asignado envía el documento a revisión');
select prueba.afirmar((select visible_cliente from public.expediente_documentos where id = :'doc'),
  'enviar a revisión comparte el documento con el cliente');
select prueba.debe_fallar(format($$update public.expediente_documentos set visible_cliente = false where id = %L$$, :'doc'),
  'no se oculta un documento que está en revisión');

-- El cliente pide cambios (con comentario obligatorio) y luego aprueba
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select prueba.afirmar((select documentos_por_revisar = 1 from public.portal_mis_casos(:'exp_ase')),
  'el portal avisa que hay un documento por revisar');
select prueba.debe_fallar(format($$select public.revisar_documento(%L, 'cambios_solicitados')$$, :'doc'),
  'pedir cambios exige decir cuáles');
select public.revisar_documento(:'doc', 'cambios_solicitados', 'El horario debe ser de 8:30 a 16:30');
select prueba.debe_fallar(format($$select public.revisar_documento(%L, 'aprobado')$$, :'doc'),
  'no se aprueba lo que ya volvió al abogado');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
select public.cambiar_revision_documento(:'doc', 'enviado', 'Horario corregido');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f1', false);
select prueba.afirmar(public.revisar_documento(:'doc', 'aprobado') = 'aprobado', 'el cliente aprueba el documento');
select prueba.afirmar(
  (select count(*) = 4 and bool_or(de_cliente and comentario like 'El horario%') from public.revisiones_de_expediente(:'exp_ase')),
  'el cliente ve el historial de la revisión con sus comentarios');

-- Otra cuenta no puede revisar
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000f2', false);
select prueba.afirmar((select count(*) = 0 from public.revisiones_de_expediente(:'exp_ase')),
  'un tercero no ve el historial');
select prueba.debe_fallar(format($$select public.revisar_documento(%L, 'aprobado')$$, :'doc'),
  'un tercero no revisa documentos ajenos');

-- Firma y vencimientos
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000f', false);
select public.cambiar_revision_documento(:'doc', 'firmado', null, '2026-12-20');
select prueba.afirmar((select estado_revision = 'firmado' and fecha_firma = '2026-12-20' from public.expediente_documentos where id = :'doc'),
  'el documento queda firmado con su fecha');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select prueba.afirmar(
  (select count(*) = 1 from public.expediente_documentos where estudio_id = :'estudio_a' and vence_en <= current_date + 60 and eliminado_en is null),
  'la gerencia ve los contratos por vencer');
select prueba.afirmar((select tipo = 'asesoria' from public.avance_expedientes where id = :'exp_ase'),
  'el panel de avances distingue la asesoría');

reset role;
set role anon;
select prueba.debe_fallar(format($$select public.revisar_documento(%L, 'aprobado')$$, :'doc'), 'anon no revisa documentos');
select prueba.debe_fallar('select * from public.portal_mis_casos()', 'anon no usa portal_mis_casos tras recrearla');
reset role;
drop schema prueba cascade;
