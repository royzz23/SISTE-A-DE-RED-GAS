<?php
declare(strict_types=1);

use GasRed\Conexion;

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require dirname(__DIR__) . '/vendor/autoload.php';
$config = Conexion::config();
$medidor = $argv[1] ?? 'G1';
$periodo = ($argv[2] ?? '2026-11') . '-01';
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
$db = new mysqli($config['host'], $config['usuario'], $config['clave'], $config['base'], $config['puerto']);
$db->set_charset('utf8mb4');
$db->begin_transaction(MYSQLI_TRANS_START_READ_ONLY);
try {
    $consulta = $db->prepare('SELECT medidor, periodo, COUNT(*) AS cargos, SUM(consumo) AS consumo,
                              SUM(subtotal_basico) AS basico, SUM(subtotal_exceso) AS exceso,
                              SUM(importe) AS total FROM cargos WHERE medidor = ? AND periodo = ?
                              GROUP BY medidor, periodo');
    $consulta->bind_param('ss', $medidor, $periodo);
    $consulta->execute();
    echo json_encode($consulta->get_result()->fetch_all(MYSQLI_ASSOC), JSON_PRETTY_PRINT) . PHP_EOL;
} finally {
    $db->rollback();
    $db->close();
}
