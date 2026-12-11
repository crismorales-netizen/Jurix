import Link from "next/link";
import { AreaTexto, Aviso, Boton, Campo, Selector, Tarjeta, Titulo } from "@/components/ui";
import { MATERIAS, ROLES_CLIENTE } from "@/lib/catalogos";
import { obtenerContexto } from "@/lib/sesion";
import { crearExpediente } from "../actions";

export default async function NuevoExpediente({ searchParams }: PageProps<"/expedientes/nuevo">) {
  const { cliente, error } = (await searchParams) as Record<string, string | undefined>;
  const { supabase, estudio, usuarioId } = await obtenerContexto();

  const [{ data: clientes }, { data: juzgados }, { data: etapas }, { data: miembros }] = await Promise.all([
    supabase
      .from("clientes")
      .select("id, personas!inner(nombre_mostrar)")
      .eq("estudio_id", estudio.id)
      .is("eliminado_en", null)
      .order("creado_en", { ascending: false })
      .limit(500),
    supabase.from("juzgados").select("id, nombre, departamentos(codigo)").eq("activo", true).order("nombre"),
    supabase.from("etapas_procesales").select("id, materia, nombre").order("materia").order("orden"),
    supabase.from("membresias").select("usuario_id, perfiles!membresias_usuario_id_fkey!inner(nombre_completo, email)").eq("estudio_id", estudio.id).eq("activo", true),
  ]);

  const opcionesClientes = (clientes ?? []).map((c) => [c.id, (c.personas as unknown as { nombre_mostrar: string }).nombre_mostrar] as [string, string]);
  const opcionesJuzgados = (juzgados ?? []).map((j) => {
    const d = j.departamentos as unknown as { codigo: string } | null;
    return [j.id, d ? `${j.nombre} (${d.codigo})` : j.nombre] as [string, string];
  });
  const opcionesEtapas = (etapas ?? []).map((e) => [String(e.id), `${MATERIAS[e.materia as keyof typeof MATERIAS] ?? e.materia} – ${e.nombre}`] as [string, string]);
  const opcionesMiembros = (miembros ?? []).map((m) => {
    const p = m.perfiles as unknown as { nombre_completo: string | null; email: string };
    return [m.usuario_id, p.nombre_completo ?? p.email] as [string, string];
  });

  if (opcionesClientes.length === 0) {
    return (
      <div className="max-w-xl">
        <Titulo>Nuevo expediente</Titulo>
        <p className="text-sm text-slate-600">
          Primero registra al cliente. <Link href="/clientes/nuevo" className="underline">Crear cliente</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <Titulo>Nuevo expediente</Titulo>
      <Aviso error={error} />
      <form action={crearExpediente} className="space-y-6">
        <Tarjeta titulo="Caso">
          <div className="grid grid-cols-2 gap-4">
            <Selector etiqueta="Cliente" nombre="cliente_id" opciones={opcionesClientes} requerido vacio="Selecciona" defaultValue={cliente ?? ""} />
            <Selector etiqueta="Rol del cliente" nombre="rol_cliente" opciones={ROLES_CLIENTE} vacio="—" />
            <div className="col-span-2"><Campo etiqueta="Título" nombre="titulo" requerido placeholder="Pérez c/ Constructora Illimani – resolución de contrato" /></div>
            <Selector etiqueta="Materia" nombre="materia" opciones={MATERIAS} requerido vacio="Selecciona" />
            <Campo etiqueta="Tipo de proceso" nombre="tipo_proceso" placeholder="Ordinario, ejecutivo, monitorio…" />
            <Campo etiqueta="Fecha de inicio" nombre="fecha_inicio" type="date" />
            <Selector etiqueta="Responsable" nombre="responsable_id" opciones={opcionesMiembros} defaultValue={usuarioId} />
          </div>
        </Tarjeta>
        <Tarjeta titulo="Datos judiciales">
          <div className="grid grid-cols-2 gap-4">
            <Campo etiqueta="NUREJ" nombre="nurej" inputMode="numeric" ayuda="Número Único de Registro Judicial" />
            <Campo etiqueta="Número de caso fiscal" nombre="numero_caso_fiscal" ayuda="Para causas penales en etapa preliminar o preparatoria" />
            <Selector
              etiqueta="Juzgado o tribunal"
              nombre="juzgado_id"
              opciones={opcionesJuzgados}
              vacio={opcionesJuzgados.length ? "Sin asignar" : "Catálogo vacío por ahora"}
            />
            <Selector etiqueta="Etapa procesal" nombre="etapa_procesal_id" opciones={opcionesEtapas} vacio="—" />
            <Campo etiqueta="Cuantía" nombre="cuantia" inputMode="decimal" placeholder="0,00" />
            <Selector etiqueta="Moneda" nombre="moneda" opciones={{ BOB: "Bolivianos (Bs)", USD: "Dólares (USD)" }} />
          </div>
        </Tarjeta>
        <Tarjeta>
          <div className="space-y-4">
            <AreaTexto etiqueta="Resumen" nombre="resumen" />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="reservado" /> Reservado: solo lo ven el responsable, su equipo y los socios
            </label>
          </div>
        </Tarjeta>
        <div className="flex gap-2">
          <Boton type="submit">Crear expediente</Boton>
          <Link href="/expedientes" className="px-4 py-2 text-sm text-slate-600">Cancelar</Link>
        </div>
      </form>
    </div>
  );
}
