// Acceso a fuentes externas: Europe PMC (metadatos, resumen, texto completo de
// acceso abierto), PubMed E-utilities (artículos similares) y la API de Claude.
import Anthropic from './vendor/anthropic.min.js';

const EPMC = 'https://www.ebi.ac.uk/europepmc/webservices/rest';
const EUTILS = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
const TOOL = '&tool=evidencia-manosalta';

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Error ${r.status} al consultar ${new URL(url).host}`);
  return r.json();
}

const limpiarHTML = (s) => (s || '').replace(/<\/?(h4|p|br)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim();

// Reconoce DOI, PMID, PMCID o texto libre (título)
export function identificar(entrada) {
  const s = entrada.trim();
  const doi = /(10\.\d{4,9}\/[^\s"<>]+)/i.exec(s);
  if (doi) return { tipo: 'doi', valor: doi[1].replace(/[.,;)]+$/, '') };
  const pmc = /\b(PMC\d{4,9})\b/i.exec(s);
  if (pmc) return { tipo: 'pmcid', valor: pmc[1].toUpperCase() };
  const pmidUrl = /pubmed\.ncbi\.nlm\.nih\.gov\/(\d{1,9})/.exec(s);
  if (pmidUrl) return { tipo: 'pmid', valor: pmidUrl[1] };
  if (/^\s*(pmid:?\s*)?\d{1,9}\s*$/i.test(s)) return { tipo: 'pmid', valor: s.replace(/\D/g, '') };
  return { tipo: 'titulo', valor: s };
}

function mapEPMC(x) {
  return {
    fuente: 'Europe PMC',
    titulo: (x.title || '').replace(/<[^>]+>/g, '').replace(/\.$/, ''),
    autores: x.authorString || '',
    revista: x.journalInfo?.journal?.title || x.bookOrReportDetails?.publisher || x.journalTitle || '',
    anio: x.pubYear || x.journalInfo?.yearOfPublication || '',
    doi: x.doi || '',
    pmid: x.pmid || (x.source === 'MED' ? x.id : ''),
    pmcid: x.pmcid || '',
    resumen: limpiarHTML(x.abstractText),
    pubTypes: x.pubTypeList?.pubType || (x.pubType ? x.pubType.split(/;\s*/) : []),
    mesh: (x.meshHeadingList?.meshHeading || []).map((m) => m.descriptorName),
    keywords: x.keywordList?.keyword || [],
    accesoAbierto: x.isOpenAccess === 'Y',
    citas: x.citedByCount ?? null,
  };
}

export async function buscarArticulo(entrada) {
  const id = identificar(entrada);
  let q;
  if (id.tipo === 'doi') q = `DOI:"${id.valor}"`;
  else if (id.tipo === 'pmid') q = `EXT_ID:${id.valor} AND SRC:MED`;
  else if (id.tipo === 'pmcid') q = `PMCID:${id.valor}`;
  else q = `TITLE:"${id.valor.replace(/"/g, '')}"`;
  let j = await getJSON(`${EPMC}/search?query=${encodeURIComponent(q)}&resultType=core&format=json&pageSize=5`);
  let res = j.resultList?.result || [];
  if (!res.length && id.tipo === 'titulo') {
    j = await getJSON(`${EPMC}/search?query=${encodeURIComponent(id.valor)}&resultType=core&format=json&pageSize=5`);
    res = j.resultList?.result || [];
  }
  if (!res.length) throw new Error('No se encontró el artículo. Verificá el DOI/PMID o pegá el texto directamente.');
  return mapEPMC(res[0]);
}

