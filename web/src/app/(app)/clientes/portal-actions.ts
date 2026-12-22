"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { mensajeDeError, obtenerContexto, texto, volverConError } from "@/lib/sesion";

export type EstadoInvitacion = { enlace?: string; email?: string; error?: string };

/** Genera el enlace de invitación. El token solo se devuelve aquí: en la base queda su hash. */
export async function invitarAlPortal(_previo: EstadoInvitacion, form: FormData): Promise<EstadoInvitacion> {
  const { supabase } = await obtenerContexto();
  const clienteId = texto(form, "cliente_id");
  const email = texto(form, "email");
  if (!clienteId || !email) return { error: "Indica el email del cliente." };

  const { data: token, error } = await supabase.rpc("invitar_al_portal", { p_cliente_id: clienteId, p_email: email });
  if (error) return { error: mensajeDeError(error) };
  revalidatePath(`/clientes/${clienteId}`);
  const origen = (await headers()).get("origin") ?? "";
  return { enlace: `${origen}/portal/invitacion/${token}`, email };
}

/** Quita el acceso: el cliente deja de ver los casos de inmediato. */
export async function revocarAccesoPortal(form: FormData) {
  const { supabase } = await obtenerContexto();
  const clienteId = texto(form, "cliente_id");
  const accesoId = texto(form, "acceso_id");
  if (!clienteId || !accesoId) return;
  const { error } = await supabase
    .from("portal_accesos")
    .update({ revocado_en: new Date().toISOString() })
    .eq("id", accesoId);
  if (error) volverConError(`/clientes/${clienteId}`, mensajeDeError(error));
  revalidatePath(`/clientes/${clienteId}`);
}
