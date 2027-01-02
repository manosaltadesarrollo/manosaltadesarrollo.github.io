// Informes en Markdown: para copiar, para NotebookLM (artículo individual) y
// "dossier" de un tema con varios artículos analizados.
import { DISENOS, PREGUNTAS, GUIAS, niveles, alertas } from './guias.js?v=20270103c';
import { PLANTILLAS, BLOQUES, sintesis } from './lectura.js?v=20270103c';
import { resultadosMarkdown } from './resultados.js?v=20270103c';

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

// Comparación de dos estudios en Markdown (para copiar o NotebookLM).
export function comparacionMarkdown(cmp) {
  const r = cmp.resultado, cel = (t) => String(t || '').replace(/\|/g, '/').replace(/\n+/g, ' ');
  const ref = (x) => `${x.titulo}${x.cita ? ' — ' + x.cita : ''}${x.doi ? ` (https://doi.org/${x.doi})` : ''}`;
  const L = [`# Comparación de dos estudios`, '', `- **Estudio A:** ${ref(cmp.a)}`, `- **Estudio B:** ${ref(cmp.b)}`, '',
    '## Resumen', r.resumen, '', `**Relación entre los resultados:** ${r.relacion}`, '',
    '## Comparación punto por punto', '', '| Aspecto | Estudio A | Estudio B |', '|---|---|---|',
    ...r.tabla.map((x) => `| ${cel(x.aspecto)} | ${cel(x.a)} | ${cel(x.b)} |`), '',
    ...(r.coincidencias?.length ? ['## En qué coinciden', ...r.coincidencias.map((x) => `- ${x}`), ''] : []),
    '## Por qué difieren los resultados', ...r.diferencias_clave.map((x) => `- **${x.diferencia}** ${x.por_que_importa}`), '',
    ...(r.reconciliacion ? ['## Cómo se explican los dos juntos', r.reconciliacion, ''] : []),
    '## ¿Cuál pesa más?', r.cual_pesa_mas, '', '## Conclusión', r.conclusion, '', '## En la práctica', r.aplicacion_practica];
  if (r.no_se_puede_concluir?.length) L.push('', '## Lo que NO se puede concluir', ...r.no_se_puede_concluir.map((x) => `- ${x}`));
  if (r.que_falta?.length) L.push('', '## Qué falta investigar', ...r.que_falta.map((x) => `- ${x}`));
  if (r.preguntas_ateneo?.length) L.push('', '## Preguntas para el ateneo', ...r.preguntas_ateneo.map((x, i) => `${i + 1}. ${x}`));
  L.push('', `*Comparación hecha con IA (${cmp.fecha ? new Date(cmp.fecha).toLocaleDateString('es-AR') : ''}): verificá los datos en los artículos originales.*`);
  return L.join('\n');
}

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
    if (ia.figuras_clave?.length) {
      L.push('', `${h(2)}Figuras clave`);
      ia.figuras_clave.forEach((k) => {
        const f = (st.figuras || []).find((x) => x.num && x.num === (Number((/(\d+)/.exec(k.etiqueta) || [])[1]) || -1));
        L.push(`- **${k.etiqueta}:** ${k.que_muestra} *Por qué importa:* ${k.por_que_importa}${f?.leyenda ? ` (Leyenda original: ${f.leyenda})` : ''}`);
      });
    }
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
  if (ia?.preguntas_autor?.length || ia?.preguntas_charla?.length) {
    L.push('', `${h(2)}Preguntas para el autor`, 'Lo que le preguntaríamos si lo tuviéramos en una entrevista.');
    if (ia.preguntas_autor?.length) {
      L.push('', `${h(3)}Para profundizar en el método`, '');
      ia.preguntas_autor.forEach((x, i) => L.push(`${i + 1}. **${x.pregunta}** *Por qué surge:* ${x.por_que} *Qué cambiaría la respuesta:* ${x.que_cambiaria}`));
    }
    if (ia.preguntas_charla?.length) {
      L.push('', `${h(3)}Para una charla abierta`, '');
      ia.preguntas_charla.forEach((x, i) => L.push(`${i + 1}. **${x.pregunta}** *Qué aporta:* ${x.para_que}`));
    }
  }
  if (st.cuestionario?.preguntas?.length && nivelTitulo === 1) L.push('', `${h(2)}Pretest y postest`, '', cuestionarioTexto(st.cuestionario, { conRespuestas: true, markdown: true }));
  if (st.cuestionario?.resultados && nivelTitulo === 1) L.push('', resultadosMarkdown(st.cuestionario.resultados.stats, st.cuestionario.resultados.evaluacion, h(2).trim()));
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
      L.push(`${i + 1}. ${q.vf ? '(Verdadero o falso) ' : ''}${q.figura ? `[Mirá la ${q.figura} del artículo] ` : ''}${q.enunciado}`);
      if (q.vf) L.push('   ( ) Verdadero    ( ) Falso');
      else q.opciones.forEach((o, j) => L.push(`   ${LETRA[j]}) ${o}`));
      L.push('');
    });
    if (conRespuestas) {
      L.push(markdown ? '*Respuestas:*' : 'Respuestas:');
      c.preguntas.forEach((p, i) => L.push(`${i + 1}. ${letraCorrecta(p[k])} — ${p[k].explicacion}${p[k].cita ? ` Fuente: «${p[k].cita}»` : ''}`));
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

// Google Apps Script que crea los formularios de pretest y postest (modo
// cuestionario, respuestas correctas y puntaje) y una hoja de cálculo con las
// respuestas de ambos y una comparación por participante.
const CREAR_FORMULARIOS = String.raw`function crearFormularios(DATOS) {
  const ss = SpreadsheetApp.create('Respuestas pretest y postest · ' + DATOS.titulo);
  const formularios = [];
  ['pre', 'post'].forEach(function (k) {
    const nombre = k === 'pre' ? 'Pretest' : 'Postest';
    const form = FormApp.create(nombre + ' · ' + DATOS.titulo);
    form.setTitle(nombre + ' · ' + DATOS.titulo);
    form.setDescription(k === 'pre'
      ? 'Respondé antes de la presentación del artículo. No importa si no sabés: sirve para comparar con el postest.'
      : 'Respondé después de la presentación del artículo.');
    form.setIsQuiz(true);
    form.setCollectEmail(false);
    // En cuentas Workspace los formularios aceptan solo a usuarios de la organización: abrirlos a cualquiera con el enlace.
    try { form.setRequireLogin(false); } catch (e) { /* cuenta personal: no aplica */ }
    form.setProgressBar(false);
    form.setConfirmationMessage(k === 'pre' ? '¡Gracias! Al final del ateneo vas a responder el postest.' : '¡Gracias por participar!');
    form.addTextItem().setTitle('Nombre y apellido').setHelpText('Usá el mismo nombre en el pretest y en el postest.').setRequired(true);
    DATOS.preguntas.forEach(function (p, i) {
      const q = p[k];
      if (q.imagen) {
        try { form.addImageItem().setTitle(q.figura || '').setImage(Utilities.newBlob(Utilities.base64Decode(q.imagen), 'image/jpeg', 'figura.jpg')); } catch (e) { /* sin imagen */ }
      }
      const it = form.addMultipleChoiceItem();
      it.setTitle((i + 1) + '. ' + (q.vf ? 'Verdadero o falso: ' : '') + (q.figura && !q.imagen ? '[' + q.figura + ', en pantalla] ' : '') + q.enunciado)
        .setChoices(q.opciones.map(function (o, j) { return it.createChoice(o, j === q.correcta); }))
        .setPoints(1)
        .setRequired(true);
      if (k === 'post' && q.explicacion) {
        const fb = FormApp.createFeedback().setText(q.explicacion).build();
        it.setFeedbackForCorrect(fb).setFeedbackForIncorrect(fb);
      }
    });
    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
    formularios.push({ nombre: nombre, id: form.getId(), enlace: form.shortenFormUrl(form.getPublishedUrl()), editar: form.getEditUrl() });
  });

  // Nombrar las hojas de respuestas y armar la comparación
  SpreadsheetApp.flush();
  Utilities.sleep(3000);
  const col = function (n) { return String.fromCharCode(64 + n); };
  const ref = {};
  let comp = null;
  ss.getSheets().forEach(function (h) {
    const u = h.getFormUrl();
    if (!u) { if (!comp) comp = h; return; }
    const id = FormApp.openByUrl(u).getId();
    const f = formularios.filter(function (x) { return x.id === id; })[0];
    if (!f) return;
    h.setName(f.nombre);
    const enc = h.getRange(1, 1, 1, Math.max(3, h.getLastColumn())).getValues()[0].map(String);
    const iNom = enc.indexOf('Nombre y apellido') + 1 || 3;
    let iPun = 0;
    enc.forEach(function (e, i) { if (!iPun && /puntuaci|score|punt/i.test(e)) iPun = i + 1; });
    ref[f.nombre] = { nom: col(iNom), pun: col(iPun || 2) };
  });
  if (!comp) comp = ss.insertSheet('Comparación', 0);
  comp.setName('Comparación');
  ss.setActiveSheet(comp);
  ss.moveActiveSheet(1);
  const P = ref.Pretest || { nom: 'C', pun: 'B' }, Q = ref.Postest || { nom: 'C', pun: 'B' };
  const nombres = function (h, r) { return "PROPER(LOWER(TRIM('" + h + "'!" + r.nom + '2:' + r.nom + ')))'; };
  const nota = function (h, r) {
    return '=MAP(A2:A, LAMBDA(n, IF(n="", "", IFERROR(VALUE(REGEXEXTRACT(TO_TEXT(XLOOKUP(n, ' + nombres(h, r) + ", '" + h + "'!" + r.pun + '2:' + r.pun + ', "", 0, -1)), "\\d+")), ""))))';
  };
  comp.getRange('A1:D1').setValues([['Participante', 'Pretest (de ' + DATOS.preguntas.length + ')', 'Postest (de ' + DATOS.preguntas.length + ')', 'Diferencia']]).setFontWeight('bold').setBackground('#694997').setFontColor('#ffffff');
  comp.getRange('A2').setFormula('=IFERROR(SORT(UNIQUE(FILTER({' + nombres('Pretest', P) + ';' + nombres('Postest', Q) + '}, {' + nombres('Pretest', P) + ';' + nombres('Postest', Q) + '}<>""))), "")');
  comp.getRange('B2').setFormula(nota('Pretest', P));
  comp.getRange('C2').setFormula(nota('Postest', Q));
  comp.getRange('D2').setFormula('=MAP(A2:A, B2:B, C2:C, LAMBDA(n, b, c, IF(OR(n="", b="", c=""), "", c - b)))');
  comp.getRange('F1:G1').setValues([['Resumen', '']]).setFontWeight('bold');
  comp.getRange('F2:F4').setValues([['Promedio pretest'], ['Promedio postest'], ['Mejora promedio']]);
  comp.getRange('G2').setFormula('=IFERROR(ROUND(AVERAGE(B2:B), 1), "")');
  comp.getRange('G3').setFormula('=IFERROR(ROUND(AVERAGE(C2:C), 1), "")');
  comp.getRange('G4').setFormula('=IFERROR(ROUND(AVERAGE(D2:D), 1), "")');
  comp.getRange('F6:G6').setValues([['Enlaces para el chat de Meet', '']]).setFontWeight('bold');
  formularios.forEach(function (f, i) { comp.getRange(7 + i, 6, 1, 2).setValues([[f.nombre, f.enlace]]); });
  comp.setColumnWidth(1, 220); comp.setColumnWidth(6, 200); comp.setColumnWidth(7, 260);

  const res = { hoja: ss.getUrl() };
  formularios.forEach(function (f) { res[f.nombre === 'Pretest' ? 'pre' : 'post'] = { enlace: f.enlace, editar: f.editar, respuestas: f.editar.replace(/\/edit.*$/, '/edit#responses') }; });
  Logger.log('LISTO. Enlaces para pegar en el chat de Meet:');
  formularios.forEach(function (f) { Logger.log(f.nombre + ': ' + f.enlace); });
  Logger.log('Hoja con las respuestas y la comparación: ' + ss.getUrl());
  formularios.forEach(function (f) { Logger.log('Editar ' + f.nombre + ': ' + f.editar); });
  return res;
}
`;

// Con figuras: la imagen de cada pregunta con figura va en base64 (JPEG) para que el asistente la ponga en el formulario.
export function datosFormularios(c, titulo, figuras = []) {
  const t = String(titulo || 'Artículo').replace(/\s+/g, ' ').trim();
  const img = (q) => {
    const f = q.figuraId ? figuras.find((x) => x.id === q.figuraId) : null;
    const m = /^data:image\/jpeg;base64,(.*)$/.exec(f?.src || '');
    return m ? { ...q, imagen: m[1] } : q;
  };
  return { titulo: t.length > 90 ? t.slice(0, 89).replace(/\s+\S*$/, '') + '…' : t, preguntas: c.preguntas.map((p) => ({ tema: p.tema, pre: img(p.pre), post: img(p.post) })) };
}

// Versión manual: se pega y se ejecuta una vez por ateneo.
export function scriptFormularios(c, titulo) {
  return `// Pretest y postest M.A.No — pegá este código en script.google.com y tocá "Ejecutar".
const DATOS_ATENEO = ${JSON.stringify(datosFormularios(c, titulo), null, 1)};

function crearFormulariosDelAteneo() { crearFormularios(DATOS_ATENEO); }

${CREAR_FORMULARIOS}`;
}

// Asistente: se instala una vez como aplicación web y la app le manda las preguntas.
export function scriptAsistente(token) {
  return `// Asistente de formularios M.A.No — se instala una sola vez como aplicación web.
// Recibe el pretest y postest desde la app de lectura crítica y crea los formularios en tu Google Drive.
const TOKEN = '${token}';

function doPost(e) {
  let r;
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.token !== TOKEN) throw new Error('Código de seguridad incorrecto. Volvé a instalar el asistente desde la app.');
    r = d.accion === 'probar' ? { ok: true, version: 4 }
      : d.accion === 'resultados' ? { ok: true, version: 4, resultados: resultadosFormularios(d.ids) }
      : Object.assign({ ok: true, version: 4 }, crearFormularios(d.datos));
  } catch (err) {
    r = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

// Respuestas de los formularios (nombre, fecha y respuesta elegida en cada pregunta).
function resultadosFormularios(ids) {
  const out = {};
  ['pre', 'post'].forEach(function (k) {
    if (!ids || !ids[k]) return;
    const form = FormApp.openById(ids[k]);
    out.info = out.info || {};
    out.info[k] = {
      titulo: form.getTitle(),
      enlace: form.getPublishedUrl(),
      hoja: (function () { try { return SpreadsheetApp.openById(form.getDestinationId()).getUrl(); } catch (e) { return ''; } })(),
      preguntas: form.getItems(FormApp.ItemType.MULTIPLE_CHOICE).map(function (it) {
        const ch = it.asMultipleChoiceItem().getChoices();
        let correcta = -1;
        ch.forEach(function (c, j) { if (c.isCorrectAnswer()) correcta = j; });
        return { titulo: it.getTitle(), opciones: ch.map(function (c) { return c.getValue(); }), correcta: correcta };
      })
    };
    out[k] = form.getResponses().map(function (r) {
      const o = { fecha: r.getTimestamp().toISOString(), nombre: '', respuestas: {} };
      r.getItemResponses().forEach(function (ir) {
        const t = ir.getItem().getTitle(), v = ir.getResponse();
        if (t === 'Nombre y apellido') o.nombre = String(v);
        else o.respuestas[t] = Array.isArray(v) ? v.join(', ') : String(v);
      });
      return o;
    });
  });
  return out;
}

function doGet() {
  return ContentService.createTextOutput('Asistente de formularios M.A.No: instalado y funcionando.');
}

${CREAR_FORMULARIOS}`;
}
