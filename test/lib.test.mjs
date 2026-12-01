// Pruebas de la lógica de TimerPiano (lib/*.ts): plan, enlace a EarPiano, mezcla de sesiones, estadísticas, validación del servidor y bloques.
// Ejecutar: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarLib } from './ayuda-ts.mjs';

const plan = await cargarLib('lib/plan.ts'), links = await cargarLib('lib/links.ts'), sync = await cargarLib('lib/sync.ts');
const i18n = await cargarLib('lib/i18n.ts'), sanear = await cargarLib('lib/sanear.ts');
const stats = await cargarLib('lib/stats.ts'), val = await cargarLib('lib/server/validar.ts'), inter = await cargarLib('lib/interleave.ts'), areas = await cargarLib('lib/areas.ts');
const dia = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi);
const conReloj = async (fecha, fn) => { const Real = Date; globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(fecha.getTime()); } static now() { return fecha.getTime(); } }; try { return await fn(); } finally { globalThis.Date = Real; } };

test('leerPlan: solo áreas conocidas y minutos de 5 en 5 hasta 120', () => {
  assert.deepEqual(plan.leerPlan('#plan=solfeo-5,oido-5'), { solfeo: 5, oido: 5 });
  assert.deepEqual(plan.leerPlan('#plan=solfeo-120,hanon-0,thompson-15'), { solfeo: 120, hanon: 0, thompson: 15 });
  assert.deepEqual(plan.leerPlan('#plan=solfeo-7,oido-5'), { oido: 5 });
  for (const mal of ['', '#plan=', '#plan=piano-5', '#plan=solfeo-125', '#plan=solfeo', '#plan=solfeo--5', '#plan=solfeo-5;oido-5', '#plan=' + 'solfeo-5,'.repeat(20), '#plan=<script>', '#PLAN=solfeo-5', 'plan=solfeo-5', '#plan=solfeo-5.5', '#plan=solfeo-1e2'])
    assert.equal(plan.leerPlan(mal), null, JSON.stringify(mal));
});

test('enlace a EarPiano: formato #timer=ID.FECHA.s-h-o-t con los segundos por área, en el orden de las áreas', () => {
  const rec = { id: 'abc123def456', f: '2026-11-16', d: { solfeo: 300, hanon: 120, oido: 0, thompson: 60 } };
  assert.equal(links.repertorioConSesion(rec), 'https://zaenlly.vercel.app/#timer=abc123def456.2026-11-16.300-120-0-60');
  assert.deepEqual(areas.AREA_IDS, ['solfeo', 'hanon', 'oido', 'thompson']);
});

test('uid: 12 caracteres a-z0-9 (lo que exige el servidor) y casi nunca se repite', () => {
  const ids = new Set(Array.from({ length: 2000 }, () => sync.uid()));
  assert.equal(ids.size, 2000);
  for (const id of ids) assert.match(id, /^[a-z0-9]{12}$/);
});

test('mezclar: lo del servidor manda, lo que solo está aquí queda pendiente, sin duplicados y en orden', () => {
  const s = (id, f, p) => ({ id, f, d: { solfeo: 60, hanon: 0, oido: 0, thompson: 0 }, ...(p ? { p: 1 } : {}) });
  const r = sync.mezclar([s('aaaaaaaa1', '2026-11-15'), s('bbbbbbbb2', '2026-11-16', true)], [s('aaaaaaaa1', '2026-11-15', true), s('cccccccc3', '2026-11-14')]);
  assert.deepEqual(r.map(x => x.id), ['cccccccc3', 'aaaaaaaa1', 'bbbbbbbb2']);
  assert.equal(r[1].p, undefined, 'lo que ya está en el servidor deja de ser pendiente'); assert.equal(r[2].p, 1);
  assert.deepEqual(sync.pendientes(r).map(x => x.id), ['bbbbbbbb2']);
  const muchas = Array.from({ length: 1200 }, (_, i) => s('x' + String(i).padStart(8, '0'), '2026-01-01'));
  assert.equal(sync.mezclar(muchas, []).length, sync.MAX_SESSIONS);
  assert.deepEqual(sync.mezclar([], []), []);
});

