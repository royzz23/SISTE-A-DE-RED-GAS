<?php
declare(strict_types=1);

use GasRed\Conexion;
use GasRed\Controlador;
use GasRed\ErrorHttp;
use GasRed\Tarifa;

require dirname(__DIR__) . '/vendor/autoload.php';
date_default_timezone_set('America/Lima');
ini_set('display_errors', '0');
ini_set('session.use_strict_mode', '1');
session_name('GASRED');
session_set_cookie_params([
    'path' => str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])) ?: '/',
    'httponly' => true,
    'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    'samesite' => 'Lax'
]);
session_start();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
try {
    $config = Conexion::config();
    $controlador = new Controlador(Conexion::abrir($config), new Tarifa($config['limite']));
    $controlador->atender($_SERVER['REQUEST_METHOD'], (string) ($_GET['r'] ?? ''));
} catch (ErrorHttp $error) {
    http_response_code($error->getCode());
    echo json_encode(['error' => $error->getMessage()]);
} catch (Throwable $error) {
    error_log((string) $error);
    http_response_code(500);
    echo json_encode(['error' => 'No se pudo completar la operación. Revisa la conexión o vuelve a intentarlo.']);
}
