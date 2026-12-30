import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { setTimeout as esperar } from 'node:timers/promises';
import { createServer } from 'node:net';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const env = { ...process.env, GAS_DB_NAME: 'gas_prueba_' + randomBytes(8).toString('hex') };
const procesos = [];
const php = (archivo, args = [], input = '') =>
  execFileSync('php', [archivo, ...args], { cwd, env, input, encoding: 'utf8', windowsHide: true });
const base = (operacion, input) => php('pruebas/base.php', [operacion], input);
const sql = (consulta) => JSON.parse(base('consultar', consulta));
const modificar = (consulta) => base('modificar', consulta);
const restaurar = () => base('restaurar');
const cargos = () =>
  sql('SELECT medidor, consumo, subtotal_basico, subtotal_exceso, importe FROM cargos ORDER BY medidor');
const estado = () =>
  sql(
    'SELECT estado, version, (SELECT COUNT(*) FROM confirmaciones) comprobantes, ' +
      '(SELECT COUNT(*) FROM cargos) cargos, (SELECT COUNT(*) FROM historial) eventos FROM consumos WHERE id=1'
  )[0];
const inicial = { estado: 'EN_REVISION', version: 1, comprobantes: 0, cargos: 0, eventos: 1 };

// Cada servidor atiende una conexión independiente. Dos solicitudes simultáneas
// al mismo servidor de desarrollo de PHP se ejecutarían secuencialmente.
async function servidor(limite = 10) {
  const reserva = createServer().listen(0, '127.0.0.1');
  await once(reserva, 'listening');
  const direccion = '127.0.0.1:' + reserva.address().port;
  reserva.close();
  await once(reserva, 'close');
  const hijo = spawn('php', ['-S', direccion, '-t', 'public'], {
    cwd,
    env: { ...env, GAS_LIMITE: String(limite) },
    windowsHide: true,
    stdio: 'ignore',
  });
  procesos.push(hijo);
  const url = 'http://' + direccion + '/api.php?r=';
  for (let i = 0; i < 60; i++) {
    try {
      const respuesta = await fetch(url + 'sesion');
      if (respuesta.ok) return url;
    } catch {
      /* PHP todavía está iniciando. */
    }
    await esperar(100);
  }
  throw Error('No se pudo iniciar el servidor de pruebas.');
}

async function sesion(url, usuario) {
  let cookie = '',
    csrf = '';
  async function pedir(ruta, datos, esperado = 200) {
    const respuesta = await fetch(url + ruta, {
      redirect: 'manual',
      method: datos === undefined ? 'GET' : 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: datos === undefined ? undefined : JSON.stringify(datos),
    });
    cookie = respuesta.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    const texto = await respuesta.text();
    if (esperado !== null) assert.equal(respuesta.status, esperado, ruta + ' ' + texto);
    const valor = ruta.startsWith('csv') && respuesta.ok ? texto : texto && JSON.parse(texto);
    if (valor?.csrf) csrf = valor.csrf;
    return { codigo: respuesta.status, valor, destino: respuesta.headers.get('location') };
  }
  await pedir('sesion');
  await pedir('entrar', { usuario, clave: 'Gas2026!' });
  return pedir;
}

const detalle = 'detalle&id=1';
const confirmar = 'confirmar&id=1';
async function preparar(cliente) {
  const { valor } = await cliente(detalle);
  return { version: valor.version, revision: valor.revision, clave: randomUUID() };
}
const aprobado = () =>
  assert.deepEqual(estado(), {
    estado: 'CONFIRMADA',
    version: 2,
    comprobantes: 1,
    cargos: 1,
    eventos: 2,
  });
const ejemplo = { medidor: 'G1', consumo: 15, subtotal_basico: 20, subtotal_exceso: 15, importe: 39 };

