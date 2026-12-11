import Link from "next/link";
import { EnlaceBoton, Insignia, Titulo } from "@/components/ui";
import { ESTADOS_CLIENTE, etiqueta } from "@/lib/catalogos";
import { obtenerContexto } from "@/lib/sesion";

type Fila = {
  id: string;
  estado: string;
  fecha_alta: string;
  personas: { tipo: string; nombre_mostrar: string; numero_documento: string | null; nit: string | null; email: string | null };
};

export default async function PaginaClientes({ searchParams }: PageProps<"/clientes">) {
  const { q } = (await searchParams) as Record<string, string | undefined>;
  const { supabase, estudio, puedeEditar } = await obtenerContexto();

  let consulta = supabase
    .from("clientes")
    .select("id, estado, fecha_alta, personas!inner(tipo, nombre_mostrar, numero_documento, nit, email)")
    .eq("estudio_id", estudio.id)
    .is("eliminado_en", null)
    .order("creado_en", { ascending: false })
    .limit(200);
  if (q) {
    const t = q.replace(/[%,()]/g, " ").trim();
    consulta = consulta.or(`nombre_mostrar.ilike.%${t}%,numero_documento.ilike.%${t}%,nit.ilike.%${t}%`, { referencedTable: "personas" });
  }
  const { data, error } = await consulta;
  if (error) throw new Error(error.message);
  const filas = (data ?? []) as unknown as Fila[];

  return (
    <div>
      <Titulo accion={puedeEditar && <EnlaceBoton href="/clientes/nuevo">Nuevo cliente</EnlaceBoton>}>Clientes</Titulo>
      <form className="mb-4">
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre, CI o NIT"
          className="w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm"
        />
      </form>
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-2">Nombre</th>
              <th className="px-4 py-2">Tipo</th>
              <th className="px-4 py-2">CI / NIT</th>
              <th className="px-4 py-2">Email</th>
              <th className="px-4 py-2">Estado</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((c) => (
              <tr key={c.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-4 py-2">
                  <Link href={`/clientes/${c.id}`} className="font-medium text-slate-900 hover:underline">
                    {c.personas.nombre_mostrar}
                  </Link>
                </td>
                <td className="px-4 py-2">{c.personas.tipo === "juridica" ? "Jurídica" : "Natural"}</td>
                <td className="px-4 py-2">{c.personas.numero_documento ?? c.personas.nit ?? "—"}</td>
                <td className="px-4 py-2">{c.personas.email ?? "—"}</td>
                <td className="px-4 py-2">
                  <Insignia tono={c.estado === "activo" ? "verde" : c.estado === "prospecto" ? "azul" : "gris"}>
                    {etiqueta(ESTADOS_CLIENTE, c.estado)}
                  </Insignia>
                </td>
              </tr>
            ))}
            {filas.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  {q ? "Sin resultados." : "Aún no hay clientes."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
