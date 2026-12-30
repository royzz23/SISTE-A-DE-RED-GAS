import React, { useState } from 'react';
import {
  Gauge,
  History,
  Check,
  CornerUpLeft,
  Pencil,
  Printer,
  ChevronDown,
  ReceiptText,
  ArrowRight,
  FileCheck2,
} from 'lucide-react';
import { api, claveEnvio } from './api';
import { Estado, numero, periodo, soles, fechaHora, Volver, Aviso, Dialogo } from './comun';

const eventos = {
  ENVIO: 'Solicitud enviada',
  REENVIO: 'Solicitud reenviada',
  DEVOLUCION: 'Solicitud devuelta',
  CONFIRMACION: 'Cargo confirmado',
};

function Historial({ eventosDeVersion }) {
  return (
    <section className="panel bloque historial">
      <h2>
        <History />
        Historial de versiones
      </h2>
      {eventosDeVersion.map((h) => (
        <details key={h.id}>
          <summary>
            <span className="version">v{h.version}</span>
            <div>
              <strong>{eventos[h.evento]}</strong>
              <small>
                {h.responsable} · {fechaHora(h.fecha)}
              </small>
            </div>
            <ChevronDown />
          </summary>
          <div className="instantanea">
            <strong>{periodo(h.periodo)}</strong>
            {h.lecturas.map((f) => (
              <div key={f.medidor}>
                {f.medidor} · {f.anterior} m³ <ArrowRight size={13} /> {f.actual} m³
              </div>
            ))}
            {h.observacion && <p>{h.observacion}</p>}
            {h.motivo && <p>{h.motivo}</p>}
          </div>
        </details>
      ))}
    </section>
  );
}

