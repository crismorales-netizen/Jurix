"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_ESTUDIO, mensajeDeError, requerirUsuario, texto, volverConError } from "@/lib/sesion";

export async function crearEstudio(form: FormData) {
  const { supabase } = await requerirUsuario();
  const razonSocial = texto(form, "razon_social");
  if (!razonSocial) volverConError("/onboarding", "Indica el nombre del estudio.");
  const departamento = texto(form, "departamento_id");

  const { data, error } = await supabase.rpc("crear_estudio", {
    p_razon_social: razonSocial,
    p_nit: texto(form, "nit"),
    p_departamento_id: departamento ? Number(departamento) : null,
  });
  if (error) volverConError("/onboarding", mensajeDeError(error));

  (await cookies()).set(COOKIE_ESTUDIO, data as string, { path: "/", httpOnly: true, sameSite: "lax" });
  redirect("/expedientes");
}