// Texto completo (solo artículos de acceso abierto en PubMed Central / Europe PMC)
export async function textoCompleto(pmcid) {
  if (!pmcid) return '';
  const r = await fetch(`${EPMC}/${pmcid}/fullTextXML`);
  if (!r.ok) return '';
  const xml = new DOMParser().parseFromString(await r.text(), 'application/xml');
  const partes = [];
  const recorrer = (nodo) => {
    for (const n of nodo.children) {
      const tag = n.tagName.toLowerCase();
      if (tag === 'title' && n.parentElement?.tagName.toLowerCase() === 'sec') partes.push('\n## ' + n.textContent.trim());
      else if (tag === 'p') partes.push(n.textContent.replace(/\s+/g, ' ').trim());
      else if (tag === 'table-wrap' || tag === 'fig') {
        const cap = n.querySelector('caption');
        partes.push('[' + (tag === 'fig' ? 'Figura' : 'Tabla') + '] ' + (n.querySelector('label')?.textContent || '') + ' ' + (cap ? cap.textContent.replace(/\s+/g, ' ').trim() : ''));
        if (tag === 'table-wrap') { const t = n.querySelector('table'); if (t) partes.push(t.textContent.replace(/\s+/g, ' ').trim().slice(0, 3000)); }
      } else if (n.children.length) recorrer(n);
    }
  };
  const body = xml.querySelector('body');
  if (body) recorrer(body);
  for (const sel of ['ack', 'fn-group', 'notes']) xml.querySelectorAll('back > ' + sel).forEach((n) => partes.push('\n## ' + (n.querySelector('title')?.textContent || sel) + '\n' + n.textContent.replace(/\s+/g, ' ').trim()));
  return partes.join('\n').trim();
}

// PMID a partir de DOI (para buscar similares cuando el artículo vino de otra fuente)
export async function pmidDesdeDOI(doi) {
  const j = await getJSON(`${EUTILS}/esearch.fcgi?db=pubmed&retmode=json&term=${encodeURIComponent(doi + '[doi]')}${TOOL}`);
  return j.esearchresult?.idlist?.[0] || '';
}

async function resumenesPubMed(ids) {
  if (!ids.length) return [];
  const j = await getJSON(`${EUTILS}/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(',')}${TOOL}`);
  const r = j.result || {};
  return (r.uids || ids).filter((u) => r[u] && !r[u].error).map((u) => {
    const x = r[u];
    return {
      fuente: 'PubMed',
      titulo: (x.title || '').replace(/<[^>]+>/g, '').replace(/\.$/, ''),
      autores: (x.authors || []).slice(0, 3).map((a) => a.name).join(', ') + ((x.authors || []).length > 3 ? ', et al.' : ''),
      revista: x.source || x.fulljournalname || '',
      anio: (x.pubdate || '').slice(0, 4),
      doi: (x.articleids || []).find((a) => a.idtype === 'doi')?.value || '',
      pmid: u,
      pmcid: (x.articleids || []).find((a) => a.idtype === 'pmc')?.value || '',
      pubTypes: x.pubtype || [],
    };
  });
}

// Artículos similares: algoritmo "Similar articles" de PubMed (neighbor_score)
export async function similaresPubMed(pmid, max = 60) {
  const j = await getJSON(`${EUTILS}/elink.fcgi?dbfrom=pubmed&db=pubmed&id=${pmid}&cmd=neighbor_score&retmode=json${TOOL}`);
  const lset = j.linksets?.[0]?.linksetdbs?.find((l) => l.linkname === 'pubmed_pubmed');
  const links = (lset?.links || []).map((l) => (typeof l === 'object' ? l.id : l)).filter((id) => String(id) !== String(pmid)).slice(0, max);
  return resumenesPubMed(links);
}

// Búsqueda por consulta (cuando no hay PMID): Europe PMC, por relevancia
export async function similaresPorConsulta(consulta, max = 40) {
  const j = await getJSON(`${EPMC}/search?query=${encodeURIComponent(consulta)}&resultType=lite&format=json&pageSize=${max}`);
  return (j.resultList?.result || []).map(mapEPMC);
}

export async function buscarPubMed(consulta, max = 40) {
  const j = await getJSON(`${EUTILS}/esearch.fcgi?db=pubmed&retmode=json&sort=relevance&retmax=${max}&term=${encodeURIComponent(consulta)}${TOOL}`);
  return resumenesPubMed(j.esearchresult?.idlist || []);
}

// ---------------------------------------------------------------------------
// Claude
// ---------------------------------------------------------------------------
const JUICIO = ['bajo', 'algunas_preocupaciones', 'alto', 'critico', 'no_determinable'];
const s = { type: 'string' };
const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const arr = (items) => ({ type: 'array', items });

