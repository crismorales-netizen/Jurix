import Link from "next/link";
import { EnlaceBoton, Insignia, Selector, Titulo } from "@/components/ui";
import { ESTADOS_EXPEDIENTE, MATERIAS, MATERIAS_ASESORIA, MATERIAS_JUDICIALES, etiqueta, fecha } from "@/lib/catalogos";
import { obtenerContexto } from "@/lib/sesion";

export default async function PaginaExpedientes({ searchParams }: PageProps<"/expedientes">) {
  const { q, estado, materia, tipo: tipoParam } = (await searchParams) as Record<string, string | undefined>;
  const tipo = tipoParam === "asesoria" ? "asesoria" : "judicial";
  const asesoria = tipo === "asesoria";
  const { supabase, estudio, puedeEditar } = await obtenerContexto();

  let consulta = supabase
    .from("expedientes_listado")
    .select("*")
    .eq("estudio_id", estudio.id)
    .eq("tipo", tipo)
    .order("actualizado_en", { ascending: false })
    .limit(200);
  if (estado) consulta = consulta.eq("estado", estado);
  if (materia) consulta = consulta.eq("materia", materia);
  if (q) {
    const t = q.replace(/[%,()]/g, " ").trim();
    consulta = consulta.or(
      `titulo.ilike.%${t}%,nurej.ilike.%${t}%,codigo_interno.ilike.%${t}%,numero_caso_fiscal.ilike.%${t}%,cliente_nombre.ilike.%${t}%`,
    );
  }
  const { data: filas, error } = await consulta;
  if (error) throw new Error(error.message);

  const pestana = (activa: boolean) =>
    `rounded-md px-3 py-1.5 ${activa ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-700"}`;

  return (
    <div>
      <Titulo
        accion={
          puedeEditar && (
            <EnlaceBoton href={`/expedientes/nuevo?tipo=${tipo}`}>{asesoria ? "Nuevo asunto" : "Nuevo juicio"}</EnlaceBoton>
          )
        }
      >
        {asesoria ? "Asesoría y contratos" : "Juicios"}
      </Titulo>
      <div className="mb-4 flex gap-2 text-sm">
        <Link href="/expedientes?tipo=judicial" className={pestana(!asesoria)}>Juicios</Link>
        <Link href="/expedientes?tipo=asesoria" className={pestana(asesoria)}>Asesoría y contratos</Link>
      </div>
      <form className="mb-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="tipo" value={tipo} />
        <input
          name="q"
          defaultValue={q}
          placeholder={asesoria ? "Buscar por título, código o cliente" : "Buscar por título, NUREJ, código, caso fiscal o cliente"}
          className="w-96 rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
        <div className="w-40"><Selector etiqueta="Estado" nombre="estado" opciones={ESTADOS_EXPEDIENTE} vacio="Todos" defaultValue={estado ?? ""} /></div>
        <div className="w-44"><Selector etiqueta="Materia" nombre="materia" opciones={asesoria ? MATERIAS_ASESORIA : MATERIAS_JUDICIALES} vacio="Todas" defaultValue={materia ?? ""} /></div>
        <button type="submit" className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">Filtrar</button>
      </form>
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2">Código</th>
              <th className="px-4 py-2">Expediente</th>
              <th className="px-4 py-2">Cliente</th>
              {asesoria ? (
                <th className="px-4 py-2">Responsable</th>
              ) : (
                <>
                  <th className="px-4 py-2">NUREJ / Caso</th>
                  <th className="px-4 py-2">Juzgado</th>
                  <th className="px-4 py-2">Etapa</th>
                </>
              )}
              <th className="px-4 py-2">Estado</th>
            </tr>
          </thead>
          <tbody>
            {(filas ?? []).map((e) => (
              <tr key={e.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-4 py-2 font-mono text-xs">{e.codigo_interno}</td>
                <td className="px-4 py-2">
                  <Link href={`/expedientes/${e.id}`} className="font-medium hover:underline">{e.titulo}</Link>
                  <div className="text-xs text-slate-500">
                    {etiqueta(MATERIAS, e.materia)} · desde {fecha(e.fecha_inicio)}
                    {e.reservado && <> · <Insignia tono="ambar">Reservado</Insignia></>}
                  </div>
                </td>
                <td className="px-4 py-2">{e.cliente_nombre}</td>
                {asesoria ? (
                  <td className="px-4 py-2">{e.responsable_nombre ?? "—"}</td>
                ) : (
                  <>
                    <td className="px-4 py-2">{e.nurej ?? e.numero_caso_fiscal ?? "—"}</td>
                    <td className="px-4 py-2">{e.juzgado_nombre ?? "—"}</td>
                    <td className="px-4 py-2">{e.etapa_nombre ?? "—"}</td>
                  </>
                )}
                <td className="px-4 py-2">
                  <Insignia tono={e.estado === "abierto" ? "verde" : e.estado === "suspendido" ? "ambar" : "gris"}>
                    {etiqueta(ESTADOS_EXPEDIENTE, e.estado)}
                  </Insignia>
                </td>
              </tr>
            ))}
            {(filas ?? []).length === 0 && (
              <tr>
                <td colSpan={asesoria ? 5 : 7} className="px-4 py-8 text-center text-slate-500">
                  {q || estado || materia ? "Sin resultados." : asesoria ? "Aún no hay asuntos de asesoría." : "Aún no hay juicios."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
