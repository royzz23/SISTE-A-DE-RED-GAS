<?php
declare(strict_types=1);

namespace GasRed\Reportes;

final class ReporteCSV extends Reporte
{
    protected function renderizar(array $filas, array $totales, string $desde, string $hasta): void
    {
        header('Content-Type: text/csv; charset=utf-8');
        header("Content-Disposition: attachment; filename=consumo-$desde-$hasta.csv");
        $salida = fopen('php://output', 'wb');
        fwrite($salida, "\xEF\xBB\xBF");
        fputcsv($salida, ['Medidor','Cargos','Consumo (m³)','Fijo (S/)','Básico (S/)','Exceso (S/)','Importe (S/)'], ';', '"', '');
        $filas[] = ['medidor' => 'TOTAL'] + $totales;
        foreach ($filas as $fila) {
            if (preg_match('/^[=+@\-\t\r]/', $fila['medidor'])) {
                $fila['medidor'] = "'" . $fila['medidor'];
            }
            fputcsv($salida, array_values($fila), ';', '"', '');
        }
        fclose($salida);
    }
}
