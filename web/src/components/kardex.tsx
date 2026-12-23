import { Boton, Insignia, Selector, Tarjeta } from "@/components/ui";
import { TIPOS_DOCUMENTO_CLIENTE, etiqueta, fecha } from "@/lib/catalogos";
import {
  actualizarVencimientoDocumento,
  quitarDocumentoCliente,
  subirDocumentoCliente,
  subirFotoCliente,
} from "@/app/(app)/clientes/kardex-actions";

export type DocumentoKardex = {
  id: string;
  tipo: string;
  titulo: string | null;
  mime: string;
  tamano_bytes: number;
  vence_en: string | null;
  creado_en: string;
  url: string | null;
};

function estadoVencimiento(iso: string | null): { texto: string; tono: "rojo" | "ambar" } | null {
  if (!iso) return null;
  const hoy = new Date().toISOString().slice(0, 10);
  if (iso < hoy) return { texto: "Vencido", tono: "rojo" };
  const en60 = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
  if (iso <= en60) return { texto: "Vence pronto", tono: "ambar" };
  return null;
}

/** Kárdex del cliente: foto, documento de identidad y documentos propios. */
export function Kardex({
  clienteId,
  esNatural,
  fotoUrl,
  documentoIdentidad,
  documentoVenceEn,
  documentos,
  puedeEditar,
}: {
  clienteId: string;
  esNatural: boolean;
  fotoUrl: string | null;
  documentoIdentidad: string | null;
  documentoVenceEn: string | null;
  documentos: DocumentoKardex[];
  puedeEditar: boolean;
}) {
  const vencCI = estadoVencimiento(documentoVenceEn);
  return (
    <Tarjeta titulo="Kárdex">
      <div className="flex gap-6">
        <div className="w-36 shrink-0">
          {fotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL firmada temporal de Storage
            <img src={fotoUrl} alt="Foto del cliente" className="h-44 w-36 rounded-md border border-slate-200 object-cover" />
          ) : (
            <div className="flex h-44 w-36 items-center justify-center rounded-md border border-dashed border-slate-300 text-xs text-slate-400">
              Sin foto
            </div>
          )}
          {puedeEditar && (
            <form action={subirFotoCliente} className="mt-2 space-y-1">
              <input type="hidden" name="cliente_id" value={clienteId} />
              <input type="file" name="foto" accept="image/jpeg,image/png,image/webp" required className="w-full text-xs" />
              <Boton type="submit" variante="secundario" className="w-full px-2 py-1 text-xs">
                {fotoUrl ? "Cambiar foto" : "Subir foto"}
              </Boton>
            </form>
          )}
        </div>

        <div className="flex-1 space-y-4">
          {esNatural && (
            <div className="rounded-md bg-slate-50 p-3 text-sm">
              <div className="text-xs uppercase tracking-wide text-slate-500">Documento de identidad</div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="font-medium">{documentoIdentidad ?? "No registrado"}</span>
                {documentoVenceEn && <span className="text-slate-600">· vence {fecha(documentoVenceEn)}</span>}
                {vencCI && <Insignia tono={vencCI.tono}>{vencCI.texto}</Insignia>}
              </div>
              {puedeEditar && (
                <form action={actualizarVencimientoDocumento} className="mt-2 flex items-center gap-2 text-xs">
                  <input type="hidden" name="cliente_id" value={clienteId} />
                  <label>Vencimiento</label>
                  <input type="date" name="documento_vence_en" defaultValue={documentoVenceEn ?? ""} className="rounded border border-slate-300 px-2 py-1" />
                  <button type="submit" className="underline">Guardar</button>
                </form>
              )}
            </div>
          )}

          <div>
            <div className="mb-2 text-xs uppercase tracking-wide text-slate-500">Documentos del cliente</div>
            <ul className="divide-y divide-slate-100 text-sm">
              {documentos.map((d) => {
                const venc = estadoVencimiento(d.vence_en);
                return (
                  <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                    <div>
                      {d.url ? (
                        <a href={d.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                          {etiqueta(TIPOS_DOCUMENTO_CLIENTE, d.tipo)}
                        </a>
                      ) : (
                        <span className="font-medium">{etiqueta(TIPOS_DOCUMENTO_CLIENTE, d.tipo)}</span>
                      )}
                      <div className="text-xs text-slate-500">
                        {d.titulo} · {d.mime === "application/pdf" ? "PDF" : "Imagen"} · {(d.tamano_bytes / 1024).toFixed(0)} KB
                        {d.vence_en && ` · vence ${fecha(d.vence_en)}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {venc && <Insignia tono={venc.tono}>{venc.texto}</Insignia>}
                      {puedeEditar && (
                        <form action={quitarDocumentoCliente}>
                          <input type="hidden" name="cliente_id" value={clienteId} />
                          <input type="hidden" name="documento_id" value={d.id} />
                          <button type="submit" className="text-xs text-slate-400 hover:text-red-600">Quitar</button>
                        </form>
                      )}
                    </div>
                  </li>
                );
              })}
              {documentos.length === 0 && <li className="py-2 text-slate-500">Aún no hay documentos. Sube la copia digital del CI.</li>}
            </ul>
          </div>

          {puedeEditar && (
            <form action={subirDocumentoCliente} className="grid grid-cols-2 items-end gap-3 rounded-md border border-slate-200 p-3">
              <input type="hidden" name="cliente_id" value={clienteId} />
              <Selector etiqueta="Tipo" nombre="tipo" opciones={TIPOS_DOCUMENTO_CLIENTE} defaultValue={esNatural ? "ci_anverso" : "nit"} />
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Descripción</span>
                <input name="titulo" className="w-full rounded-md border border-slate-300 px-3 py-2" placeholder="Opcional" />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Archivo (JPG, PNG o PDF, hasta 10 MB)</span>
                <input type="file" name="archivo" required accept="image/jpeg,image/png,image/webp,application/pdf" className="w-full text-sm" />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Vence el</span>
                <input type="date" name="vence_en" className="w-full rounded-md border border-slate-300 px-3 py-2" />
              </label>
              <div className="col-span-2"><Boton type="submit">Subir documento</Boton></div>
            </form>
          )}
        </div>
      </div>
    </Tarjeta>
  );
}
