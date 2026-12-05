// Plantillas de lectura crítica por diseño, estructuradas en tres bloques
// (A: ¿son válidos los resultados?, B: ¿cuáles son los resultados?,
// C: ¿son aplicables a mis pacientes?). Basadas en el enfoque de las
// plantillas CASPe y las listas JBI, redactadas de forma propia y abreviada.
// "elim": pregunta de eliminación (si la respuesta es "No", la validez queda
// comprometida y no vale la pena seguir leyendo con fines clínicos).
import { norm } from './guias.js?v=20261205d';

export const BLOQUES = {
  A: '¿Son válidos los resultados?',
  B: '¿Cuáles son los resultados?',
  C: '¿Son aplicables a mis pacientes?',
};

const PREG = /\b(aims?|aimed|objectives?|purpose|hypothes\w*|question|objetivos?|proposito|hipotesis|pregunta)\b|(this|the present|our) study (aims|investigat|evaluat|examin|compar|explor)/;
const CI = /confidence interval|95 ?% ?ci|\bci\b|intervalo de confianza|\bic ?95/;
const BLIND = /blind|mask|ciego|enmascar/;
const CONS = /consecutive|consecutiv/;
const ADV = /adverse|complication|harm|side effect|advers|complicacion/;
const CONF = /multivariable|multivariate|adjusted|propensity|matched|regression|ajustad|emparejad|regresion|propension/;
const FU = /follow-?up|lost to follow|seguimiento|perdid/;
const INC = /inclusion criteria|exclusion criteria|eligib|criterios de (inclusion|exclusion)/;
const VALID = /validated|dash|prwe|mhq|bctq|boston|grip strength|goniomet|dynamomet|validad|dinamomet|vas\b|eva\b/;

const P = (bloque, texto, ayuda, rx, elim) => ({ bloque, texto, ayuda, rx, elim: !!elim });

