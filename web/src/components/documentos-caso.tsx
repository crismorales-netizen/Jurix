import { BotonEnviar } from "@/components/boton-enviar";
import { CampoArchivo } from "@/components/campo-archivo";
import { Campo, Insignia, Selector } from "@/components/ui";
import { ACCIONES_REVISION, CATEGORIAS_DOCUMENTO, ESTADOS_REVISION, etiqueta, fecha, fechaEnDias, fechaHora } from "@/lib/catalogos";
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
  revisar,
  responderRevision,
  camposAsesoria = false,
}: {
  documentos: DocumentoCaso[];
  lado: "cliente" | "estudio";
  expedienteId: string;
  subir?: Accion;
  quitar?: Accion;
  cambiarVisibilidad?: Accion;
  /** Estudio: enviar a revisión, marcar firmado o volver a borrador. */
  revisar?: Accion;
  /** Cliente: aprobar o pedir cambios. */
  responderRevision?: Accion;
  /** Muestra categoría, contraparte y vencimiento al subir (asuntos de asesoría). */
  camposAsesoria?: boolean;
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
              <div className="text-xs text-slate-500">
                {d.categoria !== "otro" && `${etiqueta(CATEGORIAS_DOCUMENTO, d.categoria)} · `}
                {d.contraparte && `con ${d.contraparte} · `}
                {fecha(d.creado_en)} · {tamano(d.tamano_bytes)}
                {d.fecha_firma && ` · firmado ${fecha(d.fecha_firma)}`}
              </div>
              {d.vence_en && <AvisoVencimiento iso={d.vence_en} />}
              <HistorialRevision documento={d} lado={lado} />
              {revisar && !d.de_cliente && <AccionesEstudio documento={d} expedienteId={expedienteId} accion={revisar} />}
              {responderRevision && d.estado_revision === "en_revision_cliente" && (
                <AccionesCliente documento={d} expedienteId={expedienteId} accion={responderRevision} />
              )}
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
              {d.estado_revision !== "sin_revision" && (
                <Insignia tono={TONO_REVISION[d.estado_revision] ?? "gris"}>
                  {lado === "cliente" && d.estado_revision === "en_revision_cliente" ? "Espera tu revisión" : etiqueta(ESTADOS_REVISION, d.estado_revision)}
                </Insignia>
              )}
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
          {lado === "estudio" && camposAsesoria && (
            <div className="grid grid-cols-3 gap-2">
              <Selector etiqueta="Tipo de documento" nombre="categoria" opciones={CATEGORIAS_DOCUMENTO} defaultValue="contrato" />
              <Campo etiqueta="Contraparte" nombre="contraparte" maxLength={300} placeholder="Ej.: proveedor, trabajador" />
              <Campo etiqueta="Vence el" nombre="vence_en" type="date" />
            </div>
          )}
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

const TONO_REVISION: Record<string, "gris" | "verde" | "ambar" | "rojo" | "azul"> = {
  en_revision_cliente: "azul",
  cambios_solicitados: "ambar",
  aprobado: "verde",
  firmado: "verde",
};

function AvisoVencimiento({ iso }: { iso: string }) {
  const hoy = fechaEnDias(0);
  const en60 = fechaEnDias(60);
  const tono = iso < hoy ? "rojo" : iso <= en60 ? "ambar" : "gris";
  return (
    <div className="mt-1">
      <Insignia tono={tono}>{iso < hoy ? `Venció el ${fecha(iso)}` : `Vence el ${fecha(iso)}`}</Insignia>
    </div>
  );
}

function HistorialRevision({ documento, lado }: { documento: DocumentoCaso; lado: "cliente" | "estudio" }) {
  if (documento.revisiones.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1 border-l-2 border-slate-200 pl-3 text-xs">
      {documento.revisiones.map((r) => (
        <li key={r.id}>
          <span className="text-slate-500">
            {fechaHora(r.creado_en)} · {r.de_cliente ? (lado === "cliente" ? "Tú" : r.autor ?? "Cliente") : r.autor ?? "Estudio"} ·{" "}
          </span>
          <span className="font-medium">{etiqueta(ACCIONES_REVISION, r.accion)}</span>
          {r.comentario && <p className="whitespace-pre-wrap break-words text-slate-700">{r.comentario}</p>}
        </li>
      ))}
    </ul>
  );
}

function AccionesEstudio({ documento, expedienteId, accion }: { documento: DocumentoCaso; expedienteId: string; accion: Accion }) {
  const estado = documento.estado_revision;
  const puedeEnviar = estado === "sin_revision" || estado === "cambios_solicitados";
  return (
    <div className="mt-2 flex flex-wrap items-end gap-2">
      {puedeEnviar && (
        <form action={accion} className="flex flex-1 items-center gap-2">
          <input type="hidden" name="expediente_id" value={expedienteId} />
          <input type="hidden" name="documento_id" value={documento.id} />
          <input type="hidden" name="accion" value="enviado" />
          <input name="comentario" maxLength={5000} placeholder="Mensaje para el cliente (opcional)" className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-xs" />
          <button type="submit" className="whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-xs text-white">Enviar a revisión</button>
        </form>
      )}
      {estado !== "firmado" && (
        <form action={accion}>
          <input type="hidden" name="expediente_id" value={expedienteId} />
          <input type="hidden" name="documento_id" value={documento.id} />
          <input type="hidden" name="accion" value="firmado" />
          <button type="submit" className="text-xs underline">Marcar firmado</button>
        </form>
      )}
      {estado !== "sin_revision" && (
        <form action={accion}>
          <input type="hidden" name="expediente_id" value={expedienteId} />
          <input type="hidden" name="documento_id" value={documento.id} />
          <input type="hidden" name="accion" value="reabierto" />
          <button type="submit" className="text-xs text-slate-500 underline">Volver a borrador</button>
        </form>
      )}
    </div>
  );
}

function AccionesCliente({ documento, expedienteId, accion }: { documento: DocumentoCaso; expedienteId: string; accion: Accion }) {
  return (
    <div className="mt-2 space-y-2 rounded-md bg-sky-50 p-3">
      <p className="text-xs text-sky-900">Tu abogado espera tu revisión. Ábrelo, y apruébalo o indica qué cambiar.</p>
      <form action={accion} className="flex gap-2">
        <input type="hidden" name="expediente_id" value={expedienteId} />
        <input type="hidden" name="documento_id" value={documento.id} />
        <input type="hidden" name="decision" value="aprobado" />
        <BotonEnviar enviando="Aprobando…">Aprobar</BotonEnviar>
      </form>
      <form action={accion} className="space-y-2">
        <input type="hidden" name="expediente_id" value={expedienteId} />
        <input type="hidden" name="documento_id" value={documento.id} />
        <input type="hidden" name="decision" value="cambios_solicitados" />
        <textarea name="comentario" required maxLength={5000} rows={2} placeholder="¿Qué necesitas cambiar?" className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <button type="submit" className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm">Pedir cambios</button>
      </form>
    </div>
  );
}
