import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "./supabase/server";

export const COOKIE_ESTUDIO = "jurix_estudio";

export type Rol = "administrador" | "socio" | "abogado" | "asistente" | "contador" | "notario";

export type EstudioDeUsuario = {
  id: string;
  razon_social: string;
  rol: Rol;
};

/** Usuario autenticado o redirección al login. */
export async function requerirUsuario() {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) redirect("/login");
  return { supabase, usuarioId: sub as string, email: (data?.claims?.email as string) ?? "" };
}

/**
 * Contexto de trabajo: usuario, estudios a los que pertenece y estudio activo
 * (elegido por cookie). Sin estudios, lleva al alta del primer estudio.
 */
export async function obtenerContexto() {
  const base = await requerirUsuario();
  const { data: filas, error } = await base.supabase
    .from("membresias")
    .select("rol, estudios!inner(id, razon_social)")
    .eq("usuario_id", base.usuarioId)
    .eq("activo", true);
  if (error) throw new Error(error.message);

  const estudios: EstudioDeUsuario[] = (filas ?? []).map((f) => {
    const e = f.estudios as unknown as { id: string; razon_social: string };
    return { id: e.id, razon_social: e.razon_social, rol: f.rol as Rol };
  });
  if (estudios.length === 0) redirect("/onboarding");

  const elegido = (await cookies()).get(COOKIE_ESTUDIO)?.value;
  const estudio = estudios.find((e) => e.id === elegido) ?? estudios[0];

  return {
    ...base,
    estudios,
    estudio,
    puedeEditar: ["administrador", "socio", "abogado", "asistente"].includes(estudio.rol),
    esAdmin: ["administrador", "socio"].includes(estudio.rol),
  };
}

/** Lee un campo de texto de un formulario; cadena vacía → null. */
export function texto(form: FormData, campo: string): string | null {
  const v = form.get(campo);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

/** Redirige mostrando un mensaje de error en la página indicada. */
export function volverConError(ruta: string, mensaje: string): never {
  const sep = ruta.includes("?") ? "&" : "?";
  redirect(`${ruta}${sep}error=${encodeURIComponent(mensaje)}`);
}

/** Traduce errores frecuentes de Postgres a mensajes para el usuario. */
export function mensajeDeError(e: { code?: string; message: string }): string {
  if (e.code === "23505") {
    if (e.message.includes("nurej")) return "Ya existe un expediente con ese NUREJ en el estudio.";
    if (e.message.includes("documento")) return "Ya existe una persona con ese documento.";
    if (e.message.includes("nit")) return "Ya existe una persona con ese NIT.";
    return "El registro ya existe.";
  }
  if (e.code === "42501") return "No tienes permiso para esta operación.";
  if (e.code === "23514") return "Faltan datos obligatorios o hay un valor no válido.";
  return e.message;
}
