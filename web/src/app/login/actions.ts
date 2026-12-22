"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";
import { consumirInvitacion } from "@/lib/invitacion-cookie";
import { texto, volverConError } from "@/lib/sesion";

export async function iniciarSesion(form: FormData) {
  const email = texto(form, "email");
  const password = texto(form, "password");
  if (!email || !password) volverConError("/login", "Ingresa tu email y contraseña.");

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) volverConError("/login", "Email o contraseña incorrectos.");
  redirect((await consumirInvitacion()) ?? "/expedientes");
}

export async function registrarse(form: FormData) {
  const email = texto(form, "email");
  const password = texto(form, "password");
  const nombre = texto(form, "nombre_completo");
  if (!email || !password || !nombre) volverConError("/login?modo=registro", "Completa nombre, email y contraseña.");
  if (password.length < 8) volverConError("/login?modo=registro", "La contraseña debe tener al menos 8 caracteres.");

  const origen = (await headers()).get("origin") ?? "";
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { nombre_completo: nombre },
      emailRedirectTo: `${origen}/auth/confirm`,
    },
  });
  if (error) volverConError("/login?modo=registro", error.message);
  if (!data.session) redirect("/login?aviso=confirma");
  redirect((await consumirInvitacion()) ?? "/onboarding");
}

export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}
