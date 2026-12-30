import React, { useEffect, useState } from 'react';
import { Download, Search, ReceiptText, Gauge, Wallet, Inbox } from 'lucide-react';
import { api, ruta } from './api';
import { soles, Cargando, Aviso } from './comun';

function Fila({ fila, total = false }) {
  return (
    <tr>
      <td>{total ? 'Total' : fila.medidor}</td>
      <td>{fila.cargos}</td>
      <td>{fila.consumo} m³</td>
      {['fijo', 'basico', 'exceso', 'importe'].map((campo) => (
        <td key={campo}>{soles(fila[campo])}</td>
      ))}
    </tr>
  );
}

export function Resumen({ hoy, cuenta }) {
  const [filtros, filtrar] = useState({
    sede: cuenta.sede_id,
    desde: hoy.slice(0, 8) + '01',
    hasta: hoy,
  });
  const [reporte, mostrar] = useState(null);
  const [error, avisar] = useState('');
  useEffect(() => {
    let activo = true;
    avisar('');
    mostrar(null);
    api('resumen', filtros)
      .then((datos) => {
        if (activo) mostrar(datos);
      })
      .catch((e) => {
        if (activo) avisar(e.message);
      });
    return () => {
      activo = false;
    };
  }, [filtros]);

  // La descarga usa los filtros ya aplicados a la tabla, incluso si queda
  // una fecha sin consultar en el formulario.
  function consultar(e) {
    e.preventDefault();
    filtrar({ sede: cuenta.sede_id, ...Object.fromEntries(new FormData(e.currentTarget)) });
  }
  return (
    <>
      <div className="fila titulo">
        <div>
          <h1>Importe por medidor</h1>
          <p>Cargos por fecha de confirmación.</p>
        </div>
        {reporte && (
          <a className="boton principal" href={ruta('csv', filtros)}>
            <Download />
            Exportar CSV
          </a>
        )}
      </div>
      <form className="panel filtros" onSubmit={consultar}>
        <label>
          Sede
          <input readOnly value={cuenta.sede} />
        </label>
        <label>
          Desde
          <input type="date" required name="desde" defaultValue={filtros.desde} />
        </label>
        <label>
          Hasta
          <input type="date" required name="hasta" defaultValue={filtros.hasta} />
        </label>
        <button type="submit">
          <Search />
          Consultar
        </button>
      </form>
      <Aviso>{error}</Aviso>
      {!reporte && !error && <Cargando />}
      {reporte && (
        <>
          <div className="metricas">
            {[
              [ReceiptText, 'Cargos confirmados', reporte.totales.cargos],
              [Gauge, 'Consumo total', reporte.totales.consumo + ' m³'],
              [Wallet, 'Importe total', soles(reporte.totales.importe)],
            ].map(([Icono, nombre, valor]) => (
              <div key={nombre} className="panel">
                <span className="insignia">
                  <Icono />
                </span>
                <div>
                  {nombre}
                  <strong>{valor}</strong>
                </div>
              </div>
            ))}
          </div>
          <section className="panel tabla resumen">
            {reporte.filas.length ? (
              <table>
                <thead>
                  <tr>
                    {[
                      'Medidor',
                      'Cargos',
                      'Consumo',
                      'Cargo fijo',
                      'Tramo básico',
                      'Excedente',
                      'Importe',
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reporte.filas.map((f) => (
                    <Fila key={f.medidor} fila={f} />
                  ))}
                </tbody>
                <tfoot>
                  <Fila fila={reporte.totales} total />
                </tfoot>
              </table>
            ) : (
              <div className="vacio">
                <Inbox />
                No hay confirmaciones entre las fechas seleccionadas.
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
