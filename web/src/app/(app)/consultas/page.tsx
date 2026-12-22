import Link from "next/link";
import { Insignia, Tarjeta, Titulo } from "@/components/ui";
import { ESTADOS_CONSULTA, MATERIAS, etiqueta, fechaHora } from "@/lib/catalogos";
import { obtenerContexto } from "@/lib/sesion";

type Fila = {
  id: string;
  asunto: string;
  estado: string;
  actualizado_en: string;
  expedientes: { id: string; titulo: string; materia: string; clientes: { personas: { nombre_mostrar: string } } };
};

/** Consultas de clientes en los casos que el usuario puede ver; las pendientes primero. */
export default async function PaginaConsultas() {
  const { supabase, estudio } = await obtenerContexto();
  const consulta = () =>
    supabase
      .from("consultas")
      .select("id, asunto, estado, actualizado_en, expedientes!inner(id, titulo, materia, clientes!inner(personas!inner(nombre_mostrar)))")
      .eq("estudio_id", estudio.id);
  const [{ data: pendientes }, { data: resto }] = await Promise.all([
    consulta().eq("estado", "pendiente").order("actualizado_en"),
    consulta().neq("estado", "pendiente").order("actualizado_en", { ascending: false }).limit(50),
  ]);

  return (
    <div className="max-w-4xl space-y-6">
      <Titulo>Consultas de clientes</Titulo>
      <Lista titulo="Esperan respuesta" filas={(pendientes ?? []) as unknown as Fila[]} vacio="No hay consultas pendientes." />
      <Lista titulo="Respondidas y cerradas" filas={(resto ?? []) as unknown as Fila[]} vacio="Todavía no hay." />
    </div>
  );
}

function Lista({ titulo, filas, vacio }: { titulo: string; filas: Fila[]; vacio: string }) {
  return (
    <Tarjeta titulo={titulo}>
      <ul className="divide-y divide-slate-100 text-sm">
        {filas.map((f) => (
          <li key={f.id} className="flex items-center justify-between gap-4 py-3">
            <div>
              <Link href={`/expedientes/${f.expedientes.id}`} className="font-medium hover:underline">{f.asunto}</Link>
              <div className="text-xs text-slate-500">
                {f.expedientes.clientes.personas.nombre_mostrar} · {f.expedientes.titulo} · {etiqueta(MATERIAS, f.expedientes.materia)}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <Insignia tono={f.estado === "pendiente" ? "ambar" : f.estado === "respondida" ? "verde" : "gris"}>
                {etiqueta(ESTADOS_CONSULTA, f.estado)}
              </Insignia>
              <div className="mt-1 text-xs text-slate-500">{fechaHora(f.actualizado_en)}</div>
            </div>
          </li>
        ))}
        {filas.length === 0 && <li className="py-2 text-slate-500">{vacio}</li>}
      </ul>
    </Tarjeta>
  );
}
