"use server";

import { revalidatePath } from "next/cache";
import { ROLES_MIEMBRO, esClave } from "@/lib/catalogos";
import { mensajeDeError, obtenerContexto, texto, volverConError } from "@/lib/sesion";

export async function agregarMiembro(form: FormData) {
  const { supabase, estudio, esAdmin } = await obtenerContexto();
  if (!esAdmin) volverConError("/equipo", "Solo administradores y socios pueden agregar miembros.");
  const email = texto(form, "email");
  const rol = texto(form, "rol");
  if (!email || !esClave(ROLES_MIEMBRO, rol)) volverConError("/equipo", "Indica email y rol.");

  const { error } = await supabase.rpc("agregar_miembro", { p_estudio_id: estudio.id, p_email: email, p_rol: rol });
  if (error) {
    const msg = error.code === "P0002" ? "Esa persona aún no tiene cuenta en Jurix. Pídele que se registre primero." : mensajeDeError(error);
    volverConError("/equipo", msg);
  }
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
    .update({ rol, activo: form.get("activo") === "on" })
    .eq("id", id);
  if (error) volverConError("/equipo", mensajeDeError(error));
  revalidatePath("/equipo");
}
