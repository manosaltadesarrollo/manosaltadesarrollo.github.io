// Base de conocimiento: diseños de estudio, niveles de evidencia, guías de reporte
// (red EQUATOR) y herramientas de riesgo de sesgo. Todo en español.
// Los ítems de cada lista son una selección de los puntos clave de cada guía,
// redactados de forma abreviada; no reemplazan la lista oficial completa.

export const norm = (s) =>
  (s || '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/ +- +(?=[a-z])/g, '-');

// ---------------------------------------------------------------------------
// Diseños
// ---------------------------------------------------------------------------
// cebm: nivel Oxford CEBM 2011 según tipo de pregunta (t: tratamiento/daño,
//       d: diagnóstico, p: pronóstico). jbjs: nivel JBJS / AAOS (I a V).
export const DISENOS = {
  sr_ma_rct: { nombre: 'Revisión sistemática / metaanálisis de ECA', cebm: { t: '1', d: '1', p: '1' }, jbjs: 'I', grade: 'alta',
    nota: 'El nivel de una revisión depende de los estudios que incluye: con ECA homogéneos es nivel 1/I.' },
  sr: { nombre: 'Revisión sistemática / metaanálisis (estudios observacionales o mixtos)', cebm: { t: '3', d: '3', p: '3' }, jbjs: 'III', grade: 'baja',
    nota: 'Una revisión de estudios de nivel II-III hereda ese nivel; revisar qué diseños incluye.' },
  rct: { nombre: 'Ensayo clínico aleatorizado (ECA)', cebm: { t: '2', d: '2', p: '2' }, jbjs: 'I', grade: 'alta',
    nota: 'Un ECA de baja calidad (pérdidas >20 %, sin enmascaramiento, sin ocultamiento de la asignación) baja a nivel II.' },
  nonrand_trial: { nombre: 'Ensayo clínico no aleatorizado / cuasiexperimental', cebm: { t: '3', d: '3', p: '3' }, jbjs: 'II', grade: 'baja' },
  cohort_prosp: { nombre: 'Cohorte prospectiva', cebm: { t: '3', d: '3', p: '2' }, jbjs: 'II', grade: 'baja',
    nota: 'En preguntas de pronóstico, una cohorte de inicio prospectiva de buena calidad es nivel 2 (CEBM) / I (JBJS).' },
  cohort_retro: { nombre: 'Cohorte retrospectiva / estudio comparativo retrospectivo', cebm: { t: '3', d: '3', p: '3' }, jbjs: 'III', grade: 'baja' },
  case_control: { nombre: 'Casos y controles', cebm: { t: '4', d: '4', p: '4' }, jbjs: 'III', grade: 'baja' },
  cross_sectional: { nombre: 'Transversal', cebm: { t: '4', d: '2', p: '4' }, jbjs: 'III', grade: 'baja' },
  diag_accuracy: { nombre: 'Estudio de exactitud diagnóstica', cebm: { t: '-', d: '2', p: '-' }, jbjs: 'II', grade: 'alta',
    nota: 'Pacientes consecutivos + patrón de referencia aplicado a todos + enmascaramiento: nivel 2 (CEBM) / I (JBJS). Sin eso: 3 / III o menor. En GRADE para diagnóstico, los estudios transversales de exactitud parten de certeza alta.' },
  prognostic_model: { nombre: 'Modelo predictivo / pronóstico', cebm: { t: '-', d: '-', p: '2' }, jbjs: 'II', grade: 'baja' },
  case_series: { nombre: 'Serie de casos', cebm: { t: '4', d: '4', p: '4' }, jbjs: 'IV', grade: 'muy_baja' },
  case_report: { nombre: 'Reporte de caso', cebm: { t: '5', d: '5', p: '5' }, jbjs: 'V', grade: 'muy_baja' },
  guideline: { nombre: 'Guía de práctica clínica / consenso', cebm: { t: '—', d: '—', p: '—' }, jbjs: '—', grade: null,
    nota: 'Las guías no tienen un nivel propio: se valoran por su metodología (AGREE II) y por la evidencia que citan.' },
  econ: { nombre: 'Evaluación económica', cebm: { t: '—', d: '—', p: '—' }, jbjs: 'I-IV', grade: null,
    nota: 'JBJS clasifica los estudios económicos según la calidad de los datos de costos y la sensibilidad del análisis.' },
  qualitative: { nombre: 'Estudio cualitativo', cebm: { t: '—', d: '—', p: '—' }, jbjs: '—', grade: null },
  narrative_review: { nombre: 'Revisión narrativa', cebm: { t: '5', d: '5', p: '5' }, jbjs: 'V', grade: 'muy_baja',
    nota: 'Sin búsqueda sistemática equivale a opinión de expertos.' },
  animal: { nombre: 'Estudio en animales / laboratorio / cadáver / biomecánico', cebm: { t: '5', d: '5', p: '5' }, jbjs: 'V*', grade: 'muy_baja',
    nota: 'Evidencia preclínica: razonamiento basado en mecanismos (CEBM 5). JBJS los publica como "estudio de ciencia básica / biomecánico", sin nivel clínico.' },
  expert_opinion: { nombre: 'Opinión de expertos / editorial / carta', cebm: { t: '5', d: '5', p: '5' }, jbjs: 'V', grade: 'muy_baja' },
  protocol: { nombre: 'Protocolo de estudio', cebm: { t: '—', d: '—', p: '—' }, jbjs: '—', grade: null,
    nota: 'Un protocolo no aporta resultados: no tiene nivel de evidencia.' },
  qi: { nombre: 'Mejora de la calidad asistencial', cebm: { t: '4', d: '4', p: '4' }, jbjs: 'IV', grade: 'muy_baja' },
};

export const PREGUNTAS = {
  tratamiento: 'Tratamiento / intervención',
  diagnostico: 'Diagnóstico',
  pronostico: 'Pronóstico',
  dano_etiologia: 'Daño / etiología',
  economico: 'Económica',
  cualitativo: 'Experiencia / cualitativa',
  otro: 'Otra',
};

export const CEBM_TEXTO = {
  '1': 'Nivel 1 — revisión sistemática de los mejores diseños',
  '2': 'Nivel 2 — estudio individual del mejor diseño',
  '3': 'Nivel 3 — estudio controlado no aleatorizado / cohorte',
  '4': 'Nivel 4 — series de casos, casos y controles, controles históricos',
  '5': 'Nivel 5 — razonamiento basado en mecanismos / opinión',
};

export const JBJS_TEXTO = {
  I: 'Nivel I — ECA de alta calidad o revisión de estudios nivel I',
  II: 'Nivel II — ECA de menor calidad, cohorte prospectiva',
  III: 'Nivel III — cohorte retrospectiva, casos y controles',
  IV: 'Nivel IV — serie de casos',
  V: 'Nivel V — opinión de expertos, reporte de caso',
};

// ---------------------------------------------------------------------------
// Detección del diseño
// ---------------------------------------------------------------------------
const RX = {
  ma: /meta-?analys|metaanalis|meta-?analis/,
  sr: /systematic(al)?(ly)? review|revision sistematica|systematic literature search|prisma/,
  umbrella: /umbrella review|overview of (systematic )?reviews/,
  rctInSr: /randomi[sz]ed (controlled )?trials|ensayos (clinicos )?aleatorizados|\brcts\b/,
  rct: /randomi[sz]ed|randomly (assigned|allocated)|aleatori[sz]ad|asignad[oa]s? al azar|random allocation/,
  protocol: /study protocol|protocol for a|trial protocol|protocolo de(l)? (estudio|ensayo)/,
  diag: /sensitivity and specificity|diagnostic (accuracy|performance|value)|sensibilidad y especificidad|exactitud diagnostica|valor diagnostico|positive predictive value|valor predictivo|reference standard|patron de referencia|area under the (roc )?curve|\bauc\b|receiver operating/,
  model: /prediction model|predictive model|risk score|nomogram|machine learning|deep learning|modelo predictivo|aprendizaje automatico|c-statistic|calibration/,
  prosp: /prospective(ly)?|prospectiv/,
  retro: /retrospective(ly)?|retrospectiv|chart review|revision de (historias|registros)|database review/,
  cohort: /cohort|cohorte|registry|registro (nacional|de pacientes)|database/,
  caseControl: /case-?control|casos y controles/,
  cross: /cross-?sectional|transversal|survey|encuesta|questionnaire study/,
  caseSeries: /case series|serie de casos|consecutive patients|pacientes consecutivos|we (report|present) (our )?(results|experience)|nuestra experiencia/,
  caseReport: /case report|reporte de (un )?caso|presentacion de (un )?caso|we (report|present|describe) (a|an|the case)/,
  guideline: /clinical practice guideline|guia de practica clinica|consensus statement|consenso|recommendations? (of|from) the|delphi/,
  econ: /cost-?effectiveness|cost-?utility|qaly|incremental cost|costo-?efectividad|analisis de costos|economic evaluation/,
  qual: /qualitative|semi-?structured interview|focus group|thematic analysis|cualitativ|grupos? focal|entrevistas semiestructuradas/,
  animal: /\b(rats?|mice|murine|rabbits?|porcine|ovine|canine|in vitro|cadaver|cadaveric|biomechanical|ratas?|ratones|conejos?|cadaveres?|biomecanic)\b/,
  narrative: /narrative review|literature review|review of the literature|revision narrativa|revision de la literatura|current concepts|state of the art/,
  editorial: /editorial|commentary|letter to the editor|carta al editor|opinion/,
  qi: /quality improvement|mejora de la calidad|plan-do-study-act|pdsa/,
  nonrand: /non-?randomi[sz]ed|no aleatorizad|quasi-?experimental|cuasi-?experimental|single-?arm trial|historical control/,
  control: /control group|grupo control|compared (with|to)|comparamos|versus|\bvs\.?\b/,
};

// pubTypes: lista de tipos de publicación (PubMed/Europe PMC); mesh: lista de descriptores.
export function detectarDiseno({ pubTypes = [], mesh = [], titulo = '', texto = '' }) {
  const pt = norm(pubTypes.join(' | '));
  const ms = norm(mesh.join(' | '));
  const ti = norm(titulo);
  // Para el texto completo usar sobre todo título + resumen + métodos (los primeros ~15000 caracteres)
  const tx = norm(texto).slice(0, 15000);
  const all = ti + ' ' + tx;
  const razones = [];
  const r = (id, conf, why) => { razones.push(why); return { id, confianza: conf, razones }; };

  if (/retracted publication|retraction of publication/.test(pt)) razones.push('⚠ PubMed lo marca como artículo RETRACTADO.');
  if (/study protocol|clinical trial protocol/.test(pt) || RX.protocol.test(ti)) return r('protocol', 'alta', 'Tipo de publicación / título: protocolo.');
  if (/practice guideline|guideline|consensus development conference/.test(pt) || RX.guideline.test(ti)) return r('guideline', /guideline/.test(pt) ? 'alta' : 'media', 'Tipo de publicación o título: guía / consenso.');
  if (/meta-analysis|systematic review/.test(pt) || RX.ma.test(ti) || RX.sr.test(ti) || RX.umbrella.test(ti)) {
    const deEca = RX.rctInSr.test(all) && !/observational|cohort|non-?randomi[sz]ed|observacional|cohorte/.test(ti + ' ' + tx.slice(0, 2500));
    return r(deEca ? 'sr_ma_rct' : 'sr', /meta-analysis|systematic review/.test(pt) ? 'alta' : 'media',
      deEca ? 'Revisión sistemática / metaanálisis que incluye ensayos aleatorizados.' : 'Revisión sistemática / metaanálisis (incluye estudios no aleatorizados o no está claro).');
  }
  if (/case reports/.test(pt) || RX.caseReport.test(ti)) return r('case_report', /case reports/.test(pt) ? 'alta' : 'media', 'Tipo de publicación / título: reporte de caso.');
  if (/editorial|comment|letter/.test(pt) && !/journal article.*(randomized|cohort)/.test(pt)) return r('expert_opinion', 'alta', 'Tipo de publicación: editorial / comentario / carta.');
  if (/randomized controlled trial|pragmatic clinical trial|equivalence trial/.test(pt) || (RX.rct.test(ti) && !RX.nonrand.test(ti)))
    return r('rct', /randomized controlled trial/.test(pt) ? 'alta' : 'media', 'Tipo de publicación / título: ensayo aleatorizado.');
  if (/economic|cost-benefit/.test(pt) || RX.econ.test(ti)) return r('econ', 'media', 'Evaluación económica (costos / QALY).');
  if (RX.animal.test(ti) || (/animals/.test(ms) && !/humans/.test(ms)) || /in vitro techniques|cadaver/.test(ms))
    return r('animal', 'media', 'Estudio preclínico (animales, cadáveres, laboratorio o biomecánico).');
  if (/qualitative research/.test(pt + ms) || RX.qual.test(ti)) return r('qualitative', 'media', 'Metodología cualitativa.');
  if (RX.model.test(ti) || (RX.model.test(tx.slice(0, 3000)) && /prognos|predict|pronost|predic/.test(ti)))
    return r('prognostic_model', 'media', 'Desarrollo o validación de un modelo predictivo.');
  if (/validation study|sensitivity and specificity|roc curve|predictive value of tests/.test(pt + ' ' + ms) || RX.diag.test(ti) || (RX.diag.test(tx.slice(0, 3000)) && /diagnos|ultrasound|ecograf|mri|resonancia|test/.test(ti)))
    return r('diag_accuracy', 'media', 'Evalúa exactitud de una prueba diagnóstica (sensibilidad, especificidad, AUC).');
  if (RX.qi.test(ti)) return r('qi', 'media', 'Proyecto de mejora de la calidad.');
  if (/clinical trial|controlled clinical trial/.test(pt) || RX.nonrand.test(ti)) {
    if (RX.rct.test(tx.slice(0, 3000)) && !RX.nonrand.test(all)) return r('rct', 'media', 'Ensayo clínico que menciona aleatorización.');
    return r('nonrand_trial', 'media', 'Ensayo clínico sin aleatorización clara.');
  }
  if (/case-control studies/.test(ms) || RX.caseControl.test(ti) || RX.caseControl.test(tx.slice(0, 3000))) return r('case_control', 'media', 'Diseño de casos y controles.');
  if (/cross-sectional studies|surveys and questionnaires/.test(ms) || RX.cross.test(ti)) return r('cross_sectional', 'media', 'Diseño transversal / encuesta.');
  if (/review/.test(pt) || RX.narrative.test(ti)) return r('narrative_review', 'media', 'Revisión no sistemática (narrativa).');
  if (RX.rct.test(tx.slice(0, 4000)) && !RX.nonrand.test(tx.slice(0, 4000)) && !/retrospect/.test(tx.slice(0, 4000)))
    return r('rct', 'baja', 'El resumen/métodos mencionan aleatorización.');
  const prosp = /prospective studies/.test(ms) || RX.prosp.test(ti) || RX.prosp.test(tx.slice(0, 3000));
  const retro = /retrospective studies/.test(ms) || RX.retro.test(ti) || RX.retro.test(tx.slice(0, 3000));
  const cohorte = /cohort studies|follow-up studies|longitudinal studies/.test(ms) || RX.cohort.test(ti + ' ' + tx.slice(0, 3000));
  const control = RX.control.test(ti + ' ' + tx.slice(0, 3000)) || /comparative study/.test(pt);
  if (cohorte || control) {
    if (prosp && !retro) return r('cohort_prosp', 'media', 'Estudio observacional prospectivo con grupo de comparación o cohorte.');
    return r('cohort_retro', retro ? 'media' : 'baja', retro ? 'Estudio observacional retrospectivo comparativo.' : 'Estudio observacional comparativo (no se aclara si es prospectivo; se asume retrospectivo).');
  }
  if (RX.caseSeries.test(all) || prosp || retro || /journal article/.test(pt))
    return r('case_series', 'baja', 'Estudio clínico sin grupo control identificable: se asume serie de casos.');
  if (RX.editorial.test(ti)) return r('expert_opinion', 'baja', 'Parece un texto de opinión.');
  return r('case_series', 'baja', 'No se pudo identificar el diseño con seguridad; revisar manualmente.');
}

export function detectarPregunta(diseno, texto, titulo = '') {
  const t = norm(titulo + ' ' + (texto || '').slice(0, 6000));
  if (diseno === 'diag_accuracy') return 'diagnostico';
  if (diseno === 'prognostic_model') return 'pronostico';
  if (diseno === 'econ') return 'economico';
  if (diseno === 'qualitative') return 'cualitativo';
  if (/risk factors?|protective factors?|factores (de riesgo|protectores)|association between|associated with|asociacion entre|asociado a/.test(norm(titulo))) return 'dano_etiologia';
  if (diseno === 'case_control') return 'dano_etiologia';
  if (RX.diag.test(t) && /diagnos/.test(t)) return 'diagnostico';
  if (/prognos|pronost|predictors? of|risk factors? for|factores de riesgo|survival|supervivencia|natural history|historia natural/.test(t)) return 'pronostico';
  if (/adverse|complication|harm|safety|incidence of|complicaciones|seguridad|etiolog/.test(norm(titulo))) return 'dano_etiologia';
  return 'tratamiento';
}

export function niveles(disenoId, pregunta) {
  const d = DISENOS[disenoId] || DISENOS.case_series;
  const k = pregunta === 'diagnostico' ? 'd' : pregunta === 'pronostico' ? 'p' : 't';
  let jb = d.jbjs;
  if (pregunta === 'pronostico' && disenoId === 'cohort_prosp') jb = 'I-II';
  if (pregunta === 'pronostico' && disenoId === 'cohort_retro') jb = 'III';
  let jbTipo = { diagnostico: 'Diagnóstico', pronostico: 'Pronóstico', economico: 'Económico' }[pregunta] || 'Terapéutico';
  return { cebm: d.cebm[k], jbjs: jb, jbjsTipo: jbTipo, grade: d.grade, nota: d.nota || '' };
}

// ---------------------------------------------------------------------------
// Guías de reporte y herramientas de sesgo por diseño
// ---------------------------------------------------------------------------
export const GUIAS = {
  CONSORT: { nombre: 'CONSORT 2025', url: 'https://www.equator-network.org/reporting-guidelines/consort/', para: 'Ensayos clínicos aleatorizados',
    extra: 'Para cirugía considerar la extensión CONSORT para tratamientos no farmacológicos.' },
  SPIRIT: { nombre: 'SPIRIT 2025', url: 'https://www.equator-network.org/reporting-guidelines/spirit-2013-statement-defining-standard-protocol-items-for-clinical-trials/', para: 'Protocolos de ensayos clínicos' },
  PRISMA: { nombre: 'PRISMA 2020', url: 'https://www.equator-network.org/reporting-guidelines/prisma/', para: 'Revisiones sistemáticas y metaanálisis' },
  STROBE: { nombre: 'STROBE', url: 'https://www.equator-network.org/reporting-guidelines/strobe/', para: 'Estudios observacionales (cohortes, casos y controles, transversales)',
    extra: 'En cohortes quirúrgicas puede usarse además STROCSS.' },
  STARD: { nombre: 'STARD 2015', url: 'https://www.equator-network.org/reporting-guidelines/stard/', para: 'Estudios de exactitud diagnóstica' },
  TRIPOD: { nombre: 'TRIPOD+AI (2024)', url: 'https://www.equator-network.org/reporting-guidelines/tripod-statement/', para: 'Modelos predictivos (incluye aprendizaje automático)' },
  CARE: { nombre: 'CARE / SCARE', url: 'https://www.equator-network.org/reporting-guidelines/care/', para: 'Reportes de caso (SCARE para casos quirúrgicos)' },
  PROCESS: { nombre: 'PROCESS / JBI series de casos', url: 'https://www.equator-network.org/', para: 'Series de casos (PROCESS para series quirúrgicas)' },
  AGREE: { nombre: 'AGREE II / RIGHT', url: 'https://www.agreetrust.org/', para: 'Guías de práctica clínica' },
  CHEERS: { nombre: 'CHEERS 2022', url: 'https://www.equator-network.org/reporting-guidelines/cheers/', para: 'Evaluaciones económicas' },
  SRQR: { nombre: 'SRQR / COREQ', url: 'https://www.equator-network.org/reporting-guidelines/srqr/', para: 'Investigación cualitativa' },
  ARRIVE: { nombre: 'ARRIVE 2.0', url: 'https://arriveguidelines.org/', para: 'Investigación en animales' },
  SANRA: { nombre: 'SANRA', url: 'https://www.equator-network.org/', para: 'Revisiones narrativas' },
  TREND: { nombre: 'TREND', url: 'https://www.equator-network.org/reporting-guidelines/improving-the-reporting-quality-of-nonrandomized-evaluations-of-behavioral-and-public-health-interventions-the-trend-statement/', para: 'Evaluaciones no aleatorizadas' },
  SQUIRE: { nombre: 'SQUIRE 2.0', url: 'https://www.equator-network.org/reporting-guidelines/squire/', para: 'Mejora de la calidad' },
  NINGUNA: { nombre: 'Sin guía específica', url: 'https://www.equator-network.org/', para: 'Textos de opinión' },
};

export const MAPA = {
  sr_ma_rct: { guia: 'PRISMA', sesgo: 'AMSTAR 2 (calidad de la revisión) / ROBIS; RoB 2 para los ECA incluidos' },
  sr: { guia: 'PRISMA', sesgo: 'AMSTAR 2 / ROBIS; ROBINS-I v2 o NOS para los estudios incluidos' },
  rct: { guia: 'CONSORT', sesgo: 'RoB 2 (Cochrane)' },
  nonrand_trial: { guia: 'TREND', sesgo: 'ROBINS-I v2' },
  cohort_prosp: { guia: 'STROBE', sesgo: 'ROBINS-I v2 (intervenciones) / ROBINS-E (exposiciones) / Newcastle-Ottawa' },
  cohort_retro: { guia: 'STROBE', sesgo: 'ROBINS-I v2 (intervenciones) / ROBINS-E (exposiciones) / Newcastle-Ottawa' },
  case_control: { guia: 'STROBE', sesgo: 'Newcastle-Ottawa / ROBINS-E' },
  cross_sectional: { guia: 'STROBE', sesgo: 'JBI para estudios transversales / AXIS' },
  diag_accuracy: { guia: 'STARD', sesgo: 'QUADAS-2' },
  prognostic_model: { guia: 'TRIPOD', sesgo: 'PROBAST' },
  case_series: { guia: 'PROCESS', sesgo: 'JBI para series de casos / índice MINORS' },
  case_report: { guia: 'CARE', sesgo: 'JBI para reportes de caso' },
  guideline: { guia: 'AGREE', sesgo: 'AGREE II' },
  econ: { guia: 'CHEERS', sesgo: 'CHEC / lista de Drummond' },
  qualitative: { guia: 'SRQR', sesgo: 'CASP cualitativo' },
  narrative_review: { guia: 'SANRA', sesgo: 'SANRA' },
  animal: { guia: 'ARRIVE', sesgo: 'SYRCLE (animales)' },
  expert_opinion: { guia: 'NINGUNA', sesgo: 'JBI para textos y opinión' },
  protocol: { guia: 'SPIRIT', sesgo: '—' },
  qi: { guia: 'SQUIRE', sesgo: '—' },
};

// ---------------------------------------------------------------------------
// Listas de verificación. Cada ítem: [sección, texto, patrones (regex sobre texto normalizado)]
// Los patrones buscan evidencia de que el ítem está reportado; si no se encuentra,
// el ítem queda como "no encontrado" (no necesariamente ausente: revisar).
// ---------------------------------------------------------------------------
const COMUNES_FINAL = [
  ['Otros', 'Aprobación de comité de ética y consentimiento informado', /ethic|institutional review board|\birb\b|comite de etica|consentimiento informado|informed consent|helsinki/],
  ['Otros', 'Fuente de financiamiento declarada', /funding|funded by|grant|financiad|financiamiento|financiacion|supported by/],
  ['Otros', 'Conflictos de interés declarados', /conflicts? of interest|competing interest|disclosure|conflicto(s)? de interes|declaration of interest/],
  ['Otros', 'Disponibilidad de datos', /data (availability|sharing)|available (from the|upon|on) (corresponding author|request)|disponibilidad de (los )?datos/],
];

const LISTAS = {
  CONSORT: [
    ['Título y resumen', 'Identificado como ensayo aleatorizado en el título', /randomi[sz]ed|aleatori[sz]ad/, 'titulo'],
    ['Título y resumen', 'Resumen estructurado (diseño, métodos, resultados, conclusiones)', /background|objective|methods?|results?|conclusions?|objetivo|metodos|resultados|conclusion/],
    ['Abierta', 'Registro del ensayo (nombre del registro y número)', /nct\d{8}|isrctn|actrn|eudract|drks|chictr|trial regist|registro (del ensayo|de ensayos)|registered (at|in|with)|clinicaltrials\.gov|renis/],
    ['Abierta', 'Protocolo accesible y plan de análisis estadístico', /protocol (is |was )?(available|published)|statistical analysis plan|protocolo (publicado|disponible)/],
    ['Abierta', 'Disponibilidad de datos', /data (availability|sharing)|available (from|upon|on) (the )?(corresponding author|request)|disponibilidad de (los )?datos/],
    ['Abierta', 'Financiamiento y conflictos de interés', /funding|conflicts? of interest|competing interest|financiamiento|conflicto(s)? de interes/],
    ['Introducción', 'Objetivos específicos o hipótesis', /aim|objective|hypothes|purpose|objetivo|hipotesis|proposito/],
    ['Métodos', 'Diseño del ensayo (paralelo, factorial…) y razón de asignación', /parallel|factorial|crossover|cross-over|allocation ratio|1:1|paralelo|cruzado/],
    ['Métodos', 'Criterios de elegibilidad de participantes', /inclusion criteria|exclusion criteria|eligib|criterios de (inclusion|exclusion)|elegib/],
    ['Métodos', 'Ámbito y lugares donde se obtuvieron los datos', /\bcent(er|re)s?\b|hospital|\bclinics?\b|setting|multicent|centro|ambito/],
    ['Métodos', 'Intervenciones descritas con detalle suficiente para replicarlas (incluye experiencia del cirujano)', /intervention|procedure|surgical technique|surgeon|tecnica quirurgica|cirujano|intervencion/],
    ['Métodos', 'Desenlace primario y secundarios predefinidos (cómo y cuándo se midieron)', /primary (outcome|end ?point)|secondary outcome|desenlace primario|variable principal|resultado primario/],
    ['Métodos', 'Cálculo del tamaño muestral', /sample size|power (calculation|analysis)|tamano (de la )?muestra|calculo (del tamano )?muestral|potencia estadistica/],
    ['Métodos', 'Generación de la secuencia aleatoria (método)', /computer-generated|random number|block randomi|stratified randomi|random sequence|secuencia aleatoria|tabla de numeros aleatorios|sealedenvelope|randomi[sz]ation (sequence|list|was)/],
    ['Métodos', 'Ocultamiento de la asignación', /allocation concealment|sealed|opaque envelope|central(ised|ized)? (randomi|allocation)|sobres? (sellados?|opacos?)|ocultamiento/],
    ['Métodos', 'Enmascaramiento (quién estuvo ciego: pacientes, cirujanos, evaluadores, analistas)', /blind|mask|double-?blind|single-?blind|assessor|ciego|enmascarad|evaluador independiente/],
    ['Métodos', 'Métodos estadísticos y análisis por intención de tratar', /intention[- ]to[- ]treat|\bitt\b|per[- ]protocol|intencion de tratar|statistical analys|analisis estadistico/],
    ['Resultados', 'Diagrama de flujo de participantes (enrolados, asignados, perdidos, analizados)', /flow ?(diagram|chart)|consort diagram|diagrama de flujo|lost to follow|perdid[oa]s? (en|durante) el seguimiento|withdrew|dropout/],
    ['Resultados', 'Fechas de reclutamiento y seguimiento', /(recruit|enrol)\w* (between|from)|from (january|february|march|april|may|june|july|august|september|october|november|december)|entre (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)|\b(19|20)\d{2}\b.{0,15}\b(19|20)\d{2}\b/],
    ['Resultados', 'Tabla basal de características por grupo', /baseline (characteristics|demographic|data)|table 1|caracteristicas basales|tabla 1/],
    ['Resultados', 'Tamaño del efecto con intervalo de confianza para cada desenlace', /confidence interval|\b95 ?% ?ci\b|\bci\b|intervalo de confianza|\bic ?95/],
    ['Resultados', 'Daños y eventos adversos en cada grupo', /adverse event|complication|harm|side effect|eventos? adversos?|complicacion/],
    ['Discusión', 'Limitaciones (sesgos, imprecisión)', /limitation|limitacion/],
    ['Discusión', 'Generalización / validez externa', /generali[sz]|external validity|applicab|validez externa|aplicabilidad/],
    ['Discusión', 'Interpretación coherente con resultados (balance beneficio-daño)', /in conclusion|we conclude|en conclusion|concluimos|interpretation|interpretacion/],
  ],
  PRISMA: [
    ['Título y resumen', 'Identificada como revisión sistemática / metaanálisis', /systematic review|meta-?analy|revision sistematica|metaanalis/, 'titulo'],
    ['Introducción', 'Pregunta explícita (PICO)', /pico|population.{0,40}intervention|research question|pregunta de investigacion|objective/],
    ['Métodos', 'Protocolo registrado (p. ej., PROSPERO CRD…)', /prospero|crd\d{6,}|registered protocol|protocol (was )?registered|osf\.io|inplasy|registro del protocolo/],
    ['Métodos', 'Criterios de elegibilidad', /eligibility criteria|inclusion criteria|criterios de (elegibilidad|inclusion)/],
    ['Métodos', 'Fuentes de información y fecha de la última búsqueda', /medline|pubmed|embase|cochrane (library|central)|web of science|scopus|lilacs|searched (from|up to|until)|last search/],
    ['Métodos', 'Estrategia de búsqueda completa reproducible', /search strategy|search terms|mesh terms|boolean|estrategia de busqueda|supplementary.{0,40}search/],
    ['Métodos', 'Selección por dos revisores independientes', /two (independent )?(reviewers|authors|investigators)|independently (screened|assessed|extracted)|dos revisores|de forma independiente/],
    ['Métodos', 'Proceso de extracción de datos', /data (extraction|collection)|extracted|extraccion de datos/],
    ['Métodos', 'Evaluación del riesgo de sesgo de los estudios incluidos (herramienta)', /risk of bias|rob ?2|robins|newcastle|quadas|minors|jadad|riesgo de sesgo/],
    ['Métodos', 'Medidas de efecto y métodos de síntesis (modelo, heterogeneidad)', /random[- ]effects?|fixed[- ]effects?|heterogeneity|i2|i\^2|i ?squared|efectos aleatorios|heterogeneidad|forest plot/],
    ['Métodos', 'Evaluación del sesgo de publicación / de reporte', /publication bias|funnel plot|egger|sesgo de publicacion|grafico de embudo/],
    ['Métodos', 'Evaluación de la certeza de la evidencia (GRADE)', /\bgrade\b|certainty of (the )?evidence|quality of (the )?evidence|certeza de la evidencia/],
    ['Resultados', 'Diagrama de flujo PRISMA (identificados, excluidos con motivos, incluidos)', /flow ?(diagram|chart)|prisma (flow|diagram)|records (identified|screened)|diagrama de flujo/],
    ['Resultados', 'Características de los estudios incluidos', /characteristics of (the )?included|study characteristics|caracteristicas de los estudios/],
    ['Resultados', 'Resultados de síntesis con IC y heterogeneidad', /confidence interval|95 ?% ?ci|intervalo de confianza|pooled|combinad/],
    ['Discusión', 'Limitaciones de la evidencia y del proceso de revisión', /limitation|limitacion/],
    ['Otros', 'Financiamiento y conflictos de interés', /funding|conflicts? of interest|competing interest|financiamiento|conflicto(s)? de interes/],
  ],
  STROBE: [
    ['Título y resumen', 'Diseño indicado en el título o resumen', /cohort|case-?control|cross-?sectional|retrospective|prospective|cohorte|casos y controles|transversal|retrospectiv|prospectiv/, 'titulo_resumen'],
    ['Introducción', 'Objetivos específicos e hipótesis predefinidas', /aim|objective|hypothes|purpose|objetivo|hipotesis/],
    ['Métodos', 'Ámbito, lugares y fechas (reclutamiento, exposición, seguimiento)', /between (19|20)\d{2}|from (19|20)\d{2}|entre (19|20)\d{2}|period|periodo|hospital|cent(er|re)|centro/],
    ['Métodos', 'Participantes: criterios de elegibilidad y selección', /inclusion criteria|exclusion criteria|eligib|criterios de (inclusion|exclusion)|were excluded|excluded (due|because)|we excluded|control group (included|consisted)|fueron excluidos/],
    ['Métodos', 'Variables definidas: desenlaces, exposiciones, confusores', /outcome|exposure|confound|desenlace|exposicion|confus|variable/],
    ['Métodos', 'Fuentes de datos y métodos de medición (escalas validadas: DASH, PRWE, etc.)', /measured|assessed|questionnaire|score|scale|dash|prwe|mhq|bctq|boston|vas|eva|escala|cuestionario|goniomet|dynamomet|dinamomet/],
    ['Métodos', 'Medidas para abordar fuentes de sesgo', /bias|sesgo|blinded|blind to|ciego|enmascarad/],
    ['Métodos', 'Justificación del tamaño de muestra', /sample size|power|tamano (de la )?muestra|potencia/],
    ['Métodos', 'Métodos estadísticos, incluido control de confusores (multivariable, emparejamiento, propensión)', /multivariate|multivariable|regression|adjusted|propensity|matched|regresion|ajustad|emparejad|puntaje de propension/],
    ['Métodos', 'Manejo de datos faltantes y pérdidas de seguimiento', /missing data|lost to follow|imputation|datos faltantes|perdid[oa]s/],
    ['Resultados', 'Número de participantes en cada etapa (idealmente diagrama de flujo)', /flow ?(diagram|chart)|were (excluded|included)|fueron (excluidos|incluidos)|diagrama de flujo/],
    ['Resultados', 'Características de los participantes y tiempo de seguimiento', /mean (age|follow)|median (age|follow)|follow-?up of|edad media|seguimiento (medio|promedio)|baseline|table 1/],
    ['Resultados', 'Estimaciones crudas y ajustadas con intervalo de confianza', /confidence interval|95 ?% ?ci|odds ratio|hazard ratio|relative risk|intervalo de confianza|\bic ?95/],
    ['Discusión', 'Limitaciones (sesgo, confusión residual, imprecisión)', /limitation|limitacion/],
    ['Discusión', 'Interpretación prudente y generalización', /generali[sz]|external validity|validez externa|aplicabilidad/],
  ],
  STARD: [
    ['Título y resumen', 'Identificado como estudio de exactitud diagnóstica (sensibilidad, especificidad, AUC)', /sensitivity|specificity|accuracy|diagnostic|sensibilidad|especificidad|exactitud|diagnostic/, 'titulo_resumen'],
    ['Métodos', 'Diseño: recolección prospectiva o retrospectiva', /prospective|retrospective|prospectiv|retrospectiv/],
    ['Métodos', 'Criterios de elegibilidad y ámbito', /inclusion criteria|exclusion criteria|eligib|criterios de (inclusion|exclusion)/],
    ['Métodos', 'Muestreo consecutivo o aleatorio de participantes', /consecutive|consecutiv|random(ly)? (selected|sample)/],
    ['Métodos', 'Prueba índice descrita con detalle (incluye umbral predefinido)', /index test|cut-?off|threshold|prueba indice|punto de corte|umbral/],
    ['Métodos', 'Patrón de referencia descrito y justificado', /reference standard|gold standard|patron de (referencia|oro)|estandar de referencia|confirmed (by|with|at) (surgery|surgical|arthroscop|biopsy)/],
    ['Métodos', 'Enmascaramiento entre prueba índice y referencia', /blind|mask|unaware|ciego|enmascarad|sin conocer/],
    ['Métodos', 'Cálculo del tamaño muestral', /sample size|power|tamano (de la )?muestra/],
    ['Métodos', 'Manejo de resultados indeterminados o faltantes', /indeterminate|inconclusive|missing|indeterminad|no concluyente|faltantes/],
    ['Resultados', 'Diagrama de flujo de participantes', /flow ?(diagram|chart)|diagrama de flujo/],
    ['Resultados', 'Tabla 2x2 (VP, FP, FN, VN)', /2 ?x ?2|true positive|false positive|false negative|verdaderos? positivos?|falsos? (positivos?|negativos?)/],
    ['Resultados', 'Estimaciones de exactitud con IC 95 %', /confidence interval|95 ?% ?ci|intervalo de confianza|\bic ?95/],
    ['Resultados', 'Intervalo de tiempo entre prueba índice y referencia', /interval between|time between|within \d+ (days|weeks)|intervalo entre|dentro de \d+ (dias|semanas)/],
    ['Discusión', 'Limitaciones y uso clínico previsto', /limitation|limitacion|clinical (use|practice|implication)/],
  ],
  TRIPOD: [
    ['Título y resumen', 'Identificado como desarrollo y/o validación de un modelo predictivo', /predict|model|score|nomogram|machine learning|modelo|predic/, 'titulo_resumen'],
    ['Métodos', 'Fuente de datos y fechas', /data (source|set)|database|registry|cohort|base de datos|registro|between (19|20)\d{2}/],
    ['Métodos', 'Participantes: criterios y ámbito', /inclusion criteria|exclusion criteria|eligib|criterios de/],
    ['Métodos', 'Desenlace definido y cómo se determinó', /outcome (was )?defined|primary outcome|desenlace|outcome/],
    ['Métodos', 'Predictores definidos', /predictor|candidate variable|feature|predictor|variable candidata/],
    ['Métodos', 'Tamaño muestral / eventos por variable', /sample size|events per variable|\bepv\b|tamano (de la )?muestra/],
    ['Métodos', 'Datos faltantes', /missing data|imputation|datos faltantes|imputacion/],
    ['Métodos', 'Método de modelado y validación interna (bootstrap, validación cruzada)', /bootstrap|cross-?validation|internal validation|validacion (interna|cruzada)/],
    ['Métodos', 'Validación externa', /external validation|validacion externa|independent cohort|cohorte independiente/],
    ['Resultados', 'Discriminación (AUC / estadístico C) con IC', /\bauc\b|c-?statistic|c-?index|area under|discrimin/],
    ['Resultados', 'Calibración (gráfico, pendiente, intercepto)', /calibration|calibracion|hosmer/],
    ['Resultados', 'Modelo completo presentado (ecuación, coeficientes o código)', /equation|coefficients?|code (is )?available|github|ecuacion|coeficientes/],
    ['Discusión', 'Equidad / desempeño en subgrupos y limitaciones', /fairness|subgroup|equity|limitation|subgrupo|equidad|limitacion/],
  ],
  CARE: [
    ['Título', 'La palabra "reporte de caso" y el foco en el título', /case report|case presentation|reporte de caso|presentacion de (un )?caso/, 'titulo'],
    ['Resumen', 'Resumen: qué es único, síntomas, diagnóstico, intervención, desenlace', /abstract|resumen/],
    ['Introducción', 'Por qué el caso es relevante / revisión breve de la literatura', /rare|unusual|first (case|report)|infrecuente|raro|poco frecuente|primer caso/],
    ['Paciente', 'Datos demográficos y síntomas principales', /year-?old|anos de edad|\bmale\b|\bfemale\b|varon|mujer|presented with|consulto por/],
    ['Paciente', 'Antecedentes relevantes y cronología (línea de tiempo)', /history|timeline|antecedentes|cronolog|linea de tiempo/],
    ['Hallazgos', 'Examen físico y estudios diagnósticos', /examination|radiograph|x-?ray|mri|ultrasound|ct scan|examen fisico|radiograf|resonancia|ecograf|tomograf/],
    ['Intervención', 'Intervención detallada (técnica quirúrgica, cirujano, materiales)', /surgery|surgical|operat|procedure|cirugia|quirurgic|intervencion|tecnica/],
    ['Seguimiento', 'Desenlace y seguimiento (incluye medidas objetivas y del paciente)', /follow-?up|outcome|seguimiento|evolucion/],
    ['Seguimiento', 'Eventos adversos e imprevistos', /complication|adverse|complicacion|adverso/],
    ['Discusión', 'Fortalezas, limitaciones y lecciones principales', /limitation|lesson|take-?home|limitacion|leccion|ensenanza/],
    ['Paciente', 'Perspectiva del paciente', /patient('s)? perspective|perspectiva del paciente|patient (reported|satisfaction)/],
    ['Ética', 'Consentimiento informado del paciente', /consent|consentimiento/],
  ],
  PROCESS: [
    ['Título y resumen', 'Identificado como serie de casos (y si es retrospectiva o prospectiva)', /case series|serie de casos|retrospective|prospective|retrospectiv|prospectiv/, 'titulo_resumen'],
    ['Métodos', 'Registro del estudio (si corresponde)', /regist(ered|ry)|registrad|nct\d{8}|researchregistry/],
    ['Métodos', 'Centro(s), período y tipo de institución', /hospital|cent(er|re)|centro|between (19|20)\d{2}|entre (19|20)\d{2}/],
    ['Métodos', 'Criterios de inclusión claros', /inclusion criteria|criterios de inclusion|included (all|patients)/],
    ['Métodos', 'Inclusión consecutiva de pacientes', /consecutive|consecutiv/],
    ['Métodos', 'Intervención detallada y experiencia del cirujano', /surgeon|surgical technique|experience|cirujano|tecnica quirurgica|experiencia/],
    ['Métodos', 'Desenlaces medidos con instrumentos válidos (DASH, PRWE, fuerza, movilidad)', /dash|prwe|mhq|bctq|grip strength|range of motion|vas|fuerza de (prension|puno)|rango de movilidad|eva/],
    ['Resultados', 'Seguimiento: duración y pérdidas', /follow-?up|lost to follow|seguimiento|perdid[oa]s/],
    ['Resultados', 'Complicaciones reportadas (p. ej., Clavien-Dindo)', /complication|clavien|complicacion/],
    ['Resultados', 'Análisis estadístico apropiado', /statistic|estadistic|mean|median|media|mediana/],
    ['Discusión', 'Limitaciones (ausencia de control, sesgo de selección)', /limitation|limitacion/],
  ],
  AGREE: [
    ['Alcance', 'Objetivos, preguntas y población definidos', /objective|scope|population|objetivo|alcance|poblacion/],
    ['Participación', 'Panel multidisciplinario e inclusión de pacientes', /panel|multidisciplinary|stakeholder|patient (representative|partner)|multidisciplinari|pacientes/],
    ['Rigor', 'Búsqueda sistemática de la evidencia', /systematic (search|review)|search strategy|busqueda sistematica/],
    ['Rigor', 'Método explícito para formular recomendaciones (GRADE, Delphi)', /\bgrade\b|delphi|consensus|evidence to decision|consenso/],
    ['Rigor', 'Vínculo explícito entre recomendaciones y evidencia (certeza / fuerza)', /strong recommendation|weak recommendation|conditional|strength of recommendation|recomendacion (fuerte|debil|condicional)|level of evidence/],
    ['Rigor', 'Revisión externa y plan de actualización', /external review|updated|update|revision externa|actualiz/],
    ['Claridad', 'Recomendaciones específicas e inequívocas', /we recommend|we suggest|recomendamos|sugerimos|recommendation/],
    ['Aplicabilidad', 'Barreras, recursos e indicadores de monitoreo', /barrier|implementation|resource|audit|barrera|implementacion|recurso/],
    ['Independencia', 'Independencia editorial y conflictos de interés', /conflicts? of interest|competing interest|funding|conflicto(s)? de interes|financiamiento/],
  ],
  CHEERS: [
    ['Título y resumen', 'Identificado como evaluación económica', /cost|economic|qaly|costo|economic/, 'titulo_resumen'],
    ['Métodos', 'Perspectiva del análisis', /perspective|societal|payer|health(care)? system|perspectiva/],
    ['Métodos', 'Comparadores y horizonte temporal', /comparator|time horizon|horizonte temporal|comparador/],
    ['Métodos', 'Tasa de descuento', /discount|descuento/],
    ['Métodos', 'Desenlaces de salud (QALY, AVAC) y valoración', /qaly|utility|avac|utilidad|eq-?5d/],
    ['Métodos', 'Estimación de recursos y costos (fuente, año, moneda)', /unit cost|currency|price year|costo unitario|moneda|usd|\$/],
    ['Métodos', 'Modelo y supuestos', /markov|decision (tree|model)|model|arbol de decision|supuesto/],
    ['Resultados', 'Razón de costo-efectividad incremental (ICER)', /icer|incremental cost|razon de costo-?efectividad incremental/],
    ['Resultados', 'Análisis de sensibilidad / incertidumbre', /sensitivity analys|probabilistic|tornado|analisis de sensibilidad/],
    ['Otros', 'Participación de pacientes y financiamiento', /patient (involvement|engagement)|funding|financiamiento/],
  ],
  SRQR: [
    ['Métodos', 'Enfoque cualitativo y paradigma', /phenomenolog|grounded theory|ethnograph|thematic|fenomenolog|teoria fundamentada|tematico/],
    ['Métodos', 'Características y reflexividad del investigador', /reflexiv|researcher characteristics|reflexividad/],
    ['Métodos', 'Muestreo y saturación', /purposive|saturation|intencional|saturacion/],
    ['Métodos', 'Recolección de datos (entrevistas, grupos focales)', /interview|focus group|entrevista|grupo focal/],
    ['Métodos', 'Análisis de datos y técnicas de confiabilidad', /coding|codif|triangulat|member check|trustworth|triangulacion/],
    ['Resultados', 'Hallazgos sustentados con citas', /quote|participant \d|cita|participante \d/],
    ['Discusión', 'Limitaciones y transferibilidad', /limitation|transferab|limitacion|transferibilidad/],
  ],
  ARRIVE: [
    ['Diseño', 'Grupos experimental y control, unidad experimental', /control group|experimental unit|grupo control|unidad experimental/],
    ['Diseño', 'Tamaño muestral justificado', /sample size|power|tamano (de la )?muestra/],
    ['Diseño', 'Criterios de inclusión y exclusión', /inclusion|exclusion|inclusion|exclusion/],
    ['Diseño', 'Aleatorización', /randomi[sz]|aleatori/],
    ['Diseño', 'Enmascaramiento', /blind|mask|ciego|enmascar/],
    ['Diseño', 'Desenlaces definidos', /outcome|end ?point|desenlace|variable/],
    ['Métodos', 'Métodos estadísticos', /statistic|estadistic/],
    ['Métodos', 'Animales / especímenes descritos (especie, sexo, edad, estado)', /species|strain|male|female|age|weight|especie|cepa|edad|peso|specimen|especimen/],
    ['Ética', 'Aprobación ética y bienestar animal', /ethic|animal care|iacuc|etica|bienestar/],
    ['Resultados', 'Resultados con medida de variabilidad e IC', /standard deviation|confidence interval|\bsd\b|desviacion estandar|intervalo de confianza/],
  ],
  SANRA: [
    ['', 'Justificación de la importancia del tema', /important|relevan|importan|relevan/],
    ['', 'Objetivo o pregunta explícita', /aim|objective|purpose|objetivo|proposito/],
    ['', 'Descripción de la búsqueda bibliográfica', /searched|pubmed|medline|search|busqueda/],
    ['', 'Referenciación adecuada', /\[\d+\]|\(\d{4}\)|et al/],
    ['', 'Razonamiento científico (nivel de evidencia de lo citado)', /level of evidence|randomi[sz]ed|meta-?analy|nivel de evidencia|aleatoriz/],
    ['', 'Presentación adecuada de datos (desenlaces, magnitudes)', /%|rate|outcome|tasa|resultado/],
  ],
  TREND: null, // usa STROBE
  SQUIRE: null, // usa STROBE simplificado
  SPIRIT: null, // usa CONSORT (métodos)
  NINGUNA: [
    ['', 'Postura del autor fundamentada en evidencia citada', /\[\d+\]|et al|randomi[sz]ed|meta-?analy|evidence|evidencia/],
    ['', 'Conflictos de interés declarados', /conflicts? of interest|competing interest|conflicto(s)? de interes/],
  ],
};

export function listaPara(claveGuia) {
  let base = LISTAS[claveGuia];
  if (!base) base = claveGuia === 'SPIRIT' ? LISTAS.CONSORT.filter((x) => x[0] !== 'Resultados') : LISTAS.STROBE;
  const yaTieneOtros = base.some((x) => /conflict|ethic|etica/.test(String(x[2])) && x[0] === 'Otros');
  const extra = COMUNES_FINAL.filter((c) => !base.some((b) => b[1] === c[1]) && !(yaTieneOtros && c[1].startsWith('Conflictos')));
  return [...base, ...extra].map(([seccion, item, rx, donde]) => ({ seccion, item, rx, donde: donde || 'todo' }));
}

// Busca evidencia para cada ítem en el texto (se devuelve un fragmento de contexto).
export function evaluarLista(lista, { titulo = '', resumen = '', texto = '' }) {
  const fuentes = {
    titulo: titulo,
    titulo_resumen: titulo + '\n' + resumen,
    todo: titulo + '\n' + resumen + '\n' + texto,
  };
  return lista.map((it) => {
    const src = fuentes[it.donde] || fuentes.todo;
    const n = norm(src);
    const m = it.rx.exec(n);
    let evidencia = '';
    if (m) {
      // El texto normalizado conserva la longitud del original en la mayoría de los casos;
      // se toma el fragmento del original para mostrarlo legible.
      const a = Math.max(0, m.index - 90), b = Math.min(src.length, m.index + m[0].length + 110);
      evidencia = (a > 0 ? '…' : '') + src.slice(a, b).replace(/\s+/g, ' ').trim() + (b < src.length ? '…' : '');
    }
    return { ...it, auto: m ? 'encontrado' : 'no_encontrado', estado: m ? 'cumple' : 'no_determinable', evidencia };
  });
}

// ---------------------------------------------------------------------------
// Señales de alerta y datos clave extraídos del texto
// ---------------------------------------------------------------------------
export function extraerDatos(texto) {
  const t = norm(texto);
  const datos = {};
  const nums = [];
  const rxN = /\b(\d{1,3}(?:[,.]\d{3})+|\d{1,5})\s+(?:consecutive\s+|consecutivos?\s+)?(patients|participants|subjects|hands|wrists|fingers|digits|cases|individuals|pacientes|participantes|sujetos|manos|munecas|dedos|casos)\b/g;
  let m;
  while ((m = rxN.exec(t))) { const v = parseInt(m[1].replace(/[,.]/g, ''), 10); if (v > 0 && v < 5000000) nums.push({ v, u: m[2] }); }
  const rxN2 = /\bn\s?=\s?(\d{1,6})\b/g;
  while ((m = rxN2.exec(t))) nums.push({ v: parseInt(m[1], 10), u: 'n' });
  if (nums.length) { nums.sort((a, b) => b.v - a.v); datos.n = nums[0].v; datos.nUnidad = nums[0].u; }
  const fu = /(?:follow-?up|seguimiento)[^.]{0,60}?(\d+(?:[.,]\d+)?)\s*(months?|years?|weeks?|meses|anos|semanas)/.exec(t);
  if (fu) datos.seguimiento = fu[1] + ' ' + ({ month: 'meses', months: 'meses', year: 'años', years: 'años', anos: 'años', week: 'semanas', weeks: 'semanas' }[fu[2]] || fu[2]);
  const reg = /(nct\d{8}|isrctn\d+|actrn\d+|crd\d{6,}|drks\d+|chictr[-\w]+)/.exec(t);
  if (reg) datos.registro = reg[1].toUpperCase();
  const nv = /level of evidence[:\s]*(?:level\s*)?(i{1,3}|iv|v|[1-5])\b[,;:.\s-]*([a-z][a-z ,-]{3,60})?/.exec(t) || /nivel de evidencia[:\s]*(?:nivel\s*)?(i{1,3}|iv|v|[1-5])\b[,;:.\s-]*([a-z][a-z ,-]{3,60})?/.exec(t);
  if (nv) { datos.nivelDeclarado = nv[1].toUpperCase(); datos.nivelDeclaradoTipo = (nv[2] || '').replace(/\s+(received|accepted|keywords?|introduction|background).*$/, '').trim(); }
  const lost = /(\d{1,2}(?:[.,]\d)?)\s?%\s*(?:were\s+)?(?:lost to follow|loss to follow|perdid)/.exec(t);
  if (lost) datos.perdidas = lost[1] + ' %';
  return datos;
}

export function alertas({ disenoId, texto, datos, pubTypes = [] }) {
  const t = norm(texto);
  const a = [];
  const pt = norm(pubTypes.join(' '));
  if (/retracted publication/.test(pt)) a.push(['danger', 'Artículo retractado: no usar como evidencia.']);
  if (/expression of concern/.test(pt)) a.push(['danger', 'Tiene una "expresión de preocupación" del editor.']);
  const clinico = !['guideline', 'narrative_review', 'expert_opinion', 'protocol', 'animal', 'sr', 'sr_ma_rct', 'qualitative', 'econ'].includes(disenoId);
  if (clinico && datos.n && datos.n < 30) a.push(['warn', `Tamaño de muestra pequeño (n ≈ ${datos.n}): resultados imprecisos y poco generalizables.`]);
  if (clinico && !/confidence interval|95 ?% ?ci|\bci\b|intervalo de confianza|\bic ?95|\bic\b/.test(t) && /p ?[<=>] ?0?[.,]\d/.test(t))
    a.push(['warn', 'Reporta valores p sin intervalos de confianza: no permite valorar la magnitud ni la precisión del efecto.']);
  if (clinico && !/sample size|power|tamano (de la )?muestra|potencia/.test(t) && ['rct', 'nonrand_trial', 'cohort_prosp', 'diag_accuracy'].includes(disenoId))
    a.push(['warn', 'No se encontró cálculo del tamaño muestral.']);
  if (disenoId === 'rct' && !/nct\d{8}|isrctn|actrn|regist/.test(t)) a.push(['warn', 'ECA sin registro identificable: riesgo de reporte selectivo de desenlaces.']);
  if (disenoId === 'rct' && !/intention[- ]to[- ]treat|\bitt\b|intencion de tratar/.test(t)) a.push(['info', 'No se menciona análisis por intención de tratar.']);
  if ((disenoId === 'sr' || disenoId === 'sr_ma_rct') && !/prospero|crd\d{6}|registered|registrad/.test(t)) a.push(['warn', 'Revisión sin protocolo registrado (PROSPERO): riesgo de cambios post hoc.']);
  if (/single[- ](center|centre|institution|surgeon)|un (solo|unico) (centro|cirujano)|unicentric/.test(t)) a.push(['info', 'Estudio de un solo centro o cirujano: validez externa limitada.']);
  if (/(industry|company|manufacturer|stryker|zimmer|depuy|synthes|medartis|acumed|arthrex|smith ?& ?nephew|pfizer|endo pharma|xiaflex)/.test(t) && /fund|consult|royalt|financ|honorari/.test(t))
    a.push(['info', 'Posibles vínculos con la industria: revisar declaración de conflictos de interés.']);
  if (/subgroup|subgrupo/.test(t) && clinico) a.push(['info', 'Hay análisis de subgrupos: interpretarlos como generadores de hipótesis salvo que estén preespecificados.']);
  if (/trend toward|tendencia (a|hacia)|marginally significant|approached significance/.test(t)) a.push(['warn', 'Lenguaje de "tendencia" con resultados no significativos: posible "spin".']);
  const aucs = [...t.matchAll(/(?:\bauc\b|area under the (?:roc )?curve)[^.;]{0,60}?\b(0[.,]\d{1,3})/g)].map((m) => parseFloat(m[1].replace(',', '.')));
  if (aucs.length && Math.max(...aucs) < 0.7) a.push(['warn', `Discriminación pobre (AUC máx. ${Math.max(...aucs).toFixed(2).replace('.', ',')} < 0,70): los puntos de corte propuestos tienen poca utilidad clínica.`]);
  const ors = [...t.matchAll(/\b(?:odds ratio|or)\b[^0-9]{0,12}(\d+(?:[.,]\d+)?)/g)].map((m) => parseFloat(m[1].replace(',', '.'))).filter((v) => v > 0);
  if (ors.some((v) => v <= 0.05 || v >= 20)) a.push(['warn', 'Odds ratio extremo (≤ 0,05 o ≥ 20): suele deberse a la escala de la variable (p. ej., por unidad de un cociente de 0 a 1) o a pocos eventos; interpretar con cautela.']);
  if (disenoId === 'case_control') a.push(['info', 'Casos y controles: verificar que los controles provengan de la misma población que los casos (sesgo de selección) y que la medición sea ciega al grupo.']);
  if (datos.nivelDeclarado) {
    const romano = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' }[datos.nivelDeclarado] || datos.nivelDeclarado;
    const calc = niveles(disenoId, 'tratamiento').jbjs;
    if (calc && !String(calc).startsWith(romano) && !['—', 'I-IV'].includes(calc)) a.push(['info', `Los autores declaran nivel ${romano}${datos.nivelDeclaradoTipo ? ' (' + datos.nivelDeclaradoTipo + ')' : ''}; según el diseño seleccionado correspondería ${calc}. Revisar el diseño.`]);
  }
  if (datos.perdidas && parseFloat(datos.perdidas) > 20) a.push(['warn', `Pérdidas de seguimiento elevadas (${datos.perdidas}).`]);
  if (disenoId === 'case_series' || disenoId === 'case_report') a.push(['info', 'Sin grupo control: no permite atribuir causalmente los resultados a la intervención.']);
  return a;
}

// GRADE: factores para el calculador interactivo
export const GRADE_FACTORES = [
  { id: 'rob', nombre: 'Riesgo de sesgo', tipo: 'baja' },
  { id: 'inc', nombre: 'Inconsistencia', tipo: 'baja' },
  { id: 'ind', nombre: 'Evidencia indirecta', tipo: 'baja' },
  { id: 'imp', nombre: 'Imprecisión', tipo: 'baja' },
  { id: 'pub', nombre: 'Sesgo de publicación', tipo: 'baja' },
  { id: 'mag', nombre: 'Efecto de gran magnitud', tipo: 'sube' },
  { id: 'dosis', nombre: 'Gradiente dosis-respuesta', tipo: 'sube' },
  { id: 'conf', nombre: 'Confusión plausible que reduciría el efecto', tipo: 'sube' },
];
export const GRADE_NIVELES = ['muy_baja', 'baja', 'moderada', 'alta'];
export const GRADE_TEXTO = {
  alta: 'Alta: es muy poco probable que nuevos estudios cambien la confianza en el efecto.',
  moderada: 'Moderada: nuevos estudios probablemente tengan un impacto importante en la confianza.',
  baja: 'Baja: es muy probable que nuevos estudios cambien la estimación.',
  muy_baja: 'Muy baja: cualquier estimación del efecto es muy incierta.',
};
