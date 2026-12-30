import React, { useState } from 'react';
import {
  ChevronRight,
  FileText,
  Plus,
  Search,
  Trash2,
  Send,
  Gauge,
  Inbox,
  CalendarDays,
} from 'lucide-react';
import { api } from './api';
import { Estado, estados, numero, periodo, fechaHora, soles, Volver, Aviso } from './comun';

export function Expedientes({ datos, cuenta }) {
  const [estado, filtrar] = useState('');
  const [busqueda, buscar] = useState('');
  const [mes, cambiarMes] = useState('');
  const filas = datos.filas.filter((f) => {
    const texto = ['#' + numero(f.id), f.medidores, f.autor].join(' ').toLowerCase();
    return (!mes || f.periodo.startsWith(mes)) && texto.includes(busqueda.trim().toLowerCase());
  });
  const visibles = filas.filter((f) => !estado || f.estado === estado);
  return (
    <>
      <div className="titulo fila">
        <div>
          <h1>Expedientes</h1>
          <p>Solicitudes de cobro por consumo de gas.</p>
        </div>
        {cuenta.rol === 'operador' && (
          <a className="boton principal" href="#/nuevo">
            <Plus />
            Nueva solicitud
          </a>
        )}
      </div>
      <section className="panel lista">
        <div className="herramientas">
          <label className="campo">
            <Search />
            <input
              aria-label="Buscar"
              type="search"
              value={busqueda}
              onChange={(e) => buscar(e.target.value)}
              placeholder="Buscar por número, medidor o autor"
            />
          </label>
          <label className="campo">
            <CalendarDays />
            <select aria-label="Período" value={mes} onChange={(e) => cambiarMes(e.target.value)}>
              <option value="">Todos los períodos</option>
              {[...new Set(datos.filas.map((f) => f.periodo))]
                .sort()
                .reverse()
                .map((p) => (
                  <option key={p} value={p}>
                    {periodo(p)}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <div className="pestanas">
          {['', ...Object.keys(estados)].map((k) => (
            <button key={k} aria-pressed={estado === k} onClick={() => filtrar(k)}>
              {k ? estados[k][0] : 'Todos'}{' '}
              <span>{filas.filter((f) => !k || f.estado === k).length}</span>
            </button>
          ))}
        </div>
        {visibles.length ? (
          <div className="tabla">
            <table className="expedientes">
              <thead>
                <tr>
                  <th>Expediente</th>
                  <th>Período</th>
                  <th>Medidor</th>
                  <th>Consumo</th>
                  <th>Importe</th>
                  <th>Estado</th>
                  <th aria-label="Abrir" />
                </tr>
              </thead>
              <tbody>
                {visibles.map((f) => (
                  <tr key={f.id} onClick={() => (location.hash = '#/expediente/' + f.id)}>
                    <td>
                      <a className="referencia" href={'#/expediente/' + f.id}>
                        <span className="insignia">
                          <FileText />
                        </span>
                        <span>
                          #{numero(f.id)}
                          <small>{f.autor}</small>
                        </span>
                      </a>
                    </td>
                    <td>
                      {periodo(f.periodo)}
                      <small>{fechaHora(f.actualizado)}</small>
                    </td>
                    <td>{f.medidores}</td>
                    <td>{f.consumo} m³</td>
                    <td>{f.total === null ? '—' : soles(f.total)}</td>
                    <td>
                      <Estado valor={f.estado} />
                    </td>
                    <td>
                      <ChevronRight size={17} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="vacio">
            <Inbox />
            No hay expedientes para esta consulta.
          </div>
        )}
      </section>
    </>
  );
}

export function Formulario({ datos, hoy, alEnviar }) {
  const { medidores, exp, tarifa } = datos;
  const vacia = (id) => ({ medidor_id: id, anterior: '', actual: '' });
  const [lineas, establecer] = useState(
    exp?.lecturas.map((l) => ({
      medidor_id: l.medidor_id,
      anterior: String(l.anterior),
      actual: String(l.actual),
    })) ?? [vacia(medidores[0]?.id)]
  );
  const [error, avisar] = useState('');
  const [enviando, esperar] = useState(false);
  const siguiente = medidores.find((m) => !lineas.some((l) => l.medidor_id === m.id));
  const atras = exp ? '#/expediente/' + exp.id : '#/';
  function cambiar(i, nombre, valor) {
    establecer(lineas.map((linea, j) => (i === j ? { ...linea, [nombre]: valor } : linea)));
  }

  // Se mantienen cadenas mientras se edita. La conversión a enteros se hace
  // cuando el formulario ya superó las restricciones de formato del navegador.
  async function enviar(e) {
    e.preventDefault();
    const formulario = new FormData(e.currentTarget);
    const lecturas = lineas.map((l) => ({
      medidor_id: l.medidor_id,
      anterior: Number(l.anterior),
      actual: Number(l.actual),
    }));
    esperar(true);
    avisar('');
    try {
      const guardado = await api(
        'enviar',
        {},
        {
          id: exp?.id ?? 0,
          version: exp?.version ?? 0,
          periodo: formulario.get('periodo'),
          observacion: formulario.get('observacion'),
          lecturas,
        }
      );
      alEnviar(guardado, 'Solicitud enviada a revisión.');
    } catch (e) {
      avisar(e.message);
      esperar(false);
    }
  }

  return (
    <div className="edicion">
      <Volver href={atras} />
      <div className="titulo">
        <h1>{exp ? 'Corregir expediente #' + numero(exp.id) : 'Nueva solicitud'}</h1>
      </div>
      {exp && (
        <div className="motivo">
          <strong>Motivo de devolución</strong>
          {exp.motivo}
        </div>
      )}
      <form className="panel formulario" onSubmit={enviar}>
        <label>
          Período de consumo
          <input type="month" name="periodo" required defaultValue={(exp?.periodo ?? hoy).slice(0, 7)} />
        </label>
        <h2>
          <Gauge />
          Lecturas acumuladas
        </h2>
        {lineas.map((l, i) => {
          const completas = l.actual !== '' && l.anterior !== '';
          const enteras = [l.actual, l.anterior].every((valor) => /^[0-9]{1,9}$/.test(valor));
          const consumo = enteras ? l.actual - l.anterior : null;
          return (
            <div className="linea" key={i}>
              <label>
                Medidor
                <select
                  required
                  value={l.medidor_id}
                  onChange={(e) => cambiar(i, 'medidor_id', Number(e.target.value))}
                >
                  {medidores.map((m) => (
                    <option
                      key={m.id}
                      value={m.id}
                      disabled={lineas.some((l, j) => j !== i && l.medidor_id === m.id)}
                    >
                      {m.codigo}
                    </option>
                  ))}
                </select>
              </label>
              {['anterior', 'actual'].map((campo) => (
                <label key={campo}>
                  Lectura {campo}
                  <span className="campo">
                    <input
                      inputMode="numeric"
                      pattern="[0-9]{1,9}"
                      title="Usa de 1 a 9 dígitos enteros"
                      required
                      placeholder="0"
                      value={l[campo]}
                      onChange={(e) => cambiar(i, campo, e.target.value)}
                    />
                    m³
                  </span>
                </label>
              ))}
              <label>
                Consumo
                <output>
                  {!completas ? '—' : consumo === null || consumo < 0 ? 'Inválido' : consumo + ' m³'}
                </output>
              </label>
              {lineas.length > 1 && (
                <button
                  type="button"
                  className="icono"
                  aria-label={'Quitar medidor ' + (i + 1)}
                  onClick={() => establecer(lineas.filter((_, j) => i !== j))}
                >
                  <Trash2 />
                </button>
              )}
            </div>
          );
        })}
        {siguiente && (
          <button
            className="texto"
            type="button"
            onClick={() => establecer([...lineas, vacia(siguiente.id)])}
          >
            <Plus />
            Agregar medidor
          </button>
        )}
        <p className="nota">
          Cargo fijo de {soles(tarifa.fijo)} por medidor. Los primeros {tarifa.limite} m³ cuestan S/{' '}
          {tarifa.tarifa_base} por m³ y el excedente, S/ {tarifa.tarifa_extra} por m³.
        </p>
        <label>
          Observación (opcional)
          <textarea
            rows={3}
            name="observacion"
            maxLength={400}
            defaultValue={exp?.observacion}
            placeholder="Detalle de la lectura"
          />
        </label>
        <Aviso>{error}</Aviso>
        <footer>
          <a className="boton" href={atras}>
            Cancelar
          </a>
          <button className="principal" disabled={enviando || !medidores.length}>
            <Send />
            {exp ? 'Reenviar' : 'Enviar a revisión'}
          </button>
        </footer>
      </form>
    </div>
  );
}