test('dayKey, racha y últimos días con la fecha del reloj de la persona (no la de UTC)', async () => {
  assert.equal(stats.dayKey(dia(2026, 1, 5)), '2026-01-05'); assert.equal(stats.dayKey(dia(2026, 12, 31, 23, 59)), '2026-12-31'); assert.equal(stats.dayKey(dia(2026, 3, 1, 0, 0)), '2026-03-01');
  const h = n => ({ solfeo: n, hanon: 0, oido: 0, thompson: 0 });
  await conReloj(dia(2026, 11, 16, 9), () => {
    assert.equal(stats.streak({}), 0);
    assert.equal(stats.streak({ '2026-11-16': h(60) }), 1);
    assert.equal(stats.streak({ '2026-11-16': h(59) }), 0, '59 s no cuentan');
    assert.equal(stats.streak({ '2026-11-15': h(600), '2026-11-14': h(600) }), 2, 'si hoy aún no practicaste, cuenta desde ayer');
    assert.equal(stats.streak({ '2026-11-16': h(60), '2026-11-15': h(60), '2026-11-13': h(60) }), 3, 'un día suelto sin practicar no rompe la racha');
    assert.equal(stats.streak({ '2026-11-16': h(60), '2026-11-15': h(60), '2026-11-12': h(60) }), 2, 'dos días seguidos sin practicar la cortan');
    assert.equal(stats.streak({ '2026-11-14': h(60), '2026-11-12': h(60) }), 2, 'hoy sin practicar no cuenta como fallo y ayer sí es un día de perdón');
    assert.equal(stats.streak({ '2026-11-30': h(600) }), 0, 'fechas del futuro no cuentan');
    assert.deepEqual(stats.lastDays(3).map(x => x.key), ['2026-11-14', '2026-11-15', '2026-11-16']);
    assert.equal(stats.lastDays(3)[2].isToday, true);
  });
  await conReloj(dia(2026, 3, 1, 0, 5), () => assert.deepEqual(stats.lastDays(2).map(x => x.key), ['2026-02-28', '2026-03-01'], 'cruce de mes'));
  await conReloj(dia(2027, 1, 1, 0, 5), () => assert.deepEqual(stats.lastDays(2).map(x => x.key), ['2026-12-31', '2027-01-01'], 'cruce de año'));
});

test('historyOf suma varias sesiones del mismo día', () => {
  const r = stats.historyOf([{ id: 'a', f: '2026-11-16', d: { solfeo: 60, hanon: 0, oido: 0, thompson: 0 } }, { id: 'b', f: '2026-11-16', d: { solfeo: 30, hanon: 10, oido: 0, thompson: 0 } }]);
  assert.deepEqual(r, { '2026-11-16': { solfeo: 90, hanon: 10, oido: 0, thompson: 0 } });
});

test('servidor: limpiarSesion acepta lo bueno y rechaza lo raro, y todo lo que manda esta app es aceptado', () => {
  const ok = { id: 'abc123def456', f: '2026-11-16', d: { solfeo: 300, hanon: 0, oido: 0, thompson: 60 } };
  assert.deepEqual(val.limpiarSesion({ ...ok, extra: 1, p: 1 }), ok);
  assert.ok(val.limpiarSesion({ ...ok, id: 'mig20261113' }), 'ids de sesiones migradas (11 caracteres)');
  assert.ok(val.limpiarSesion({ ...ok, d: { solfeo: 7200, hanon: 7200, oido: 7200, thompson: 7200 } }), 'el máximo que se puede planear');
  for (const mal of [null, 5, 'x', [], {}, { ...ok, id: 'ABC' }, { ...ok, id: 'a'.repeat(25) }, { ...ok, f: '2026-13-01' }, { ...ok, f: '2026-02-30' }, { ...ok, f: '16-11-2026' }, { ...ok, d: null },
    { ...ok, d: { solfeo: -1, hanon: 0, oido: 0, thompson: 0 } }, { ...ok, d: { solfeo: 1.5, hanon: 0, oido: 0, thompson: 0 } }, { ...ok, d: { solfeo: '60', hanon: 0, oido: 0, thompson: 0 } },
    { ...ok, d: { solfeo: 0, hanon: 0, oido: 0, thompson: 0 } }, { ...ok, d: { solfeo: 60 } }, { ...ok, d: { solfeo: 99999, hanon: 0, oido: 0, thompson: 0 } }])
    assert.equal(val.limpiarSesion(mal), null, JSON.stringify(mal));
});

