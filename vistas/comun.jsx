import React, { useEffect, useRef } from 'react';
import {
  AlertCircle,
  X,
  Clock3,
  CheckCircle2,
  CornerUpLeft,
  ArrowLeft,
  LoaderCircle,
} from 'lucide-react';

export const soles = (numero) =>
  'S/ ' + Number(numero).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const numero = (id) => String(id).padStart(4, '0');
export const periodo = (fecha) => {
  const mes = new Date(fecha + 'T12:00:00').toLocaleDateString('es-PE', {
    month: 'long',
    year: 'numeric',
  });
  return mes[0].toUpperCase() + mes.slice(1);
};
export const fechaHora = (fecha) => {
  const [dia, hora] = fecha.split(' ');
  return dia.split('-').reverse().join('/') + ' · ' + hora.slice(0, 5);
};
export const estados = {
  EN_REVISION: ['En revisión', Clock3],
  DEVUELTA: ['Devuelta', CornerUpLeft],
  CONFIRMADA: ['Confirmada', CheckCircle2],
};
export function Estado({ valor }) {
  const [nombre, Icono] = estados[valor];
  return (
    <span className={'estado ' + valor}>
      <Icono size={14} />
      {nombre}
    </span>
  );
}
export function Marca() {
  return (
    <span className="marca">
      <img src="marca.svg" alt="" />
      GasRed
    </span>
  );
}
export function Aviso({ children }) {
  return (
    children && (
      <div role="alert" className="aviso">
        <AlertCircle size={18} />
        {children}
      </div>
    )
  );
}
export function Cargando() {
  return (
    <div className="cargando" role="status">
      <LoaderCircle size={22} />
      Cargando…
    </div>
  );
}
export function Volver({ href = '#/' }) {
  return (
    <a className="volver" href={href}>
      <ArrowLeft size={16} /> Volver {href === '#/' ? 'a expedientes' : 'al expediente'}
    </a>
  );
}

// El diálogo nativo mantiene el foco dentro de la confirmación y admite Escape.
export function Dialogo({ titulo, cerrar, pendiente, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const nodo = ref.current;
    nodo.showModal();
    return () => nodo.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="titulo-dialogo"
      onCancel={(e) => {
        e.preventDefault();
        if (!pendiente) cerrar();
      }}
    >
      <header className="fila">
        <h2 id="titulo-dialogo">{titulo}</h2>
        <button
          type="button"
          className="icono"
          aria-label="Cerrar"
          disabled={pendiente}
          onClick={cerrar}
        >
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