base('crear');
try {
  const [a, b, c] = await Promise.all([servidor(), servidor(), servidor(8)]);
  const [supervisor, otro, sur, auditor, auditorSur, operador, segundo, variante] = await Promise.all([
    sesion(a, 'supervisor.centro'),
    sesion(b, 'supervisor2.centro'),
    sesion(a, 'supervisor.sur'),
    sesion(a, 'auditoria.centro'),
    sesion(a, 'auditoria.sur'),
    sesion(a, 'operador.centro'),
    sesion(b, 'operador2.centro'),
    sesion(c, 'supervisor.centro'),
  ]);

  for (const [caso, actual, consumo, total] of [
    ['P01', 135, 15, 39],
    ['P02', 130, 10, 24],
    ['P03', 119, null, null],
    ['P04', 120, 0, 4],
  ]) {
    restaurar();
    // La lectura inválida se introduce directamente para verificar también la segunda validación.
    modificar('UPDATE lecturas SET actual=' + actual + '; UPDATE detalle_consumo SET actual=' + actual);
    const post = await preparar(supervisor);
    await supervisor(confirmar, post, total === null ? 409 : 303);
    if (total === null) assert.deepEqual(estado(), inicial);
    else {
      aprobado();
      assert.equal(cargos()[0].consumo, consumo);
      assert.equal(cargos()[0].importe, total);
    }
    console.log(caso, JSON.stringify(cargos()), estado().estado);
  }

  restaurar();
  const datos = await preparar(supervisor);
  await sur(detalle, undefined, 403);
  await sur(confirmar, datos, 403);
  await supervisor(confirmar, datos, 303);
  const exportacion = (await auditorSur('csv')).valor;
  assert(!exportacion.includes('G1'));
  assert(exportacion.includes('TOTAL;0;0;0;0;0;0'));
  await auditorSur('csv&sede=1', undefined, 403);
  await operador('csv', undefined, 403);
  console.log('P05 GET 403, POST 403, CSV Sur sin G1');

  restaurar();
  modificar(
    "CREATE TRIGGER fallo BEFORE INSERT ON cargos FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Fallo de prueba'"
  );
  const reintento = await preparar(supervisor);
  await supervisor(confirmar, reintento, 500);
  assert.deepEqual(estado(), inicial);
  modificar('DROP TRIGGER fallo');
  await supervisor(confirmar, reintento, 303);
  aprobado();
  console.log('P06 HTTP 500, reversión completa y reintento 303');

  restaurar();
  const solicitud = await preparar(supervisor);
  const original = await supervisor(confirmar, solicitud, 303);
  const recibo = (await supervisor(detalle)).valor.resultado;
  const copia = await supervisor(confirmar, solicitud, 303);
  assert.equal(original.destino, copia.destino);
  assert.deepEqual((await supervisor(detalle)).valor.resultado, recibo);
  await supervisor(confirmar, { ...solicitud, revision: 'modificada' }, 409);
  await otro(confirmar, solicitud, 409);
  aprobado();
  assert.deepEqual(cargos(), [ejemplo]);
  console.log('P07 mismo comprobante, cambio 409, cuenta distinta 409, un solo cargo');

  restaurar();
  const [uno, dos] = await Promise.all([preparar(supervisor), preparar(otro)]);
  // Prolongar la primera escritura obliga a la segunda sesión a competir por el bloqueo.
  modificar('CREATE TRIGGER pausa BEFORE INSERT ON confirmaciones FOR EACH ROW DO SLEEP(0.3)');
  const respuestas = await Promise.all([supervisor(confirmar, uno, null), otro(confirmar, dos, null)]);
  modificar('DROP TRIGGER pausa');
  assert.deepEqual(respuestas.map((r) => r.codigo).sort(), [303, 409]);
  aprobado();
  assert.deepEqual(cargos(), [ejemplo]);
  const resumen = (await auditor('resumen')).valor;
  assert.deepEqual(resumen.totales, {
    cargos: 1,
    consumo: 15,
    fijo: 4,
    basico: 20,
    exceso: 15,
    importe: 39,
  });
  const csv = (await auditor('csv')).valor;
  assert(csv.includes('G1;1;15;4;20;15;39') && csv.includes('TOTAL;1;15;4;20;15;39'));
  assert.equal((await auditor('resumen&desde=2000-01-01&hasta=2000-01-01')).valor.filas.length, 0);
  await auditor('resumen&desde=2026-11-31', undefined, 422);
  assert.equal(Number(JSON.parse(php('sql/consulta_mysqli.php'))[0].total), 39);
  console.log('P08 303 y 409, versión 2, resumen, CSV y MySQLi coinciden');

  restaurar();
  await variante(confirmar, await preparar(variante), 303);
  assert.deepEqual(cargos(), [{ ...ejemplo, subtotal_basico: 16, subtotal_exceso: 21, importe: 41 }]);
  modificar('UPDATE lecturas SET actual=999');
  assert.equal((await supervisor(detalle)).valor.resultado.total, 41);
  console.log('Límite 8 m³', JSON.stringify(cargos()));

  restaurar();
  await supervisor('devolver&id=1', { version: 1, motivo: '   ' }, 409);
  await supervisor('devolver&id=1', { version: 1, motivo: 'Revisar lectura de G1' }, 303);
  const nueva = {
    id: 1,
    version: 2,
    periodo: '2026-11',
    observacion: 'Corregido',
    lecturas: [
      { medidor_id: 1, anterior: 120, actual: 132 },
      { medidor_id: 2, anterior: 5, actual: 5 },
    ],
  };
  await segundo('enviar', nueva, 403);
  await operador('enviar', nueva, 303);
  const revisado = (await supervisor(detalle)).valor;
  assert.equal(revisado.historial[2].lecturas[0].actual, 135);
  assert.equal(revisado.historial[0].lecturas[0].actual, 132);
  const post = await preparar(supervisor);
  await supervisor(confirmar, post, 303);
  assert.equal(estado().version, 4);
  assert.deepEqual(
    cargos().map((c) => c.importe),
    [30, 4]
  );
  await operador('enviar', { ...nueva, id: 0 }, 409);
  assert.equal((await auditor('resumen')).valor.totales.importe, 34);
  console.log('Devolución, reenvío por autor, dos medidores, historial y período repetido correctos');

  restaurar();
  const envio = (lecturas) => ({ periodo: '2026-11', lecturas });
  const fila = { medidor_id: 1, anterior: 120, actual: 135 };
  await operador('enviar', envio([{ ...fila, actual: 135.5 }]), 409);
  await operador('enviar', envio([{ ...fila, actual: 119 }]), 409);
  await operador('enviar', envio([{ ...fila, medidor_id: 4 }]), 403);
  await operador('enviar', envio([fila, fila]), 409);
  await operador('enviar', envio([fila]), 303);
  const duplicado = sql('SELECT MAX(id) id FROM consumos')[0].id;
  const visto = (await supervisor('detalle&id=' + duplicado)).valor;
  await supervisor(confirmar, await preparar(supervisor), 303);
  await supervisor(
    'confirmar&id=' + duplicado,
    { version: 1, revision: visto.revision, clave: randomUUID() },
    409
  );
  assert.deepEqual(cargos(), [ejemplo]);
  console.log('Datos inválidos y doble facturación entre dos expedientes rechazados');

  restaurar();
  const originalPost = await preparar(supervisor);
  modificar("UPDATE cuentas SET rol='supervisor' WHERE id=1");
  await operador(confirmar, originalPost, 403);
  modificar('UPDATE lecturas SET actual=138');
  await supervisor(confirmar, originalPost, 409);
  await supervisor(confirmar, await preparar(supervisor), 409);
  assert.deepEqual(estado(), inicial);
  console.log('Cambio de rol del autor y cambio en el origen bloqueados');
} finally {
  for (const hijo of procesos) hijo.kill();
  base('cerrar');
}