test('servidor: limpiarAjustes', () => {
  const ok = { minutes: { solfeo: 10, hanon: 10, oido: 0, thompson: 120 }, blockMin: 5, ts: Date.now() };
  assert.deepEqual(val.limpiarAjustes(ok), { ...ok, areaNames: {} }); // un aparato viejo sin nombres sigue valiendo
  const conNombres = { ...ok, areaNames: { hanon: { label: ' Dedos ', color: '#FF0000' }, inventada: { label: 'x' }, solfeo: { color: 'rojo' } } };
  assert.deepEqual(val.limpiarAjustes(conNombres).areaNames, { hanon: { label: 'Dedos', color: '#ff0000' } }); // lo raro se descarta y nunca bloquea el sync
  assert.deepEqual(val.limpiarAjustes({ ...ok, areaNames: 'basura' }).areaNames, {});
  for (const mal of [null, 3, {}, { ...ok, blockMin: 4 }, { ...ok, ts: 0 }, { ...ok, ts: Date.now() + 9e8 }, { ...ok, minutes: { solfeo: 121, hanon: 0, oido: 0, thompson: 0 } }, { ...ok, minutes: { solfeo: 1 } }, { ...ok, minutes: null }])
    assert.equal(val.limpiarAjustes(mal), null, JSON.stringify(mal));
});

test('bloques: suman justo lo pedido, ninguno pasa del tamaño y no se repite el área (si se puede)', () => {
  const azar = (() => { let s = 3; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; })();
  assert.deepEqual(inter.splitMinutes(0, 5), []); assert.deepEqual(inter.splitMinutes(12, 5), [4, 4, 4]); assert.deepEqual(inter.splitMinutes(11, 5), [4, 4, 3]); assert.deepEqual(inter.splitMinutes(5, 5), [5]);
  for (let i = 0; i < 400; i++) {
    const m = { solfeo: Math.floor(azar() * 25) * 5 % 125, hanon: Math.floor(azar() * 5) * 5, oido: Math.floor(azar() * 5) * 5, thompson: Math.floor(azar() * 5) * 5 }, b = [3, 5, 10][i % 3];
    const bloques = inter.buildBlocks(m, b, azar);
    for (const id of areas.AREA_IDS) assert.equal(bloques.filter(x => x.area === id).reduce((s, x) => s + x.seconds, 0), m[id] * 60, id);
    assert.ok(bloques.every(x => x.seconds > 0 && x.seconds <= b * 60));
    const activas = areas.AREA_IDS.filter(id => m[id] > 0).length;
    if (activas > 1 && Math.max(...areas.AREA_IDS.map(id => Math.ceil(m[id] / b))) * 2 <= bloques.length + 1) for (let k = 1; k < bloques.length; k++) assert.notEqual(bloques[k].area, bloques[k - 1].area, 'misma área dos veces seguidas: ' + JSON.stringify(m));
  }
  assert.deepEqual(inter.buildBlocks({ solfeo: 0, hanon: 0, oido: 0, thompson: 0 }, 5), []);
  assert.equal(inter.buildBlocks({ solfeo: 10, hanon: 0, oido: 0, thompson: 0 }, 5).length, 2);
});

test('resumen de sesión: plannedBy suma lo planeado por área y secondsInLastDays suma solo los últimos días', async () => {
  const planeado = stats.plannedBy([{ area: 'solfeo', seconds: 300 }, { area: 'hanon', seconds: 120 }, { area: 'solfeo', seconds: 60 }]);
  assert.deepEqual(planeado, { solfeo: 360, hanon: 120, oido: 0, thompson: 0 });
  assert.deepEqual(stats.plannedBy([]), { solfeo: 0, hanon: 0, oido: 0, thompson: 0 });
  await conReloj(dia(2026, 11, 16), () => {
    const s = (n) => ({ solfeo: n, hanon: 0, oido: 0, thompson: 0 });
    const hist = { '2026-11-16': s(600), '2026-11-12': s(300), '2026-11-10': s(900), '2026-11-09': s(60) };
    assert.equal(stats.secondsInLastDays(hist, 7), 600 + 300 + 900, 'del 10 al 16 entran; el 9 no');
    assert.equal(stats.secondsInLastDays(hist, 1), 600, 'solo hoy');
    assert.equal(stats.secondsInLastDays({}, 7), 0);
  });
});

