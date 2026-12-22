import Link from "next/link";
import { notFound } from "next/navigation";
import { AccesoPortal } from "@/components/acceso-portal";
import { Kardex, type DocumentoKardex } from "@/components/kardex";
import { Notas, type Nota } from "@/components/notas";
import { Aviso, Dato, EnlaceBoton, Insignia, Tarjeta, Titulo } from "@/components/ui";
import { ESTADOS_CLIENTE, ESTADOS_EXPEDIENTE, MATERIAS, TIPOS_SOCIETARIOS, etiqueta, fecha } from "@/lib/catalogos";
import { obtenerContexto } from "@/lib/sesion";
import { agregarNotaCliente } from "../actions";

type Telefono = { numero: string };
type Direccion = { texto: string };

export default async function DetalleCliente({ params, searchParams }: PageProps<"/clientes/[id]">) {
  const { id } = await params;
  const { error } = (await searchParams) as Record<string, string | undefined>;
  const { supabase, estudio, puedeEditar } = await obtenerContexto();

  const { data: cliente } = await supabase
    .from("clientes")
    .select("*, personas!inner(*, departamentos(codigo))")
    .eq("id", id)
    .eq("estudio_id", estudio.id)
    .maybeSingle();
  if (!cliente) notFound();
  const p = cliente.personas;

  const [{ data: expedientes }, { data: notas }, { data: docs }, { data: accesos }] = await Promise.all([
    supabase
      .from("expedientes")
      .select("id, codigo_interno, titulo, materia, estado, nurej, tipo")
      .eq("cliente_id", id)
      .is("eliminado_en", null)
      .order("fecha_inicio", { ascending: false }),
    supabase
      .from("notas")
      .select("id, contenido, privada, creado_en, perfiles(nombre_completo, email)")
      .eq("cliente_id", id)
      .is("eliminado_en", null)
      .order("creado_en", { ascending: false }),
    supabase
      .from("cliente_documentos")
      .select("id, tipo, titulo, mime, tamano_bytes, vence_en, creado_en, storage_path")
      .eq("cliente_id", id)
      .is("eliminado_en", null)
      .order("creado_en", { ascending: false }),
    supabase
      .from("portal_accesos")
      .select("id, email, expira_en, aceptado_en")
      .eq("cliente_id", id)
      .is("revocado_en", null)
      .order("creado_en"),
  ]);

  // URLs firmadas de 10 minutos: el bucket es privado.
  const rutas = [...(p.foto_path ? [p.foto_path as string] : []), ...(docs ?? []).map((d) => d.storage_path as string)];
  const firmadas = new Map<string, string>();
  if (rutas.length) {
    const { data: urls } = await supabase.storage.from("kardex").createSignedUrls(rutas, 600);
    (urls ?? []).forEach((u) => u.path && u.signedUrl && firmadas.set(u.path, u.signedUrl));
  }
  const documentos: DocumentoKardex[] = (docs ?? []).map((d) => ({ ...d, url: firmadas.get(d.storage_path) ?? null }));

  const telefonos = (p.telefonos as Telefono[]).map((t) => t.numero).join(", ");
  const direcciones = (p.direcciones as Direccion[]).map((d) => d.texto).join("; ");
  const documento = p.numero_documento
    ? `${p.tipo_documento} ${p.numero_documento}${p.complemento ? `-${p.complemento}` : ""}${p.departamentos ? ` ${p.departamentos.codigo}` : ""}`
    : null;

  return (
    <div className="max-w-5xl">
      <Titulo accion={puedeEditar && <span className="flex gap-2">
            <EnlaceBoton href={`/expedientes/nuevo?tipo=judicial&cliente=${id}`}>Nuevo juicio</EnlaceBoton>
            <EnlaceBoton href={`/expedientes/nuevo?tipo=asesoria&cliente=${id}`}>Nuevo asunto de asesoría</EnlaceBoton>
          </span>}>
        {p.nombre_mostrar}{" "}
        <Insignia tono={cliente.estado === "activo" ? "verde" : "gris"}>{etiqueta(ESTADOS_CLIENTE, cliente.estado)}</Insignia>
      </Titulo>
      <Aviso error={error} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Kardex
            clienteId={id}
            esNatural={p.tipo === "natural"}
            fotoUrl={p.foto_path ? firmadas.get(p.foto_path) ?? null : null}
            documentoIdentidad={documento}
            documentoVenceEn={p.documento_vence_en}
            documentos={documentos}
            puedeEditar={puedeEditar}
          />
          <Tarjeta titulo="Datos">
            <dl className="grid grid-cols-2 gap-4">
              {p.tipo === "natural" ? (
                <>
                  <Dato etiqueta="Documento">{documento}</Dato>
                  <Dato etiqueta="Fecha de nacimiento">{fecha(p.fecha_nacimiento)}</Dato>
                  <Dato etiqueta="Estado civil">{p.estado_civil}</Dato>
                  <Dato etiqueta="Profesión">{p.profesion}</Dato>
                </>
              ) : (
                <>
                  <Dato etiqueta="NIT">{p.nit}</Dato>
                  <Dato etiqueta="Matrícula SEPREC">{p.matricula_seprec}</Dato>
                  <Dato etiqueta="Tipo societario">{etiqueta(TIPOS_SOCIETARIOS, p.tipo_societario)}</Dato>
                </>
              )}
              <Dato etiqueta="Email">{p.email}</Dato>
              <Dato etiqueta="Teléfonos">{telefonos}</Dato>
              <Dato etiqueta="Dirección">{direcciones}</Dato>
              <Dato etiqueta="Cliente desde">{fecha(cliente.fecha_alta)}</Dato>
              <Dato etiqueta="Facturar a">
                {[cliente.razon_social_facturacion, cliente.nit_facturacion].filter(Boolean).join(" · ")}
              </Dato>
            </dl>
          </Tarjeta>
          {(["judicial", "asesoria"] as const).map((tipo) => {
            const lista = (expedientes ?? []).filter((e) => e.tipo === tipo);
            return (
              <Tarjeta key={tipo} titulo={tipo === "judicial" ? "Juicios" : "Asesoría y contratos"}>
                <ul className="divide-y divide-slate-100 text-sm">
                  {lista.map((e) => (
                    <li key={e.id} className="flex items-center justify-between py-2">
                      <Link href={`/expedientes/${e.id}`} className="hover:underline">
                        <span className="font-mono text-xs text-slate-500">{e.codigo_interno}</span> {e.titulo}
                      </Link>
                      <span className="flex gap-2">
                        <Insignia>{etiqueta(MATERIAS, e.materia)}</Insignia>
                        <Insignia tono={e.estado === "abierto" ? "verde" : "gris"}>{etiqueta(ESTADOS_EXPEDIENTE, e.estado)}</Insignia>
                      </span>
                    </li>
                  ))}
                  {lista.length === 0 && (
                    <li className="py-2 text-slate-500">{tipo === "judicial" ? "Sin juicios visibles para ti." : "Sin asuntos de asesoría visibles para ti."}</li>
                  )}
                </ul>
              </Tarjeta>
            );
          })}
        </div>
        <div className="space-y-6">
        <AccesoPortal clienteId={id} emailCliente={p.email} accesos={accesos ?? []} puedeEditar={puedeEditar} />
        <Notas
          notas={(notas ?? []) as unknown as Nota[]}
          accion={agregarNotaCliente}
          campoOculto={{ nombre: "cliente_id", valor: id }}
          puedeEditar={puedeEditar}
        />
        </div>
      </div>
    </div>
  );
}
