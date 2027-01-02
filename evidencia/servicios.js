// Acceso a fuentes externas: Europe PMC (metadatos, resumen, texto completo de
// acceso abierto), PubMed E-utilities (artículos similares) y la API de Claude.
import Anthropic from './vendor/anthropic.min.js';

import { figurasDeXML, esImagenClinica, priorizarClinicas, figuraDe } from './figuras.js?v=20270103d';
const EPMC = 'https://www.ebi.ac.uk/europepmc/webservices/rest';
const EUTILS = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
const TOOL = '&tool=evidencia-manosalta';

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Error ${r.status} al consultar ${new URL(url).host}`);
  return r.json();
}

const limpiarHTML = (s) => (s || '').replace(/<\/?(h4|p|br)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim();

// Convierte enlaces de servicios conocidos en enlaces de descarga directa del PDF
export function enlaceDirecto(url) {
  let u;
  try { u = new URL(url.trim()); } catch { return url.trim(); }
  const drive = /drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]+)/.exec(u.href) || (u.hostname === 'drive.google.com' && u.searchParams.get('id') && [0, u.searchParams.get('id')]);
  if (drive) return `https://drive.google.com/uc?export=download&id=${drive[1]}`;
  if (/(^|\.)dropbox\.com$/.test(u.hostname)) { u.searchParams.set('dl', '1'); return u.href; }
  const arxiv = /arxiv\.org\/abs\/([\w.\/-]+)/.exec(u.href);
  if (arxiv) return `https://arxiv.org/pdf/${arxiv[1]}`;
  if (/(medrxiv|biorxiv)\.org\/content\//.test(u.href) && !/\.pdf$/.test(u.pathname)) return u.href.replace(/(\.full)?(\?.*)?$/, '.full.pdf');
  return u.href;
}

// Intenta descargar un PDF desde un enlace. Muchos sitios no lo permiten desde
// el navegador (CORS); en ese caso se devuelve null y el PDF lo lee Claude
// directamente desde el enlace.
export async function descargarPDF(url) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', referrerPolicy: 'no-referrer' });
    if (!r.ok) return { error: `El servidor respondió ${r.status}` };
    const buf = await r.arrayBuffer();
    const cab = new TextDecoder().decode(new Uint8Array(buf.slice(0, 1024)));
    if (!cab.includes('%PDF')) return { error: 'El enlace no devuelve un PDF (probablemente es una página web o requiere iniciar sesión).' };
    return { buf };
  } catch {
    return { bloqueado: true };
  } finally { clearTimeout(to); }
}

// Reconoce DOI, PMID, PMCID, enlace o texto libre (título)
export function identificar(entrada) {
  const s = entrada.trim();
  if (/^https?:\/\//i.test(s)) {
    const pmcU = /\/pmc\/articles\/(PMC\d+)\/?$|europepmc\.org\/(?:article\/PMC\/|abstract\/MED\/)?(PMC\d+)\/?$/i.exec(s);
    const pmU = /pubmed\.ncbi\.nlm\.nih\.gov\/(\d{1,9})\/?$/.exec(s);
    const doiU = /^https?:\/\/(dx\.)?doi\.org\/(10\.\d{4,9}\/\S+)$/i.exec(s);
    if (pmU) return { tipo: 'pmid', valor: pmU[1] };
    if (pmcU) return { tipo: 'pmcid', valor: (pmcU[1] || pmcU[2]).toUpperCase() };
    if (doiU) return { tipo: 'doi', valor: decodeURIComponent(doiU[2]) };
    const doiEn = /(10\.\d{4,9}\/[^\s"<>?#]+)/.exec(decodeURIComponent(s));
    return { tipo: 'url', valor: s, doi: doiEn ? doiEn[1].replace(/\/(pdf|full|epdf|abstract)$/i, '').replace(/[.,;)]+$/, '') : '' };
  }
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
    pdfUrl: (x.fullTextUrlList?.fullTextUrl || []).find((u) => u.documentStyle === 'pdf' && ['OA', 'F'].includes(u.availabilityCode))?.url || '',
    citas: x.citedByCount ?? null,
  };
}