export const ESQUEMA = obj({
  resumen: s,
  pico: obj({ poblacion: s, intervencion_exposicion: s, comparador: s, desenlaces: s }),
  tipo_pregunta: { type: 'string', enum: ['tratamiento', 'diagnostico', 'pronostico', 'dano_etiologia', 'economico', 'cualitativo', 'otro'] },
  diseno: s,
  diseno_id: { type: 'string', enum: ['sr_ma_rct', 'sr', 'rct', 'nonrand_trial', 'cohort_prosp', 'cohort_retro', 'case_control', 'cross_sectional', 'diag_accuracy', 'prognostic_model', 'case_series', 'case_report', 'guideline', 'econ', 'qualitative', 'narrative_review', 'animal', 'expert_opinion', 'protocol', 'qi'] },
  nivel_cebm: obj({ nivel: s, justificacion: s }),
  nivel_jbjs: obj({ nivel: s, tipo: s, justificacion: s }),
  guia_reporte: obj({ nombre: s, motivo: s }),
  checklist: arr(obj({ seccion: s, item: s, estado: { type: 'string', enum: ['cumple', 'parcial', 'no_cumple', 'no_aplica', 'no_determinable'] }, evidencia: s, comentario: s })),
  riesgo_sesgo: obj({ herramienta: s, global: { type: 'string', enum: JUICIO }, dominios: arr(obj({ dominio: s, juicio: { type: 'string', enum: JUICIO }, justificacion: s })) }),
  grade: obj({
    certeza_inicial: { type: 'string', enum: ['alta', 'baja', 'no_aplica'] },
    certeza_final: { type: 'string', enum: ['alta', 'moderada', 'baja', 'muy_baja', 'no_aplica'] },
    factores: arr(obj({ factor: s, efecto: { type: 'string', enum: ['baja_uno', 'baja_dos', 'sube_uno', 'sube_dos', 'sin_cambio'] }, justificacion: s })),
  }),
  resultados_clave: arr(obj({ desenlace: s, resultado: s, interpretacion: s })),
  estadistica: s,
  fortalezas: arr(s),
  limitaciones: arr(s),
  alertas: arr(s),
  aplicabilidad_clinica: s,
  conclusion: s,
  consulta_pubmed: s,
  terminos_mesh: arr(s),
});

const SISTEMA = `Sos un metodólogo experto en medicina basada en la evidencia y en lectura crítica de artículos científicos, con especial conocimiento de cirugía de mano, ortopedia y traumatología. Analizás artículos para médicos especialistas.

Tu tarea: leer el artículo provisto e interpretarlo según su nivel de evidencia y según la guía de reporte vigente que corresponda a su diseño (red EQUATOR):
- ECA: CONSORT 2025 (y extensión para tratamientos no farmacológicos si es quirúrgico); sesgo con RoB 2.
- Protocolos de ensayos: SPIRIT 2025.
- Revisiones sistemáticas / metaanálisis: PRISMA 2020; calidad con AMSTAR 2 o ROBIS.
- Observacionales (cohortes, casos y controles, transversales): STROBE (STROCSS si es cohorte quirúrgica); sesgo con ROBINS-I v2 (intervenciones), ROBINS-E (exposiciones) o Newcastle-Ottawa.
- Exactitud diagnóstica: STARD 2015; sesgo con QUADAS-2.
- Modelos predictivos / IA: TRIPOD+AI; sesgo con PROBAST.
- Reportes de caso: CARE (SCARE si es quirúrgico). Series de casos: PROCESS / JBI.
- Guías de práctica clínica: AGREE II / RIGHT. Evaluaciones económicas: CHEERS 2022. Cualitativos: SRQR / COREQ. Animales: ARRIVE 2.0. Revisiones narrativas: SANRA.

Niveles de evidencia: informá el nivel Oxford CEBM 2011 (1 a 5, para el tipo de pregunta; indicá si lo bajás por calidad, p. ej. "2 (bajado de 1 por…)") y el nivel JBJS/AAOS (I a V, con el tipo: terapéutico, pronóstico, diagnóstico o económico). Para estudios preclínicos (cadáver, biomecánicos, animales) indicá que no tienen nivel clínico o equivalen a CEBM 5.

Reglas:
- Basate solo en el texto provisto. Si un dato no está (p. ej., solo tenés el resumen), usá "no_determinable" y decilo en el comentario; no inventes datos, números ni citas.
- En "evidencia" citá textualmente un fragmento breve del artículo (máx. 25 palabras) o dejala vacía si no hay.
- En la lista de verificación usá los ítems principales de la guía elegida (entre 15 y 30 ítems), en orden.
- Los resultados clave deben incluir las magnitudes de efecto con IC 95 % cuando estén reportados, y la interpretación clínica (diferencia mínima clínicamente importante cuando sea pertinente, p. ej. DASH ≈ 10-15 puntos, PRWE ≈ 11-14, BCTQ ≈ 0,7-1,0).
- En "estadistica" comentá si los análisis son apropiados (pruebas, multiplicidad, potencia, ajuste por confusores, unidad de análisis: manos vs. pacientes).
- En "alertas" señalá spin, conflictos de interés, desenlaces subrogados, cambios de desenlace, análisis de subgrupos no preespecificados, retractaciones.
- "consulta_pubmed": una consulta de PubMed (con términos MeSH y [tiab]) para encontrar estudios similares, preferentemente de mayor nivel de evidencia.
- Escribí todo en español, claro y conciso.`;

