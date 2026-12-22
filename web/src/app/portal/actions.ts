"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { guardarDocumentoDeCaso } from "@/lib/documentos";
import { rutaDeInvitacion } from "@/lib/invitacion";
import { miCaso } from "@/lib/portal";
import { mensajeDeError, requerirUsuario, texto, volverConError } from "@/lib/sesion";

export async function crearConsulta(form: FormData) {
  const { supabase } = await requerirUsuario();
  const id = texto(form, "expediente_id");
  if (!id) return;
  const ruta = `/portal/casos/${id}`;
  const asunto = texto(form, "asunto");
  const mensaje = texto(form, "mensaje");
  if (!asunto || !mensaje) volverConError(ruta, "Escribe el asunto y tu consulta.");
  const { error } = await supabase.rpc("crear_consulta", { p_expediente_id: id, p_asunto: asunto, p_mensaje: mensaje });
  if (error) volverConError(ruta, mensajeDeError(error));
  revalidatePath(ruta);
}

export async function escribirEnConsulta(form: FormData) {
  const { supabase } = await requerirUsuario();
  const id = texto(form, "expediente_id");
  const consultaId = texto(form, "consulta_id");
  if (!id || !consultaId) return;
  const ruta = `/portal/casos/${id}`;
  const mensaje = texto(form, "mensaje");
  if (!mensaje) volverConError(ruta, "Escribe un mensaje.");
  const { error } = await supabase.rpc("responder_consulta", { p_consulta_id: consultaId, p_mensaje: mensaje });
  if (error) volverConError(ruta, mensajeDeError(error));
  revalidatePath(ruta);
}

export async function subirDocumento(form: FormData) {
  const { supabase } = await requerirUsuario();
  const id = texto(form, "expediente_id");
  const caso = id && (await miCaso(supabase, id));
  if (!caso) redirect("/portal");
  const ruta = `/portal/casos/${caso.id}`;
  await guardarDocumentoDeCaso(supabase, form, caso, { de_cliente: true, visible_cliente: true }, ruta);
  revalidatePath(ruta);
}

export async function aceptarInvitacion(form: FormData) {
  const { supabase } = await requerirUsuario();
  const token = texto(form, "token");
  const ruta = rutaDeInvitacion(`/portal/invitacion/${token}`);
  if (!ruta) redirect("/portal");
  const { error } = await supabase.rpc("aceptar_invitacion_portal", { p_token: token });
  if (error) volverConError(ruta, mensajeDeError(error));
  redirect("/portal");
}

/** Cierra sesión y vuelve a la invitación para entrar con otra cuenta. */
export async function usarOtraCuenta(form: FormData) {
  const { supabase } = await requerirUsuario();
  await supabase.auth.signOut();
  redirect(rutaDeInvitacion(`/portal/invitacion/${texto(form, "token")}`) ?? "/login");
}

/** El cliente aprueba un documento o pide cambios. */
export async function revisarDocumento(form: FormData) {
  const { supabase } = await requerirUsuario();
  const id = texto(form, "expediente_id");
  const documentoId = texto(form, "documento_id");
  const decision = texto(form, "decision");
  if (!id || !documentoId || (decision !== "aprobado" && decision !== "cambios_solicitados")) return;
  const ruta = `/portal/casos/${id}`;
  const comentario = texto(form, "comentario");
  if (decision === "cambios_solicitados" && !comentario) volverConError(ruta, "Indica qué cambios necesitas.");
  const { error } = await supabase.rpc("revisar_documento", {
    p_documento_id: documentoId,
    p_decision: decision,
    p_comentario: comentario,
  });
  if (error) volverConError(ruta, mensajeDeError(error));
  revalidatePath(ruta);
}
