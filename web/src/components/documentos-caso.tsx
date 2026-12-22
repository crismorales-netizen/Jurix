import { BotonEnviar } from "@/components/boton-enviar";
import { CampoArchivo } from "@/components/campo-archivo";
import { Campo, Insignia } from "@/components/ui";
import { fecha } from "@/lib/catalogos";
import type { DocumentoCaso } from "@/lib/documentos";

type Accion = (form: FormData) => Promise<void>;

/** Indica si el cliente ve un elemento y permite cambiarlo. */
export function VisibilidadCliente({
  expedienteId,
  campo,
  valor,
  visible,
  accion,
  puedeEditar,
}: {
  expedienteId: string;
  campo: string;
  valor: string;
  visible: boolean;
  accion: Accion;
  puedeEditar: boolean;
}) {
  const texto = visible ? "Lo ve el cliente" : "Solo el estudio";
  if (!puedeEditar) return <span className="text-xs text-slate-500">{texto}</span>;
  return (
    <form action={accion} className="flex items-center gap-1 text-xs text-slate-500">
      <input type="hidden" name="expediente_id" value={expedienteId} />
      <input type="hidden" name={campo} value={valor} />
      <input type="hidden" name="visible" value={visible ? "no" : "si"} />
      <span>{texto} ·</span>
      <button type="submit" className="underline">{visible ? "Ocultar" : "Mostrar"}</button>
    </form>
  );
}

function tamano(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Documentos de un caso, para el cliente o para el estudio. */
export function DocumentosCaso({
  documentos,
  lado,
  expedienteId,
  subir,
  quitar,
  cambiarVisibilidad,
}: {
  documentos: DocumentoCaso[];
  lado: "cliente" | "estudio";
  expedienteId: string;
  subir?: Accion;
  quitar?: Accion;
  cambiarVisibilidad?: Accion;
}) {
  return (
    <>
      <ul className="divide-y divide-slate-100 text-sm">
        {documentos.map((d) => (
          <li key={d.id} className="flex items-start justify-between gap-3 py-2">
            <div className="min-w-0">
              {d.url ? (
                <a href={d.url} target="_blank" rel="noreferrer" className="break-words font-medium underline">{d.titulo}</a>
              ) : (
                <span className="break-words font-medium">{d.titulo}</span>
              )}
              <div className="text-xs text-slate-500">{fecha(d.creado_en)} · {tamano(d.tamano_bytes)}</div>
              {cambiarVisibilidad && !d.de_cliente && (
                <VisibilidadCliente
                  expedienteId={expedienteId}
                  campo="documento_id"
                  valor={d.id}
                  visible={d.visible_cliente}
                  accion={cambiarVisibilidad}
                  puedeEditar={Boolean(subir)}
                />
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {d.de_cliente && <Insignia tono="azul">{lado === "cliente" ? "Lo subiste tú" : "Del cliente"}</Insignia>}
              {quitar && (
                <form action={quitar}>
                  <input type="hidden" name="expediente_id" value={expedienteId} />
                  <input type="hidden" name="documento_id" value={d.id} />
                  <button type="submit" className="text-xs text-slate-400 hover:text-red-600">Quitar</button>
                </form>
              )}
            </div>
          </li>
        ))}
        {documentos.length === 0 && <li className="py-2 text-slate-500">Aún no hay documentos.</li>}
      </ul>
      {subir && (
        <form action={subir} className="mt-4 space-y-3 rounded-md bg-slate-50 p-3">
          <input type="hidden" name="expediente_id" value={expedienteId} />
          <Campo etiqueta="Nombre del documento" nombre="titulo" maxLength={300} placeholder="Ej.: contrato de alquiler" />
          <CampoArchivo />
          {lado === "estudio" && (
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" name="visible_cliente" /> Compartir con el cliente
            </label>
          )}
          <BotonEnviar enviando="Subiendo…">Subir documento</BotonEnviar>
        </form>
      )}
    </>
  );
}
