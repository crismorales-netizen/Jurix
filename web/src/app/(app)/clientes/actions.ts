"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { mensajeDeError, obtenerContexto, texto, volverConError } from "@/lib/sesion";

export async function crearCliente(form: FormData) {
  const { supabase, estudio, puedeEditar } = await obtenerContexto();
  const tipo = texto(form, "tipo") === "juridica" ? "juridica" : "natural";
  const volver = `/clientes/nuevo?tipo=${tipo}`;
  if (!puedeEditar) volverConError(volver, "Tu rol no permite crear clientes.");

  const telefono = texto(form, "telefono");
  const direccion = texto(form, "direccion");
  const persona: Record<string, unknown> = {
    tipo,
    email: texto(form, "email"),
    telefonos: telefono ? [{ tipo: "principal", numero: telefono }] : [],
    direcciones: direccion ? [{ tipo: "principal", texto: direccion }] : [],
  };

  if (tipo === "natural") {
    const nombres = texto(form, "nombres");
    const paterno = texto(form, "apellido_paterno");
    const materno = texto(form, "apellido_materno");
    if (!nombres || (!paterno && !materno)) volverConError(volver, "Indica nombres y al menos un apellido.");
    const numero = texto(form, "numero_documento");
    const expedido = texto(form, "expedido_departamento_id");
    Object.assign(persona, {
      nombres,
      apellido_paterno: paterno,
      apellido_materno: materno,
      tipo_documento: numero ? texto(form, "tipo_documento") ?? "CI" : null,
      numero_documento: numero,
      complemento: texto(form, "complemento"),
      expedido_departamento_id: expedido ? Number(expedido) : null,
      documento_vence_en: texto(form, "documento_vence_en"),
      fecha_nacimiento: texto(form, "fecha_nacimiento"),
      estado_civil: texto(form, "estado_civil"),
      profesion: texto(form, "profesion"),
    });
  } else {
    const razon = texto(form, "razon_social");
    if (!razon) volverConError(volver, "Indica la razón social.");
    Object.assign(persona, {
      razon_social: razon,
      nit: texto(form, "nit"),
      matricula_seprec: texto(form, "matricula_seprec"),
      tipo_societario: texto(form, "tipo_societario"),
    });
  }

  const { data, error } = await supabase.rpc("crear_cliente", {
    p_estudio_id: estudio.id,
    p_persona: persona,
    p_cliente: {
      estado: texto(form, "estado") ?? "activo",
      origen: texto(form, "origen"),
      nit_facturacion: texto(form, "nit_facturacion"),
      razon_social_facturacion: texto(form, "razon_social_facturacion"),
    },
  });
  if (error) volverConError(volver, mensajeDeError(error));

  revalidatePath("/clientes");
  redirect(`/clientes/${data}`);
}

export async function agregarNotaCliente(form: FormData) {
  const { supabase, estudio } = await obtenerContexto();
  const clienteId = texto(form, "cliente_id");
  const contenido = texto(form, "contenido");
  if (!clienteId) return;
  if (!contenido) volverConError(`/clientes/${clienteId}`, "La nota está vacía.");
  const { error } = await supabase.from("notas").insert({
    estudio_id: estudio.id,
    cliente_id: clienteId,
    contenido,
    privada: form.get("privada") === "on",
  });
  if (error) volverConError(`/clientes/${clienteId}`, mensajeDeError(error));
  revalidatePath(`/clientes/${clienteId}`);
}
