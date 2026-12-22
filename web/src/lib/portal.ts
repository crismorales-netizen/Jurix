import type { SupabaseClient } from "@supabase/supabase-js";

/** Caso tal como lo ve el cliente (función portal_mis_casos). */
export type CasoPortal = {
  id: string;
  estudio_id: string;
  estudio_nombre: string;
  cliente_nombre: string;
  codigo_interno: string;
  titulo: string;
  materia: string;
  tipo_proceso: string | null;
  estado: string;
  nurej: string | null;
  numero_caso_fiscal: string | null;
  juzgado_nombre: string | null;
  etapa_nombre: string | null;
  fecha_inicio: string;
  abogados: string[];
  ultima_novedad: string | null;
  consultas_respondidas: number;
  tipo: "judicial" | "asesoria";
  documentos_por_revisar: number;
};

export async function misCasos(supabase: SupabaseClient): Promise<CasoPortal[]> {
  const { data, error } = await supabase.rpc("portal_mis_casos");
  if (error) throw new Error(error.message);
  return (data ?? []) as CasoPortal[];
}

/** Un caso del cliente, o null si no existe o no es suyo. */
export async function miCaso(supabase: SupabaseClient, id: string): Promise<CasoPortal | null> {
  const { data } = await supabase.rpc("portal_mis_casos", { p_expediente_id: id });
  return ((data ?? []) as CasoPortal[])[0] ?? null;
}
