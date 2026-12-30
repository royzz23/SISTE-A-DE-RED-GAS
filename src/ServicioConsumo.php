<?php
declare(strict_types=1);

namespace GasRed;

final class ServicioConsumo
{
    public function __construct(private Repositorio $repo, private Tarifa $tarifa) {}

    private function validarAlcance(array $cuenta, array $exp, string $accion): void
    {
        // Un cambio de rol no modifica el autor que consta en la cabecera original.
        $esAutor = $exp['autor_id'] === $cuenta['id'];
        $permitido = match ($accion) {
            'ver' => in_array($cuenta['rol'], ['operador','supervisor'], true),
            'reenviar' => $cuenta['rol'] === 'operador' && $esAutor,
            'devolver', 'confirmar' => $cuenta['rol'] === 'supervisor' && !$esAutor,
            default => false,
        };
        if ($cuenta['sede_id'] !== $exp['sede_id'] || !$permitido) {
            throw new ErrorHttp('No tienes permiso para esta operación.', 403);
        }
    }

    private function validarVersion(array $exp, array $datos, string $estado): void
    {
        if (($datos['version'] ?? null) !== $exp['version'] || $exp['estado'] !== $estado) {
            throw new ErrorHttp('El estado o la versión cambió. Actualiza el expediente.');
        }
    }

    private function texto(mixed $valor, bool $obligatorio = false): string
    {
        if (!is_string($valor) || !preg_match('/^.{0,400}$/usD', $valor)) {
            throw new ErrorHttp('El texto admite hasta 400 caracteres.');
        }
        $valor = trim($valor);
        if ($obligatorio && $valor === '') {
            throw new ErrorHttp('Escribe el motivo de la devolución.');
        }
        return $valor;
    }

    private function validarMedidor(int $id, int $sede, string $periodo): string
    {
        $medidor = $this->repo->medidor($id);
        if ($medidor['sede_id'] !== $sede) {
            throw new ErrorHttp('El medidor pertenece a otra sede.', 403);
        }
        if (!$medidor['activo']) {
            throw new ErrorHttp('El medidor está inactivo.');
        }
        if ($this->repo->facturado($id, $periodo)) {
            throw new ErrorHttp("El medidor {$medidor['codigo']} ya fue facturado en este período.");
        }
        return $medidor['codigo'];
    }

    public function enviar(int $cuentaId, array $datos): int
    {
        return $this->repo->transaccion(function () use ($cuentaId, $datos) {
            $cuenta = $this->repo->cuenta($cuentaId, true);
            if ($cuenta['rol'] !== 'operador') {
                throw new ErrorHttp('Solo un operador puede enviar solicitudes.', 403);
            }
            $id = $datos['id'] ?? 0;
            if (!is_int($id) || $id < 0) {
                throw new ErrorHttp('Número de expediente inválido.');
            }
            $version = 0;
            if ($id > 0) {
                $exp = $this->repo->expediente($id, true);
                $this->validarAlcance($cuenta, $exp, 'reenviar');
                $this->validarVersion($exp, $datos, 'DEVUELTA');
                $version = $exp['version'];
            }
            $mes = $datos['periodo'] ?? null;
            if (!is_string($mes) || !preg_match('/^[1-9]\d{3}-(0[1-9]|1[0-2])$/D', $mes)) {
                throw new ErrorHttp('Indica un mes y un año válidos.');
            }
            $periodo = $mes . '-01';
            $observacion = $this->texto($datos['observacion'] ?? '');
            // Las lecturas se validan antes de escribir cualquier fila de la nueva versión.
            $lineas = $datos['lecturas'] ?? null;
            if (!is_array($lineas) || !array_is_list($lineas) || !$lineas) {
                throw new ErrorHttp('Incluye al menos una lectura.');
            }
            $filas = [];
            foreach ($lineas as $linea) {
                $medidor = $linea['medidor_id'] ?? null;
                if (!is_int($medidor) || $medidor <= 0 || isset($filas[$medidor])) {
                    throw new ErrorHttp('Selecciona un medidor distinto en cada fila.');
                }
                foreach (['anterior','actual'] as $campo) {
                    $valor = $linea[$campo] ?? null;
                    if (!is_int($valor) || $valor < 0 || $valor > 999999999) {
                        throw new ErrorHttp('Usa lecturas enteras de 0 a 999999999 m³.');
                    }
                }
                $this->tarifa->calcular($linea['anterior'], $linea['actual']);
                $filas[$medidor] = [
                    'medidor_id' => $medidor, 'anterior' => $linea['anterior'], 'actual' => $linea['actual']
                ];
            }
            // Un orden común de bloqueo reduce interbloqueos entre solicitudes con varias filas.
            ksort($filas);
            foreach ($filas as $medidor => $fila) {
                $filas[$medidor]['medidor'] = $this->validarMedidor($medidor, $cuenta['sede_id'], $periodo);
            }
            $cabecera = compact('id','version','periodo','observacion');
            $cabecera['sede_id'] = $cuenta['sede_id'];
            $cabecera['autor_id'] = $cuentaId;
            return $this->repo->enviar($cabecera, $filas);
        });
    }