export const PLANTILLAS = {
  ensayo: { nombre: 'Ensayo clínico', preguntas: [
    P('A', '¿El ensayo se orienta a una pregunta claramente definida?', 'Población, intervención, comparador y desenlaces (PICO) explícitos.', PREG, true),
    P('A', '¿La asignación fue aleatoria y la secuencia se mantuvo oculta?', 'Método de aleatorización (computadora, tabla) y ocultamiento (sobres opacos, central).', /random(i[sz]ed|ly) (assigned|allocated)|computer-generated|random number|sealed|opaque|allocation concealment|aleatori|sobres/, true),
    P('A', '¿Se tuvo en cuenta a todos los pacientes hasta el final?', 'Seguimiento completo (pérdidas <20 %) y análisis por intención de tratar.', /intention[- ]to[- ]treat|\bitt\b|intencion de tratar/, true),
    P('A', '¿Se mantuvo el enmascaramiento de pacientes, clínicos y evaluadores?', 'En cirugía el cirujano no suele poder ser ciego: lo importante es el evaluador del desenlace.', BLIND),
    P('A', '¿Los grupos eran similares al inicio?', 'Tabla de características basales: edad, sexo, gravedad, lado dominante, comorbilidades.', /baseline|table 1|caracteristicas basales|similar between|comparable/),
    P('A', '¿Aparte de la intervención, los grupos se trataron igual?', 'Cointervenciones, rehabilitación, analgesia, protocolo de seguimiento.', null),
    P('B', '¿Es grande el efecto del tratamiento?', 'Magnitud del efecto y si supera la diferencia mínima clínicamente importante.', null),
    P('B', '¿Es preciso el efecto (intervalos de confianza)?', 'IC 95 % estrechos; ¿el IC incluye efectos clínicamente irrelevantes?', CI),
    P('C', '¿Pueden aplicarse los resultados a mis pacientes y a mi medio?', 'Pacientes, cirujanos, técnica y recursos parecidos a los propios.', null),
    P('C', '¿Se consideraron todos los desenlaces importantes, incluidos los daños?', 'Función, dolor, complicaciones, retorno laboral, costos.', ADV),
    P('C', '¿Los beneficios justifican los riesgos y los costos?', '', null),
  ] },
  revision: { nombre: 'Revisión sistemática / metaanálisis', preguntas: [
    P('A', '¿La revisión se hizo sobre una pregunta claramente definida?', 'PICO explícito.', PREG, true),
    P('A', '¿Buscaron el tipo de estudio adecuado para la pregunta?', 'Para tratamiento, idealmente ECA.', /randomi[sz]ed|aleatoriz|study design|diseno/, true),
    P('A', '¿La búsqueda fue exhaustiva?', 'Varias bases (MEDLINE, Embase, CENTRAL), sin restricción de idioma, literatura gris, registros de ensayos.', /embase|cochrane|central|scopus|web of science|lilacs|grey literature|literatura gris/),
    P('A', '¿Se evaluó la calidad o el riesgo de sesgo de los estudios incluidos?', 'RoB 2, ROBINS-I, Newcastle-Ottawa, etc.', /risk of bias|rob ?2|robins|newcastle|quadas|minors|riesgo de sesgo/),
    P('A', '¿Era razonable combinar los resultados?', 'Heterogeneidad clínica y estadística (I²) y cómo la manejaron.', /heterogeneity|i2|i\^2|i ?squared|heterogeneidad/),
    P('B', '¿Cuál es el resultado global de la revisión?', 'Medida de efecto combinada y su relevancia clínica.', /pooled|overall|combinad|global/),
    P('B', '¿Es preciso el resultado?', 'IC 95 % del efecto combinado.', CI),
    P('C', '¿Se pueden aplicar los resultados a mi medio?', '', null),
    P('C', '¿Se consideraron todos los desenlaces importantes?', '', ADV),
    P('C', '¿Los beneficios compensan los riesgos y los costos?', '¿Se evaluó la certeza de la evidencia con GRADE?', /\bgrade\b|certainty of evidence|certeza/),
  ] },
  cohorte: { nombre: 'Estudio de cohortes / comparativo observacional', preguntas: [
    P('A', '¿El estudio se centra en un tema claramente definido?', 'Población, exposición o intervención y desenlaces.', PREG, true),
    P('A', '¿La cohorte se reclutó de manera aceptable?', 'Representativa de la población de interés; criterios claros; pacientes consecutivos.', new RegExp(CONS.source + '|' + INC.source), true),
    P('A', '¿La exposición o intervención se midió con precisión para minimizar sesgos?', 'Misma forma de medir en todos; ¿sesgo de selección del tratamiento por el cirujano?', null, true),
    P('A', '¿El desenlace se midió con precisión?', 'Instrumentos validados (DASH, PRWE, fuerza), evaluadores independientes o ciegos.', VALID),
    P('A', '¿Se identificaron y controlaron los factores de confusión?', 'Análisis multivariable, emparejamiento, puntaje de propensión.', CONF),
    P('A', '¿El seguimiento fue suficientemente largo y completo?', 'Duración adecuada para el desenlace y pérdidas informadas.', FU),
    P('B', '¿Cuáles son los resultados y su magnitud?', 'Riesgo relativo, diferencia de medias, hazard ratio.', /odds ratio|hazard ratio|relative risk|risk ratio|mean difference|riesgo relativo|diferencia de medias/),
    P('B', '¿Son precisos los resultados?', 'IC 95 %.', CI),
    P('B', '¿Te parecen creíbles los resultados?', 'Fuerza de la asociación, plausibilidad, ¿podría explicarse por sesgo o azar?', null),
    P('C', '¿Se pueden aplicar los resultados a mi medio?', '', null),
    P('C', '¿Los resultados concuerdan con otra evidencia disponible?', '', /consistent with|in line with|agree with|concuerda|coincide|similar to previous/),
  ] },
  casos_controles: { nombre: 'Casos y controles', preguntas: [
    P('A', '¿El estudio se centra en un tema claramente definido?', '', PREG, true),
    P('A', '¿Los autores usaron un método apropiado para responder la pregunta?', '', null, true),
    P('A', '¿Los casos se reclutaron de forma aceptable?', 'Definición precisa y representativa de los casos.', INC, true),
    P('A', '¿Los controles se seleccionaron de forma aceptable?', 'Misma población de origen que los casos.', /controls? (were|was) (selected|recruited|matched)|controles/),
    P('A', '¿La exposición se midió igual en casos y controles?', 'Riesgo de sesgo de recuerdo.', BLIND),
    P('A', '¿Se tuvieron en cuenta los factores de confusión?', '', CONF),
    P('B', '¿Cuáles son los resultados (odds ratio) y su magnitud?', '', /odds ratio|\bor\b/),
    P('B', '¿Son precisos los resultados?', '', CI),
    P('B', '¿Te parecen creíbles los resultados?', '', null),
    P('C', '¿Se pueden aplicar los resultados a mi medio?', '', null),
    P('C', '¿Concuerdan con otra evidencia disponible?', '', null),
  ] },
  diagnostico: { nombre: 'Prueba diagnóstica', preguntas: [
    P('A', '¿Existe una pregunta claramente definida?', 'Prueba, población, condición y patrón de referencia.', PREG, true),
    P('A', '¿Se comparó con un patrón de referencia adecuado?', 'P. ej., hallazgo quirúrgico, artroscopía, RM, electromiografía.', /reference standard|gold standard|patron de (referencia|oro)|confirmed (by|at|with)/, true),
    P('A', '¿Los pacientes cubren un espectro adecuado, como en la práctica?', 'Pacientes consecutivos con sospecha clínica, no casos claros vs. sanos.', CONS, true),
    P('A', '¿Se aplicó el patrón de referencia a todos, independientemente del resultado de la prueba?', 'Sesgo de verificación.', /all (patients|participants) (underwent|had)|todos los pacientes/),
    P('A', '¿La interpretación de la prueba y del patrón de referencia fue independiente (ciega)?', '', BLIND),
    P('A', '¿Se describe la prueba con detalle suficiente para reproducirla?', 'Equipo, técnica, operador, punto de corte predefinido.', /cut-?off|threshold|punto de corte|umbral/),
    P('B', '¿Cuáles son los resultados (sensibilidad, especificidad, cocientes de probabilidad)?', '', /sensitivity|specificity|likelihood ratio|sensibilidad|especificidad|cociente de probabilidad/),
    P('B', '¿Son precisos los resultados?', '', CI),
    P('C', '¿La prueba es reproducible y está disponible en mi medio?', 'Variabilidad entre observadores (kappa).', /kappa|inter-?observer|interobserv|reliability|fiabilidad/),
    P('C', '¿Los resultados cambiarían el manejo de mis pacientes?', '', null),
  ] },
  serie: { nombre: 'Serie de casos / reporte de caso', preguntas: [
    P('A', '¿Los criterios de inclusión son claros?', '', INC, true),
    P('A', '¿La inclusión fue consecutiva y completa?', 'Evita elegir los mejores casos.', CONS, true),
    P('A', '¿La condición se diagnosticó de forma estándar y fiable?', '', /diagnos|confirmed|clasificacion|classification/),
    P('A', '¿La intervención está descrita con detalle suficiente?', 'Técnica, implantes, cirujano(s), rehabilitación.', /technique|surgical|procedure|tecnica|quirurgic/),
    P('A', '¿Los desenlaces se midieron con instrumentos válidos y seguimiento suficiente?', '', VALID),
    P('A', '¿Se informan las pérdidas de seguimiento?', '', FU),
    P('B', '¿Se presentan claramente los resultados, incluidas las complicaciones?', '', ADV),
    P('B', '¿El análisis estadístico es apropiado?', '', /statistic|estadistic/),
    P('C', '¿Los resultados son aplicables a mis pacientes?', '', null),
    P('C', '¿Los autores evitan conclusiones causales que su diseño no permite (sin grupo control)?', '', /limitation|limitacion|no control group|without a control|sin grupo control/),
  ] },
  prediccion: { nombre: 'Modelo predictivo / regla de predicción', preguntas: [
    P('A', '¿La pregunta y el uso previsto del modelo están claros?', '', PREG, true),
    P('A', '¿La población es adecuada y representativa?', '', INC, true),
    P('A', '¿Predictores y desenlace se definieron y midieron sin conocer el otro?', '', BLIND),
    P('A', '¿El tamaño muestral (eventos por predictor) es suficiente?', '', /sample size|events per variable|\bepv\b|tamano (de la )?muestra/),
    P('A', '¿Se hizo validación interna y externa?', '', /bootstrap|cross-?validation|external validation|validacion/),
    P('B', '¿Cómo son la discriminación y la calibración?', 'AUC / estadístico C y gráfico de calibración.', /\bauc\b|c-?statistic|calibration|calibracion/),
    P('B', '¿Son precisos los resultados?', '', CI),
    P('C', '¿El modelo es aplicable a mis pacientes?', '', null),
    P('C', '¿Mejoraría las decisiones clínicas?', '', /decision curve|net benefit|impact|beneficio neto/),
  ] },
  cualitativo: { nombre: 'Investigación cualitativa', preguntas: [
    P('A', '¿Se definieron claramente los objetivos?', '', PREG, true),
    P('A', '¿Es apropiada la metodología cualitativa?', '', /qualitative|cualitativ/, true),
    P('A', '¿El diseño y la estrategia de selección de participantes son adecuados?', '', /purposive|sampling|saturation|muestreo|saturacion/),
    P('A', '¿La recolección de datos es adecuada?', '', /interview|focus group|entrevista|grupo focal/),
    P('A', '¿Se consideró la relación entre investigador y participantes (reflexividad)?', '', /reflexiv/),
    P('A', '¿Se tuvieron en cuenta los aspectos éticos?', '', /ethic|etica|consent/),
    P('B', '¿El análisis de datos fue riguroso?', '', /thematic|coding|triangulat|tematico|codific/),
    P('B', '¿Se exponen claramente los hallazgos?', '', null),
    P('C', '¿Qué valor tiene la investigación para mi práctica?', '', null),
  ] },
  economico: { nombre: 'Evaluación económica', preguntas: [
    P('A', '¿Está bien definida la pregunta (alternativas, perspectiva)?', '', /perspective|perspectiva/, true),
    P('A', '¿Se describen completamente las alternativas comparadas?', '', null, true),
    P('A', '¿Está establecida la efectividad de las alternativas?', '', /effectiveness|efectividad|randomi[sz]ed/),
    P('A', '¿Se identificaron, midieron y valoraron correctamente costos y efectos?', '', /cost|qaly|utility|costo/),
    P('A', '¿Se aplicó descuento a costos y efectos futuros?', '', /discount|descuento/),
    P('B', '¿Cuáles son los resultados (razón incremental)?', '', /icer|incremental|incremental/),
    P('B', '¿Se hizo un análisis de sensibilidad adecuado?', '', /sensitivity analys|probabilistic|analisis de sensibilidad/),
    P('C', '¿Los resultados son aplicables a mi sistema de salud?', 'Costos y precios locales, organización.', null),
  ] },
  guia: { nombre: 'Guía de práctica clínica', preguntas: [
    P('A', '¿El alcance, las preguntas y la población están definidos?', '', PREG, true),
    P('A', '¿Participaron todos los grupos relevantes (incluidos pacientes)?', '', /multidisciplinary|panel|patient representative|multidisciplinari/),
    P('A', '¿Se basó en una búsqueda sistemática de la evidencia?', '', /systematic (search|review)|busqueda sistematica/, true),
    P('A', '¿El método para formular recomendaciones es explícito (GRADE, Delphi)?', '', /\bgrade\b|delphi|consensus|consenso/),
    P('A', '¿Hay independencia editorial y se declaran conflictos de interés?', '', /conflicts? of interest|competing interest|conflicto(s)? de interes/),
    P('B', '¿Las recomendaciones son claras e indican su fuerza y certeza?', '', /strong recommendation|conditional|weak recommendation|recomendacion (fuerte|condicional|debil)/),
    P('C', '¿Son aplicables en mi medio (recursos, barreras)?', '', null),
  ] },
  opinion: { nombre: 'Revisión narrativa / opinión', preguntas: [
    P('A', '¿La fuente de la opinión es identificable y con experiencia reconocida?', '', null),
    P('A', '¿La postura se basa en evidencia citada (y de qué nivel)?', '', /randomi[sz]ed|meta-?analy|systematic review|aleatoriz/),
    P('A', '¿Se consideran posturas o evidencia contrarias?', '', /however|controvers|on the other hand|sin embargo|controversia/),
    P('A', '¿Se declaran conflictos de interés?', '', /conflicts? of interest|competing interest|conflicto(s)? de interes/),
    P('C', '¿Las conclusiones son aplicables a mi práctica?', '', null),
  ] },
  preclinico: { nombre: 'Estudio preclínico (cadáver, biomecánico, animal)', preguntas: [
    P('A', '¿La pregunta es clara y relevante clínicamente?', '', PREG, true),
    P('A', '¿Hay grupo control y asignación aleatoria de especímenes?', '', /control|randomi[sz]|aleatori/),
    P('A', '¿El tamaño de muestra está justificado?', '', /sample size|power|tamano (de la )?muestra/),
    P('A', '¿Los especímenes o animales están bien descritos y son comparables?', '', /specimen|cadaver|species|especimen|cadaver/),
    P('A', '¿La medición fue ciega y reproducible?', '', BLIND),
    P('B', '¿Los resultados se informan con medidas de variabilidad e IC?', '', /standard deviation|confidence interval|\bsd\b|desviacion/),
    P('C', '¿Los resultados son trasladables a pacientes reales (carga fisiológica, cicatrización)?', 'La evidencia preclínica no demuestra beneficio clínico.', null),
  ] },
};

