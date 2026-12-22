"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ESTADOS_EXPEDIENTE, MATERIAS, MATERIAS_ASESORIA, MATERIAS_JUDICIALES, ROLES_CLIENTE, ROLES_PARTE, TIPOS_ACTUACION, esClave } from "@/lib/catalogos";
import { mensajeDeError, obtenerContexto, texto, volverConError } from "@/lib/sesion";

export async function crearExpediente(form: FormData) {
  const { supabase, estudio, puedeEditar } = await obtenerContexto();
  const clienteId = texto(form, "cliente_id");
  const asesoria = texto(form, "tipo") === "asesoria";
  const volver = `/expedientes/nuevo?tipo=${asesoria ? "asesoria" : "judicial"}${clienteId ? `&cliente=${clienteId}` : ""}`;
  if (!puedeEditar) volverConError(volver, "Tu rol no permite crear expedientes.");

  const titulo = texto(form, "titulo");
  const materia = texto(form, "materia");
  const rolCliente = texto(form, "rol_cliente");
  const materiasPermitidas = asesoria ? MATERIAS_ASESORIA : MATERIAS_JUDICIALES;
  if (!clienteId || !titulo || !esClave(MATERIAS, materia) || !esClave(materiasPermitidas, materia)) {
    volverConError(volver, "Cliente, título y materia son obligatorios.");
  }
  const cuantia = texto(form, "cuantia");
  const etapa = texto(form, "etapa_procesal_id");

  const { data, error } = await supabase
    .from("expedientes")
    .insert({
      estudio_id: estudio.id,
      cliente_id: clienteId,
      tipo: asesoria ? "asesoria" : "judicial",
      titulo,
      materia,
      tipo_proceso: texto(form, "tipo_proceso"),
      // un asunto de asesoría no lleva datos judiciales
      rol_cliente: !asesoria && esClave(ROLES_CLIENTE, rolCliente) ? rolCliente : null,
      nurej: asesoria ? null : texto(form, "nurej"),
      numero_caso_fiscal: asesoria ? null : texto(form, "numero_caso_fiscal"),
      juzgado_id: asesoria ? null : texto(form, "juzgado_id"),
      etapa_procesal_id: !asesoria && etapa ? Number(etapa) : null,
      responsable_id: texto(form, "responsable_id"),
      reservado: form.get("reservado") === "on",
      cuantia: cuantia ? Number(cuantia.replace(/\./g, "").replace(",", ".")) : null,
      moneda: texto(form, "moneda") ?? "BOB",
      fecha_inicio: texto(form, "fecha_inicio") ?? undefined,
      resumen: texto(form, "resumen"),
    })
    .select("id")
    .single();
  if (error) volverConError(volver, mensajeDeError(error));

  revalidatePath("/expedientes");
  redirect(`/expedientes/${data.id}`);
}

export async function actualizarEstado(form: FormData) {
  const { supabase } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  if (!id) return;
  const estado = texto(form, "estado");
  const etapa = texto(form, "etapa_procesal_id");
  if (!esClave(ESTADOS_EXPEDIENTE, estado)) volverConError(`/expedientes/${id}`, "Estado no válido.");

  const cierre = estado === "concluido" || estado === "archivado";
  const { error } = await supabase
    .from("expedientes")
    .update({
      estado,
      etapa_procesal_id: etapa ? Number(etapa) : null,
      fecha_cierre: cierre ? new Date().toISOString().slice(0, 10) : null,
    })
    .eq("id", id);
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  revalidatePath(`/expedientes/${id}`);
}