test('áreas personalizables: mezcla con los valores de fábrica, recorta y descarta lo inválido; los ids no cambian', () => {
  // Sin nada personalizado: igual a los valores de fábrica.
  assert.deepEqual(areas.mergeAreas(), areas.AREAS);
  assert.deepEqual(areas.mergeAreas({}), areas.AREAS);
  // Se cambia solo lo pedido; lo demás queda de fábrica.
  const m = areas.mergeAreas({ hanon: { label: 'Escalas', color: '#4ADE80' } });
  assert.equal(m[1].id, 'hanon');
  assert.equal(m[1].label, 'Escalas');
  assert.equal(m[1].color, '#4ade80', 'el color se guarda en minúsculas');
  assert.equal(m[1].hint, areas.AREAS[1].hint);
  assert.deepEqual(m.map((a) => a.id), areas.AREA_IDS);
  // Lo inválido se descarta y vuelve al valor de fábrica.
  const malo = areas.limpiarConfig({ label: '   ', hint: 5, color: 'rojo' });
  assert.deepEqual(malo, {});
  assert.deepEqual(areas.limpiarConfig({ color: '#12345' }), {}, 'color de 5 dígitos no vale');
  assert.deepEqual(areas.limpiarConfig({ color: 'javascript:alert(1)' }), {});
  assert.deepEqual(areas.limpiarConfig(null), {});
  assert.deepEqual(areas.limpiarConfig([1]), {});
  // Largos máximos.
  assert.equal(areas.limpiarConfig({ label: 'x'.repeat(100) }).label.length, areas.MAX_NOMBRE);
  assert.equal(areas.limpiarConfig({ hint: 'y'.repeat(100) }).hint.length, areas.MAX_HINT);
  assert.equal(areas.limpiarConfig({ label: '  Piano  ' }).label, 'Piano', 'se quitan los espacios de los lados');
  // Solo las 4 áreas conocidas.
  assert.deepEqual(areas.limpiarOverrides({ inventada: { label: 'X' }, oido: { label: 'Oído' }, thompson: {} }), { oido: { label: 'Oído' } });
  assert.deepEqual(areas.limpiarOverrides('no'), {});
  assert.deepEqual(areas.limpiarOverrides(null), {});
});

test('idiomas: t() reemplaza variables, el inglés no deja huecos y un idioma raro cae al español', () => {
  assert.equal(i18n.t('es', 'empezar', { n: 25 }), 'Empezar · 25 min');
  assert.equal(i18n.t('en', 'empezar', { n: 25 }), 'Start · 25 min');
  assert.equal(i18n.t('en', 'editar', { name: 'Hanon' }), 'Edit Hanon');
  assert.equal(i18n.t('xx', 'racha'), 'Racha');
  assert.equal(i18n.t('es', 'editar'), 'Editar {name}'); // sin variable no se rompe
  assert.ok(i18n.esLang('en') && !i18n.esLang('fr') && !i18n.esLang(null));
  for (const k of ['abrirEarPiano', 'empezar', 'notaMezcla', 'bloque1']) assert.notEqual(i18n.t('en', k, { n: 1 }), i18n.t('es', k, { n: 1 }), k === 'min' ? '' : k);
});

test('idiomas: lo guardado en el aparato solo acepta es o en', () => {
  assert.equal(sanear.sanear({ lang: 'en' }).lang, 'en');
  assert.equal('lang' in sanear.sanear({ lang: 'fr' }), false);
  assert.equal('lang' in sanear.sanear({ lang: 3 }), false);
});

test('idiomas: el inglés tiene exactamente las mismas claves y días de la semana en cada idioma', () => {
  assert.deepEqual(Object.keys(i18n.TEXTOS.en).sort(), Object.keys(i18n.TEXTOS.es).sort());
  for (const l of ['es', 'en']) for (const [k, v] of Object.entries(i18n.TEXTOS[l])) assert.ok(v.length > 0, `${l}.${k} vacío`);
  // las variables {x} de cada clave son las mismas en los dos idiomas
  const vars = (x) => (x.match(/\{\w+\}/g) ?? []).sort().join();
  for (const k of Object.keys(i18n.TEXTOS.es)) assert.equal(vars(i18n.TEXTOS.en[k]), vars(i18n.TEXTOS.es[k]), k);
  assert.equal(i18n.DIAS_SEMANA.es.length, 7); assert.equal(i18n.DIAS_SEMANA.en.length, 7);
  const dias = stats.lastDays(7, i18n.DIAS_SEMANA.en);
  assert.equal(dias.length, 7); assert.ok(dias.every((d) => i18n.DIAS_SEMANA.en.includes(d.label)));
  assert.ok(stats.lastDays(7).every((d) => i18n.DIAS_SEMANA.es.includes(d.label))); // sin segundo argumento sigue en español
});