const MAPA_PLANTILLA = {
  rct: 'ensayo', nonrand_trial: 'ensayo', protocol: 'ensayo',
  sr_ma_rct: 'revision', sr: 'revision',
  cohort_prosp: 'cohorte', cohort_retro: 'cohorte', cross_sectional: 'cohorte',
  case_control: 'casos_controles',
  diag_accuracy: 'diagnostico',
  prognostic_model: 'prediccion',
  case_series: 'serie', case_report: 'serie', qi: 'serie',
  guideline: 'guia', econ: 'economico', qualitative: 'cualitativo',
  narrative_review: 'opinion', expert_opinion: 'opinion', animal: 'preclinico',
};

export const plantillaDe = (disenoId) => MAPA_PLANTILLA[disenoId] || 'cohorte';

// Respuestas automáticas: "si" con fragmento de evidencia si se encuentra el
// elemento buscado; si no, "no_se" (hay que leer el artículo).
export function respuestasAuto(clave, texto) {
  const src = texto || '';
  const n = norm(src);
  return PLANTILLAS[clave].preguntas.map((p) => {
    if (!p.rx) return { resp: 'no_se', fuente: 'auto', evidencia: '' };
    const m = p.rx.exec(n);
    if (!m) return { resp: 'no_se', fuente: 'auto', evidencia: '' };
    const a = Math.max(0, m.index - 80), b = Math.min(src.length, m.index + m[0].length + 100);
    return { resp: 'si', fuente: 'auto', evidencia: (a > 0 ? '…' : '') + src.slice(a, b).replace(/\s+/g, ' ').trim() + (b < src.length ? '…' : '') };
  });
}

