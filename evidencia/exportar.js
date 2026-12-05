// Informes en Markdown: para copiar, para NotebookLM (artículo individual) y
// "dossier" de un tema con varios artículos analizados.
import { DISENOS, PREGUNTAS, GUIAS, niveles, alertas } from './guias.js?v=20261205g';
import { PLANTILLAS, BLOQUES, sintesis } from './lectura.js?v=20261205g';

const RESP = { si: 'Sí', no: 'No', no_se: 'No sé' };
const ESTADOS = { cumple: 'Cumple', parcial: 'Parcial', no_cumple: 'No cumple', no_aplica: 'N/A', no_determinable: 'No encontrado' };
const JUICIO = { bajo: 'bajo', algunas_preocupaciones: 'algunas preocupaciones', alto: 'alto', critico: 'crítico', no_determinable: 'no determinable' };
const CERT = { alta: 'alta', moderada: 'moderada', baja: 'baja', muy_baja: 'muy baja', no_aplica: 'no aplica' };
const ORDEN = { sr_ma_rct: 0, guideline: 1, rct: 2, sr: 3, diag_accuracy: 4, prognostic_model: 5, cohort_prosp: 6, nonrand_trial: 7, cohort_retro: 8, case_control: 9, cross_sectional: 10, case_series: 11, econ: 12, qualitative: 13, narrative_review: 14, case_report: 15, animal: 16, expert_opinion: 17, protocol: 18, qi: 19 };

export const INSTRUCCIONES_NOTEBOOK = `> **Instrucciones para NotebookLM (o cualquier asistente que lea este documento):** este documento contiene la lectura crítica de uno o más artículos científicos. Al responder preguntas usando estas fuentes: (1) dá más peso a los estudios de mayor nivel de evidencia y mayor validez interna; (2) mencioná el nivel de evidencia y las limitaciones principales cuando cites un estudio; (3) no presentes como causales asociaciones de estudios observacionales; (4) si la evidencia es de certeza baja o muy baja, decilo explícitamente.`;

const pct = (lista) => {
  const ap = (lista || []).filter((x) => x.estado !== 'no_aplica');
  return ap.length ? Math.round(ap.reduce((n, x) => n + (x.estado === 'cumple' ? 1 : x.estado === 'parcial' ? 0.5 : 0), 0) / ap.length * 100) : null;
};

export function resumenFila(st) {
  const nv = niveles(st.disenoId, st.pregunta);
  const sx = st.lc ? sintesis(st.lc.clave, st.lc.resp) : null;
  const ia = st.ia?.resultado;
  return {
    titulo: st.articulo.titulo, anio: st.articulo.anio, revista: st.articulo.revista,
    diseno: DISENOS[st.disenoId]?.nombre || '', cebm: ia?.nivel_cebm?.nivel || nv.cebm, jbjs: ia?.nivel_jbjs?.nivel || nv.jbjs,
    validez: ia?.lectura_critica?.validez || sx?.validez || '—',
    grade: ia?.grade?.certeza_final ? CERT[ia.grade.certeza_final] : '—',
    conclusion: ia?.lectura_critica?.veredicto || ia?.conclusion || st.lc?.conclusion || '',
  };
}

