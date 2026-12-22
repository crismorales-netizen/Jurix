import { cookies } from "next/headers";
import { COOKIE_INVITACION, rutaDeInvitacion } from "./invitacion";

/** Invitación pendiente guardada por el proxy antes del login; se usa una sola vez. */
export async function consumirInvitacion(): Promise<string | null> {
  const almacen = await cookies();
  const ruta = rutaDeInvitacion(almacen.get(COOKIE_INVITACION)?.value);
  if (ruta) almacen.delete(COOKIE_INVITACION);
  return ruta;
}
