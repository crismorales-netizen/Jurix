"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_ESTUDIO, obtenerContexto, texto } from "@/lib/sesion";

/** Cambia el estudio activo (solo entre estudios donde el usuario es miembro). */
export async function cambiarEstudio(form: FormData) {
  const { estudios } = await obtenerContexto();
  const id = texto(form, "estudio_id");
  if (id && estudios.some((e) => e.id === id)) {
    (await cookies()).set(COOKIE_ESTUDIO, id, { path: "/", httpOnly: true, sameSite: "lax" });
  }
  redirect("/expedientes");
}
