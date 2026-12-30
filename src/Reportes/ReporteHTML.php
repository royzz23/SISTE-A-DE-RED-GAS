<?php
declare(strict_types=1);

namespace GasRed\Reportes;

final class ReporteHTML extends Reporte
{
    /** React presenta las filas en la tabla HTML sin volver a calcular los totales. */
    protected function renderizar(array $filas, array $totales, string $desde, string $hasta): void
    {
        echo json_encode(compact('filas', 'totales', 'desde', 'hasta'), JSON_THROW_ON_ERROR);
    }
}
