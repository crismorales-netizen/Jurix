import { Aviso, Boton, Campo, Insignia, Selector, Tarjeta, Titulo } from "@/components/ui";
import { ROLES_MIEMBRO, etiqueta } from "@/lib/catalogos";
import { obtenerContexto } from "@/lib/sesion";
import { agregarMiembro, cambiarMiembro } from "./actions";

export default async function PaginaEquipo({ searchParams }: PageProps<"/equipo">) {
  const { error } = (await searchParams) as Record<string, string | undefined>;
  const { supabase, estudio, esAdmin, usuarioId } = await obtenerContexto();
  const { data: miembros } = await supabase
    .from("membresias")
    .select("id, rol, activo, matricula_rpa, usuario_id, perfiles!membresias_usuario_id_fkey!inner(nombre_completo, email)")
    .eq("estudio_id", estudio.id)
    .order("creado_en");

  return (
    <div className="max-w-4xl space-y-6">
      <Titulo>Equipo de {estudio.razon_social}</Titulo>
      <Aviso error={error} />
      <Tarjeta>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-500">
            <tr><th className="py-2">Nombre</th><th>Email</th><th>Rol</th><th>Estado</th>{esAdmin && <th />}</tr>
          </thead>
          <tbody>
            {(miembros ?? []).map((m) => {
              const p = m.perfiles as unknown as { nombre_completo: string | null; email: string };
              const propio = m.usuario_id === usuarioId;
              return (
                <tr key={m.id} className="border-t border-slate-100">
                  <td className="py-2">{p.nombre_completo ?? "—"}</td>
                  <td>{p.email}</td>
                  {esAdmin && !propio ? (
                    <td colSpan={3}>
                      <form action={cambiarMiembro} className="flex items-center gap-3">
                        <input type="hidden" name="membresia_id" value={m.id} />
                        <select name="rol" defaultValue={m.rol} className="rounded border border-slate-300 px-2 py-1 text-sm">
                          {Object.entries(ROLES_MIEMBRO).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                        </select>
                        <label className="flex items-center gap-1 text-xs">
                          <input type="checkbox" name="activo" defaultChecked={m.activo} /> Activo
                        </label>
                        <button type="submit" className="text-xs underline">Guardar</button>
                      </form>
                    </td>
                  ) : (
                    <>
                      <td>{etiqueta(ROLES_MIEMBRO, m.rol)}</td>
                      <td><Insignia tono={m.activo ? "verde" : "gris"}>{m.activo ? "Activo" : "Inactivo"}</Insignia></td>
                      {esAdmin && <td />}
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Tarjeta>
      {esAdmin && (
        <Tarjeta titulo="Agregar miembro">
          <form action={agregarMiembro} className="flex items-end gap-3">
            <div className="flex-1"><Campo etiqueta="Email de su cuenta en Jurix" nombre="email" type="email" requerido /></div>
            <div className="w-44"><Selector etiqueta="Rol" nombre="rol" opciones={ROLES_MIEMBRO} defaultValue="abogado" /></div>
            <Boton type="submit">Agregar</Boton>
          </form>
          <p className="mt-2 text-xs text-slate-500">La persona debe haberse registrado antes. Las invitaciones por email llegan en una siguiente iteración.</p>
        </Tarjeta>
      )}
    </div>
  );
}
