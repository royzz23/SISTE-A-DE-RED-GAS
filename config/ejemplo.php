<?php
declare(strict_types=1);

// Las variables de entorno tienen prioridad sobre los valores de desarrollo local.
return [
    'host' => getenv('GAS_DB_HOST') ?: '127.0.0.1',
    'puerto' => (int) (getenv('GAS_DB_PORT') ?: 3306),
    'base' => getenv('GAS_DB_NAME') ?: 'gas_caso01',
    'usuario' => getenv('GAS_DB_USER') ?: 'root',
    'clave' => getenv('GAS_DB_PASS') !== false ? getenv('GAS_DB_PASS') : '',
    'limite' => (int) (getenv('GAS_LIMITE') ?: 10),
];
