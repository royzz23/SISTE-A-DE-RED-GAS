<?php
declare(strict_types=1);

namespace GasRed;

final class ErrorHttp extends \RuntimeException
{
    public function __construct(string $mensaje, int $estado = 409)
    {
        parent::__construct($mensaje, $estado);
    }
}