export async function buscarArticulo(entrada) {
  let id = identificar(entrada);
  if (id.tipo === 'url') {
    if (!id.doi) throw new Error('El enlace no contiene un DOI reconocible.');
    id = { tipo: 'doi', valor: id.doi };
  }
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

// Completa datos (tipo de publicación, MeSH, resumen) de una lista de
// artículos importados, consultando Europe PMC por DOI o PMID en lotes.
export async function enriquecer(items, onProgreso) {
  const pend = items.filter((x) => x.doi || x.pmid);
  for (let i = 0; i < pend.length; i += 15) {
    const lote = pend.slice(i, i + 15);
    const q = lote.map((x) => (x.pmid ? `EXT_ID:${x.pmid}` : `DOI:"${x.doi.replace(/"/g, '')}"`)).join(' OR ');
    try {
      const j = await getJSON(`${EPMC}/search?query=${encodeURIComponent(q)}&resultType=core&format=json&pageSize=50`);
      for (const r of j.resultList?.result || []) {
        const m = mapEPMC(r);
        const x = lote.find((y) => (y.pmid && y.pmid === m.pmid) || (y.doi && m.doi && y.doi.toLowerCase() === m.doi.toLowerCase()));
        if (!x) continue;
        x.pubTypes = m.pubTypes; x.mesh = m.mesh;
        x.pmid ||= m.pmid; x.pmcid ||= m.pmcid; x.doi ||= m.doi;
        x.resumen ||= m.resumen; x.revista ||= m.revista; x.anio ||= m.anio; x.citas = m.citas;
      }
    } catch { /* se sigue con los datos del archivo */ }
    onProgreso?.(Math.min(i + 15, pend.length), pend.length);
  }
  return items;
}

// Texto completo (solo artículos de acceso abierto en PubMed Central / Europe PMC)
export async function textoCompleto(pmcid) { return (await articuloPMC(pmcid)).texto; }

// Texto completo y figuras (Europe PMC, acceso abierto)
export async function articuloPMC(pmcid) {
  if (!pmcid) return { texto: '', figuras: [] };
  const r = await fetch(`${EPMC}/${pmcid}/fullTextXML`);
  if (!r.ok) return { texto: '', figuras: [] };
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
  let figuras = [];
  try { figuras = figurasDeXML(xml, pmcid); } catch { /* sin figuras */ }
  return { texto: partes.join('\n').trim(), figuras };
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
// Valores permitidos de los campos categóricos. No se declaran como "enum" en el
// esquema (eso hace que la API rechace la gramática por tamaño): se indican en la
// descripción y se normalizan al recibir la respuesta.
const VALORES = {
  tipo_pregunta: ['tratamiento', 'diagnostico', 'pronostico', 'dano_etiologia', 'economico', 'cualitativo', 'otro'],
  diseno_id: ['sr_ma_rct', 'sr', 'rct', 'nonrand_trial', 'cohort_prosp', 'cohort_retro', 'case_control', 'cross_sectional', 'diag_accuracy', 'prognostic_model', 'case_series', 'case_report', 'guideline', 'econ', 'qualitative', 'narrative_review', 'animal', 'expert_opinion', 'protocol', 'qi'],
  estado: ['cumple', 'parcial', 'no_cumple', 'no_aplica', 'no_determinable'],
  juicio: ['bajo', 'algunas_preocupaciones', 'alto', 'critico', 'no_determinable'],
  certeza_inicial: ['alta', 'baja', 'no_aplica'],
  certeza_final: ['alta', 'moderada', 'baja', 'muy_baja', 'no_aplica'],
  efecto: ['baja_uno', 'baja_dos', 'sube_uno', 'sube_dos', 'sin_cambio'],
  plantilla: ['ensayo', 'revision', 'cohorte', 'casos_controles', 'diagnostico', 'serie', 'prediccion', 'cualitativo', 'economico', 'guia', 'opinion', 'preclinico'],
  respuesta: ['si', 'no', 'no_se'],
  validez: ['alta', 'moderada', 'baja', 'comprometida'],
  tipo: ['multiple', 'verdadero_falso'],
};
const s = { type: 'string' };
const cat = (k) => ({ type: 'string', description: 'Uno de: ' + VALORES[k].join(', ') });
const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const arr = (items) => ({ type: 'array', items });

export const ESQUEMA = obj({
  resumen: s,
  pico: obj({ poblacion: s, intervencion_exposicion: s, comparador: s, desenlaces: s }),
  tipo_pregunta: cat('tipo_pregunta'),
  diseno: s,
  diseno_id: cat('diseno_id'),
  nivel_cebm: obj({ nivel: s, justificacion: s }),
  nivel_jbjs: obj({ nivel: s, tipo: s, justificacion: s }),
  guia_reporte: obj({ nombre: s, motivo: s }),
  checklist: arr(obj({ seccion: s, item: s, estado: cat('estado'), evidencia: s, comentario: s })),
  riesgo_sesgo: obj({ herramienta: s, global: cat('juicio'), dominios: arr(obj({ dominio: s, juicio: cat('juicio'), justificacion: s })) }),
  grade: obj({ certeza_inicial: cat('certeza_inicial'), certeza_final: cat('certeza_final'), factores: arr(obj({ factor: s, efecto: cat('efecto'), justificacion: s })) }),
  resultados_clave: arr(obj({ desenlace: s, resultado: s, interpretacion: s })),
  estadistica: s,
  fortalezas: arr(s),
  limitaciones: arr(s),
  alertas: arr(s),
  aplicabilidad_clinica: s,
  conclusion: s,
  lectura_critica: obj({
    plantilla: cat('plantilla'),
    respuestas: arr(obj({ numero: { type: 'integer' }, respuesta: cat('respuesta'), justificacion: s })),
    validez: cat('validez'), importancia_resultados: s, aplicabilidad: s, veredicto: s,
  }),
  consulta_pubmed: s,
  terminos_mesh: arr(s),
  figuras_clave: arr(obj({ etiqueta: s, que_muestra: s, por_que_importa: s })),
  preguntas_autor: arr(obj({ pregunta: s, por_que: s, que_cambiaria: s })),
  preguntas_charla: arr(obj({ pregunta: s, para_que: s })),
});

// Ejemplo de la forma del JSON, para pedirlo por instrucciones si la API no acepta el esquema.
function formaDe(sch) {
  if (sch.type === 'object') return Object.fromEntries(Object.entries(sch.properties).map(([k, v]) => [k, formaDe(v)]));
  if (sch.type === 'array') return [formaDe(sch.items)];
  if (sch.type === 'integer') return 0;
  return sch.description ? `<${sch.description}>` : '<texto>';
}

// Ajusta la respuesta al esquema: valores categóricos válidos y campos completos.
const clave = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/[\s-]+/g, '_');
function normalizar(sch, v, k) {
  if (sch.type === 'object') { const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; return Object.fromEntries(Object.entries(sch.properties).map(([p, sp]) => [p, normalizar(sp, o[p], p)])); }
  if (sch.type === 'array') return Array.isArray(v) ? v.map((x) => normalizar(sch.items, x, k)) : [];
  if (sch.type === 'integer') return Number.parseInt(v, 10) || 0;
  if (sch.description) {
    const lista = VALORES[{ global: 'juicio' }[k] || k] || [];
    const c = clave(v);
    return lista.includes(c) ? c : lista.find((x) => c.startsWith(x) || x.startsWith(c)) || (lista.includes('no_determinable') ? 'no_determinable' : lista.includes('no_se') ? 'no_se' : lista.at(-1) || c);
  }
  return v == null ? '' : String(v);
}
function extraerJSON(texto) {
  const t = texto.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  try { return JSON.parse(t); } catch { /* buscar el objeto */ }
  const i = t.indexOf('{'), j = t.lastIndexOf('}');
  if (i < 0 || j <= i) throw new Error('La respuesta del modelo no tuvo el formato esperado. Probá de nuevo.');
  return JSON.parse(t.slice(i, j + 1));
}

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
- "lectura_critica": elegí la plantilla de lectura crítica provista que corresponde al diseño del estudio (indicá su clave en "plantilla") y respondé cada una de sus preguntas (estilo CASPe), en el mismo orden y con su número, con "si", "no" o "no_se" y una justificación breve basada en el artículo. "validez" es tu juicio global de validez interna ("comprometida" si falla alguna pregunta de eliminación). "veredicto" es la conclusión de la lectura crítica en 2-4 frases: si el estudio es confiable, qué aporta y si debería cambiar la práctica.
- "figuras_clave": elegí hasta 5 figuras del artículo que más ayuden a entender el estudio y fijar el concepto. PRIORIZÁ las imágenes clínicas del propio trabajo (radiografías, resonancias, tomografías, ecografías, fotos clínicas o intraoperatorias): ponelas primero y usalas como ejemplos concretos. Después, si suman, el diagrama de flujo o el gráfico del resultado principal. En "etiqueta" poné su número ("Figura 2"); en "que_muestra", qué se ve concretamente, guiando la mirada como en un ateneo (incidencia o secuencia, flechas, letras o líneas de medición, el hallazgo; 1-3 frases); en "por_que_importa", qué concepto del estudio ejemplifica: cómo se mide o clasifica la variable, qué distingue a los grupos o qué resultado ilustra, y cómo se vería en un paciente propio (1-3 frases). No incluyas tablas. Si el artículo no tiene figuras o no podés verlas, dejá la lista vacía.
- "preguntas_autor": entre 3 y 5 preguntas que le harías al autor si lo tuvieras en una entrevista, surgidas de tu lectura crítica: lo que el artículo deja sin aclarar o lo que más condiciona la confianza en los resultados (cómo se seleccionaron los pacientes, cegamiento, pérdidas de seguimiento, cálculo del tamaño de la muestra, cambios de desenlace, análisis elegidos, cómo interpretar un resultado, si lo aplicaría y en qué pacientes). Concretas y referidas a datos del propio trabajo (números, figuras, grupos); respetuosas y no retóricas; no preguntes lo que el artículo ya responde. Ordenalas de la más a la menos importante. En "por_que" explicá en lenguaje simple qué punto del trabajo la origina; en "que_cambiaria", qué respuesta del autor aumentaría o disminuiría la confianza en el estudio o cambiaría cómo se aplica.
- "preguntas_charla": 5 preguntas abiertas y amables para una charla distendida con el autor, como con un invitado en un ateneo o un podcast: que lo inviten a contar su experiencia y no lo pongan a la defensiva. Por ejemplo: cómo surgió la idea del trabajo, qué fue lo más difícil de hacerlo, qué aprendió que no esperaba, qué consejos técnicos le daría a un cirujano que empieza (indicaciones, trucos, errores a evitar), cómo cambió su práctica, cómo se lo explicaría a un paciente, qué haría distinto o qué estudio le gustaría hacer después. Referidas a este trabajo y su tema, no genéricas; sin críticas metodológicas (esas van en "preguntas_autor"). En "para_que", en una frase simple, qué aporta escuchar la respuesta.
- Cuando el artículo tenga imágenes clínicas, en "resumen" y en la interpretación de "resultados_clave" podés referirte a ellas como ejemplo (p. ej., "como se ve en la Figura 3, …").
- El lector es cirujano, no estadístico. Mantené el análisis técnico, pero cada vez que informes una medida o prueba estadística (OR, RR, HR, IC 95 %, valor p, AUC o curva ROC, sensibilidad, regresión, etc.) agregá a continuación, en lenguaje simple y en una frase, qué significa ese número en este estudio (p. ej., "OR 0,4 (IC 95 % 0,2-0,8): quienes tenían el semilunar tipo II tuvieron alrededor de 60 % menos chances de síntomas; como el intervalo no incluye el 1, la diferencia no parece deberse al azar"). Usá los nombres habituales de los términos (la app los enlaza a su definición).
- Escribí todo en español, claro y conciso.`;

export async function analizarConClaude({ apiKey, modelo, articulo, pdfBase64, figuras = [], plantillas = {}, plantillaSugerida = '', onProgreso, signal }) {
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
  const plantilla = Object.keys(plantillas).length
    ? '\n<plantillas_lectura_critica>\n' + Object.entries(plantillas).map(([k, pl]) =>
      `<plantilla clave="${k}" nombre="${pl.nombre}">\n` + pl.preguntas.map((p, i) => `${i + 1}. [${p.bloque}] ${p.texto}`).join('\n') + '\n</plantilla>').join('\n') +
      `\n</plantillas_lectura_critica>\nLa detección automática sugiere la plantilla "${plantillaSugerida}"; usá la que corresponda al diseño que identifiques.\n`
    : '';
  const armar = (usarUrl, sinFormato = false) => {
    const alcance = pdfBase64 ? 'Se adjunta el PDF completo del artículo.'
      : usarUrl ? 'Se adjunta el PDF completo del artículo (descargado desde su enlace).'
      : articulo.texto ? 'Se provee el texto completo del artículo.'
      : 'ATENCIÓN: solo se dispone del título y el resumen; muchos ítems serán no determinables.';
    const content = [];
    if (pdfBase64) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdfBase64 } });
    else if (usarUrl) content.push({ type: 'document', source: { type: 'url', url: articulo.pdfUrl } });
    // Sin el PDF, se adjuntan las figuras como imágenes (con su leyenda) para que la IA las vea.
    const conImagenes = !pdfBase64 && !usarUrl && !sinImagenes;
    if (conImagenes) priorizarClinicas(figuras.filter((f) => f.src)).slice(0, 8).forEach((f) => {
      const m = /^data:(image\/(?:jpeg|png|gif|webp));base64,(.*)$/.exec(f.src);
      const source = m ? { type: 'base64', media_type: m[1], data: m[2] } : /^https:/.test(f.src) ? { type: 'url', url: f.src } : null;
      if (!source) return;
      content.push({ type: 'text', text: `${f.etiqueta}${f.leyenda ? ': ' + f.leyenda : ''}` }, { type: 'image', source });
    });
    const listaFiguras = figuras.length ? `\n<figuras_del_articulo>\n${figuras.map((f) => `- ${f.etiqueta}${esImagenClinica(f) ? ' [imagen clínica]' : ''}${f.leyenda ? ': ' + f.leyenda.slice(0, 300) : ''}`).join('\n')}\n</figuras_del_articulo>\n` : '';
    content.push({ type: 'text', text: `${alcance}\n\n<metadatos>\n${meta}\n</metadatos>\n` +
      (articulo.resumen ? `\n<resumen>\n${articulo.resumen}\n</resumen>\n` : '') +
      (!pdfBase64 && !usarUrl && articulo.texto ? `\n<texto_completo>\n${articulo.texto}\n</texto_completo>\n` : '') +
      listaFiguras +
      plantilla +
      '\nHacé la lectura crítica de este artículo y devolvé el resultado en el formato JSON solicitado.' +
      (sinFormato ? '\n\nRespondé ÚNICAMENTE con un objeto JSON válido (sin texto antes ni después, sin bloques de código) con exactamente esta estructura; donde dice "Uno de:" usá uno de esos valores literales:\n' + JSON.stringify(formaDe(ESQUEMA)) : '') });
    return {
      model: modelo || 'claude-opus-5-5',
      max_tokens: 32000,
      system: SISTEMA,
      output_config: sinFormato ? { effort: 'high' } : { effort: 'high', format: { type: 'json_schema', schema: ESQUEMA } },
      messages: [{ role: 'user', content }],
    };
  };
  // Si ya hay texto completo local, no hace falta que Claude descargue el PDF.
  let usarUrl = !pdfBase64 && !!articulo.pdfUrl && !articulo.texto;
  let sinFormato = false, sinImagenes = false;
  let base = armar(usarUrl);

  const correr = async (conFallback) => {
    const params = conFallback ? { ...base, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : base;
    const stream = conFallback ? client.beta.messages.stream(params, { signal }) : client.messages.stream(params, { signal });
    let chars = 0;
    stream.on('text', (t) => { chars += t.length; onProgreso?.(chars); });
    return stream.finalMessage();
  };

  let msg, conFallback = true, pdfNoAccesible = false;
  for (let intento = 0; intento < 4 && !msg; intento++) {
    try {
      msg = await correr(conFallback);
    } catch (e) {
      if (!(e instanceof Anthropic.BadRequestError)) throw e;
      // Si la cuenta o la plataforma no aceptan el parámetro de respaldo, repetir sin él.
      if (conFallback && /fallback/i.test(e.message)) { conFallback = false; continue; }
      // Si la API no acepta el esquema de salida estructurada, pedir el JSON por instrucciones.
      if (!sinFormato && /grammar|schema|json_schema|output_config|format/i.test(e.message)) { sinFormato = true; base = armar(usarUrl, true); continue; }
      // Si una imagen remota no se pudo descargar, seguir sin imágenes.
      if (!sinImagenes && figuras.length && /image|url|download|fetch/i.test(e.message) && !usarUrl) { sinImagenes = true; base = armar(usarUrl, sinFormato); continue; }
      // Si no se pudo descargar el PDF del enlace, seguir con el texto disponible.
      if (usarUrl) {
        if (!articulo.resumen && !articulo.texto) throw new Error('No se pudo descargar el PDF desde el enlace (puede requerir suscripción o inicio de sesión). Descargalo y subilo como archivo.');
        usarUrl = false; pdfNoAccesible = true; base = armar(false, sinFormato); continue;
      }
      throw e;
    }
  }
  if (msg.stop_reason === 'refusal') throw new Error('El modelo declinó analizar este contenido.' + (msg.stop_details?.explanation ? ' ' + msg.stop_details.explanation : ''));
  if (msg.stop_reason === 'max_tokens') throw new Error('La respuesta se cortó por longitud. Probá de nuevo o con un texto más corto.');
  const texto = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return { resultado: normalizar(ESQUEMA, extraerJSON(texto)), modelo: msg.model, uso: msg.usage, pdfNoAccesible, leyoPdf: !!pdfBase64 || usarUrl };
}

// ---------------------------------------------------------------------------
// Pretest y postest: 5 pares de preguntas de opción múltiple sobre el artículo
// ---------------------------------------------------------------------------
const PREG = obj({ enunciado: s, opciones: arr(s), correcta: { type: 'integer', description: 'Número de la opción correcta (1 a 4; en verdadero o falso: 1 = Verdadero, 2 = Falso)' }, explicacion: s, cita: s, figura: s });
export const ESQUEMA_CUESTIONARIO = obj({ preguntas: arr(obj({ tema: s, tipo: cat('tipo'), pre: PREG, post: PREG })) });

// Nivel de dificultad del pretest y postest según el público del ateneo.
export const NIVELES_CUESTIONARIO = {
  basico: 'Básico · residentes de traumatología general',
  intermedio: 'Intermedio · residentes avanzados o fellows de mano',
  avanzado: 'Avanzado · especialistas en cirugía de mano',
};
const PUBLICO = {
  basico: `PÚBLICO Y DIFICULTAD: nivel BÁSICO. Residentes de ortopedia y traumatología general, NO especialistas en mano: conocen la anatomía y la patología traumatológica general, pero no la terminología ni las técnicas propias de la cirugía de mano, y tienen nociones básicas de lectura crítica.
- Si usás un término propio de la mano (p. ej. TFCC, varianza cubital, ángulo de Viegas, Eaton-Littler, DASH/PRWE), explicalo entre paréntesis en pocas palabras, o evitalo si no es necesario.
- Preguntá por conceptos generales de evidencia: qué tipo de estudio es, si es de nivel alto o bajo, si el resultado fue significativo o no y a favor de qué, qué limita las conclusiones, si alcanza para cambiar la práctica.
- Una sola idea por pregunta, lenguaje directo, sin dobles negaciones ni trampas. Distractores claramente equivocados para quien entendió el concepto.
- Enunciados de hasta 25 palabras; opciones de hasta 10 palabras. Sin cálculos ni números para recordar.
- "explicacion": 1-2 frases simples, como se lo explicarías a un residente de primer o segundo año.`,
  intermedio: `PÚBLICO Y DIFICULTAD: nivel INTERMEDIO. Residentes avanzados de ortopedia y traumatología o fellows de cirugía de mano: manejan la terminología de mano y los conceptos de lectura crítica (IC 95 %, OR/RR, sesgos principales, niveles de evidencia).
- Podés usar terminología de mano sin explicarla.
- Preguntá por la interpretación: qué significa el IC o el OR reportado, qué sesgo concreto afecta al estudio, por qué tiene ese nivel de evidencia, a qué pacientes se aplica.
- Distractores plausibles (errores frecuentes de interpretación), sin trampas ni dobles negaciones.
- Enunciados de hasta 30 palabras; opciones de hasta 12 palabras. Sin cálculos.
- "explicacion": 1-2 frases que justifican la respuesta con el dato del artículo.`,
  avanzado: `PÚBLICO Y DIFICULTAD: nivel AVANZADO. Especialistas en cirugía de mano con buena formación en medicina basada en la evidencia.
- Usá terminología técnica de mano y de metodología sin explicarla.
- Preguntá por detalles finos: sesgos específicos del diseño, diferencia mínima clínicamente importante, certeza GRADE, potencia, análisis por intención de tratar, comparación con la evidencia previa, aplicabilidad a subgrupos.
- Distractores plausibles y cercanos a la respuesta correcta (sin trampas ni dobles negaciones).
- Enunciados de hasta 40 palabras; opciones de hasta 15 palabras. Podés incluir los datos numéricos del artículo en el enunciado.
- "explicacion": 1-3 frases con el dato del artículo y el razonamiento.`,
};
const sistemaCuestionario = (nivel) => `Sos docente de medicina basada en la evidencia, ortopedia y cirugía de mano. Preparás un pretest y un postest breves para un ateneo o journal club sobre un artículo científico.

${PUBLICO[nivel] || PUBLICO.basico}

Armá exactamente 5 pares de preguntas. Cada par evalúa el mismo concepto ("tema"): la pregunta "pre" se toma antes de presentar el artículo y la "post" después; la del postest evalúa el mismo concepto con otra redacción, de modo que no se responda de memoria. La pre y la post de cada par tienen la misma dificultad.
Temas, uno por par y en este orden:
1. Qué pregunta o qué diseño tiene el estudio.
2. Su nivel de evidencia.
3. Qué muestra el resultado principal.
4. Una limitación o sesgo importante.
5. Si cambia la práctica o cómo se aplica.
6. SOLO si se adjuntan imágenes del artículo: lectura de una imagen del trabajo (ver abajo).

Tipos ("tipo", el mismo para la pre y la post de cada par):
- "verdadero_falso" en 2 o 3 de los 5 pares: el enunciado es una afirmación corta y las opciones son exactamente ["Verdadero", "Falso"]. Repartí: que no todas sean verdaderas ni todas falsas.
- "multiple" en el resto: 4 opciones, una sola correcta, sin letra ni número al comienzo. Nada de "todas las anteriores" ni "ninguna de las anteriores".

Pregunta con imagen (par 6, solo si se adjuntan imágenes):
- Elegí una imagen clínica del propio trabajo (radiografía, resonancia, tomografía, ecografía, foto clínica o intraoperatoria); si no hay ninguna, un gráfico o esquema clave. En "figura" poné su etiqueta exacta (p. ej. "Figura 2"). En los pares 1 a 5 dejá "figura" vacío.
- La pregunta se responde mirando la imagen: qué se está midiendo o señalando (flechas, letras, líneas), qué hallazgo se ve, en qué tipo o grupo de la clasificación del estudio entra, o qué resultado muestra. Empezá el enunciado con "En la imagen," o similar. No copies la leyenda de la figura en el enunciado (delataría la respuesta).
- Para el postest usá otra imagen del mismo tipo si hay (otro panel u otra figura); si no, la misma imagen preguntando otro aspecto. Respetá el nivel de dificultad.
- "cita": la frase de la leyenda o del texto que respalda la respuesta (textual, como en las demás).

Reglas generales:
- "correcta" es el número de la opción correcta (en verdadero o falso: 1 = Verdadero, 2 = Falso).
- Basate solo en el artículo y en el análisis provisto; no inventes datos.
- "cita": la frase del artículo de donde sale la respuesta correcta, COPIADA TEXTUALMENTE del resumen o del texto completo provistos: entre 8 y 35 palabras seguidas, en el idioma original (aunque sea inglés), sin traducir, sin cambiar ni agregar palabras, sin comillas y sin puntos suspensivos. Si la respuesta surge del análisis y no de una frase concreta (p. ej. el nivel de evidencia), copiá la frase del artículo que describe el diseño o los métodos. Si no tenés el texto del artículo, dejala vacía.
- Español rioplatense neutro, claro (salvo la cita, que va en el idioma original).`;

// Figuras para la pregunta con imagen: primero las figuras clave clínicas, después el resto de las clínicas.
function figurasParaCuestionario(figuras, analisis) {
  const conImg = (figuras || []).filter((f) => f.src && f.num);
  const clave = (analisis?.figuras_clave || []).map((k) => figuraDe(conImg, k.etiqueta)).filter(Boolean);
  const orden = [...priorizarClinicas(clave), ...priorizarClinicas(conImg)];
  return [...new Set(orden)].sort((a, b) => esImagenClinica(b) - esImagenClinica(a)).slice(0, 4);
}

export async function generarCuestionario({ apiKey, modelo, articulo, analisis, figuras = [], nivel = 'basico', signal }) {
  if (!PUBLICO[nivel]) nivel = 'basico';
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const r = analisis || {};
  const contexto = {
    resumen: r.resumen, pico: r.pico, diseno: r.diseno, nivel_cebm: r.nivel_cebm, nivel_jbjs: r.nivel_jbjs,
    resultados_clave: r.resultados_clave, estadistica: r.estadistica, riesgo_sesgo: r.riesgo_sesgo && { herramienta: r.riesgo_sesgo.herramienta, global: r.riesgo_sesgo.global, dominios: r.riesgo_sesgo.dominios },
    certeza_grade: r.grade?.certeza_final, limitaciones: r.limitaciones, alertas: r.alertas, aplicabilidad_clinica: r.aplicabilidad_clinica, conclusion: r.conclusion,
  };
  const texto = (articulo.texto || '').slice(0, 120000);
  const figs = figurasParaCuestionario(figuras, analisis);
  const imagenes = (sinImg) => sinImg ? [] : figs.flatMap((f) => {
    const m = /^data:(image\/(?:jpeg|png|gif|webp));base64,(.*)$/.exec(f.src);
    const source = m ? { type: 'base64', media_type: m[1], data: m[2] } : /^https:/.test(f.src) ? { type: 'url', url: f.src } : null;
    return source ? [{ type: 'text', text: `${f.etiqueta}${esImagenClinica(f) ? ' (imagen clínica)' : ''}${f.leyenda ? ' — leyenda: ' + f.leyenda.slice(0, 400) : ''}` }, { type: 'image', source }] : [];
  });
  const armar = (sinFormato, sinImg = false) => ({
    model: modelo || 'claude-opus-5-5',
    max_tokens: 8000,
    system: sistemaCuestionario(nivel),
    output_config: sinFormato ? { effort: 'medium' } : { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA_CUESTIONARIO } },
    messages: [{ role: 'user', content: [...imagenes(sinImg), { type: 'text', text: `<articulo>\nTítulo: ${articulo.titulo || ''}\n${articulo.autores ? 'Autores: ' + articulo.autores + '\n' : ''}${articulo.revista ? 'Revista: ' + articulo.revista + ' ' + (articulo.anio || '') + '\n' : ''}` +
      (articulo.resumen || articulo.resumenAprox ? `\nResumen:\n${articulo.resumen || articulo.resumenAprox}\n` : '') + (texto ? `\nTexto completo:\n${texto}\n` : '') + '</articulo>\n\n' +
      `<analisis_critico>\n${JSON.stringify(contexto)}\n</analisis_critico>\n\n` +
      (imagenes(sinImg).length ? `Se adjuntan ${figs.length} imagen(es) del artículo: armá los 6 pares (el 6.º con imagen).` : 'No se adjuntan imágenes: armá solo los pares 1 a 5 (con "figura" vacío).') + ' Armá el pretest y el postest.' +
      (sinFormato ? '\n\nRespondé ÚNICAMENTE con un objeto JSON válido (sin texto antes ni después) con esta estructura:\n' + JSON.stringify(formaDe(ESQUEMA_CUESTIONARIO)) : '') }] }],
  });
  let sinFormato = false, sinImg = false, msg;
  for (let intento = 0; intento < 3 && !msg; intento++) {
    try {
      msg = await client.messages.create(armar(sinFormato, sinImg), { signal });
    } catch (e) {
      if (!sinFormato && e instanceof Anthropic.BadRequestError && /grammar|schema|json_schema|output_config|format/i.test(e.message)) { sinFormato = true; continue; }
      if (!sinImg && figs.length && e instanceof Anthropic.BadRequestError && /image|url|download|fetch/i.test(e.message)) { sinImg = true; continue; }
      throw e;
    }
  }
  if (msg.stop_reason === 'refusal') throw new Error('El modelo declinó generar las preguntas.');
  if (msg.stop_reason === 'max_tokens') throw new Error('La respuesta se cortó por longitud. Probá de nuevo.');
  const j = normalizar(ESQUEMA_CUESTIONARIO, extraerJSON(msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('')));
  // La figura de la pregunta (si la eligió la IA y existe en el artículo)
  const conFigura = (q) => { const f = q.figura ? figuraDe(figs, q.figura) : null; return f ? { figura: f.etiqueta, figuraId: f.id } : {}; };
  // Validar y mezclar las opciones (los modelos tienden a poner la correcta siempre en el mismo lugar)
  const mezclar = (q, vf) => {
    const limpias = q.opciones.map((t) => t.replace(/^\s*([A-Da-d1-4][).:-]|\([A-Da-d1-4]\))\s*/, '').trim()).filter(Boolean);
    if (vf) {
      // la correcta según el texto de la opción elegida, si el modelo la escribió
      const elegida = limpias[Math.min(Math.max(q.correcta, 1), limpias.length || 1) - 1] || '';
      const falso = /^f/i.test(elegida) || (!elegida && q.correcta === 2);
      return { enunciado: q.enunciado, opciones: ['Verdadero', 'Falso'], correcta: falso ? 1 : 0, explicacion: q.explicacion, cita: q.cita, vf: true, ...conFigura(q) };
    }
    const ops = limpias.slice(0, 4);
    const ok = Math.min(Math.max(q.correcta, 1), ops.length) - 1;
    const orden = ops.map((_, i) => i).sort(() => Math.random() - 0.5);
    return { enunciado: q.enunciado, opciones: orden.map((i) => ops[i]), correcta: orden.indexOf(ok), explicacion: q.explicacion, cita: q.cita, ...conFigura(q) };
  };
  const esVF = (p) => p.tipo === 'verdadero_falso' || (p.pre.opciones.length === 2 && /^v/i.test(p.pre.opciones[0] || ''));
  const preguntas = j.preguntas.filter((p) => esVF(p) || (p.pre.opciones.length >= 2 && p.post.opciones.length >= 2))
    .map((p) => { const vf = esVF(p); return { tema: p.tema, tipo: vf ? 'verdadero_falso' : 'multiple', pre: mezclar(p.pre, vf), post: mezclar(p.post, vf) }; })
    // Un par con imagen cuya figura no se encontró no se puede responder: se descarta.
    .filter((p) => !((p.pre.figura === undefined && /imagen|figura/i.test(p.tema + p.pre.enunciado) && /^en (la|esta) (imagen|figura)/i.test(p.pre.enunciado))))
    .slice(0, 6);
  if (!preguntas.length) throw new Error('No se pudieron generar las preguntas. Probá de nuevo.');
  return { preguntas, nivel, modelo: msg.model, fecha: new Date().toISOString() };
}

// ---------------------------------------------------------------------------
// Evaluación de los resultados del pretest y postest (datos agregados, sin nombres)
// ---------------------------------------------------------------------------
export const ESQUEMA_EVALUACION = obj({ resumen: s, interpretacion_estadistica: s, logros: arr(s), a_reforzar: arr(s), recomendaciones: arr(s), conclusion: s });
const SISTEMA_EVALUACION = `Sos docente de medicina basada en la evidencia para residentes de ortopedia y traumatología. Analizás los resultados de un pretest y un postest tomados en un ateneo o journal club sobre un artículo científico, para el médico que lo coordinó. Ese médico es cirujano, no estadístico.

Devolvé:
- "resumen": 2-4 frases con lo principal: cuántos participaron, cuánto mejoraron y si la mejora es convincente.
- "interpretacion_estadistica": explicá en lenguaje simple qué significan los números (diferencia media con su IC 95 %, valor p de la prueba t pareada, d de Cohen, ganancia normalizada), con los valores de estos datos. Aclarás las limitaciones: muestra chica, participantes que respondieron solo uno de los tests, efecto techo si el pretest ya era alto, y que el postest mide recuerdo inmediato y no aprendizaje a largo plazo.
- "logros": los conceptos que se aprendieron (preguntas con mejora clara), nombrando el tema.
- "a_reforzar": los conceptos que siguieron flojos o empeoraron, con una hipótesis de por qué (pregunta difícil o ambigua, concepto mal explicado, distractor engañoso). Si la pregunta con imagen fue floja, mencionalo.
- "recomendaciones": 2-4 acciones concretas para el próximo ateneo (qué repasar, cómo explicarlo, qué pregunta reescribir).
- "conclusion": 1-2 frases de cierre.

Reglas: basate solo en los datos; no inventes números. Si hay pocos participantes (menos de 5 pareados), decí que los resultados son orientativos. Español rioplatense (voseo), claro y breve. Usá los nombres habituales de los términos estadísticos (la app los enlaza a su definición).`;

export async function evaluarResultados({ apiKey, modelo, articulo, datos, signal }) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const armar = (sinFormato) => ({
    model: modelo || 'claude-opus-5-5',
    max_tokens: 4000,
    system: SISTEMA_EVALUACION,
    output_config: sinFormato ? { effort: 'medium' } : { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA_EVALUACION } },
    messages: [{ role: 'user', content: `<articulo>${articulo?.titulo || ''}</articulo>\n\n<resultados>\n${JSON.stringify(datos, null, 1)}\n</resultados>\n\nEvaluá estos resultados.` +
      (sinFormato ? '\n\nRespondé ÚNICAMENTE con un objeto JSON válido con esta estructura:\n' + JSON.stringify(formaDe(ESQUEMA_EVALUACION)) : '') }],
  });
  let sinFormato = false, msg;
  for (let intento = 0; intento < 2 && !msg; intento++) {
    try { msg = await client.messages.create(armar(sinFormato), { signal }); }
    catch (e) {
      if (!sinFormato && e instanceof Anthropic.BadRequestError && /grammar|schema|json_schema|output_config|format/i.test(e.message)) { sinFormato = true; continue; }
      throw e;
    }
  }
  if (msg.stop_reason === 'refusal') throw new Error('El modelo declinó la evaluación.');
  return { ...normalizar(ESQUEMA_EVALUACION, extraerJSON(msg.content.filter((b) => b.type === 'text').map((b) => b.text).join(''))), modelo: msg.model, fecha: new Date().toISOString() };
}

const REGLA_AUTOR = 'Tarea: entre 3 y 5 preguntas que le harías al autor si lo tuvieras en una entrevista, surgidas de tu lectura crítica: lo que el artículo deja sin aclarar o lo que más condiciona la confianza en los resultados (cómo se seleccionaron los pacientes, cegamiento, pérdidas de seguimiento, cálculo del tamaño de la muestra, cambios de desenlace, análisis elegidos, cómo interpretar un resultado, si lo aplicaría y en qué pacientes). Concretas y referidas a datos del propio trabajo (números, figuras, grupos); respetuosas y no retóricas; no preguntes lo que el artículo ya responde. Ordenalas de la más a la menos importante. En "por_que" explicá en lenguaje simple qué punto del trabajo la origina; en "que_cambiaria", qué respuesta del autor aumentaría o disminuiría la confianza en el estudio o cambiaría cómo se aplica.';
// Preguntas para el autor (para análisis hechos antes de que existiera la sección)
const REGLA_CHARLA = 'Además, "preguntas_charla": 5 preguntas abiertas y amables para una charla distendida con el autor, como con un invitado en un ateneo o un podcast: que lo inviten a contar su experiencia y no lo pongan a la defensiva. Por ejemplo: cómo surgió la idea del trabajo, qué fue lo más difícil de hacerlo, qué aprendió que no esperaba, qué consejos técnicos le daría a un cirujano que empieza (indicaciones, trucos, errores a evitar), cómo cambió su práctica, cómo se lo explicaría a un paciente, qué haría distinto o qué estudio le gustaría hacer después. Referidas a este trabajo y su tema, no genéricas; sin críticas metodológicas (esas van en "preguntas_autor"). En "para_que", en una frase simple, qué aporta escuchar la respuesta.';
const ESQUEMA_AUTOR = obj({ preguntas_autor: arr(obj({ pregunta: s, por_que: s, que_cambiaria: s })), preguntas_charla: arr(obj({ pregunta: s, para_que: s })) });
export async function preguntasAutor({ apiKey, modelo, articulo, analisis, signal }) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const a = analisis || {};
  const resumenAnalisis = {
    resumen: a.resumen, resultados_clave: a.resultados_clave, estadistica: a.estadistica,
    limitaciones: a.limitaciones, alertas: a.alertas, veredicto: a.lectura_critica?.veredicto, aplicabilidad: a.aplicabilidad_clinica,
  };
  const texto = ((articulo?.resumen || '') + '\n\n' + (articulo?.texto || '')).slice(0, 120000);
  const armar = (sinFormato) => ({
    model: modelo || 'claude-opus-5-5',
    max_tokens: 4000,
    system: 'Sos un experto en medicina basada en la evidencia y cirugía de mano que ayuda a cirujanos y residentes a leer críticamente artículos. Escribí en español rioplatense, claro y conciso. El lector es cirujano, no estadístico: si nombrás un término estadístico, explicalo en una frase simple.\n\n' + REGLA_AUTOR + '\n\n' + REGLA_CHARLA,
    output_config: sinFormato ? { effort: 'medium' } : { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA_AUTOR } },
    messages: [{ role: 'user', content: `<articulo titulo="${(articulo?.titulo || '').replace(/"/g, "'")}">\n${texto}\n</articulo>\n\n<lectura_critica>\n${JSON.stringify(resumenAnalisis, null, 1)}\n</lectura_critica>\n\nSugerí las preguntas para el autor.` +
      (sinFormato ? '\n\nRespondé ÚNICAMENTE con un objeto JSON válido con esta estructura:\n' + JSON.stringify(formaDe(ESQUEMA_AUTOR)) : '') }],
  });
  let sinFormato = false, msg;
  for (let intento = 0; intento < 2 && !msg; intento++) {
    try { msg = await client.messages.create(armar(sinFormato), { signal }); }
    catch (e) {
      if (!sinFormato && e instanceof Anthropic.BadRequestError && /grammar|schema|json_schema|output_config|format/i.test(e.message)) { sinFormato = true; continue; }
      throw e;
    }
  }
  if (msg.stop_reason === 'refusal') throw new Error('El modelo declinó sugerir las preguntas.');
  const j = normalizar(ESQUEMA_AUTOR, extraerJSON(msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('')));
  return { preguntas_autor: j.preguntas_autor || [], preguntas_charla: j.preguntas_charla || [] };
}

