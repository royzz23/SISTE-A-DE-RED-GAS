<?php
declare(strict_types=1);

header("Content-Security-Policy: default-src 'self'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; object-src 'none'");
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-cache');
?>
<!doctype html>
<html lang="es-PE">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>GasRed · Cobro por tramos</title>
    <link rel="icon" href="marca.svg" type="image/svg+xml">
    <link rel="stylesheet" href="assets/app.css?v=<?= filemtime(__DIR__.'/assets/app.css') ?>">
    <script src="assets/app.js?v=<?= filemtime(__DIR__.'/assets/app.js') ?>" defer></script>
</head>
<body>
    <div id="app"></div>
    <noscript>Activa JavaScript para consultar los expedientes.</noscript>
</body>
</html>
