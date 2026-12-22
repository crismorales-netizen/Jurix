"use server";

import { revalidatePath } from "next/cache";
import { mensajeDeError, obtenerContexto, texto, volverConError } from "@/lib/sesion";

export async function guardarBufete(form: FormData) {
  const { supabase, estudio, esAdmin } = await obtenerContexto();
  if (!esAdmin) volverConError("/bufete", "Solo administradores y socios editan el perfil del bufete.");
  const razonSocial = texto(form, "razon_social");
  if (!razonSocial) volverConError("/bufete", "La razón social es obligatoria.");
  const departamento = texto(form, "departamento_id");
  const visibilidad = texto(form, "visibilidad_expedientes") === "todos" ? "todos" : "asignados";

  const { error } = await supabase
    .from("estudios")
    .update({
      razon_social: razonSocial,
      nombre_comercial: texto(form, "nombre_comercial"),
      nit: texto(form, "nit"),
      departamento_id: departamento ? Number(departamento) : null,
      direccion: texto(form, "direccion"),
      visibilidad_expedientes: visibilidad,
    })
    .eq("id", estudio.id);
  if (error) volverConError("/bufete", mensajeDeError(error));
  revalidatePath("/", "layout");
}
