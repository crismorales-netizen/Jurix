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
  corporativo: "Corporativo y societario",
  contractual: "Contratos",
  tributario: "Tributario",
  inmobiliario: "Inmobiliario",
  propiedad_intelectual: "Propiedad intelectual",
} as const;

export const TIPOS_EXPEDIENTE = {
  judicial: "Juicio",
  asesoria: "Asesoría",
} as const;

/** Materias que se ofrecen al crear un juicio o un asunto de asesoría. */
export const MATERIAS_JUDICIALES = {
  civil: MATERIAS.civil,
  penal: MATERIAS.penal,
  familiar: MATERIAS.familiar,
  laboral: MATERIAS.laboral,
  comercial: MATERIAS.comercial,
  administrativo: MATERIAS.administrativo,
  constitucional: MATERIAS.constitucional,
  agroambiental: MATERIAS.agroambiental,
  tributario: MATERIAS.tributario,
} as const;

export const MATERIAS_ASESORIA = {
  laboral: "Laboral y RRHH",
  corporativo: MATERIAS.corporativo,
  contractual: MATERIAS.contractual,
  comercial: MATERIAS.comercial,
  tributario: MATERIAS.tributario,
  inmobiliario: MATERIAS.inmobiliario,
  propiedad_intelectual: MATERIAS.propiedad_intelectual,
  administrativo: MATERIAS.administrativo,
  civil: "Civil (sucesiones, familia, otros)",
} as const;

export const CATEGORIAS_DOCUMENTO = {
  contrato: "Contrato",
  contrato_trabajo: "Contrato de trabajo",
  acuerdo: "Acuerdo",
  convenio: "Convenio",
  reglamento_interno: "Reglamento interno",
  politica: "Política interna",
  acta: "Acta",
  poder: "Poder",
  memorandum: "Memorándum",
  informe_legal: "Informe legal",
  escrito: "Escrito judicial",
  otro: "Otro",
} as const;

export const ESTADOS_REVISION = {
  sin_revision: "Borrador",
  en_revision_cliente: "En revisión del cliente",
  cambios_solicitados: "Cambios solicitados",
  aprobado: "Aprobado",
  firmado: "Firmado",
} as const;

export const ACCIONES_REVISION = {
  enviado: "Enviado a revisión",
  aprobado: "Aprobado",
  cambios_solicitados: "Pidió cambios",
  firmado: "Firmado",
  reabierto: "Vuelto a borrador",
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

/** Fecha ISO (AAAA-MM-DD) de dentro de `dias` días (0 = hoy). */
export function fechaEnDias(dias: number): string {
  return new Date(Date.now() + dias * 86400000).toISOString().slice(0, 10);
}
