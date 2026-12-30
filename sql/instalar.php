<?php
declare(strict_types=1);

use GasRed\Conexion;

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require dirname(__DIR__) . '/src/inicio.php';
$config = Conexion::config();
Conexion::instalar($config);
echo "Base {$config['base']} creada.\n";
