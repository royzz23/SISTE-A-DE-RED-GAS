import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowRight,
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
  Building2,
  LogOut,
  Files,
  ChartColumn,
  RotateCw,
} from 'lucide-react';
import { api } from './api';
import { Marca, Aviso, Cargando, Volver } from './comun';
import { Expedientes, Formulario } from './Expedientes';
import { Detalle } from './Detalle';
import { Resumen } from './Resumen';
import './estilos.css';

const roles = { operador: 'Operador', supervisor: 'Supervisor', auditoria: 'Auditoría' };

function Acceso({ alEntrar }) {
  const [visible, mostrar] = useState(false);
  const [error, avisar] = useState('');
  const [espera, esperar] = useState(false);
  async function ingresar(e) {
    e.preventDefault();
    esperar(true);
    avisar('');
    try {
      const datos = Object.fromEntries(new FormData(e.currentTarget));
      alEntrar((await api('entrar', {}, datos)).cuenta);
    } catch (error) {
      avisar(error.message);
      esperar(false);
    }
  }
  return (
    <main className="acceso">
      <section className="portada">
        <div className="arte">
          <Marca />
          <img className="medidor" src="medidor.svg" alt="" />
          <div>
            <h2>Cobro por tramos</h2>
            <p>Registro de lecturas y control del consumo de gas.</p>
          </div>
        </div>
        <form onSubmit={ingresar} className="ingreso">
          <h1>Iniciar sesión</h1>
          <p>Ingresa con tu cuenta de GasRed.</p>
          <label>
            Usuario
            <span className="campo">
              <UserRound />
              <input
                name="usuario"
                autoComplete="username"
                autoCapitalize="none"
                placeholder="Nombre de usuario"
                required
                maxLength={60}
              />
            </span>
          </label>
          <label>
            Contraseña
            <span className="campo">
              <LockKeyhole />
              <input
                name="clave"
                autoComplete="current-password"
                type={visible ? 'text' : 'password'}
                placeholder="Tu contraseña"
                required
              />
              <button
                className="icono"
                type="button"
                aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                onClick={() => mostrar(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </span>
          </label>
          <Aviso>{error}</Aviso>
          <button disabled={espera} className="principal">
            {espera ? 'Ingresando…' : 'Ingresar'}
            <ArrowRight />
          </button>
        </form>
      </section>
    </main>
  );
}

function Barra({ cuenta }) {
  const auditor = cuenta.rol === 'auditoria';
  const [fallo, avisar] = useState('');
  async function salir() {
    try {
      await api('salir', {}, {});
      window.location.replace(location.pathname);
    } catch (error) {
      avisar(error.message);
    }
  }
  return (
    <>
      <header className="barra">
        <div className="ancho">
          <a href="#/" aria-label="GasRed, inicio">
            <Marca />
          </a>
          <a className="seccion" href="#/">
            {auditor ? <ChartColumn /> : <Files />}
            {auditor ? 'Resumen' : 'Expedientes'}
          </a>
          <span className="sede">
            <Building2 />
            Sede {cuenta.sede}
          </span>
          <div className="perfil">
            <span className="avatar">
              {cuenta.nombre
                .split(' ')
                .map((n) => n[0])
                .join('')}
            </span>
            <span>
              {cuenta.nombre}
              <small>{roles[cuenta.rol]}</small>
            </span>
          </div>
          <button
            className="icono salir"
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            onClick={salir}
          >
            <LogOut />
          </button>
        </div>
      </header>
      <Aviso>{fallo}</Aviso>
    </>
  );
}

// El fragmento permite abrir directamente un expediente. La API vuelve a
// comprobar en cada visita si la cuenta tiene acceso a la sede solicitada.
function Panel({ cuenta, hoy }) {
  const [pagina, navegar] = useState(location.hash || '#/');
  const [reintento, recargar] = useState(0);
  const [datos, cargar] = useState(null);
  const [error, avisar] = useState('');
  const [mensaje, informar] = useState('');
  const auditor = cuenta.rol === 'auditoria';
  useEffect(() => {
    const cambiar = () => {
      navegar(location.hash || '#/');
      informar('');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', cambiar);
    return () => window.removeEventListener('hashchange', cambiar);
  }, []);
  useEffect(() => {
    // Una respuesta tardía no debe sustituir la vista a la que ya se navegó.
    let vigente = true;
    cargar(null);
    avisar('');
    async function consultar() {
      const partes = /^#\/expediente\/([1-9]\d*)(\/corregir)?$/.exec(pagina);
      if (partes) {
        const exp = await api('detalle', { id: partes[1] });
        if (!partes[2]) return { exp };
        if (exp.autor_id !== cuenta.id || cuenta.rol !== 'operador' || exp.estado !== 'DEVUELTA') {
          throw Error('No puedes corregir este expediente.');
        }
        return { ...(await api('expedientes')), exp, formulario: true };
      }
      if (auditor) return { resumen: true };
      if (pagina === '#/nuevo' && cuenta.rol !== 'operador') throw Error('Acceso denegado.');
      return { ...(await api('expedientes')), formulario: pagina === '#/nuevo' };
    }
    consultar()
      .then((res) => {
        if (vigente) cargar(res);
      })
      .catch((e) => {
        if (vigente) avisar(e.message);
      });
    return () => {
      vigente = false;
    };
  }, [pagina, reintento, cuenta, auditor]);

  function mostrarExpediente(exp, texto) {
    const destino = '#/expediente/' + exp.id;
    if (destino !== location.hash) history.pushState(null, '', destino);
    navegar(destino);
    cargar({ exp });
    informar(texto);
    window.scrollTo(0, 0);
  }

  let contenido;
  if (error)
    contenido = (
      <>
        <Volver />
        <Aviso>{error}</Aviso>
        <button onClick={() => recargar(reintento + 1)}>
          <RotateCw />
          Actualizar
        </button>
      </>
    );
  else if (!datos) contenido = <Cargando />;
  else if (datos.resumen) contenido = <Resumen hoy={hoy} cuenta={cuenta} />;
  else if (datos.formulario)
    contenido = <Formulario datos={datos} hoy={hoy} alEnviar={mostrarExpediente} />;
  else if (datos.exp)
    contenido = (
      <Detalle
        key={datos.exp.id + '-' + datos.exp.version}
        exp={datos.exp}
        cuenta={cuenta}
        alRevisar={mostrarExpediente}
      />
    );
  else contenido = <Expedientes datos={datos} cuenta={cuenta} />;
  return (
    <>
      <Barra cuenta={cuenta} />
      <main className="ancho pagina">
        {mensaje && (
          <div role="status" className="exito">
            {mensaje}
          </div>
        )}
        {contenido}
      </main>
    </>
  );
}

function Aplicacion() {
  const [sesion, actualizar] = useState(null);
  const [error, avisar] = useState('');
  useEffect(() => {
    api('sesion')
      .then(actualizar)
      .catch((e) => avisar(e.message));
  }, []);
  if (error)
    return (
      <main className="ancho pagina">
        <Aviso>{error}</Aviso>
        <button onClick={() => location.reload()}>Reintentar</button>
      </main>
    );
  if (!sesion) return <Cargando />;
  return sesion.cuenta ? (
    <Panel {...sesion} />
  ) : (
    <Acceso alEntrar={(cuenta) => actualizar({ ...sesion, cuenta })} />
  );
}

createRoot(document.getElementById('app')).render(<Aplicacion />);
