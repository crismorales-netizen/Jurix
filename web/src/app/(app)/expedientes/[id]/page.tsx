import Link from "next/link";
import { notFound } from "next/navigation";
import { Consultas, type Consulta } from "@/components/consultas";
import { DocumentosCaso, VisibilidadCliente } from "@/components/documentos-caso";
import { Notas, type Nota } from "@/components/notas";
import { Aviso, Boton, Campo, Dato, Insignia, Selector, Tarjeta, Titulo } from "@/components/ui";
import { ESTADOS_EXPEDIENTE, MATERIAS, ROLES_CLIENTE, ROLES_PARTE, TIPOS_ACTUACION, etiqueta, fecha } from "@/lib/catalogos";
import { documentosDeCaso } from "@/lib/documentos";
import { obtenerContexto } from "@/lib/sesion";
import {
  actualizarEstado,
  agregarActuacion,
  agregarAlEquipo,
  agregarNotaExpediente,
  agregarParte,
  cambiarResponsable,
  quitarDelEquipo,
  quitarParte,
} from "../actions";
import {
  cambiarVisibilidadActuacion,
  cambiarVisibilidadDocumento,
  cerrarConsulta,
  quitarDocumentoExpediente,
  responderConsulta,
  subirDocumentoExpediente,
  cambiarRevisionDocumento,
} from "../portal-actions";

type Parte = {
  id: string;
  rol: string;
  es_cliente: boolean;
  observaciones: string | null;
  personas: { id: string; nombre_mostrar: string; numero_documento: string | null; nit: string | null };
};

