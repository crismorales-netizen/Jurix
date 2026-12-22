"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ROLES_MIEMBRO, esClave } from "@/lib/catalogos";
import { mensajeDeError, obtenerContexto, texto, volverConError } from "@/lib/sesion";

/** Alta de abogado o colaborador: lo agrega si ya tiene cuenta, o deja una invitación. */
export async function invitarMiembro(form: FormData) {
  const { supabase, estudio, esAdmin } = await obtenerContexto();
  if (!esAdmin) volverConError("/equipo", "Solo administradores y socios pueden dar de alta miembros.");
  const email = texto(form, "email");
  const rol = texto(form, "rol");
  if (!email || !esClave(ROLES_MIEMBRO, rol)) volverConError("/equipo", "Indica email y rol.");

  const { data, error } = await supabase.rpc("invitar_miembro", {
    p_estudio_id: estudio.id,
    p_email: email,
    p_rol: rol,
    p_matricula_rpa: texto(form, "matricula_rpa"),
  });
  if (error) volverConError("/equipo", mensajeDeError(error));
  revalidatePath("/equipo");
  redirect(`/equipo?resultado=${data}&email=${encodeURIComponent(email)}`);
}

export async function cancelarInvitacion(form: FormData) {
  const { supabase, esAdmin } = await obtenerContexto();
  const id = texto(form, "invitacion_id");
  if (!esAdmin || !id) return;
  const { error } = await supabase.from("invitaciones").update({ cancelada_en: new Date().toISOString() }).eq("id", id);
  if (error) volverConError("/equipo", mensajeDeError(error));
  revalidatePath("/equipo");
}

export async function cambiarMiembro(form: FormData) {
  const { supabase, esAdmin, usuarioId } = await obtenerContexto();
  const id = texto(form, "membresia_id");
  const rol = texto(form, "rol");
  if (!esAdmin || !id || !esClave(ROLES_MIEMBRO, rol)) volverConError("/equipo", "Operación no permitida.");

  const { data: actual } = await supabase.from("membresias").select("usuario_id").eq("id", id).single();
  if (actual?.usuario_id === usuarioId) volverConError("/equipo", "No puedes cambiar tu propio rol ni desactivarte.");

  const { error } = await supabase
    .from("membresias")
    .update({ rol, activo: form.get("activo") === "on", matricula_rpa: texto(form, "matricula_rpa") })
    .eq("id", id);
  if (error) volverConError("/equipo", mensajeDeError(error));
  revalidatePath("/equipo");
}
