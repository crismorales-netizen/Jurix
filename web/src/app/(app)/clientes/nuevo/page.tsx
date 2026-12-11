import Link from "next/link";
import { Aviso, Boton, Campo, Selector, Tarjeta, Titulo } from "@/components/ui";
import { ESTADOS_CLIENTE, TIPOS_SOCIETARIOS } from "@/lib/catalogos";
import { obtenerContexto } from "@/lib/sesion";
import { crearCliente } from "../actions";

export default async function NuevoCliente({ searchParams }: PageProps<"/clientes/nuevo">) {
  const { tipo, error } = (await searchParams) as Record<string, string | undefined>;
  const juridica = tipo === "juridica";
  const { supabase } = await obtenerContexto();
  const { data: departamentos } = await supabase.from("departamentos").select("id, codigo, nombre").order("id");
  const deptos = (departamentos ?? []).map((d) => [String(d.id), `${d.codigo} – ${d.nombre}`] as [string, string]);

  const pestana = (activa: boolean) =>
    `rounded-md px-3 py-1.5 text-sm ${activa ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-700"}`;

  return (
    <div className="max-w-3xl">
      <Titulo>Nuevo cliente</Titulo>
      <div className="mb-4 flex gap-2">
        <Link href="/clientes/nuevo?tipo=natural" className={pestana(!juridica)}>Persona natural</Link>
        <Link href="/clientes/nuevo?tipo=juridica" className={pestana(juridica)}>Persona jurídica</Link>
      </div>
      <Aviso error={error} />
      <form action={crearCliente} className="space-y-6">
        <input type="hidden" name="tipo" value={juridica ? "juridica" : "natural"} />
        {juridica ? (
          <Tarjeta titulo="Datos de la empresa">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><Campo etiqueta="Razón social" nombre="razon_social" requerido /></div>
              <Campo etiqueta="NIT" nombre="nit" inputMode="numeric" />
              <Campo etiqueta="Matrícula SEPREC" nombre="matricula_seprec" />
              <Selector etiqueta="Tipo societario" nombre="tipo_societario" opciones={TIPOS_SOCIETARIOS} vacio="Selecciona" />
            </div>
          </Tarjeta>
        ) : (
          <Tarjeta titulo="Datos personales">
            <div className="grid grid-cols-3 gap-4">
              <Campo etiqueta="Nombres" nombre="nombres" requerido />
              <Campo etiqueta="Apellido paterno" nombre="apellido_paterno" />
              <Campo etiqueta="Apellido materno" nombre="apellido_materno" />
              <Selector etiqueta="Documento" nombre="tipo_documento" opciones={{ CI: "CI", CE: "Carnet de extranjero", pasaporte: "Pasaporte" }} />
              <Campo etiqueta="Número" nombre="numero_documento" />
              <Campo etiqueta="Complemento" nombre="complemento" ayuda="Solo si el CI lo tiene" />
              <Selector etiqueta="Expedido en" nombre="expedido_departamento_id" opciones={deptos} vacio="—" />
              <Campo etiqueta="CI vence el" nombre="documento_vence_en" type="date" />
              <Campo etiqueta="Fecha de nacimiento" nombre="fecha_nacimiento" type="date" />
              <Selector
                etiqueta="Estado civil"
                nombre="estado_civil"
                vacio="—"
                opciones={{ soltero: "Soltero(a)", casado: "Casado(a)", divorciado: "Divorciado(a)", viudo: "Viudo(a)", union_libre: "Unión libre" }}
              />
              <Campo etiqueta="Profesión u ocupación" nombre="profesion" />
            </div>
          </Tarjeta>
        )}
        <Tarjeta titulo="Contacto">
          <div className="grid grid-cols-2 gap-4">
            <Campo etiqueta="Email" nombre="email" type="email" />
            <Campo etiqueta="Teléfono" nombre="telefono" type="tel" placeholder="+591 7…" />
            <div className="col-span-2"><Campo etiqueta="Dirección" nombre="direccion" /></div>
          </div>
        </Tarjeta>
        <Tarjeta titulo="Relación con el estudio">
          <div className="grid grid-cols-2 gap-4">
            <Selector etiqueta="Estado" nombre="estado" opciones={ESTADOS_CLIENTE} defaultValue="activo" />
            <Campo etiqueta="Origen" nombre="origen" placeholder="Referido, web, redes…" />
            <Campo etiqueta="NIT para facturar" nombre="nit_facturacion" />
            <Campo etiqueta="Razón social para facturar" nombre="razon_social_facturacion" />
          </div>
        </Tarjeta>
        <div className="flex gap-2">
          <Boton type="submit">Guardar y abrir kárdex</Boton>
          <Link href="/clientes" className="px-4 py-2 text-sm text-slate-600">Cancelar</Link>
        </div>
      </form>
    </div>
  );
}
