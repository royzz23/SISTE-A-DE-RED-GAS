<?php
declare(strict_types=1);

namespace GasRed;

interface Repositorio
{
    public function transaccion(callable $operacion): mixed;
    public function cuenta(int $id, bool $bloquear = false): array;
    public function expediente(int $id, bool $bloquear = false): array;
    public function detalle(int $id, int $version, bool $bloquear = false): array;
    public function medidor(int $id): array;
    public function facturado(int $medidor, string $periodo): bool;
    public function historial(int $id): array;
    public function comprobante(int $id): ?array;
    public function buscarClave(string $clave): ?array;
    public function enviar(array $cabecera, array $filas): int;
    public function devolver(array $exp, int $cuenta, string $motivo): void;
    public function guardar(array $exp, int $cuenta, string $clave, string $huella, Tarifa $tarifa, array $cargos): void;
}