    /** Vincula la revisión a los valores que el supervisor tuvo a la vista. */
    private function revision(array $exp, array $filas): string
    {
        $datos = [$exp['id'], $exp['version'], $exp['periodo'], $exp['observacion'], $filas, $this->tarifa];
        return hash('sha256', json_encode($datos, JSON_THROW_ON_ERROR));
    }

    private function calcular(array $exp, array $filas, bool $confirmar): array
    {
        if (!$filas) {
            throw new ErrorHttp('El expediente no tiene lecturas.');
        }
        $cargos = [];
        foreach ($filas as $fila) {
            if ($fila['anterior'] !== $fila['origen_anterior'] || $fila['actual'] !== $fila['origen_actual']
                || $fila['medidor_id'] !== $fila['origen_medidor'] || $fila['periodo'] !== $fila['origen_periodo']
                || $fila['periodo'] !== $exp['periodo']) {
                throw new ErrorHttp('La lectura de origen cambió. Devuelve la solicitud para corregirla.');
            }
            if ($confirmar) {
                $codigo = $this->validarMedidor($fila['medidor_id'], $exp['sede_id'], $exp['periodo']);
                if ($codigo !== $fila['medidor']) {
                    throw new ErrorHttp('Cambió el código del medidor.');
                }
            }
            $cargos[] = $fila + $this->tarifa->calcular($fila['anterior'], $fila['actual']);
        }
        return $cargos;
    }

    public function ver(array $cuenta, int $id): array
    {
        return $this->repo->transaccion(function () use ($cuenta, $id) {
            $exp = $this->repo->expediente($id);
            $this->validarAlcance($cuenta, $exp, 'ver');
            $filas = $this->repo->detalle($id, $exp['version_detalle']);
            $exp['lecturas'] = $filas;
            $exp['historial'] = $this->repo->historial($id);
            // Un comprobante se lee de su propia instantánea, incluso si cambió el tarifario.
            $exp['resultado'] = $this->repo->comprobante($id);
            if (!$exp['resultado']) {
                $exp['revision'] = $this->revision($exp, $filas);
                try {
                    $cargos = $this->calcular($exp, $filas, false);
                    $exp['resultado'] = (array) $this->tarifa + [
                        'cargos' => $cargos, 'total' => array_sum(array_column($cargos, 'importe'))
                    ];
                } catch (ErrorHttp $error) {
                    // El expediente sigue disponible para consultar y devolver.
                    $exp['alerta'] = $error->getMessage();
                }
            }
            return $exp;
        });
    }

    public function revisar(array $cuenta, int $id, array $datos, string $accion): void
    {
        $this->validarAlcance($cuenta, $this->repo->expediente($id), $accion);
        $this->repo->transaccion(function () use ($cuenta, $id, $datos, $accion) {
            // Releer ambos lados dentro de la transacción evita usar permisos caducados.
            $usuario = $this->repo->cuenta($cuenta['id'], true);
            $exp = $this->repo->expediente($id, true);
            $this->validarAlcance($usuario, $exp, $accion);
            if ($accion === 'devolver') {
                $this->validarVersion($exp, $datos, 'EN_REVISION');
                $motivo = $this->texto($datos['motivo'] ?? '', true);
                $this->repo->devolver($exp, $usuario['id'], $motivo);
                return;
            }
            $clave = $datos['clave'] ?? '';
            if (!is_string($clave) || !preg_match('/^[a-zA-Z0-9_-]{8,80}$/D', $clave)) {
                throw new ErrorHttp('La clave de confirmación no es válida.');
            }
            // El orden de las propiedades JSON no modifica la identidad del envío.
            ksort($datos);
            $huella = hash('sha256', json_encode([$id, $datos], JSON_THROW_ON_ERROR));
            $previa = $this->repo->buscarClave($clave);
            // Un reintento legítimo aún trae la versión previa a la confirmación.
            if ($previa) {
                if ($previa['cuenta_id'] === $usuario['id'] && $previa['consumo_id'] === $id
                    && hash_equals($previa['huella'], $huella)) {
                    return;
                }
                throw new ErrorHttp('Esta clave ya corresponde a otra confirmación.');
            }
            $this->validarVersion($exp, $datos, 'EN_REVISION');
            $filas = $this->repo->detalle($id, $exp['version_detalle'], true);
            if (array_keys($datos) !== ['clave','revision','version']
                || ($datos['revision'] ?? '') !== $this->revision($exp, $filas)) {
                throw new ErrorHttp('Los datos de la revisión cambiaron. Actualiza el expediente.');
            }
            $cargos = $this->calcular($exp, $filas, true);
            $this->repo->guardar($exp, $usuario['id'], $clave, $huella, $this->tarifa, $cargos);
        });
    }
}
