<?php
declare(strict_types=1);

namespace GasRed\Reportes;

use GasRed\ErrorHttp;
use PDO;

abstract class Reporte
{
    public function __construct(private PDO $pdo) {}

    private function fecha(mixed $fecha): string
    {
        if (!is_string($fecha) || !preg_match('/^([1-9]\d{3})-(\d{2})-(\d{2})$/D', $fecha, $partes)
            || !checkdate((int) $partes[2], (int) $partes[3], (int) $partes[1]) || $fecha === '9999-12-31') {
            throw new ErrorHttp('Indica una fecha válida.', 422);
        }
        return $fecha;
    }

    final public function consultar(array $cuenta, array $filtros): void
    {
        // Ni la URL de descarga ni el formulario pueden ampliar el ámbito de la sesión.
        if ($cuenta['rol'] !== 'auditoria'
            || ($filtros['sede'] ?? (string) $cuenta['sede_id']) !== (string) $cuenta['sede_id']) {
            throw new ErrorHttp('No tienes permiso para consultar este resumen.', 403);
        }
        $desde = $this->fecha($filtros['desde'] ?? date('Y-m-01'));
        $hasta = $this->fecha($filtros['hasta'] ?? date('Y-m-d'));
        if ($desde > $hasta) {
            throw new ErrorHttp('La fecha inicial debe ser anterior o igual a la final.', 422);
        }
        $consulta = $this->pdo->prepare('CALL resumen_medidores(?, ?, ?)');
        $consulta->execute([$cuenta['sede_id'], $desde, $hasta]);
        $filas = $consulta->fetchAll();
        $consulta->closeCursor();
        $totales = array_fill_keys(['cargos','consumo','fijo','basico','exceso','importe'], 0);
        foreach ($filas as &$fila) {
            foreach ($totales as $campo => $valor) {
                $fila[$campo] = (int) $fila[$campo];
                $totales[$campo] += $fila[$campo];
            }
        }
        $this->renderizar($filas, $totales, $desde, $hasta);
    }

    abstract protected function renderizar(array $filas, array $totales, string $desde, string $hasta): void;
}
