// Etiquetas en español para los valores codificados de la base de datos.

export const MATERIAS = {
  civil: "Civil",
  penal: "Penal",
  familiar: "Familiar",
  laboral: "Laboral",
  comercial: "Comercial",
  administrativo: "Administrativo",
  constitucional: "Constitucional",
  agroambiental: "Agroambiental",
} as const;

export const ESTADOS_EXPEDIENTE = {
  abierto: "Abierto",
  suspendido: "Suspendido",
  archivado: "Archivado",
  concluido: "Concluido",
} as const;

export const ROLES_CLIENTE = {
  demandante: "Demandante",
  demandado: "Demandado",
  querellante: "Querellante",
  victima: "Víctima",
  imputado: "Imputado",
  tercero: "Tercero",
} as const;

export const ROLES_PARTE = {
  demandante: "Demandante",
  demandado: "Demandado",
  querellante: "Querellante",
  victima: "Víctima",
  imputado: "Imputado",
  testigo: "Testigo",
  perito: "Perito",
  tercero: "Tercero",
  abogado_contrario: "Abogado contrario",
  juez: "Juez",
  fiscal: "Fiscal",
} as const;

export const TIPOS_ACTUACION = {
  escrito: "Escrito",
  decreto: "Decreto",
  auto: "Auto",
  sentencia: "Sentencia",
  notificacion: "Notificación",
  audiencia: "Audiencia",
  diligencia: "Diligencia",
  resolucion_fiscal: "Resolución fiscal",
  otro: "Otro",
} as const;

export const ESTADOS_CLIENTE = {
  prospecto: "Prospecto",
  activo: "Activo",
  inactivo: "Inactivo",
} as const;

export const ESTADOS_CONSULTA = {
  pendiente: "Pendiente",
  respondida: "Respondida",
  cerrada: "Cerrada",
} as const;

export const ROLES_MIEMBRO = {
  administrador: "Administrador",
  socio: "Socio",
  abogado: "Abogado",
  asistente: "Asistente",
  contador: "Contador",
  notario: "Notario",
} as const;

export const TIPOS_SOCIETARIOS = {
  SRL: "S.R.L.",
  SA: "S.A.",
  unipersonal: "Empresa unipersonal",
  sociedad_colectiva: "Sociedad colectiva",
  comandita: "Sociedad en comandita",
  asociacion: "Asociación",
  fundacion: "Fundación",
  otro: "Otro",
} as const;

export function etiqueta<T extends Record<string, string>>(mapa: T, valor: string | null | undefined): string {
  if (!valor) return "—";
  return (mapa as Record<string, string>)[valor] ?? valor;
}

export function esClave<T extends Record<string, string>>(mapa: T, valor: string | null): valor is Extract<keyof T, string> {
  return valor !== null && Object.prototype.hasOwnProperty.call(mapa, valor);
}

/** Fecha y hora en Bolivia. */
export function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-BO", { timeZone: "America/La_Paz", dateStyle: "short", timeStyle: "short" });
}

/** Fecha ISO (AAAA-MM-DD) a formato boliviano DD/MM/AAAA. */
export function fecha(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

export const TIPOS_DOCUMENTO_CLIENTE = {
  ci_anverso: "CI – anverso",
  ci_reverso: "CI – reverso",
  pasaporte: "Pasaporte",
  nit: "Certificado de NIT",
  poder: "Poder",
  testimonio_constitucion: "Testimonio de constitución",
  matricula_seprec: "Matrícula SEPREC",
  certificado_nacimiento: "Certificado de nacimiento",
  certificado_matrimonio: "Certificado de matrimonio",
  comprobante_domicilio: "Comprobante de domicilio",
  otro: "Otro",
} as const;

/** Archivos aceptados en un caso: tipo MIME → extensión. */
export const TIPOS_ARCHIVO = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
} as const;

export const MAX_BYTES_ARCHIVO = 10 * 1024 * 1024;