// ---------------------------------------------------------------------------
// Comparar dos estudios
// ---------------------------------------------------------------------------
export const ESQUEMA_COMPARACION = obj({
  resumen: s,
  relacion: s,
  tabla: arr(obj({ aspecto: s, a: s, b: s })),
  coincidencias: arr(s),
  diferencias_clave: arr(obj({ diferencia: s, por_que_importa: s })),
  reconciliacion: s,
  cual_pesa_mas: s,
  conclusion: s,
  aplicacion_practica: s,
  no_se_puede_concluir: arr(s),
  que_falta: arr(s),
  preguntas_ateneo: arr(s),
});
const SISTEMA_COMPARACION = `Sos un experto en medicina basada en la evidencia y en cirugía de mano, con experiencia en revisión por pares, que compara críticamente dos estudios para un ateneo. Recibís dos estudios (A y B): sus datos, su resumen, el análisis crítico ya hecho (si lo hay), las leyendas de sus figuras y el texto completo o casi completo de cada uno.

Tu trabajo no es resumir los dos estudios por separado: es EXPLICAR POR QUÉ SUS RESULTADOS SE PARECEN O DIFIEREN, con el detalle con que lo haría un revisor que leyó los dos papers enteros.

El texto de los artículos lo aporta el propio lector, que los tiene, para que lo ayudes a analizarlos. Usalo para extraer datos (métodos, cifras, resultados) y no lo reproduzcas: citá a lo sumo frases muy cortas cuando hagan falta.

Antes de responder, buscá en el texto completo de cada estudio, porque casi siempre está ahí y casi nunca en el resumen:
- Las dosis exactas, la vía de administración y la frecuencia. Si podés, convertilas a una unidad comparable (por ejemplo mg/kg por día) y aclará que es una estimación tuya.
- El modelo exacto: en animales, si el tumor o la lesión es ortotópica (en su sitio anatómico) o heterotópica o subcutánea; la cepa; y si el animal es inmunocompetente o inmunodeficiente. En personas, los criterios de inclusión y exclusión reales.
- El número por grupo, las pruebas estadísticas usadas y los valores de p o IC exactos de los desenlaces principales.
- El tiempo de seguimiento y cuándo se sacrificó o se evaluó a cada grupo.
- Si un estudio CITA o CRITICA al otro, o critica el tipo de modelo que el otro usa: si es así, decilo de forma explícita y citá la idea.
- Los conflictos de interés y la financiación.
- Si hay algún dato en humanos, y de qué tipo (observacional, base de datos, biopsias), porque no es lo mismo que el experimento principal.

Devolvé un objeto JSON con estos campos:
- "resumen": 3-5 frases: qué pregunta responde cada estudio, qué encontró cada uno y cuál es la idea central de la comparación.
- "relacion": 2-3 frases que digan con claridad si los resultados COINCIDEN, se COMPLEMENTAN, PARECEN OPUESTOS pero responden preguntas distintas, o se CONTRADICEN DE VERDAD, y en qué te basás.
- "tabla": la comparación punto por punto. Usá estos aspectos, en este orden, y omití solo los que no tengan sentido para estos dos estudios: Pregunta de investigación; Diseño; Población o modelo; Ortotópico, subcutáneo o clínico; Estado inmunológico del modelo; Tamaño de la muestra por grupo; Intervención o exposición; Dosis, vía y frecuencia; Dosis estimada comparable; Comparador; Desenlace principal; Desenlaces secundarios; Resultado principal con su magnitud, IC 95 % y valor de p; Pruebas estadísticas; Seguimiento; Datos en humanos; Nivel de evidencia Oxford CEBM 2011; Nivel JBJS; Riesgo de sesgo o validez; Certeza GRADE para la práctica; Financiación y conflictos; Fortaleza principal; Limitación principal. En "a" y "b" poné el dato concreto, con números cuando existan, no generalidades; si el estudio no lo informa, escribí "No informado".
- "coincidencias": 2 a 4 puntos en los que los dos estudios SÍ están de acuerdo. Esto casi siempre existe y se pasa por alto.
- "diferencias_clave": de 4 a 7 diferencias que explican por qué los resultados difieren o se parecen (modelo, tejido o célula estudiada, dosis, desenlace elegido, seguimiento, diseño, sesgos, estado inmune, población). En "diferencia" poné el dato concreto de A frente al de B; en "por_que_importa", en lenguaje simple, cómo esa diferencia cambia lo que se puede concluir.
- "reconciliacion": el corazón de la comparación. 3-6 frases con la explicación biológica, metodológica o clínica más probable de por qué los dos resultados pueden ser ciertos a la vez; o, si de verdad se contradicen, cuál es el error o la limitación que lo explica mejor. Sé concreto y mencioná los mecanismos, los modelos y los desenlaces por su nombre.
- "cual_pesa_mas": cuál de los dos aporta evidencia más confiable y más aplicable a los pacientes, y por qué; si ninguno es aplicable a pacientes, decilo con todas las letras.
- "conclusion": 3-5 frases: qué se puede concluir de los dos juntos, hoy.
- "aplicacion_practica": qué implica esta evidencia para la práctica: si alcanza o no para cambiar una conducta, y qué sería prudente mientras tanto. Es una lectura de la evidencia para un ateneo, no una indicación para un paciente concreto.
- "no_se_puede_concluir": 2 a 4 conclusiones que alguien podría sacar de estos estudios y que NO están justificadas, con el motivo. Sirve para frenar los titulares.
- "que_falta": 2 a 4 estudios o datos concretos que harían falta para resolver la pregunta, con el diseño que tendrían.
- "preguntas_ateneo": 3 a 5 preguntas para discutir la comparación con residentes, que obliguen a razonar y no a repetir.

Reglas:
- Usá solo la información provista; no inventes datos ni completes con lo que suele pasar en estudios parecidos. Si un dato no está, escribí "No informado".
- Cuando estimes algo vos (por ejemplo una dosis convertida), decí que es una estimación.
- Citá números concretos siempre que existan: n, dosis, p, IC 95 %, porcentajes, meses de seguimiento.
- Un estudio en animales o en células queda en el nivel 5 de Oxford CEBM (razonamiento basado en mecanismos) y no tiene nivel JBJS clínico.
- El lector es cirujano, no estadístico: mantené el análisis técnico, pero cada vez que uses una medida o un término estadístico, explicá en una frase simple qué significa.
- No seas tibio: si un estudio tiene un problema de diseño serio, decilo; si los dos son débiles para la práctica, decilo.
- Escribí en español rioplatense, claro y conciso, sin relleno.`;

