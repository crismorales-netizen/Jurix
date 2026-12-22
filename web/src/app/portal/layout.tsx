import Link from "next/link";
import { Suspense } from "react";
import { cerrarSesion } from "@/app/login/actions";
import { requerirUsuario } from "@/lib/sesion";

export default function LayoutPortal({ children }: LayoutProps<"/portal">) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/portal" className="text-xl font-semibold">Jurix</Link>
          <Suspense>
            <Cuenta />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Suspense fallback={<div className="text-sm text-slate-500">Cargando…</div>}>{children}</Suspense>
      </main>
    </div>
  );
}

async function Cuenta() {
  const { supabase, usuarioId, email } = await requerirUsuario();
  const { data: membresias } = await supabase.from("membresias").select("id").eq("usuario_id", usuarioId).eq("activo", true).limit(1);
  return (
    <div className="flex min-w-0 items-center gap-4 text-xs text-slate-600">
      <span className="hidden truncate sm:inline">{email}</span>
      {(membresias ?? []).length > 0 && <Link href="/expedientes" className="shrink-0 underline">Ir a mi estudio</Link>}
      <form action={cerrarSesion} className="shrink-0">
        <button type="submit" className="underline">Cerrar sesión</button>
      </form>
    </div>
  );
}