// Síntesis de la lectura crítica a partir de las respuestas
export function sintesis(clave, resp) {
  const P = PLANTILLAS[clave].preguntas;
  const idxA = P.map((p, i) => (p.bloque === 'A' ? i : -1)).filter((i) => i >= 0);
  const elimNo = P.map((p, i) => (p.elim && resp[i]?.resp === 'no' ? p.texto : null)).filter(Boolean);
  const si = idxA.filter((i) => resp[i]?.resp === 'si').length;
  const no = idxA.filter((i) => resp[i]?.resp === 'no').length;
  const nose = idxA.length - si - no;
  let validez, clase;
  if (elimNo.length) { validez = 'Comprometida'; clase = 'muy_baja'; }
  else if (nose > idxA.length / 2) { validez = 'Indeterminada'; clase = 'gris'; }
  else if (no === 0 && si >= idxA.length * 0.8) { validez = 'Alta'; clase = 'alta'; }
  else if (no <= 1 && si >= idxA.length * 0.5) { validez = 'Moderada'; clase = 'moderada'; }
  else { validez = 'Baja'; clase = 'baja'; }
  const debiles = P.map((p, i) => (resp[i]?.resp === 'no' ? p.texto : null)).filter(Boolean);
  const dudas = P.map((p, i) => (p.bloque === 'A' && resp[i]?.resp === 'no_se' ? p.texto : null)).filter(Boolean);
  return { validez, clase, si, no, nose, total: idxA.length, elimNo, debiles, dudas };
}