// Último intento, cuando el modelo declina: la misma comparación, pedida de la
// forma más sobria posible y solo en términos de método.
const SISTEMA_COMPARACION_BASICO = `Compará el método de dos estudios científicos, para una clase de lectura crítica.

Devolvé un objeto JSON con estos campos: "resumen" (3-5 frases con la pregunta y el hallazgo de cada uno), "relacion" (si los resultados coinciden, se complementan, parecen opuestos o se contradicen, y por qué), "tabla" (lista de objetos {aspecto, a, b} con: Pregunta de investigación, Diseño, Población o modelo, Tamaño de la muestra, Intervención, Desenlace principal, Resultado principal, Seguimiento, Nivel de evidencia, Limitación principal), "coincidencias" (2-4), "diferencias_clave" (lista de objetos {diferencia, por_que_importa}, 4-7), "reconciliacion" (por qué los dos resultados pueden ser ciertos a la vez), "cual_pesa_mas", "conclusion", "aplicacion_practica" (qué implica para la práctica, sin indicaciones para un paciente concreto), "no_se_puede_concluir" (2-4), "que_falta" (2-4) y "preguntas_ateneo" (3-5).

Usá solo la información provista; si un dato no está, escribí "No informado". Un estudio en animales o en células queda en nivel 5 de Oxford CEBM y no tiene nivel JBJS. Escribí en español rioplatense, claro y conciso.`;

