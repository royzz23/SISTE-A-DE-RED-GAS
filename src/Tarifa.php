<?php
declare(strict_types=1);

namespace GasRed;

final class Tarifa
{
    public function __construct(
        public readonly int $limite = 10,
        public readonly int $fijo = 4,
        public readonly int $tarifa_base = 2,
        public readonly int $tarifa_extra = 3
    ) {
        if ($limite < 1 || $limite > 999999999) {
            throw new \InvalidArgumentException('Límite de consumo inválido.');
        }
    }

    /** Tanto el consumo como los precios del tarifario son enteros. */
    public function calcular(int $anterior, int $actual): array
    {
        if ($anterior < 0 || $actual < $anterior) {
            throw new ErrorHttp('La lectura actual no puede ser menor que la anterior.');
        }
        $consumo = $actual - $anterior;
        // Solo los metros por encima del límite pagan la tarifa adicional.
        $basico = min($consumo, $this->limite);
        $exceso = max(0, $consumo - $this->limite);
        $subtotal_basico = $basico * $this->tarifa_base;
        $subtotal_exceso = $exceso * $this->tarifa_extra;
        $importe = $this->fijo + $subtotal_basico + $subtotal_exceso;
        return compact('consumo', 'basico', 'exceso', 'subtotal_basico', 'subtotal_exceso', 'importe');
    }
}
