<?php
declare(strict_types=1);

namespace GasRed;

use PDO;
use InvalidArgumentException;

final class Conexion
{
    public static function config(): array
    {
        $dir = dirname(__DIR__) . '/config/';
        return require $dir . (is_file($dir . 'local.php') ? 'local.php' : 'ejemplo.php');
    }

    public static function abrir(array $config, bool $seleccionarBase = true): PDO
    {
        if (!preg_match('/^[a-zA-Z0-9_]{1,64}$/D', $config['base'])) {
            throw new InvalidArgumentException('Nombre de base de datos inválido.');
        }
        $dsn = "mysql:host={$config['host']};port={$config['puerto']};charset=utf8mb4";
        if ($seleccionarBase) {
            $dsn .= ';dbname=' . $config['base'];
        }
        $pdo = new PDO($dsn, $config['usuario'], $config['clave'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
        $pdo->exec("SET time_zone = '-05:00'");
        return $pdo;
    }

    /** HeidiSQL usa la cabecera de cada archivo. PDO ya seleccionó la base configurada. */
    public static function script(string $archivo): string
    {
        $sql = file_get_contents(dirname(__DIR__) . "/sql/$archivo.sql");
        $partes = explode('USE gas_caso01;', $sql, 2);
        if (count($partes) !== 2) {
            throw new InvalidArgumentException("Falta la selección de base en $archivo.");
        }
        return $partes[1];
    }

    /** Crea una base nueva. Una base que ya contiene tablas queda intacta. */
    public static function instalar(array $config): void
    {
        $pdo = self::abrir($config, false);
        $base = $config['base'];
        $pdo->exec("CREATE DATABASE IF NOT EXISTS `$base` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $pdo->exec("USE `$base`");
        if ($pdo->query('SHOW TABLES')->fetchColumn() !== false) {
            throw new InvalidArgumentException("La base $base ya contiene tablas.");
        }
        foreach (['01_esquema', '02_resumen', '03_datos'] as $archivo) {
            $pdo->exec(self::script($archivo));
        }
    }
}