// El servidor entrega el mismo formato para la vista previa y el comprobante.
// La interfaz no vuelve a tarifar un período que ya fue confirmado.
function Importes({ resultado, confirmado }) {
  return (
    <>
      <div className="total">
        <span>
          <ReceiptText />
          {confirmado ? 'Total confirmado' : 'Total calculado'}
        </span>
        <strong>{soles(resultado.total)}</strong>
        <small>
          {confirmado
            ? 'Comprobante #' + numero(resultado.id) + ' · ' + fechaHora(resultado.fecha)
            : 'Cargo fijo y consumo por tramos'}
        </small>
      </div>
      <div className="desglose">
        {resultado.cargos.map((f) => (
          <section key={f.medidor_id}>
            <div className="fila">
              <strong>Medidor {f.medidor}</strong>
              <strong>{f.consumo} m³</strong>
            </div>
            <div className="fila">
              <span>Cargo fijo</span>
              <b>{soles(resultado.fijo)}</b>
            </div>
            <div className="fila">
              <span>
                Tramo básico
                <small>
                  {f.basico} m³ × S/ {resultado.tarifa_base}
                </small>
              </span>
              <b>{soles(f.subtotal_basico)}</b>
            </div>
            <div className="fila">
              <span>
                Excedente
                <small>
                  {f.exceso} m³ × S/ {resultado.tarifa_extra}
                </small>
              </span>
              <b>{soles(f.subtotal_exceso)}</b>
            </div>
            {resultado.cargos.length > 1 && (
              <div className="fila">
                <strong>Subtotal</strong>
                <strong>{soles(f.importe)}</strong>
              </div>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

export function Detalle({ exp, cuenta, alRevisar }) {
  const [accion, elegir] = useState('');
  const [pendiente, procesar] = useState(false);
  const [error, avisar] = useState('');
  // La clave permanece estable si la respuesta se pierde y se reintenta la operación.
  const [clave] = useState(claveEnvio);
  const confirmado = exp.estado === 'CONFIRMADA';
  const revisar =
    cuenta.rol === 'supervisor' && cuenta.id !== exp.autor_id && exp.estado === 'EN_REVISION';
  const corregir = cuenta.rol === 'operador' && cuenta.id === exp.autor_id && exp.estado === 'DEVUELTA';
  const confirmar = accion === 'confirmar';
  const cerrar = () => {
    elegir('');
    avisar('');
  };

  async function resolver(e) {
    e.preventDefault();
    procesar(true);
    avisar('');
    const datos = confirmar
      ? { clave, revision: exp.revision }
      : { motivo: new FormData(e.currentTarget).get('motivo') };
    try {
      const guardado = await api(accion, { id: exp.id }, { version: exp.version, ...datos });
      alRevisar(guardado, confirmar ? 'Cargo confirmado.' : 'Solicitud devuelta al autor.');
    } catch (e) {
      avisar(e.message);
      procesar(false);
    }
  }

  return (
    <>
      <Volver />
      <div className="titulo fila">
        <div>
          <div className="etiquetado">
            <h1>Expediente #{numero(exp.id)}</h1>
            <Estado valor={exp.estado} />
          </div>
          <p>
            {periodo(exp.periodo)} · {exp.autor} · Versión {exp.version}
          </p>
        </div>
        {confirmado && (
          <button onClick={() => window.print()}>
            <Printer />
            Imprimir comprobante
          </button>
        )}
      </div>
      {exp.motivo && (
        <div className="motivo">
          <strong>Motivo de devolución</strong>
          {exp.motivo}
        </div>
      )}
      <div className="columnas">
        <div className="izquierda">
          <section className="panel bloque">
            <h2>
              <Gauge />
              Lecturas del período
            </h2>
            {exp.lecturas.map((f) => (
              <div className="lectura" key={f.id}>
                <div className="fila">
                  <strong>Medidor {f.medidor}</strong>
                  <small>Origen #{numero(f.origen_id)}</small>
                </div>
                <div className="valores">
                  <div>
                    Anterior<strong>{f.anterior} m³</strong>
                  </div>
                  <div>
                    Actual<strong>{f.actual} m³</strong>
                  </div>
                  <div>
                    Consumo<strong>{f.actual - f.anterior} m³</strong>
                  </div>
                </div>
                <details className="origen">
                  <summary>
                    Ver lectura de origen <ChevronDown />
                  </summary>
                  <p>
                    {periodo(f.origen_periodo)} · Anterior {f.origen_anterior} m³ · Actual{' '}
                    {f.origen_actual} m³
                  </p>
                </details>
              </div>
            ))}
            {exp.observacion && <p className="observacion">{exp.observacion}</p>}
          </section>
          <Historial eventosDeVersion={exp.historial} />
        </div>
        <aside className="panel recibo">
          {exp.resultado ? (
            <Importes resultado={exp.resultado} confirmado={confirmado} />
          ) : (
            <Aviso>{exp.alerta}</Aviso>
          )}
          {revisar && (
            <div className="acciones">
              <button
                className="principal"
                disabled={!exp.resultado}
                onClick={() => elegir('confirmar')}
              >
                <Check />
                Confirmar cargo
              </button>
              <button onClick={() => elegir('devolver')}>
                <CornerUpLeft />
                Devolver solicitud
              </button>
            </div>
          )}
          {corregir && (
            <div className="acciones">
              <a href={'#/expediente/' + exp.id + '/corregir'} className="boton principal">
                <Pencil />
                Corregir solicitud
              </a>
            </div>
          )}
          {confirmado && (
            <div className="sello">
              <FileCheck2 />
              Confirmado por {exp.historial[0].responsable}
            </div>
          )}
        </aside>
      </div>
      {accion && (
        <Dialogo
          titulo={confirmar ? 'Confirmar cargo' : 'Devolver solicitud'}
          cerrar={cerrar}
          pendiente={pendiente}
        >
          <form onSubmit={resolver}>
            {confirmar ? (
              <p>
                Se registrará un cobro de <strong>{soles(exp.resultado.total)}</strong> para el
                expediente #{numero(exp.id)}. Esta acción es definitiva.
              </p>
            ) : (
              <label>
                Motivo de devolución
                <textarea
                  name="motivo"
                  maxLength={400}
                  rows={4}
                  required
                  placeholder="Indica qué debe corregir el autor"
                />
              </label>
            )}
            <Aviso>{error}</Aviso>
            <footer>
              <button type="button" onClick={cerrar} disabled={pendiente}>
                Cancelar
              </button>
              <button className="principal" disabled={pendiente}>
                {confirmar ? 'Confirmar' : 'Devolver'}
              </button>
            </footer>
          </form>
        </Dialogo>
      )}
    </>
  );
}