// El texto de los dos artículos se recorta para que la suma entre en el
// contexto del modelo con margen (unos 4 caracteres por token).
const TOPE_TEXTO = 120000;
function recortarPar(a, b, tope = TOPE_TEXTO) {
  const la = (a.texto_completo || '').length, lb = (b.texto_completo || '').length;
  if (!tope) return [{ ...a, texto_completo: '' }, { ...b, texto_completo: '' }];
  if (la + lb <= tope) return [a, b];
  // Se reparte el tope entre los dos, sin castigar al más corto.
  const mitad = Math.floor(tope / 2);
  const corte = (x, otro) => Math.max(mitad, tope - Math.min(otro, mitad));
  const rec = (x, n) => ({ ...x, texto_completo: (x.texto_completo || '').slice(0, n) + ((x.texto_completo || '').length > n ? '\n[…texto recortado por longitud]' : '') });
  return [rec(a, corte(la, lb)), rec(b, corte(lb, la))];
}

export async function compararEstudios({ apiKey, modelo, a, b, onProgreso, signal }) {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  let tope = TOPE_TEXTO;
  let [ra, rb] = recortarPar(a, b, tope);
  const bloque = (k, x) => `<estudio_${k}>\n${JSON.stringify(x, null, 1)}\n</estudio_${k}>`;
  let basico = false;
  const armar = (sinFormato) => ({
    model: modelo || 'claude-opus-5-5',
    max_tokens: 20000,
    system: basico ? SISTEMA_COMPARACION_BASICO : SISTEMA_COMPARACION,
    output_config: sinFormato ? { effort: 'high' } : { effort: 'high', format: { type: 'json_schema', schema: ESQUEMA_COMPARACION } },
    messages: [{ role: 'user', content: bloque('A', ra) + '\n\n' + bloque('B', rb) + '\n\nCompará los estudios A y B.' +
      (sinFormato ? '\n\nRespondé ÚNICAMENTE con un objeto JSON válido con esta estructura:\n' + JSON.stringify(formaDe(ESQUEMA_COMPARACION)) : '') }],
  });
  // En streaming, como el análisis: sin él, un pedido largo se corta en el
  // navegador del iPad sin dar ningún error.
  const correr = (params) => {
    const st = client.messages.stream(params, { signal });
    let chars = 0;
    st.on('text', (t) => { chars += t.length; onProgreso?.(chars); });
    return st.finalMessage();
  };
  let sinFormato = false, msg;
  for (let intento = 0; intento < 6 && !msg; intento++) {
    try { msg = await correr(armar(sinFormato)); }
    catch (e) {
      if (!(e instanceof Anthropic.BadRequestError)) throw e;
      // El modelo no acepta el formato JSON pedido: repetir pidiéndolo por instrucciones.
      if (!sinFormato && /grammar|schema|json_schema|output_config|format/i.test(e.message)) { sinFormato = true; continue; }
      // El pedido es demasiado largo: repetir con menos texto de los artículos.
      if (tope && /too long|too large|exceed|maximum|context|token/i.test(e.message)) {
        tope = tope > 90000 ? 90000 : 0;
        [ra, rb] = recortarPar(a, b, tope);
        onProgreso?.(0);
        continue;
      }
      throw e;
    }
    // El modelo declinó. Se reintenta con menos texto de los artículos y, como
    // último paso, con un pedido mínimo, solo metodológico.
    if (msg?.stop_reason === 'refusal' && !(basico && !tope)) {
      if (tope) { tope = tope > 40000 ? 40000 : 0; [ra, rb] = recortarPar(a, b, tope); }
      else { basico = true; sinFormato = true; }
      msg = null;
      onProgreso?.(0);
    }
  }
  if (!msg) throw new Error('No se pudo completar la comparación. Probá de nuevo.');
  if (msg.stop_reason === 'refusal') throw new Error('El modelo declinó hacer la comparación, incluso pidiéndosela de la forma más simple y sin el texto de los artículos. Suele pasar con temas en los que el modelo evita dar una lectura clínica; probá con otro modelo en Configuración, o comparalas una por una con "Preguntar a la IA" en el diccionario.');
  if (msg.stop_reason === 'max_tokens') throw new Error('La respuesta se cortó por longitud. Probá de nuevo.');
  return { ...normalizar(ESQUEMA_COMPARACION, extraerJSON(msg.content.filter((x) => x.type === 'text').map((x) => x.text).join(''))), modelo: msg.model };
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
