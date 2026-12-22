"use server";

import { refresh, revalidatePath } from "next/cache";
import { guardarDocumentoDeCaso } from "@/lib/documentos";
import { mensajeDeError, obtenerContexto, texto, volverConError } from "@/lib/sesion";

// Lado del estudio de lo que se comparte con el cliente. Los permisos sobre
// cada expediente los aplica la base (RLS y funciones).

export async function responderConsulta(form: FormData) {
  const { supabase } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  const consultaId = texto(form, "consulta_id");
  if (!id || !consultaId) return;
  const mensaje = texto(form, "mensaje");
  if (!mensaje) volverConError(`/expedientes/${id}`, "Escribe una respuesta.");
  const { error } = await supabase.rpc("responder_consulta", { p_consulta_id: consultaId, p_mensaje: mensaje });
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  refresh(); // también actualiza el contador de la barra lateral
}

export async function cerrarConsulta(form: FormData) {
  const { supabase } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  const consultaId = texto(form, "consulta_id");
  if (!id || !consultaId) return;
  const { error } = await supabase.rpc("cerrar_consulta", { p_consulta_id: consultaId });
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  refresh();
}

export async function subirDocumentoExpediente(form: FormData) {
  const { supabase, estudio } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  if (!id) return;
  const ruta = `/expedientes/${id}`;
  await guardarDocumentoDeCaso(
    supabase,
    form,
    { id, estudio_id: estudio.id },
    { de_cliente: false, visible_cliente: form.get("visible_cliente") === "on" },
    ruta,
  );
  revalidatePath(ruta);
}

export async function quitarDocumentoExpediente(form: FormData) {
  const { supabase } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  const documentoId = texto(form, "documento_id");
  if (!id || !documentoId) return;
  const { error } = await supabase
    .from("expediente_documentos")
    .update({ eliminado_en: new Date().toISOString() })
    .eq("id", documentoId);
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  revalidatePath(`/expedientes/${id}`);
}

export async function cambiarVisibilidadDocumento(form: FormData) {
  await cambiarVisibilidad(form, "expediente_documentos", "documento_id");
}

export async function cambiarVisibilidadActuacion(form: FormData) {
  await cambiarVisibilidad(form, "actuaciones", "actuacion_id");
}

async function cambiarVisibilidad(form: FormData, tabla: "expediente_documentos" | "actuaciones", campo: string) {
  const { supabase } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  const filaId = texto(form, campo);
  if (!id || !filaId) return;
  const { error } = await supabase.from(tabla).update({ visible_cliente: form.get("visible") === "si" }).eq("id", filaId);
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  revalidatePath(`/expedientes/${id}`);
}

/** Enviar un documento a revisión del cliente, marcarlo firmado o volverlo a borrador. */
export async function cambiarRevisionDocumento(form: FormData) {
  const { supabase } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  const documentoId = texto(form, "documento_id");
  const accion = texto(form, "accion");
  if (!id || !documentoId || !accion || !["enviado", "firmado", "reabierto"].includes(accion)) return;
  const { error } = await supabase.rpc("cambiar_revision_documento", {
    p_documento_id: documentoId,
    p_accion: accion,
    p_comentario: texto(form, "comentario"),
    p_fecha_firma: texto(form, "fecha_firma"),
  });
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  revalidatePath(`/expedientes/${id}`);
}
