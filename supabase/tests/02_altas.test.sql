-- Altas compuestas: crear_cliente() y el cliente como parte del expediente.
-- Usa los usuarios y utilidades creados en 01_rls.test.sql.

select id as estudio_a from public.estudios where razon_social = 'Quispe & Asociados' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

select public.crear_cliente(
  :'estudio_a',
  '{"tipo":"juridica","razon_social":"Constructora Illimani SRL","nit":"300400500","tipo_societario":"SRL","telefonos":[{"tipo":"oficina","numero":"2-2441122"}]}',
  '{"estado":"prospecto","origen":"referido"}'
) as cliente_j \gset

select prueba.afirmar(
  (select c.estado = 'prospecto' and p.nombre_mostrar = 'Constructora Illimani SRL'
     and p.telefonos -> 0 ->> 'numero' = '2-2441122'
   from public.clientes c join public.personas p on p.id = c.persona_id where c.id = :'cliente_j'),
  'crear_cliente da de alta persona jurídica y cliente');

select public.crear_cliente(:'estudio_a', '{"tipo":"natural","nombres":"María  Elena","apellido_materno":"Gutiérrez"}') as cliente_n \gset
select prueba.afirmar(
  (select p.nombre_mostrar = 'María Elena Gutiérrez' from public.clientes c join public.personas p on p.id = c.persona_id where c.id = :'cliente_n'),
  'el nombre para mostrar tolera apellidos faltantes');

select prueba.debe_fallar(
  format($$select public.crear_cliente(%L, '{"tipo":"juridica","razon_social":"Duplicada SA","nit":"300400500"}')$$, :'estudio_a'),
  'crear_cliente respeta el NIT único');
select prueba.afirmar((select count(*) = 0 from public.personas where razon_social = 'Duplicada SA'),
  'un alta fallida no deja personas huérfanas');

insert into public.expedientes (estudio_id, cliente_id, titulo, materia, rol_cliente)
values (:'estudio_a', :'cliente_j', 'Constructora Illimani – cobro de pesos', 'civil', 'demandante')
returning id as exp_j \gset

select prueba.afirmar(
  (select count(*) = 1 from public.expediente_partes where expediente_id = :'exp_j' and es_cliente and rol = 'demandante'),
  'el cliente queda como parte con su rol procesal');

-- Contadora: no puede usar crear_cliente
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000e', false);
select prueba.debe_fallar(
  format($$select public.crear_cliente(%L, '{"tipo":"juridica","razon_social":"Por contadora SRL"}')$$, :'estudio_a'),
  'crear_cliente aplica los permisos del rol');

reset role;
drop schema prueba cascade;
