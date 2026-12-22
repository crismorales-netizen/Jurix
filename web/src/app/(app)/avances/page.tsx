import Link from "next/link";
import { Insignia, Selector, Tarjeta, Titulo } from "@/components/ui";
import { CATEGORIAS_DOCUMENTO, ESTADOS_EXPEDIENTE, ESTADOS_REVISION, MATERIAS, TIPOS_ACTUACION, TIPOS_EXPEDIENTE, etiqueta, fecha, fechaEnDias } from "@/lib/catalogos";
import { obtenerContexto } from "@/lib/sesion";

const DIAS_ALERTA = 30;

type Avance = {
  id: string;
  codigo_interno: string;
  titulo: string;
  materia: string;
  estado: string;
  reservado: boolean;
  cliente_id: string;
  cliente_nombre: string;
  etapa_nombre: string | null;
  responsable_id: string | null;
  responsable_nombre: string | null;
  responsable_email: string | null;
  miembros_equipo: number;
  ultima_actuacion_fecha: string | null;
  ultima_actuacion_tipo: string | null;
  ultima_actuacion_descripcion: string | null;
  total_actuaciones: number;
  dias_sin_movimiento: number;
  tipo: string;
};

export default async function PaginaAvances({ searchParams }: PageProps<"/avances">) {
  const { abogado, estado = "abierto", tipo } = (await searchParams) as Record<string, string | undefined>;
  const { supabase, estudio, esAdmin } = await obtenerContexto();

  let consulta = supabase
    .from("avance_expedientes")
    .select("*")
    .eq("estudio_id", estudio.id)
    .order("dias_sin_movimiento", { ascending: false })
    .limit(500);
  if (estado) consulta = consulta.eq("estado", estado);
  if (tipo === "judicial" || tipo === "asesoria") consulta = consulta.eq("tipo", tipo);
  if (abogado === "sin") consulta = consulta.is("responsable_id", null);
  else if (abogado) consulta = consulta.eq("responsable_id", abogado);
  const { data, error } = await consulta;
  if (error) throw new Error(error.message);
  const filas = (data ?? []) as Avance[];

  // Contratos y documentos que vencen en los próximos 60 días (o ya vencidos)
  const limite = fechaEnDias(60);
  const { data: porVencer } = await supabase
    .from("expediente_documentos")
    .select("id, titulo, categoria, contraparte, vence_en, estado_revision, expediente_id, expedientes!inner(titulo, estado)")
    .eq("estudio_id", estudio.id)
    .is("eliminado_en", null)
    .not("vence_en", "is", null)
    .lte("vence_en", limite)
    .neq("expedientes.estado", "concluido")
    .order("vence_en")
    .limit(50);
  const hoy = fechaEnDias(0);

  // Resumen por abogado responsable
  const porAbogado = new Map<string, { id: string; nombre: string; casos: number; quietos: number; actuaciones: number }>();
  for (const f of filas) {
    const clave = f.responsable_id ?? "sin";
    const r = porAbogado.get(clave) ?? {
      id: clave,
      nombre: f.responsable_nombre ?? f.responsable_email ?? "Sin responsable",
      casos: 0,
      quietos: 0,
      actuaciones: 0,
    };
    r.casos += 1;
    r.actuaciones += Number(f.total_actuaciones);
    if (f.dias_sin_movimiento > DIAS_ALERTA) r.quietos += 1;
    porAbogado.set(clave, r);
  }
  const resumen = [...porAbogado.values()].sort((a, b) => b.casos - a.casos);
  const quietos = filas.filter((f) => f.dias_sin_movimiento > DIAS_ALERTA).length;

  return (
    <div className="max-w-6xl space-y-6">
      <Titulo>{esAdmin ? "Avance de la firma" : "Avance de mis casos"}</Titulo>

      <div className="grid grid-cols-3 gap-4">
        <Tarjeta><div className="text-3xl font-semibold">{filas.length}</div><div className="text-sm text-slate-500">expedientes {estado ? etiqueta(ESTADOS_EXPEDIENTE, estado).toLowerCase() + "s" : ""}</div></Tarjeta>
        <Tarjeta><div className="text-3xl font-semibold text-amber-700">{quietos}</div><div className="text-sm text-slate-500">sin movimiento hace más de {DIAS_ALERTA} días</div></Tarjeta>
        <Tarjeta><div className="text-3xl font-semibold">{resumen.length}</div><div className="text-sm text-slate-500">abogados responsables</div></Tarjeta>
      </div>

      {(porVencer ?? []).length > 0 && (
        <Tarjeta titulo="Contratos y documentos por vencer (60 días)">
          <ul className="divide-y divide-slate-100 text-sm">
            {(porVencer ?? []).map((d) => {
              const exp = d.expedientes as unknown as { titulo: string };
              return (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <Link href={`/expedientes/${d.expediente_id}`} className="font-medium hover:underline">{d.titulo}</Link>
                    <div className="text-xs text-slate-500">
                      {etiqueta(CATEGORIAS_DOCUMENTO, d.categoria)}
                      {d.contraparte && ` · con ${d.contraparte}`} · {exp.titulo} · {etiqueta(ESTADOS_REVISION, d.estado_revision)}
                    </div>
                  </div>
                  <Insignia tono={d.vence_en! < hoy ? "rojo" : "ambar"}>
                    {d.vence_en! < hoy ? `Venció ${fecha(d.vence_en)}` : `Vence ${fecha(d.vence_en)}`}
                  </Insignia>
                </li>
              );
            })}
          </ul>
        </Tarjeta>
      )}

      {esAdmin && (
        <Tarjeta titulo="Por abogado">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="py-2">Abogado</th><th>Casos</th><th>Actuaciones registradas</th><th>Sin movimiento &gt; {DIAS_ALERTA} días</th></tr>
            </thead>
            <tbody>
              {resumen.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="py-2">
                    <Link href={`/avances?abogado=${r.id}&estado=${estado}`} className="hover:underline">{r.nombre}</Link>
                  </td>
                  <td>{r.casos}</td>
                  <td>{r.actuaciones}</td>
                  <td>{r.quietos > 0 ? <Insignia tono="ambar">{r.quietos}</Insignia> : 0}</td>
                </tr>
              ))}
              {resumen.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-slate-500">Sin expedientes.</td></tr>}
            </tbody>
          </table>
        </Tarjeta>
      )}

      <Tarjeta titulo="Expedientes">
        <form className="mb-4 flex items-end gap-3">
          {esAdmin && (
            <div className="w-64">
              <Selector
                etiqueta="Abogado"
                nombre="abogado"
                vacio="Todos"
                defaultValue={abogado ?? ""}
                opciones={[...resumen.map((r) => [r.id, r.nombre] as [string, string])]}
              />
            </div>
          )}
          <div className="w-44"><Selector etiqueta="Estado" nombre="estado" opciones={ESTADOS_EXPEDIENTE} vacio="Todos" defaultValue={estado} /></div>
          <div className="w-40"><Selector etiqueta="Tipo" nombre="tipo" opciones={TIPOS_EXPEDIENTE} vacio="Todos" defaultValue={tipo ?? ""} /></div>
          <button type="submit" className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">Filtrar</button>
        </form>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-500">
            <tr><th className="py-2">Expediente</th><th>Cliente</th><th>Responsable</th><th>Etapa</th><th>Última actuación</th><th>Sin movimiento</th></tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.id} className="border-t border-slate-100 align-top">
                <td className="py-2">
                  <Link href={`/expedientes/${f.id}`} className="font-medium hover:underline">{f.titulo}</Link>
                  <div className="text-xs text-slate-500">
                    {f.codigo_interno} · {etiqueta(TIPOS_EXPEDIENTE, f.tipo)} · {etiqueta(MATERIAS, f.materia)}
                    {f.miembros_equipo > 0 && ` · +${f.miembros_equipo} asignados`}
                    {f.reservado && <> · <Insignia tono="ambar">Reservado</Insignia></>}
                  </div>
                </td>
                <td><Link href={`/clientes/${f.cliente_id}`} className="hover:underline">{f.cliente_nombre}</Link></td>
                <td>{f.responsable_nombre ?? f.responsable_email ?? "—"}</td>
                <td>{f.etapa_nombre ?? "—"}</td>
                <td className="max-w-xs">
                  {f.ultima_actuacion_fecha ? (
                    <>
                      <div className="text-xs text-slate-500">{fecha(f.ultima_actuacion_fecha)} · {etiqueta(TIPOS_ACTUACION, f.ultima_actuacion_tipo)}</div>
                      <div className="truncate">{f.ultima_actuacion_descripcion}</div>
                    </>
                  ) : (
                    <span className="text-slate-400">Sin actuaciones</span>
                  )}
                </td>
                <td>
                  <Insignia tono={f.dias_sin_movimiento > DIAS_ALERTA ? "ambar" : "gris"}>{f.dias_sin_movimiento} días</Insignia>
                </td>
              </tr>
            ))}
            {filas.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-500">Sin expedientes con estos filtros.</td></tr>}
          </tbody>
        </table>
      </Tarjeta>
    </div>
  );
}