// nivelTitulo: nivel de los encabezados (1 para un informe suelto, 2 dentro de un dossier)
export function informeMarkdown(st, { nivelTitulo = 1, instrucciones = false } = {}) {
  const h = (n) => '#'.repeat(nivelTitulo + n - 1) + ' ';
  const a = st.articulo, nv = niveles(st.disenoId, st.pregunta), g = GUIAS[st.guia] || {};
  const ia = st.ia?.resultado;
  const L = [];
  if (instrucciones) L.push(INSTRUCCIONES_NOTEBOOK, '');
  L.push(`${h(1)}Lectura crítica: ${a.titulo}`);
  if (a.autores) L.push(a.autores);
  L.push([a.revista, a.anio, a.doi && 'doi:' + a.doi, a.pmid && 'PMID ' + a.pmid].filter(Boolean).join(' · '));
  if (a.doi) L.push(`Enlace: https://doi.org/${a.doi}`);
  L.push(`Texto analizado: ${st.fuenteTexto || '—'}`);

  L.push('', `${h(2)}Diseño y nivel de evidencia`,
    `- Diseño: ${DISENOS[st.disenoId]?.nombre}`,
    `- Tipo de pregunta: ${PREGUNTAS[st.pregunta]}`,
    `- Oxford CEBM 2011: ${ia?.nivel_cebm ? ia.nivel_cebm.nivel + ' — ' + ia.nivel_cebm.justificacion : nv.cebm}`,
    `- JBJS (${ia?.nivel_jbjs?.tipo || nv.jbjsTipo}): ${ia?.nivel_jbjs ? ia.nivel_jbjs.nivel + ' — ' + ia.nivel_jbjs.justificacion : nv.jbjs}`);
  if (st.datos?.nivelDeclarado) L.push(`- Nivel declarado por los autores: ${st.datos.nivelDeclarado}${st.datos.nivelDeclaradoTipo ? ' (' + st.datos.nivelDeclaradoTipo + ')' : ''}`);
  if (st.datos?.n) L.push(`- Tamaño muestral (aprox.): ${st.datos.n}`);
  if (ia?.grade) L.push(`- Certeza GRADE: ${CERT[ia.grade.certeza_final]}`);

  if (ia) {
    L.push('', `${h(2)}Pregunta (PICO)`, `- Población: ${ia.pico.poblacion}`, `- Intervención / exposición: ${ia.pico.intervencion_exposicion}`, `- Comparador: ${ia.pico.comparador}`, `- Desenlaces: ${ia.pico.desenlaces}`);
    L.push('', `${h(2)}Resumen`, ia.resumen);
    L.push('', `${h(2)}Resultados clave`);
    ia.resultados_clave.forEach((x) => L.push(`- **${x.desenlace}:** ${x.resultado}. ${x.interpretacion}`));
    L.push('', `${h(2)}Análisis estadístico`, ia.estadistica);
  } else if (a.resumen) {
    L.push('', `${h(2)}Resumen del artículo`, a.resumen);
  }

  if (st.lc) {
    const pl = PLANTILLAS[st.lc.clave], sx = sintesis(st.lc.clave, st.lc.resp);
    L.push('', `${h(2)}Lectura crítica (${pl.nombre}) — validez interna: ${ia?.lectura_critica?.validez || sx.validez}`);
    let bq = '';
    pl.preguntas.forEach((p, i) => {
      if (p.bloque !== bq) { bq = p.bloque; L.push('', `${h(3)}${p.bloque}. ${BLOQUES[p.bloque]}`); }
      const r = st.lc.resp[i];
      L.push(`${i + 1}. ${p.texto} **${RESP[r.resp]}**${r.fuente !== 'auto' && r.evidencia ? ' — ' + r.evidencia : ''}`);
    });
    const lcIA = ia?.lectura_critica;
    if (lcIA) L.push('', `**Veredicto:** ${lcIA.veredicto}`, '', `**Importancia de los resultados:** ${lcIA.importancia_resultados}`, '', `**Aplicabilidad:** ${lcIA.aplicabilidad}`);
    if (st.lc.conclusion) L.push('', `**Mi conclusión:** ${st.lc.conclusion}`);
  }

  if (ia?.riesgo_sesgo) {
    L.push('', `${h(2)}Riesgo de sesgo (${ia.riesgo_sesgo.herramienta}): ${JUICIO[ia.riesgo_sesgo.global]}`);
    ia.riesgo_sesgo.dominios.forEach((d) => L.push(`- ${d.dominio}: ${JUICIO[d.juicio]}. ${d.justificacion}`));
  }
  if (ia) {
    L.push('', `${h(2)}Fortalezas`); ia.fortalezas.forEach((x) => L.push('- ' + x));
    L.push('', `${h(2)}Limitaciones`); ia.limitaciones.forEach((x) => L.push('- ' + x));
  }
  const al = [...(ia?.alertas || [])];
  if (a.texto || a.resumen) alertas({ disenoId: st.disenoId, texto: (a.resumen || '') + '\n' + (a.texto || ''), datos: st.datos || {}, pubTypes: a.pubTypes }).forEach(([, t]) => al.push(t));
  if (al.length) { L.push('', `${h(2)}Señales de alerta`); al.forEach((x) => L.push('- ' + x)); }

  if (st.lista?.length) {
    L.push('', `${h(2)}${g.nombre || 'Guía de reporte'} — ${pct(st.lista) ?? '—'} % de ítems reportados`);
    st.lista.forEach((x) => L.push(`- [${ESTADOS[x.estado]}] ${x.item}`));
  }
  if (ia?.aplicabilidad_clinica) L.push('', `${h(2)}Aplicabilidad clínica`, ia.aplicabilidad_clinica);
  if (ia?.conclusion) L.push('', `${h(2)}Conclusión`, ia.conclusion);
  if (st.cuestionario?.preguntas?.length && nivelTitulo === 1) L.push('', `${h(2)}Pretest y postest`, '', cuestionarioTexto(st.cuestionario, { conRespuestas: true, markdown: true }));
  return L.join('\n');
}