test('áreas: los nombres de fábrica siguen el idioma y lo personalizado manda sobre el idioma', () => {
  assert.deepEqual(areas.mergeAreas({}, 'es'), areas.AREAS);
  const en = areas.mergeAreas({}, 'en');
  assert.equal(en.find((a) => a.id === 'solfeo').label, 'Sight-reading');
  assert.equal(en.find((a) => a.id === 'oido').label, 'Play by ear');
  assert.deepEqual(en.map((a) => a.id), areas.AREAS.map((a) => a.id)); // mismos ids y colores
  assert.deepEqual(en.map((a) => a.color), areas.AREAS.map((a) => a.color));
  const mio = areas.mergeAreas({ hanon: { label: 'Escalas' } }, 'en');
  assert.equal(mio.find((a) => a.id === 'hanon').label, 'Escalas'); // lo que él escribió no se traduce
  assert.equal(mio.find((a) => a.id === 'hanon').hint, 'Finger technique');
  assert.deepEqual(areas.areasDeFabrica('fr'), areas.AREAS); // idioma sin traducción: español
  for (const a of en) assert.ok(a.label.length <= areas.MAX_NOMBRE && a.hint.length <= areas.MAX_HINT, a.id);
});

test('sync: postJson corta una conexión colgada, entiende la respuesta y no se cae con un cuerpo que no es JSON', async () => {
  // una petición que nunca contesta (señal mala): al pasar el tiempo se cancela y lanza error
  const colgada = (_url, init) => new Promise((_, rechazar) => init.signal.addEventListener('abort', () => rechazar(new Error('cancelada'))));
  const t0 = Date.now();
  await assert.rejects(() => sync.postJson('/api/sync', { a: 1 }, 40, colgada), /cancelada/);
  assert.ok(Date.now() - t0 < 1000, 'no espera más de la cuenta');
  // respuesta normal
  let visto;
  const buena = async (url, init) => { visto = { url, init }; return { ok: true, status: 200, json: async () => ({ sesiones: [] }) }; };
  const r = await sync.postJson('/api/sync', { token: 't' }, 1000, buena);
  assert.deepEqual(r, { ok: true, status: 200, data: { sesiones: [] } });
  assert.equal(visto.init.method, 'POST'); assert.equal(visto.init.headers['Content-Type'], 'application/json'); assert.deepEqual(JSON.parse(visto.init.body), { token: 't' });
  // error del servidor con cuerpo que no es JSON: no lanza, devuelve datos vacíos y el estado
  const rota = async () => ({ ok: false, status: 502, json: async () => { throw new Error('no es json'); } });
  assert.deepEqual(await sync.postJson('/api/sync', {}, 1000, rota), { ok: false, status: 502, data: {} });
});

test('semana de lunes a domingo, mapa de calor y área descuidada', async () => {
  const h = (s, h2 = 0, o = 0, t = 0) => ({ solfeo: s, hanon: h2, oido: o, thompson: t });
  await conReloj(dia(2026, 11, 19, 10), () => {
    assert.equal(stats.dayKey(stats.semanaDesdeLunes()), '2026-11-16', 'jueves → lunes de esa semana');
    assert.equal(stats.secondsThisWeek({ '2026-11-15': h(600), '2026-11-16': h(300), '2026-11-19': h(120) }), 420, 'el domingo anterior no cuenta');
    const m = stats.mapaDias(13);
    assert.equal(m.length, 91); assert.equal(m[0].key, '2026-08-24'); assert.equal(m[87].key, '2026-11-19');
    assert.equal(m[87].future, false); assert.equal(m[88].future, true); assert.equal(m[90].future, true);
    assert.equal(stats.areaDescuidada({ '2026-11-19': h(1800, 1800, 1800, 0) }), 'thompson');
    assert.equal(stats.areaDescuidada({ '2026-11-19': h(600, 0, 0, 0) }), null, 'con menos de 30 min no hay suficientes datos');
    assert.equal(stats.areaDescuidada({ '2026-11-19': h(1800, 1500, 1800, 1700) }), null, 'si ninguna destaca, no se sugiere nada');
  });
});

test('sanear: tema, tempo del metrónomo y meta semanal', () => {
  assert.equal(sanear.sanear({ theme: 'light' }).theme, 'light'); assert.equal('theme' in sanear.sanear({ theme: 'rojo' }), false);
  assert.equal(sanear.sanear({ bpm: 96 }).bpm, 96); for (const mal of [10, 300, 80.5, '80']) assert.equal('bpm' in sanear.sanear({ bpm: mal }), false, String(mal));
  assert.equal(sanear.sanear({ metaSemana: 210 }).metaSemana, 210); for (const mal of [0, 5000, '150']) assert.equal('metaSemana' in sanear.sanear({ metaSemana: mal }), false, String(mal));
});
