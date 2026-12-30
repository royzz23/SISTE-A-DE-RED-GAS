<?php
declare(strict_types=1);

$vendor = dirname(__DIR__) . '/vendor';
if (is_file($vendor . '/autoload.php')) {
    require $vendor . '/autoload.php';
} else {
    // Si falta el punto de entrada, se registra el espacio de nombres con el cargador de Composer.
    require_once $vendor . '/composer/ClassLoader.php';
    $cargador = new Composer\Autoload\ClassLoader();
    $cargador->addPsr4('GasRed\\', __DIR__);
    $cargador->register();
}
