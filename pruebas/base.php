<?php
declare(strict_types=1);

use GasRed\Conexion;

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require dirname(__DIR__) . '/vendor/autoload.php';
$config = Conexion::config();
$base = $config['base'];
// El nombre aleatorio lo reserva el proceso de prueba. La base de trabajo queda fuera.
if (!preg_match('/^gas_prueba_[0-9a-f]{16}$/D', $base)) {
    throw new RuntimeException('Se necesita una base temporal de pruebas.');
}
if ($argv[1] === 'crear') {
    $admin = Conexion::abrir($config, false);
    $admin->exec("CREATE DATABASE $base CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    Conexion::instalar($config);
    exit;
}
if ($argv[1] === 'cerrar') {
    Conexion::abrir($config, false)->exec("DROP DATABASE $base");
    exit;
}
$pdo = Conexion::abrir($config);
if ($argv[1] === 'restaurar') {
    foreach (['cargos','confirmaciones','historial','detalle_consumo','lecturas',
              'consumos','medidores','cuentas','sedes'] as $tabla) {
        $pdo->exec("DELETE FROM $tabla");
    }
    $pdo->exec(file_get_contents(dirname(__DIR__) . '/sql/03_datos.sql'));
    exit;
}
$sql = stream_get_contents(STDIN);
if ($argv[1] === 'consultar') {
    echo json_encode($pdo->query($sql)->fetchAll(), JSON_THROW_ON_ERROR);
} else {
    $pdo->exec($sql);
}
