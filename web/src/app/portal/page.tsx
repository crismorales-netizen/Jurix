import Link from "next/link";
import { Insignia, Titulo } from "@/components/ui";
import { ESTADOS_EXPEDIENTE, MATERIAS, etiqueta, fecha } from "@/lib/catalogos";
import { misCasos } from "@/lib/portal";
import { requerirUsuario } from "@/lib/sesion";

export default async function MisCasos() {
  const { supabase } = await requerirUsuario();
  const casos = await misCasos(supabase);
  // Una misma cuenta puede entrar por más de una persona (p. ej. la propia y su empresa).
  const variosTitulares = new Set(casos.map((c) => c.cliente_nombre)).size > 1;

  return (
    <>
      <Titulo>Mis casos y asesoría</Titulo>
      {casos.length === 0 && (
        <p className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-600">
          Todavía no tienes casos para ver. Si esperabas encontrar uno, pide a tu abogado que revise tu acceso.
        </p>
      )}
      {(["judicial", "asesoria"] as const).map((tipo) => {
        const grupo = casos.filter((c) => c.tipo === tipo);
        if (grupo.length === 0) return null;
        return (
          <section key={tipo} className="mb-8">
            <h2 className="mb-3 text-lg font-semibold">{tipo === "judicial" ? "Juicios" : "Asesoría, contratos y documentos"}</h2>
            <ul className="space-y-3">
              {grupo.map((c) => (
                <li key={c.id}>
                  <Link href={`/portal/casos/${c.id}`} className="block rounded-lg border border-slate-200 bg-white p-5 shadow-sm hover:border-slate-400">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="min-w-0 break-words font-semibold text-slate-900">{c.titulo}</h2>
                      <Insignia tono={c.estado === "abierto" ? "verde" : c.estado === "suspendido" ? "ambar" : "gris"}>
                        {etiqueta(ESTADOS_EXPEDIENTE, c.estado)}
                      </Insignia>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">
                      {etiqueta(MATERIAS, c.materia)}
                      {c.etapa_nombre && ` · ${c.etapa_nombre}`}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {c.estudio_nombre}
                      {c.abogados.length > 0 && ` · ${c.abogados.join(", ")}`}
                    </p>
                    {variosTitulares && <p className="mt-1 text-sm text-slate-600">Titular: {c.cliente_nombre}</p>}
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{c.ultima_novedad ? `Última novedad: ${fecha(c.ultima_novedad)}` : `Desde ${fecha(c.fecha_inicio)}`}</span>
                      {c.documentos_por_revisar > 0 && (
                        <Insignia tono="ambar">
                          {c.documentos_por_revisar === 1 ? "1 documento espera tu revisión" : `${c.documentos_por_revisar} documentos esperan tu revisión`}
                        </Insignia>
                      )}
                      {c.consultas_respondidas > 0 && (
                        <Insignia tono="azul">
                          {c.consultas_respondidas === 1 ? "1 consulta respondida" : `${c.consultas_respondidas} consultas respondidas`}
                        </Insignia>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
