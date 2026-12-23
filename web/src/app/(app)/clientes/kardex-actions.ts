"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { TIPOS_DOCUMENTO_CLIENTE, esClave } from "@/lib/catalogos";
import { mensajeDeError, obtenerContexto, texto, volverConError } from "@/lib/sesion";

const BUCKET = "kardex";
const MAX_BYTES = 10 * 1024 * 1024;
const EXTENSIONES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function validarArchivo(archivo: FormDataEntryValue | null, volver: string, soloImagen = false): File {
  if (!(archivo instanceof File) || archivo.size === 0) volverConError(volver, "Elige un archivo.");
  if (archivo.size > MAX_BYTES) volverConError(volver, "El archivo supera 10 MB.");
  const permitido = soloImagen ? archivo.type.startsWith("image/") && archivo.type in EXTENSIONES : archivo.type in EXTENSIONES;
  if (!permitido) volverConError(volver, soloImagen ? "La foto debe ser JPG, PNG o WebP." : "Solo se aceptan JPG, PNG, WebP o PDF.");
  return archivo;
}

/** Sube o reemplaza la foto del cliente. */
export async function subirFotoCliente(form: FormData) {
  const { supabase, estudio, puedeEditar } = await obtenerContexto();
  const clienteId = texto(form, "cliente_id");
  if (!clienteId) return;
  const volver = `/clientes/${clienteId}`;
  if (!puedeEditar) volverConError(volver, "Tu rol no permite editar el kárdex.");
  const archivo = validarArchivo(form.get("foto"), volver, true);

  const { data: cliente } = await supabase
    .from("clientes")
    .select("persona_id, personas!inner(foto_path)")
    .eq("id", clienteId)
    .eq("estudio_id", estudio.id)
    .single();
  if (!cliente) volverConError(volver, "Cliente no encontrado.");

  const ruta = `${estudio.id}/${clienteId}/foto-${randomUUID()}.${EXTENSIONES[archivo.type]}`;
  const { error: errSubida } = await supabase.storage.from(BUCKET).upload(ruta, archivo, { contentType: archivo.type });
  if (errSubida) volverConError(volver, `No se pudo subir la foto: ${errSubida.message}`);

  const { error } = await supabase.from("personas").update({ foto_path: ruta }).eq("id", cliente.persona_id);
  if (error) {
    await supabase.storage.from(BUCKET).remove([ruta]);
    volverConError(volver, mensajeDeError(error));
  }
  const anterior = (cliente.personas as unknown as { foto_path: string | null }).foto_path;
  if (anterior) await supabase.storage.from(BUCKET).remove([anterior]);
  revalidatePath(volver);
}

/** Agrega un documento al kárdex (copia del CI, NIT, poder…). */
export async function subirDocumentoCliente(form: FormData) {
  const { supabase, estudio, puedeEditar } = await obtenerContexto();
  const clienteId = texto(form, "cliente_id");
  if (!clienteId) return;
  const volver = `/clientes/${clienteId}`;
  if (!puedeEditar) volverConError(volver, "Tu rol no permite editar el kárdex.");
  const tipo = texto(form, "tipo");
  if (!esClave(TIPOS_DOCUMENTO_CLIENTE, tipo)) volverConError(volver, "Elige el tipo de documento.");
  const archivo = validarArchivo(form.get("archivo"), volver);

  const ruta = `${estudio.id}/${clienteId}/${randomUUID()}.${EXTENSIONES[archivo.type]}`;
  const { error: errSubida } = await supabase.storage.from(BUCKET).upload(ruta, archivo, { contentType: archivo.type });
  if (errSubida) volverConError(volver, `No se pudo subir el archivo: ${errSubida.message}`);

  const { error } = await supabase.from("cliente_documentos").insert({
    estudio_id: estudio.id,
    cliente_id: clienteId,
    tipo,
    titulo: texto(form, "titulo") ?? archivo.name,
    storage_path: ruta,
    mime: archivo.type,
    tamano_bytes: archivo.size,
    vence_en: texto(form, "vence_en"),
  });
  if (error) {
    await supabase.storage.from(BUCKET).remove([ruta]);
    volverConError(volver, mensajeDeError(error));
  }
  revalidatePath(volver);
}

/** Quita un documento del kárdex: borrado lógico de la ficha; el archivo se conserva para auditoría. */
export async function quitarDocumentoCliente(form: FormData) {
  const { supabase } = await obtenerContexto();
  const clienteId = texto(form, "cliente_id");
  const documentoId = texto(form, "documento_id");
  if (!clienteId || !documentoId) return;
  const { error } = await supabase
    .from("cliente_documentos")
    .update({ eliminado_en: new Date().toISOString() })
    .eq("id", documentoId);
  if (error) volverConError(`/clientes/${clienteId}`, mensajeDeError(error));
  revalidatePath(`/clientes/${clienteId}`);
}

/** Actualiza el vencimiento del documento de identidad. */
export async function actualizarVencimientoDocumento(form: FormData) {
  const { supabase, estudio } = await obtenerContexto();
  const clienteId = texto(form, "cliente_id");
  if (!clienteId) return;
  const { data: cliente } = await supabase.from("clientes").select("persona_id").eq("id", clienteId).eq("estudio_id", estudio.id).single();
  if (!cliente) return;
  const { error } = await supabase
    .from("personas")
    .update({ documento_vence_en: texto(form, "documento_vence_en") })
    .eq("id", cliente.persona_id);
  if (error) volverConError(`/clientes/${clienteId}`, mensajeDeError(error));
  revalidatePath(`/clientes/${clienteId}`);
}