export async function agregarParte(form: FormData) {
  const { supabase, estudio } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  if (!id) return;
  const volver = `/expedientes/${id}`;
  const rol = texto(form, "rol");
  if (!esClave(ROLES_PARTE, rol)) volverConError(volver, "Elige el rol de la parte.");

  let personaId = texto(form, "persona_id");
  if (!personaId) {
    // Alta rápida de una persona que no es cliente (contraparte, testigo, juez…)
    const tipo = texto(form, "tipo") === "juridica" ? "juridica" : "natural";
    const nombre = texto(form, "nombre");
    if (!nombre) volverConError(volver, "Elige una persona existente o escribe el nombre de una nueva.");
    const persona =
      tipo === "juridica"
        ? { razon_social: nombre, nit: texto(form, "documento") }
        : (() => {
            const partes = nombre.split(/\s+/);
            const nombres = partes.length > 2 ? partes.slice(0, -2).join(" ") : partes[0];
            const apellidos = partes.length > 2 ? partes.slice(-2) : partes.slice(1);
            const doc = texto(form, "documento");
            return {
              nombres,
              apellido_paterno: apellidos[0] ?? null,
              apellido_materno: apellidos[1] ?? null,
              tipo_documento: doc ? "CI" : null,
              numero_documento: doc,
            };
          })();
    if (tipo === "natural" && !("apellido_paterno" in persona && persona.apellido_paterno)) {
      volverConError(volver, "Escribe nombre y apellido de la persona.");
    }
    const { data, error } = await supabase
      .from("personas")
      .insert({ estudio_id: estudio.id, tipo, ...persona })
      .select("id")
      .single();
    if (error) volverConError(volver, mensajeDeError(error));
    personaId = data.id as string;
  }

  const { error } = await supabase.from("expediente_partes").insert({
    estudio_id: estudio.id,
    expediente_id: id,
    persona_id: personaId,
    rol,
    observaciones: texto(form, "observaciones"),
  });
  if (error) volverConError(volver, mensajeDeError(error));
  revalidatePath(volver);
}

export async function quitarParte(form: FormData) {
  const { supabase } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  const parteId = texto(form, "parte_id");
  if (!id || !parteId) return;
  const { error } = await supabase
    .from("expediente_partes")
    .update({ eliminado_en: new Date().toISOString() })
    .eq("id", parteId);
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  revalidatePath(`/expedientes/${id}`);
}

export async function agregarActuacion(form: FormData) {
  const { supabase, estudio } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  if (!id) return;
  const volver = `/expedientes/${id}`;
  const tipo = texto(form, "tipo");
  const descripcion = texto(form, "descripcion");
  if (!esClave(TIPOS_ACTUACION, tipo) || !descripcion) volverConError(volver, "Indica tipo y descripción de la actuación.");

  const { error } = await supabase.from("actuaciones").insert({
    estudio_id: estudio.id,
    expediente_id: id,
    tipo,
    descripcion,
    fecha: texto(form, "fecha") ?? undefined,
    fecha_notificacion: texto(form, "fecha_notificacion"),
    visible_cliente: form.get("visible_cliente") === "on",
  });
  if (error) volverConError(volver, mensajeDeError(error));
  revalidatePath(volver);
}

export async function agregarNotaExpediente(form: FormData) {
  const { supabase, estudio } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  const contenido = texto(form, "contenido");
  if (!id) return;
  if (!contenido) volverConError(`/expedientes/${id}`, "La nota está vacía.");
  const { error } = await supabase.from("notas").insert({
    estudio_id: estudio.id,
    expediente_id: id,
    contenido,
    privada: form.get("privada") === "on",
  });
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  revalidatePath(`/expedientes/${id}`);
}

export async function agregarAlEquipo(form: FormData) {
  const { supabase, estudio } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  const usuarioId = texto(form, "usuario_id");
  if (!id || !usuarioId) return;
  const { error } = await supabase.from("expediente_equipo").insert({
    estudio_id: estudio.id,
    expediente_id: id,
    usuario_id: usuarioId,
    rol: texto(form, "rol") ?? "colaborador",
  });
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  revalidatePath(`/expedientes/${id}`);
}

export async function quitarDelEquipo(form: FormData) {
  const { supabase } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  const miembroId = texto(form, "equipo_id");
  if (!id || !miembroId) return;
  const { error } = await supabase.from("expediente_equipo").delete().eq("id", miembroId);
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  revalidatePath(`/expedientes/${id}`);
}

export async function cambiarResponsable(form: FormData) {
  const { supabase } = await obtenerContexto();
  const id = texto(form, "expediente_id");
  if (!id) return;
  const { error } = await supabase.from("expedientes").update({ responsable_id: texto(form, "responsable_id") }).eq("id", id);
  if (error) volverConError(`/expedientes/${id}`, mensajeDeError(error));
  revalidatePath(`/expedientes/${id}`);
}
