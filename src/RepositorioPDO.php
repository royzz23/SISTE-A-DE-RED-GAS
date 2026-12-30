<?php
declare(strict_types=1);

namespace GasRed;

use PDO;
use PDOException;
use Throwable;

final class RepositorioPDO implements Repositorio
{
    public function __construct(private PDO $pdo) {}

    private function ejecutar(string $sql, array $parametros): \PDOStatement
    {
        $consulta = $this->pdo->prepare($sql);
        $consulta->execute($parametros);
        return $consulta;
    }

    private function uno(string $sql, array $parametros): ?array
    {
        return $this->ejecutar($sql, $parametros)->fetch() ?: null;
    }

    public function transaccion(callable $operacion): mixed
    {
        $this->pdo->beginTransaction();
        try {
            $resultado = $operacion();
            $this->pdo->commit();
            return $resultado;
        } catch (Throwable $error) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            // InnoDB arbitra las carreras que llegan a un índice único.
            if ($error instanceof PDOException && in_array($error->errorInfo[1] ?? 0, [1062,1205,1213], true)) {
                throw new ErrorHttp('Otra operación modificó los datos. Vuelve a consultar el expediente.');
            }
            throw $error;
        }
    }

    public function credenciales(string $usuario): ?array
    {
        return $this->uno('SELECT id, clave_hash FROM cuentas WHERE usuario = ? AND activa = 1', [$usuario]);
    }

    public function cuenta(int $id, bool $bloquear = false): array
    {
        $sql = 'SELECT c.id, c.usuario, c.nombre, c.rol, c.sede_id, s.nombre AS sede
                  FROM cuentas c JOIN sedes s ON s.id = c.sede_id
                 WHERE c.id = ? AND c.activa = 1';
        return $this->uno($sql . ($bloquear ? ' LOCK IN SHARE MODE' : ''), [$id])
            ?? throw new ErrorHttp('Inicia sesión para continuar.', 401);
    }

    public function medidores(int $sede): array
    {
        return $this->ejecutar('SELECT id, codigo FROM medidores
                                WHERE sede_id = ? AND activo = 1 ORDER BY codigo', [$sede])->fetchAll();
    }

    public function listar(int $sede): array
    {
        // Solo se suman lecturas de la última versión enviada.
        $sql = "SELECT c.id, c.periodo, c.estado, c.version, c.actualizado, a.nombre AS autor,
                       GROUP_CONCAT(d.medidor ORDER BY d.medidor SEPARATOR ', ') AS medidores,
                       SUM(CAST(d.actual AS SIGNED) - CAST(d.anterior AS SIGNED)) AS consumo, f.total
                  FROM consumos c JOIN cuentas a ON a.id = c.autor_id
                  JOIN historial h ON h.consumo_id = c.id AND h.version = c.version
                  JOIN detalle_consumo d ON d.consumo_id = c.id AND d.version = h.version_detalle
                  LEFT JOIN confirmaciones f ON f.consumo_id = c.id
                 WHERE c.sede_id = ?
                 GROUP BY c.id, c.periodo, c.estado, c.version, c.actualizado, a.nombre, f.total
                 ORDER BY c.actualizado DESC, c.id DESC";
        return $this->ejecutar($sql, [$sede])->fetchAll();
    }

    public function expediente(int $id, bool $bloquear = false): array
    {
        $sql = 'SELECT c.*, h.version_detalle, h.motivo, a.nombre AS autor
                  FROM consumos c
                  JOIN historial h ON h.consumo_id = c.id AND h.version = c.version
                  JOIN cuentas a ON a.id = c.autor_id WHERE c.id = ?';
        return $this->uno($sql . ($bloquear ? ' FOR UPDATE' : ''), [$id])
            ?? throw new ErrorHttp('Expediente inexistente.', 404);
    }

    public function detalle(int $id, int $version, bool $bloquear = false): array
    {
        $sql = 'SELECT d.*, l.anterior AS origen_anterior, l.actual AS origen_actual,
                       l.periodo AS origen_periodo, l.medidor_id AS origen_medidor
                  FROM detalle_consumo d JOIN lecturas l ON l.id = d.origen_id
                 WHERE d.consumo_id = ? AND d.version = ? ORDER BY d.medidor_id';
        return $this->ejecutar($sql . ($bloquear ? ' FOR UPDATE' : ''), [$id, $version])->fetchAll();
    }

    public function historial(int $id): array
    {
        $eventos = $this->ejecutar('SELECT h.*, a.nombre AS responsable FROM historial h
                                    JOIN cuentas a ON a.id = h.cuenta_id
                                    WHERE h.consumo_id = ? ORDER BY h.version DESC', [$id])->fetchAll();
        $detalles = $this->ejecutar('SELECT version, medidor, anterior, actual FROM detalle_consumo
                                      WHERE consumo_id = ? ORDER BY version, medidor', [$id])->fetchAll();
        $versiones = [];
        foreach ($detalles as $fila) {
            $versiones[$fila['version']][] = $fila;
        }
        foreach ($eventos as &$evento) {
            $evento['lecturas'] = $versiones[$evento['version_detalle']];
        }
        return $eventos;
    }

    public function medidor(int $id): array
    {
        return $this->uno('SELECT * FROM medidores WHERE id = ? FOR UPDATE', [$id])
            ?? throw new ErrorHttp('El medidor no existe.');
    }

    public function facturado(int $medidor, string $periodo): bool
    {
        return $this->uno('SELECT id FROM cargos WHERE medidor_id = ? AND periodo = ? FOR UPDATE',
                          [$medidor, $periodo]) !== null;
    }

    public function buscarClave(string $clave): ?array
    {
        return $this->uno('SELECT consumo_id, cuenta_id, huella FROM confirmaciones WHERE clave = ?', [$clave]);
    }

    public function comprobante(int $id): ?array
    {
        $fila = $this->uno('SELECT id, version, fecha, limite, fijo, tarifa_base, tarifa_extra, total
                            FROM confirmaciones WHERE consumo_id = ?', [$id]);
        if ($fila) {
            $fila['cargos'] = $this->ejecutar('SELECT * FROM cargos WHERE confirmacion_id = ?
                                               ORDER BY medidor_id', [$fila['id']])->fetchAll();
        }
        return $fila;
    }

    private function registrar(int $id, int $cuenta, int $detalle, string $evento, string $motivo = ''): void
    {
        $this->ejecutar('INSERT INTO historial
                         (consumo_id,version,version_detalle,cuenta_id,evento,periodo,observacion,motivo)
                         SELECT id,version,?,?,?,periodo,observacion,? FROM consumos WHERE id = ?',
                         [$detalle, $cuenta, $evento, $motivo, $id]);
    }

    public function enviar(array $cabecera, array $filas): int
    {
        $id = $cabecera['id'];
        $autor = $cabecera['autor_id'];
        $periodo = $cabecera['periodo'];
        $nota = $cabecera['observacion'];
        $version = $cabecera['version'] + 1;
        if ($id === 0) {
            $this->ejecutar('INSERT INTO consumos (sede_id, autor_id, periodo, observacion)
                             VALUES (?, ?, ?, ?)', [$cabecera['sede_id'], $autor, $periodo, $nota]);
            $id = (int) $this->pdo->lastInsertId();
        } else {
            $this->ejecutar("UPDATE consumos SET estado='EN_REVISION', periodo=?, observacion=?, version=?
                             WHERE id=?", [$periodo, $nota, $version, $id]);
        }
        foreach ($filas as $fila) {
            $this->ejecutar('INSERT INTO lecturas (medidor_id, periodo, anterior, actual) VALUES (?,?,?,?)',
                             [$fila['medidor_id'], $periodo, $fila['anterior'], $fila['actual']]);
            $origen = (int) $this->pdo->lastInsertId();
            $this->ejecutar('INSERT INTO detalle_consumo
                             (consumo_id,version,origen_id,medidor_id,medidor,periodo,anterior,actual)
                             VALUES (?,?,?,?,?,?,?,?)',
                             [$id, $version, $origen, $fila['medidor_id'], $fila['medidor'],
                              $periodo, $fila['anterior'], $fila['actual']]);
        }
        $this->registrar($id, $autor, $version, $version === 1 ? 'ENVIO' : 'REENVIO');
        return $id;
    }

    public function devolver(array $exp, int $cuenta, string $motivo): void
    {
        $this->ejecutar("UPDATE consumos SET estado='DEVUELTA', version=version+1 WHERE id=?", [$exp['id']]);
        $this->registrar($exp['id'], $cuenta, $exp['version_detalle'], 'DEVOLUCION', $motivo);
    }

    public function guardar(array $exp, int $cuenta, string $clave, string $huella, Tarifa $tarifa, array $cargos): void
    {
        // La clave y el tarifario se escriben en la cabecera del comprobante.
        // Si falla un cargo posterior, el servicio revierte también esta primera escritura.
        $total = array_sum(array_column($cargos, 'importe'));
        $this->ejecutar('INSERT INTO confirmaciones
            (consumo_id,sede_id,cuenta_id,version,clave,huella,limite,fijo,tarifa_base,tarifa_extra,total)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)',
            [$exp['id'], $exp['sede_id'], $cuenta, $exp['version'] + 1, $clave, $huella,
             $tarifa->limite, $tarifa->fijo, $tarifa->tarifa_base, $tarifa->tarifa_extra, $total]);
        $comprobante = (int) $this->pdo->lastInsertId();
        foreach ($cargos as $fila) {
            $this->ejecutar('INSERT INTO cargos
                (confirmacion_id,detalle_id,medidor_id,medidor,periodo,anterior,actual,consumo,
                 basico,exceso,subtotal_basico,subtotal_exceso,importe) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
                [$comprobante, $fila['id'], $fila['medidor_id'], $fila['medidor'], $fila['periodo'],
                 $fila['anterior'], $fila['actual'], $fila['consumo'], $fila['basico'], $fila['exceso'],
                 $fila['subtotal_basico'], $fila['subtotal_exceso'], $fila['importe']]);
        }
        $this->ejecutar("UPDATE consumos SET estado='CONFIRMADA', version=version+1 WHERE id=?", [$exp['id']]);
        $this->registrar($exp['id'], $cuenta, $exp['version_detalle'], 'CONFIRMACION');
    }
}