export default async function DetalleExpediente({ params, searchParams }: PageProps<"/expedientes/[id]">) {
  const { id } = await params;
  const { error } = (await searchParams) as Record<string, string | undefined>;
  const { supabase, estudio, puedeEditar } = await obtenerContexto();

  const { data: exp } = await supabase
    .from("expedientes")
    .select(
      "*, clientes!inner(id, personas!inner(nombre_mostrar)), juzgados(nombre), etapas_procesales(nombre), responsable:perfiles!expedientes_responsable_id_fkey(nombre_completo, email)",
    )
    .eq("id", id)
    .eq("estudio_id", estudio.id)
    .maybeSingle();
  if (!exp) notFound();

  const [{ data: partes }, { data: actuaciones }, { data: notas }, { data: etapas }, { data: personas }, { data: equipo }, { data: miembros }, { data: consultas }, documentos] =
    await Promise.all([
      supabase
        .from("expediente_partes")
        .select("id, rol, es_cliente, observaciones, personas!inner(id, nombre_mostrar, numero_documento, nit)")
        .eq("expediente_id", id)
        .is("eliminado_en", null)
        .order("creado_en"),
      supabase
        .from("actuaciones")
        .select("id, tipo, fecha, descripcion, fecha_notificacion, visible_cliente, creado_en, autor:perfiles!creado_por(nombre_completo, email)")
        .eq("expediente_id", id)
        .is("eliminado_en", null)
        .order("fecha", { ascending: false })
        .order("creado_en", { ascending: false }),
      supabase
        .from("notas")
        .select("id, contenido, privada, creado_en, perfiles(nombre_completo, email)")
        .eq("expediente_id", id)
        .is("eliminado_en", null)
        .order("creado_en", { ascending: false }),
      supabase.from("etapas_procesales").select("id, nombre").eq("materia", exp.materia).order("orden"),
      supabase.from("personas").select("id, nombre_mostrar").eq("estudio_id", estudio.id).is("eliminado_en", null).order("nombre_mostrar").limit(500),
      supabase.from("expediente_equipo").select("id, rol, perfiles!expediente_equipo_usuario_id_fkey(nombre_completo, email)").eq("expediente_id", id),
      supabase.from("membresias").select("usuario_id, perfiles!membresias_usuario_id_fkey!inner(nombre_completo, email)").eq("estudio_id", estudio.id).eq("activo", true),
      supabase.rpc("consultas_de_expediente", { p_expediente_id: id }),
      documentosDeCaso(supabase, id),
    ]);

  const cliente = exp.clientes as unknown as { id: string; personas: { nombre_mostrar: string } };
  const responsable = exp.responsable as unknown as { nombre_completo: string | null; email: string } | null;
  const listaPartes = (partes ?? []) as unknown as Parte[];
  const nombre = (p: { nombre_completo: string | null; email: string }) => p.nombre_completo ?? p.email;
  const asesoria = exp.tipo === "asesoria";

  return (
    <div className="max-w-6xl">
      <div className="mb-1 font-mono text-xs text-slate-500">
        {exp.codigo_interno} · <span className="font-sans">{asesoria ? "Asesoría" : "Juicio"}</span>
      </div>
      <Titulo>
        {exp.titulo}{" "}
        <Insignia tono={exp.estado === "abierto" ? "verde" : exp.estado === "suspendido" ? "ambar" : "gris"}>
          {etiqueta(ESTADOS_EXPEDIENTE, exp.estado)}
        </Insignia>{" "}
        {exp.reservado && <Insignia tono="ambar">Reservado</Insignia>}
      </Titulo>
      <Aviso error={error} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Tarjeta titulo={asesoria ? "Datos del asunto" : "Datos del caso"}>
            <dl className="grid grid-cols-3 gap-4">
              <Dato etiqueta="Cliente">
                <Link href={`/clientes/${cliente.id}`} className="underline">{cliente.personas.nombre_mostrar}</Link>
              </Dato>
              <Dato etiqueta="Materia">{etiqueta(MATERIAS, exp.materia)}</Dato>
              {asesoria ? (
                <Dato etiqueta="Tipo de servicio">{exp.tipo_proceso}</Dato>
              ) : (
                <>
                  <Dato etiqueta="Rol del cliente">{etiqueta(ROLES_CLIENTE, exp.rol_cliente)}</Dato>
                  <Dato etiqueta="NUREJ">{exp.nurej}</Dato>
                  <Dato etiqueta="Caso fiscal">{exp.numero_caso_fiscal}</Dato>
                  <Dato etiqueta="Tipo de proceso">{exp.tipo_proceso}</Dato>
                  <Dato etiqueta="Juzgado">{(exp.juzgados as { nombre: string } | null)?.nombre}</Dato>
                  <Dato etiqueta="Etapa">{(exp.etapas_procesales as { nombre: string } | null)?.nombre}</Dato>
                </>
              )}
              <Dato etiqueta="Responsable">{responsable && nombre(responsable)}</Dato>
              <Dato etiqueta="Inicio">{fecha(exp.fecha_inicio)}</Dato>
              <Dato etiqueta="Cierre">{exp.fecha_cierre ? fecha(exp.fecha_cierre) : null}</Dato>
              <Dato etiqueta="Cuantía">
                {exp.cuantia != null
                  ? `${exp.moneda === "USD" ? "USD" : "Bs"} ${Number(exp.cuantia).toLocaleString("es-BO", { minimumFractionDigits: 2 })}`
                  : null}
              </Dato>
            </dl>
            {exp.resumen && <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700">{exp.resumen}</p>}
            {puedeEditar && (
              <form action={actualizarEstado} className="mt-4 flex items-end gap-3 border-t border-slate-100 pt-4">
                <input type="hidden" name="expediente_id" value={id} />
                <div className="w-40"><Selector etiqueta="Estado" nombre="estado" opciones={ESTADOS_EXPEDIENTE} defaultValue={exp.estado} /></div>
                <div className={asesoria ? "hidden" : "w-60"}>
                  <Selector
                    etiqueta="Etapa procesal"
                    nombre="etapa_procesal_id"
                    vacio="—"
                    opciones={(etapas ?? []).map((e) => [String(e.id), e.nombre])}
                    defaultValue={exp.etapa_procesal_id ? String(exp.etapa_procesal_id) : ""}
                  />
                </div>
                <Boton type="submit" variante="secundario">Actualizar</Boton>
              </form>
            )}
          </Tarjeta>

          <Tarjeta titulo={asesoria ? "Bitácora del asunto" : "Línea de tiempo"}>
            {puedeEditar && (
              <form action={agregarActuacion} className="mb-5 grid grid-cols-4 items-end gap-3 rounded-md bg-slate-50 p-3">
                <input type="hidden" name="expediente_id" value={id} />
                <Selector etiqueta="Tipo" nombre="tipo" opciones={TIPOS_ACTUACION} />
                <Campo etiqueta="Fecha" nombre="fecha" type="date" />
                <Campo etiqueta="Notificado el" nombre="fecha_notificacion" type="date" />
                <label className="flex items-center gap-2 pb-2 text-xs text-slate-600">
                  <input type="checkbox" name="visible_cliente" defaultChecked /> Visible para el cliente
                </label>
                <div className="col-span-3"><Campo etiqueta="Descripción" nombre="descripcion" requerido placeholder="Decreto que admite la demanda…" /></div>
                <Boton type="submit">Registrar</Boton>
              </form>
            )}
            <ol className="relative ml-2 border-l border-slate-200">
              {(actuaciones ?? []).map((a) => {
                const autor = a.autor as unknown as { nombre_completo: string | null; email: string } | null;
                return (
                  <li key={a.id} className="mb-5 ml-4">
                    <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border border-white bg-slate-400" />
                    <div className="text-xs text-slate-500">
                      {fecha(a.fecha)} · <Insignia>{etiqueta(TIPOS_ACTUACION, a.tipo)}</Insignia>
                      {a.fecha_notificacion && <> · notificado {fecha(a.fecha_notificacion)}</>}
                    </div>
                    <p className="mt-1 text-sm text-slate-800">{a.descripcion}</p>
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      {autor && <span>{nombre(autor)}</span>}
                      <VisibilidadCliente
                        expedienteId={id}
                        campo="actuacion_id"
                        valor={a.id}
                        visible={a.visible_cliente}
                        accion={cambiarVisibilidadActuacion}
                        puedeEditar={puedeEditar}
                      />
                    </div>
                  </li>
                );
              })}
              {(actuaciones ?? []).length === 0 && <li className="ml-4 text-sm text-slate-500">Sin actuaciones registradas.</li>}
            </ol>
          </Tarjeta>

          <Tarjeta titulo="Consultas del cliente">
            <Consultas
              consultas={(consultas ?? []) as Consulta[]}
              lado="estudio"
              expedienteId={id}
              responder={puedeEditar ? responderConsulta : undefined}
              cerrar={puedeEditar ? cerrarConsulta : undefined}
            />
          </Tarjeta>

          <Tarjeta titulo={asesoria ? "Contratos y documentos" : "Documentos del caso"}>
            <DocumentosCaso
              revisar={puedeEditar ? cambiarRevisionDocumento : undefined}
              camposAsesoria={asesoria}
              documentos={documentos}
              lado="estudio"
              expedienteId={id}
              subir={puedeEditar ? subirDocumentoExpediente : undefined}
              quitar={puedeEditar ? quitarDocumentoExpediente : undefined}
              cambiarVisibilidad={cambiarVisibilidadDocumento}
            />
          </Tarjeta>
        </div>

        <div className="space-y-6">
          <Tarjeta titulo={asesoria ? "Personas relacionadas" : "Partes"}>
            <ul className="mb-4 space-y-2 text-sm">
              {listaPartes.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">
                      {p.personas.nombre_mostrar} {p.es_cliente && <Insignia tono="azul">Cliente</Insignia>}
                    </div>
                    <div className="text-xs text-slate-500">
                      {etiqueta(ROLES_PARTE, p.rol)}
                      {(p.personas.numero_documento || p.personas.nit) && ` · ${p.personas.numero_documento ?? p.personas.nit}`}
                    </div>
                  </div>
                  {puedeEditar && !p.es_cliente && (
                    <form action={quitarParte}>
                      <input type="hidden" name="expediente_id" value={id} />
                      <input type="hidden" name="parte_id" value={p.id} />
                      <button type="submit" className="text-xs text-slate-400 hover:text-red-600">Quitar</button>
                    </form>
                  )}
                </li>
              ))}
              {listaPartes.length === 0 && <li className="text-slate-500">Sin partes registradas.</li>}
            </ul>
            {puedeEditar && (
              <form action={agregarParte} className="space-y-2 border-t border-slate-100 pt-3">
                <input type="hidden" name="expediente_id" value={id} />
                <Selector etiqueta="Rol" nombre="rol" opciones={ROLES_PARTE} />
                <Selector
                  etiqueta="Persona registrada"
                  nombre="persona_id"
                  vacio="— o crea una nueva abajo —"
                  opciones={(personas ?? []).map((p) => [p.id, p.nombre_mostrar])}
                />
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2"><Campo etiqueta="Nombre nuevo" nombre="nombre" placeholder="Nombre y apellidos" /></div>
                  <Selector etiqueta="Tipo" nombre="tipo" opciones={{ natural: "Natural", juridica: "Jurídica" }} />
                </div>
                <Campo etiqueta="CI o NIT" nombre="documento" />
                <Boton type="submit" variante="secundario">Agregar parte</Boton>
              </form>
            )}
          </Tarjeta>

          <Tarjeta titulo="Abogados asignados">
            {(() => {
              const opcionesMiembros = (miembros ?? []).map((m) => {
                const p = m.perfiles as unknown as { nombre_completo: string | null; email: string };
                return [m.usuario_id, nombre(p)] as [string, string];
              });
              return (
                <>
                  {puedeEditar ? (
                    <form action={cambiarResponsable} className="mb-3 flex items-end gap-2">
                      <input type="hidden" name="expediente_id" value={id} />
                      <div className="flex-1">
                        <Selector etiqueta="Responsable" nombre="responsable_id" opciones={opcionesMiembros} vacio="Sin asignar" defaultValue={exp.responsable_id ?? ""} />
                      </div>
                      <Boton type="submit" variante="secundario">Cambiar</Boton>
                    </form>
                  ) : (
                    <div className="mb-3 text-sm">Responsable: {responsable ? nombre(responsable) : "sin asignar"}</div>
                  )}
                  <ul className="mb-3 space-y-1 text-sm">
                    {(equipo ?? []).map((q) => {
                      const p = q.perfiles as unknown as { nombre_completo: string | null; email: string };
                      return (
                        <li key={q.id} className="flex items-center justify-between">
                          <span>{nombre(p)} <span className="text-xs text-slate-500">· {q.rol}</span></span>
                          {puedeEditar && (
                            <form action={quitarDelEquipo}>
                              <input type="hidden" name="expediente_id" value={id} />
                              <input type="hidden" name="equipo_id" value={q.id} />
                              <button type="submit" className="text-xs text-slate-400 hover:text-red-600">Quitar</button>
                            </form>
                          )}
                        </li>
                      );
                    })}
                    {(equipo ?? []).length === 0 && <li className="text-slate-500">Sin otros abogados asignados.</li>}
                  </ul>
                  {puedeEditar && (
                    <form action={agregarAlEquipo} className="grid grid-cols-3 items-end gap-2">
                      <input type="hidden" name="expediente_id" value={id} />
                      <div className="col-span-2"><Selector etiqueta="Asignar a" nombre="usuario_id" opciones={opcionesMiembros} /></div>
                      <Selector etiqueta="Como" nombre="rol" opciones={{ colaborador: "Colaborador", responsable: "Co-responsable", pasante: "Pasante" }} />
                      <div className="col-span-3"><Boton type="submit" variante="secundario">Asignar</Boton></div>
                    </form>
                  )}
                </>
              );
            })()}
          </Tarjeta>

          <Notas
            notas={(notas ?? []) as unknown as Nota[]}
            accion={agregarNotaExpediente}
            campoOculto={{ nombre: "expediente_id", valor: id }}
            puedeEditar={puedeEditar}
          />
        </div>
      </div>
    </div>
  );
}