export async function analizarConClaude({ apiKey, modelo, articulo, pdfBase64, onProgreso, signal }) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const meta = [
    articulo.titulo && `Título: ${articulo.titulo}`,
    articulo.autores && `Autores: ${articulo.autores}`,
    articulo.revista && `Revista: ${articulo.revista} ${articulo.anio || ''}`,
    articulo.doi && `DOI: ${articulo.doi}`,
    articulo.pmid && `PMID: ${articulo.pmid}`,
    articulo.pubTypes?.length && `Tipos de publicación (PubMed): ${articulo.pubTypes.join('; ')}`,
    articulo.mesh?.length && `MeSH: ${articulo.mesh.join('; ')}`,
  ].filter(Boolean).join('\n');
  const alcance = pdfBase64 ? 'Se adjunta el PDF completo del artículo.'
    : articulo.texto ? 'Se provee el texto completo del artículo.'
    : 'ATENCIÓN: solo se dispone del título y el resumen; muchos ítems serán no determinables.';
  const content = [];
  if (pdfBase64) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 } });
  content.push({ type: 'text', text: `${alcance}\n\n<metadatos>\n${meta}\n</metadatos>\n` +
    (articulo.resumen ? `\n<resumen>\n${articulo.resumen}\n</resumen>\n` : '') +
    (!pdfBase64 && articulo.texto ? `\n<texto_completo>\n${articulo.texto}\n</texto_completo>\n` : '') +
    '\nAnalizá críticamente este artículo y devolvé el resultado en el formato JSON solicitado.' });

  const base = {
    model: modelo || 'claude-opus-5-5',
    max_tokens: 32000,
    system: SISTEMA,
    output_config: { effort: 'high', format: { type: 'json_schema', schema: ESQUEMA } },
    messages: [{ role: 'user', content }],
  };

  const correr = async (conFallback) => {
    const params = conFallback ? { ...base, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : base;
    const stream = conFallback ? client.beta.messages.stream(params, { signal }) : client.messages.stream(params, { signal });
    let chars = 0;
    stream.on('text', (t) => { chars += t.length; onProgreso?.(chars); });
    return stream.finalMessage();
  };

  let msg;
  try {
    msg = await correr(true);
  } catch (e) {
    // Si la cuenta o la plataforma no aceptan el parámetro de respaldo, repetir sin él.
    if (e instanceof Anthropic.BadRequestError && /fallback/i.test(e.message)) msg = await correr(false);
    else throw e;
  }
  if (msg.stop_reason === 'refusal') throw new Error('El modelo declinó analizar este contenido.' + (msg.stop_details?.explanation ? ' ' + msg.stop_details.explanation : ''));
  if (msg.stop_reason === 'max_tokens') throw new Error('La respuesta se cortó por longitud. Probá de nuevo o con un texto más corto.');
  const texto = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return { resultado: JSON.parse(texto), modelo: msg.model, uso: msg.usage };
}

export function mensajeError(e) {
  if (e instanceof Anthropic.AuthenticationError) return 'Clave de API inválida. Revisala en Configuración.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'La clave no tiene permiso para usar este modelo.';
  if (e instanceof Anthropic.RateLimitError) return 'Límite de uso alcanzado. Esperá un momento y reintentá.';
  if (e instanceof Anthropic.BadRequestError) return 'Solicitud rechazada: ' + e.message;
  if (e instanceof Anthropic.APIConnectionError) return 'No se pudo conectar con la API de Claude. Revisá tu conexión.';
  if (e instanceof Anthropic.APIError) return 'Error de la API (' + e.status + '): ' + e.message;
  if (e?.name === 'AbortError' || e instanceof Anthropic.APIUserAbortError) return 'Análisis cancelado.';
  return e?.message || String(e);
}
