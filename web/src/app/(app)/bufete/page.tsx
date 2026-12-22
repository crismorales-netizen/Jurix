import { Aviso, Boton, Campo, Dato, Tarjeta, Titulo, Selector } from "@/components/ui";
import { obtenerContexto } from "@/lib/sesion";
import { guardarBufete } from "./actions";

export default async function PaginaBufete({ searchParams }: PageProps<"/bufete">) {
  const { error } = (await searchParams) as Record<string, string | undefined>;
  const { supabase, estudio, esAdmin } = await obtenerContexto();
  const [{ data: b }, { data: departamentos }] = await Promise.all([
    supabase.from("estudios").select("*, departamentos(nombre)").eq("id", estudio.id).single(),
    supabase.from("departamentos").select("id, nombre").order("nombre"),
  ]);
  if (!b) return null;

  if (!esAdmin) {
    return (
      <div className="max-w-2xl">
        <Titulo>{b.razon_social}</Titulo>
        <Tarjeta>
          <dl className="grid grid-cols-2 gap-4">
            <Dato etiqueta="Nombre comercial">{b.nombre_comercial}</Dato>
            <Dato etiqueta="NIT">{b.nit}</Dato>
            <Dato etiqueta="Departamento">{(b.departamentos as { nombre: string } | null)?.nombre}</Dato>
            <Dato etiqueta="Dirección">{b.direccion}</Dato>
          </dl>
        </Tarjeta>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <Titulo>Perfil del bufete</Titulo>
      <Aviso error={error} />
      <form action={guardarBufete} className="space-y-6">
        <Tarjeta titulo="Datos">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2"><Campo etiqueta="Razón social" nombre="razon_social" requerido defaultValue={b.razon_social} /></div>
            <Campo etiqueta="Nombre comercial" nombre="nombre_comercial" defaultValue={b.nombre_comercial ?? ""} />
            <Campo etiqueta="NIT" nombre="nit" defaultValue={b.nit ?? ""} />
            <Selector
              etiqueta="Departamento"
              nombre="departamento_id"
              vacio="—"
              defaultValue={b.departamento_id ? String(b.departamento_id) : ""}
              opciones={(departamentos ?? []).map((d) => [String(d.id), d.nombre])}
            />
            <Campo etiqueta="Dirección" nombre="direccion" defaultValue={b.direccion ?? ""} />
          </div>
        </Tarjeta>
        <Tarjeta titulo="Quién ve cada caso">
          <div className="space-y-3 text-sm">
            <label className="flex gap-2">
              <input type="radio" name="visibilidad_expedientes" value="asignados" defaultChecked={b.visibilidad_expedientes !== "todos"} />
              <span>
                <b>Solo los asignados.</b> Cada abogado y asistente ve los casos donde es responsable o está asignado.
                Puede ver la ficha y el kárdex de todos los clientes, pero no los casos de un colega. La gerencia
                (administradores y socios) ve todo.
              </span>
            </label>
            <label className="flex gap-2">
              <input type="radio" name="visibilidad_expedientes" value="todos" defaultChecked={b.visibilidad_expedientes === "todos"} />
              <span><b>Toda la firma.</b> Cualquier miembro ve los casos que no están marcados como reservados.</span>
            </label>
          </div>
        </Tarjeta>
        <Boton type="submit">Guardar</Boton>
      </form>
    </div>
  );
}
