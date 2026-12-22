import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_BYTES_ARCHIVO, TIPOS_ARCHIVO, esClave } from "./catalogos";
import { mensajeDeError, texto, volverConError } from "./sesion";

const BUCKET = "expedientes";

export type DocumentoCaso = {
  id: string;
  titulo: string;
  mime: string;
  tamano_bytes: number;
  de_cliente: boolean;
  visible_cliente: boolean;
  creado_en: string;
  url: string | null;
};

/** Documentos de un caso que el usuario puede ver, con URLs firmadas de 10 minutos. */
export async function documentosDeCaso(supabase: SupabaseClient, expedienteId: string): Promise<DocumentoCaso[]> {
  const { data } = await supabase
    .from("expediente_documentos")
    .select("id, titulo, mime, tamano_bytes, de_cliente, visible_cliente, creado_en, storage_path")
    .eq("expediente_id", expedienteId)
    .is("eliminado_en", null)
    .order("creado_en", { ascending: false });
  const filas = data ?? [];
  if (filas.length === 0) return [];
  const { data: urls } = await supabase.storage.from(BUCKET).createSignedUrls(filas.map((d) => d.storage_path), 600);
  const firmadas = new Map((urls ?? []).map((u) => [u.path, u.signedUrl]));
  return filas.map(({ storage_path, ...d }) => ({ ...d, url: firmadas.get(storage_path) || null }));
}

/** Sube el archivo del formulario y registra su ficha en el caso. */
export async function guardarDocumentoDeCaso(
  supabase: SupabaseClient,
  form: FormData,
  caso: { id: string; estudio_id: string },
  origen: { de_cliente: boolean; visible_cliente: boolean },
  volver: string,
) {
  const archivo = form.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) volverConError(volver, "Elige un archivo.");
  if (archivo.size > MAX_BYTES_ARCHIVO) volverConError(volver, "El archivo supera 10 MB.");
  if (!esClave(TIPOS_ARCHIVO, archivo.type)) volverConError(volver, "Solo se aceptan JPG, PNG, WebP, PDF o Word (.docx).");

  const ruta = `${caso.estudio_id}/${caso.id}/${randomUUID()}.${TIPOS_ARCHIVO[archivo.type]}`;
  const { error: errSubida } = await supabase.storage.from(BUCKET).upload(ruta, archivo, { contentType: archivo.type });
  if (errSubida) volverConError(volver, `No se pudo subir el archivo: ${errSubida.message}`);

  // Si esto falla, el archivo queda sin ficha y por lo tanto nadie puede leerlo.
  const { error } = await supabase.from("expediente_documentos").insert({
    estudio_id: caso.estudio_id,
    expediente_id: caso.id,
    titulo: (texto(form, "titulo") ?? archivo.name).slice(0, 300),
    storage_path: ruta,
    mime: archivo.type,
    tamano_bytes: archivo.size,
    ...origen,
  });
  if (error) volverConError(volver, mensajeDeError(error));
}
