-- Kárdex: documentos del cliente y políticas de Storage por estudio.
-- Usa los datos de 01 y 02 (las utilidades de prueba se recrean aquí).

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
select id as estudio_b from public.estudios where razon_social = 'Mamani Abogados' \gset
select c.id as cliente_a from public.clientes c join public.personas p on p.id = c.persona_id
  where p.numero_documento = '1234567' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

insert into storage.objects (bucket_id, name)
values ('kardex', :'estudio_a' || '/' || :'cliente_a' || '/ci.jpg');
insert into public.cliente_documentos (estudio_id, cliente_id, tipo, storage_path, mime, tamano_bytes)
values (:'estudio_a', :'cliente_a', 'ci_anverso', :'estudio_a' || '/' || :'cliente_a' || '/ci.jpg', 'image/jpeg', 120000);
select prueba.afirmar((select count(*) = 1 from public.cliente_documentos), 'el estudio registra la copia del CI');

select prueba.debe_fallar(
  format($$insert into public.cliente_documentos (estudio_id, cliente_id, tipo, storage_path, mime, tamano_bytes)
           values (%L, %L, 'otro', %L, 'application/pdf', 10)$$, :'estudio_a', :'cliente_a', :'estudio_b' || '/x/y.pdf'),
  'la ruta del archivo debe ser del mismo estudio y cliente');

select public.crear_cliente(:'estudio_a', '{"tipo":"natural","nombres":"Rosa","apellido_paterno":"Condori","tipo_documento":"CI","numero_documento":"7654321","documento_vence_en":"2030-05-01"}') as cliente_r \gset
select prueba.afirmar(
  (select p.documento_vence_en = '2030-05-01' from public.clientes c join public.personas p on p.id = c.persona_id where c.id = :'cliente_r'),
  'crear_cliente guarda el vencimiento del CI');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select prueba.afirmar((select count(*) = 0 from storage.objects), 'otro estudio no ve los archivos del kárdex');
select prueba.afirmar((select count(*) = 0 from public.cliente_documentos), 'otro estudio no ve los documentos del cliente');
select prueba.debe_fallar(
  format($$insert into storage.objects (bucket_id, name) values ('kardex', %L)$$, :'estudio_a' || '/' || :'cliente_a' || '/intruso.pdf'),
  'otro estudio no puede subir archivos a la carpeta ajena');
select prueba.debe_fallar(
  $$insert into storage.objects (bucket_id, name) values ('kardex', 'sin-estudio/archivo.pdf')$$,
  'una ruta sin estudio válido se rechaza');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
select prueba.afirmar((select count(*) = 1 from storage.objects), 'la contadora ve los archivos');
select prueba.debe_fallar(
  format($$insert into storage.objects (bucket_id, name) values ('kardex', %L)$$, :'estudio_a' || '/' || :'cliente_a' || '/x.pdf'),
  'la contadora no sube archivos');

reset role;
drop schema prueba cascade;
