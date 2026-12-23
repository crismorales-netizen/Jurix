import { Aviso, Boton, Campo, Insignia, Selector, Tarjeta, Titulo } from "@/components/ui";
import { ROLES_MIEMBRO, etiqueta, fecha } from "@/lib/catalogos";
import { obtenerContexto } from "@/lib/sesion";
import { cambiarMiembro, cancelarInvitacion, invitarMiembro } from "./actions";

export default async function PaginaEquipo({ searchParams }: PageProps<"/equipo">) {
  const { error, resultado, email } = (await searchParams) as Record<string, string | undefined>;
  const { supabase, estudio, esAdmin, usuarioId } = await obtenerContexto();
  const [{ data: miembros }, { data: invitaciones }] = await Promise.all([
    supabase
      .from("membresias")
      .select("id, rol, activo, matricula_rpa, usuario_id, perfiles!membresias_usuario_id_fkey!inner(nombre_completo, email)")
      .eq("estudio_id", estudio.id)
      .order("creado_en"),
    esAdmin
      ? supabase
          .from("invitaciones")
          .select("id, email, rol, creado_en")
          .eq("estudio_id", estudio.id)
          .is("aceptada_en", null)
          .is("cancelada_en", null)
          .order("creado_en", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; email: string; rol: string; creado_en: string }[] }),
  ]);

  return (
    <div className="max-w-5xl space-y-6">
      <Titulo>Abogados y equipo de {estudio.razon_social}</Titulo>
      <Aviso error={error} />
      {resultado === "agregado" && (
        <p className="rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{email} ya tenía cuenta y quedó agregado al estudio.</p>
      )}
      {resultado === "invitado" && (
        <p className="rounded-md bg-sky-50 px-4 py-3 text-sm text-sky-800">
          Invitación registrada para {email}. Pídele que cree su cuenta en Jurix con ese mismo email: al confirmar su email entrará al estudio con el rol asignado.
        </p>
      )}

      <Tarjeta>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-500">
            <tr><th className="py-2">Nombre</th><th>Email</th><th>Rol, matrícula y estado</th></tr>
          </thead>
          <tbody>
            {(miembros ?? []).map((m) => {
              const p = m.perfiles as unknown as { nombre_completo: string | null; email: string };
              const propio = m.usuario_id === usuarioId;
              return (
                <tr key={m.id} className="border-t border-slate-100">
                  <td className="py-2">{p.nombre_completo ?? "—"}</td>
                  <td>{p.email}</td>
                  <td>
                    {esAdmin && !propio ? (
                      <form action={cambiarMiembro} className="flex items-center gap-2">
                        <input type="hidden" name="membresia_id" value={m.id} />
                        <select name="rol" defaultValue={m.rol} className="rounded border border-slate-300 px-2 py-1 text-sm">
                          {Object.entries(ROLES_MIEMBRO).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                        </select>
                        <input name="matricula_rpa" defaultValue={m.matricula_rpa ?? ""} placeholder="Matrícula RPA" className="w-32 rounded border border-slate-300 px-2 py-1 text-sm" />
                        <label className="flex items-center gap-1 text-xs">
                          <input type="checkbox" name="activo" defaultChecked={m.activo} /> Activo
                        </label>
                        <button type="submit" className="text-xs underline">Guardar</button>
                      </form>
                    ) : (
                      <span className="flex items-center gap-2">
                        {etiqueta(ROLES_MIEMBRO, m.rol)}
                        {m.matricula_rpa && <span className="text-xs text-slate-500">RPA {m.matricula_rpa}</span>}
                        <Insignia tono={m.activo ? "verde" : "gris"}>{m.activo ? "Activo" : "Inactivo"}</Insignia>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Tarjeta>

      {esAdmin && (
        <>
          <Tarjeta titulo="Dar de alta un abogado o colaborador">
            <form action={invitarMiembro} className="grid grid-cols-4 items-end gap-3">
              <div className="col-span-2"><Campo etiqueta="Email" nombre="email" type="email" requerido /></div>
              <Selector etiqueta="Rol" nombre="rol" opciones={ROLES_MIEMBRO} defaultValue="abogado" />
              <Campo etiqueta="Matrícula RPA" nombre="matricula_rpa" />
              <div className="col-span-4"><Boton type="submit">Dar de alta</Boton></div>
            </form>
            <p className="mt-3 text-xs text-slate-500">
              Roles: <b>Administrador</b> y <b>Socio</b> (gerencia) ven todos los casos y el panel de avances, y gestionan el equipo.{" "}
              <b>Abogado</b> y <b>Asistente</b> trabajan los casos que tienen asignados. <b>Contador</b> consulta los casos para facturar, sin editarlos.
            </p>
          </Tarjeta>
          {(invitaciones ?? []).length > 0 && (
            <Tarjeta titulo="Invitaciones pendientes">
              <ul className="divide-y divide-slate-100 text-sm">
                {(invitaciones ?? []).map((i) => (
                  <li key={i.id} className="flex items-center justify-between py-2">
                    <span>{i.email} · {etiqueta(ROLES_MIEMBRO, i.rol)} · desde {fecha(i.creado_en)}</span>
                    <form action={cancelarInvitacion}>
                      <input type="hidden" name="invitacion_id" value={i.id} />
                      <button type="submit" className="text-xs text-slate-500 hover:text-red-600">Cancelar</button>
                    </form>
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}
        </>
      )}
    </div>
  );
}