// Pretest y postest como texto (para copiar a un formulario, WhatsApp o imprimir).
const LETRA = 'ABCD';
export const letraCorrecta = (q) => (q.vf ? ['Verdadero', 'Falso'][q.correcta] : LETRA[q.correcta]);
export function cuestionarioTexto(c, { conRespuestas = false, markdown = false, cual = 'ambos' } = {}) {
  const L = [];
  const bloque = (k, titulo) => {
    L.push(markdown ? `**${titulo}**` : titulo.toUpperCase(), '');
    c.preguntas.forEach((p, i) => {
      const q = p[k];
      L.push(`${i + 1}. ${q.vf ? '(Verdadero o falso) ' : ''}${q.enunciado}`);
      if (q.vf) L.push('   ( ) Verdadero    ( ) Falso');
      else q.opciones.forEach((o, j) => L.push(`   ${LETRA[j]}) ${o}`));
      L.push('');
    });
    if (conRespuestas) {
      L.push(markdown ? '*Respuestas:*' : 'Respuestas:');
      c.preguntas.forEach((p, i) => L.push(`${i + 1}. ${letraCorrecta(p[k])} — ${p[k].explicacion}`));
      L.push('');
    }
  };
  if (cual !== 'post') bloque('pre', 'Pretest');
  if (cual !== 'pre') bloque('post', 'Postest');
  return L.join('\n').trim();
}

export function dossierMarkdown(estados, tema = '') {
  const lista = [...estados].sort((x, y) => (ORDEN[x.disenoId] ?? 99) - (ORDEN[y.disenoId] ?? 99));
  const L = [INSTRUCCIONES_NOTEBOOK, '', `# Dossier de evidencia${tema ? ': ' + tema : ''}`,
    `${lista.length} artículos con lectura crítica, ordenados por nivel de evidencia. Generado el ${new Date().toLocaleDateString('es-AR')}.`, '',
    '## Tabla resumen', '',
    '| # | Artículo | Diseño | CEBM | JBJS | Validez | GRADE |', '|---|---|---|---|---|---|---|'];
  lista.forEach((st, i) => {
    const f = resumenFila(st);
    L.push(`| ${i + 1} | ${String(f.titulo).replace(/\|/g, '/')} (${f.revista} ${f.anio}) | ${f.diseno} | ${f.cebm} | ${f.jbjs} | ${f.validez} | ${f.grade} |`);
  });
  const enlaces = lista.map((st) => st.articulo.pmcid ? `https://europepmc.org/article/PMC/${st.articulo.pmcid}` : st.articulo.doi ? `https://doi.org/${st.articulo.doi}` : st.articulo.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${st.articulo.pmid}/` : '').filter(Boolean);
  if (enlaces.length) L.push('', '## Enlaces a los artículos (para agregarlos como fuentes web)', '', ...enlaces.map((u) => '- ' + u));
  L.push('', '## Conclusiones por artículo', '');
  lista.forEach((st, i) => { const f = resumenFila(st); if (f.conclusion) L.push(`${i + 1}. **${f.titulo}** — ${f.conclusion}`); });
  lista.forEach((st) => L.push('', '---', '', informeMarkdown(st, { nivelTitulo: 2 })));
  return L.join('\n');
}
