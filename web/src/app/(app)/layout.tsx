import Link from "next/link";
import { Suspense } from "react";
import { cerrarSesion } from "@/app/login/actions";
import { cambiarEstudio } from "@/app/estudio/actions";
import { Insignia } from "@/components/ui";
import { ROLES_MIEMBRO, etiqueta } from "@/lib/catalogos";
import { obtenerContexto, tieneAccesoPortal } from "@/lib/sesion";

export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen">
      <aside className="flex w-60 flex-col border-r border-slate-200 bg-white p-4">
        <div className="mb-6 text-xl font-semibold">Jurix</div>
        <Suspense fallback={<div className="text-sm text-slate-400">Cargando…</div>}>
          <BarraLateral />
        </Suspense>
      </aside>
      <main className="flex-1 p-8">
        <Suspense fallback={<div className="text-sm text-slate-400">Cargando…</div>}>{children}</Suspense>
      </main>
    </div>
  );
}

async function BarraLateral() {
  const { supabase, usuarioId, estudios, estudio, email } = await obtenerContexto();
  const [{ count: pendientes }, esCliente] = await Promise.all([
    supabase.from("consultas").select("id", { count: "exact", head: true }).eq("estudio_id", estudio.id).eq("estado", "pendiente"),
    tieneAccesoPortal(supabase, usuarioId),
  ]);
  return (
    <>
        {estudios.length > 1 ? (
          <form action={cambiarEstudio} className="mb-6">
            <select
              name="estudio_id"
              defaultValue={estudio.id}
              className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
            >
              {estudios.map((e) => (
                <option key={e.id} value={e.id}>{e.razon_social}</option>
              ))}
            </select>
            <button type="submit" className="mt-1 text-xs text-slate-500 underline">Cambiar de estudio</button>
          </form>
        ) : (
          <div className="mb-6 text-sm font-medium text-slate-700">{estudio.razon_social}</div>
        )}
        <nav className="flex flex-col gap-1 text-sm">
          <Link href="/expedientes?tipo=judicial" className="rounded px-2 py-1.5 hover:bg-slate-100">Juicios</Link>
          <Link href="/expedientes?tipo=asesoria" className="rounded px-2 py-1.5 hover:bg-slate-100">Asesoría y contratos</Link>
          <Link href="/clientes" className="rounded px-2 py-1.5 hover:bg-slate-100">Clientes</Link>
          <Link href="/consultas" className="flex items-center justify-between rounded px-2 py-1.5 hover:bg-slate-100">
            Consultas {Boolean(pendientes) && <Insignia tono="ambar">{pendientes}</Insignia>}
          </Link>
          <Link href="/avances" className="rounded px-2 py-1.5 hover:bg-slate-100">Avances</Link>
          <Link href="/equipo" className="rounded px-2 py-1.5 hover:bg-slate-100">Abogados y equipo</Link>
          <Link href="/bufete" className="rounded px-2 py-1.5 hover:bg-slate-100">Perfil del bufete</Link>
          {esCliente && <Link href="/portal" className="rounded px-2 py-1.5 text-slate-500 hover:bg-slate-100">Mis casos como cliente</Link>}
        </nav>
        <div className="mt-auto border-t border-slate-200 pt-4 text-xs text-slate-500">
          <div className="truncate">{email}</div>
          <div>{etiqueta(ROLES_MIEMBRO, estudio.rol)}</div>
          <form action={cerrarSesion}>
            <button type="submit" className="mt-2 underline">Cerrar sesión</button>
          </form>
        </div>
    </>
  );
}
