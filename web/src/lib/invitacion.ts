export const COOKIE_INVITACION = "jurix_invitacion";

/** Devuelve la ruta solo si es una invitación al portal; evita redirecciones a otro destino. */
export function rutaDeInvitacion(ruta: string | undefined): string | null {
  return ruta && /^\/portal\/invitacion\/[0-9a-f]{64}$/.test(ruta) ? ruta : null;
}
