import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonEnviar } from "@/components/boton-enviar";
import { Consultas, type Consulta } from "@/components/consultas";
import { DocumentosCaso } from "@/components/documentos-caso";
import { AreaTexto, Aviso, Campo, Dato, Insignia, Tarjeta } from "@/components/ui";
import { ESTADOS_EXPEDIENTE, MATERIAS, TIPOS_ACTUACION, etiqueta, fecha } from "@/lib/catalogos";
import { documentosDeCaso } from "@/lib/documentos";
import { miCaso } from "@/lib/portal";
import { requerirUsuario } from "@/lib/sesion";
import { crearConsulta, escribirEnConsulta, revisarDocumento, subirDocumento } from "../../actions";

type Actuacion = { id: string; tipo: string; fecha: string; descripcion: string };

export default async function CasoDelCliente({ params, searchParams }: PageProps<"/portal/casos/[id]">) {
  const { id } = await params;
  const { error } = (await searchParams) as Record<string, string | undefined>;
  const { supabase } = await requerirUsuario();
  const caso = await miCaso(supabase, id);
  if (!caso) notFound();
  const asesoria = caso.tipo === "asesoria";

  const [{ data: actuaciones }, { data: consultas }, documentos] = await Promise.all([
    supabase.rpc("portal_actuaciones", { p_expediente_id: id }),
    supabase.rpc("consultas_de_expediente", { p_expediente_id: id }),
    documentosDeCaso(supabase, id),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/portal" className="text-sm text-slate-600 underline">Mis casos</Link>
        <div className="mt-2 text-xs uppercase tracking-wide text-slate-500">{asesoria ? "Asesoría" : "Juicio"}</div>
        <div className="mt-3 flex items-start justify-between gap-3">
          <h1 className="min-w-0 break-words text-2xl font-semibold">{caso.titulo}</h1>
          <Insignia tono={caso.estado === "abierto" ? "verde" : caso.estado === "suspendido" ? "ambar" : "gris"}>
            {etiqueta(ESTADOS_EXPEDIENTE, caso.estado)}
          </Insignia>
        </div>
      </div>
      <Aviso error={error} />

      <Tarjeta>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Dato etiqueta="Materia">{etiqueta(MATERIAS, caso.materia)}</Dato>
          {!asesoria && <Dato etiqueta="Etapa">{caso.etapa_nombre}</Dato>}
          <Dato etiqueta="Inicio">{fecha(caso.fecha_inicio)}</Dato>
          <Dato etiqueta="Estudio">{caso.estudio_nombre}</Dato>
          <Dato etiqueta="Abogados">{caso.abogados.join(", ")}</Dato>
          {!asesoria && <Dato etiqueta="Juzgado">{caso.juzgado_nombre}</Dato>}
          {caso.nurej && <Dato etiqueta="NUREJ">{caso.nurej}</Dato>}
          {caso.numero_caso_fiscal && <Dato etiqueta="Caso fiscal">{caso.numero_caso_fiscal}</Dato>}
        </dl>
      </Tarjeta>

      <Tarjeta titulo={asesoria ? "Avance del asunto" : "Avance del caso"}>
        <ol className="space-y-4">
          {((actuaciones ?? []) as Actuacion[]).map((a) => (
            <li key={a.id} className="border-l-2 border-slate-200 pl-4">
              <div className="text-xs text-slate-500">{fecha(a.fecha)} · {etiqueta(TIPOS_ACTUACION, a.tipo)}</div>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{a.descripcion}</p>
            </li>
          ))}
          {(actuaciones ?? []).length === 0 && <li className="text-sm text-slate-500">Tu abogado aún no publicó novedades.</li>}
        </ol>
      </Tarjeta>

      <Tarjeta titulo="Consultas a tu abogado">
        <Consultas consultas={(consultas ?? []) as Consulta[]} lado="cliente" expedienteId={id} responder={escribirEnConsulta} />
        <form action={crearConsulta} className="mt-4 space-y-3 rounded-md bg-slate-50 p-3">
          <input type="hidden" name="expediente_id" value={id} />
          <Campo etiqueta="Asunto" nombre="asunto" requerido maxLength={200} placeholder="Ej.: fecha de audiencia" />
          <AreaTexto etiqueta="Tu consulta" nombre="mensaje" requerido maxLength={5000} />
          <BotonEnviar enviando="Enviando…">Enviar consulta</BotonEnviar>
        </form>
      </Tarjeta>

      <Tarjeta titulo={asesoria ? "Contratos y documentos" : "Documentos"}>
        <DocumentosCaso documentos={documentos} lado="cliente" expedienteId={id} subir={subirDocumento} responderRevision={revisarDocumento} />
      </Tarjeta>
    </div>
  );
}
