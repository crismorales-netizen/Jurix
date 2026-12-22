"use client";

import { MAX_BYTES_ARCHIVO, TIPOS_ARCHIVO } from "@/lib/catalogos";

/** Selector de archivo que avisa antes de enviar si supera el tamaño permitido. */
export function CampoArchivo() {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">Archivo</span>
      <input
        type="file"
        name="archivo"
        required
        accept={Object.keys(TIPOS_ARCHIVO).join(",")}
        onChange={(e) => {
          const grande = (e.target.files?.[0]?.size ?? 0) > MAX_BYTES_ARCHIVO;
          e.target.setCustomValidity(grande ? "El archivo supera 10 MB." : "");
          e.target.reportValidity();
        }}
        className="w-full text-sm file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-white file:px-3 file:py-2 file:text-sm"
      />
      <span className="mt-1 block text-xs text-slate-500">PDF, foto o Word, hasta 10 MB</span>
    </label>
  );
}
