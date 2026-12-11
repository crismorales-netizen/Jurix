import { Aviso, Boton, Campo, Selector } from "@/components/ui";
import { requerirUsuario } from "@/lib/sesion";
import { crearEstudio } from "./actions";

export default async function PaginaOnboarding({ searchParams }: PageProps<"/onboarding">) {
  const { error } = (await searchParams) as Record<string, string | undefined>;
  const { supabase } = await requerirUsuario();
  const { data: departamentos } = await supabase.from("departamentos").select("id, nombre").order("nombre");

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold">Crea tu estudio</h1>
        <p className="mb-6 text-sm text-slate-500">
          Si trabajas de forma independiente, crea un estudio a tu nombre. Podrás invitar a tu equipo después.
        </p>
        <Aviso error={error} />
        <form action={crearEstudio} className="space-y-4">
          <Campo etiqueta="Nombre o razón social" nombre="razon_social" requerido />
          <Campo etiqueta="NIT" nombre="nit" inputMode="numeric" />
          <Selector
            etiqueta="Departamento"
            nombre="departamento_id"
            vacio="Selecciona"
            opciones={(departamentos ?? []).map((d) => [String(d.id), d.nombre])}
          />
          <Boton type="submit" className="w-full">Crear estudio</Boton>
        </form>
      </div>
    </main>
  );
}
