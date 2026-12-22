import { cookies } from "next/headers";
import Link from "next/link";
import { Aviso, Boton, Campo } from "@/components/ui";
import { COOKIE_INVITACION } from "@/lib/invitacion";
import { iniciarSesion, registrarse } from "./actions";

export default async function PaginaLogin({ searchParams }: PageProps<"/login">) {
  const { modo, error, aviso } = (await searchParams) as Record<string, string | undefined>;
  const registro = modo === "registro";
  const invitado = (await cookies()).has(COOKIE_INVITACION);

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold">Jurix</h1>
        <p className="mb-6 text-sm text-slate-500">{registro ? "Crea tu cuenta" : invitado ? "Ingresa a tu cuenta" : "Ingresa a tu estudio"}</p>
        <Aviso error={error} />
        {invitado && (
          <p className="mb-4 rounded-md bg-sky-50 px-4 py-3 text-sm text-sky-800">
            Tu abogado te invitó a ver tus casos. {registro ? "Crea tu cuenta" : "Ingresa"} con el mismo email en el que te registró.
          </p>
        )}
        {aviso === "confirma" && (
          <p className="mb-4 rounded-md bg-sky-50 px-4 py-3 text-sm text-sky-800">
            Te enviamos un email para confirmar tu cuenta.
          </p>
        )}
        <form action={registro ? registrarse : iniciarSesion} className="space-y-4">
          {registro && <Campo etiqueta="Nombre completo" nombre="nombre_completo" requerido />}
          <Campo etiqueta="Email" nombre="email" type="email" requerido autoComplete="email" />
          <Campo
            etiqueta="Contraseña"
            nombre="password"
            type="password"
            requerido
            minLength={registro ? 8 : undefined}
            autoComplete={registro ? "new-password" : "current-password"}
          />
          <Boton type="submit" className="w-full">
            {registro ? "Crear cuenta" : "Ingresar"}
          </Boton>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">
          {registro ? (
            <Link href="/login" className="underline">Ya tengo cuenta</Link>
          ) : (
            <Link href="/login?modo=registro" className="underline">Crear una cuenta</Link>
          )}
        </p>
      </div>
    </main>
  );
}
