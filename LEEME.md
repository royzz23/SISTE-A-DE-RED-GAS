# GasRed · Cobro por tramos en una red de gas

Actividad 07 · Caso 01

## Entorno local

PHP 8.1 o superior con PDO MySQL y MySQLi. MySQL 8 con InnoDB. Composer genera el cargador de clases. El repositorio incluye los recursos compilados de React 18.

La configuración de `config/ejemplo.php` usa `127.0.0.1`, puerto `3306`, base `gas_caso01` y la cuenta local `root` sin contraseña. Admite las variables `GAS_DB_HOST`, `GAS_DB_PORT`, `GAS_DB_NAME`, `GAS_DB_USER` y `GAS_DB_PASS`. El usuario de instalación necesita permisos para crear la base, sus tablas y el procedimiento almacenado.

```sh
composer install --no-dev
php sql/instalar.php
php -S 127.0.0.1:8080 -t public
```

Acceso local en [127.0.0.1:8080](http://127.0.0.1:8080/). El instalador se ejecuta una vez y se detiene si la base ya contiene tablas. La raíz web es `public/`.

## Cuentas de prueba

| Perfil | Centro | Sur |
| --- | --- | --- |
| Operador | `operador.centro` | `operador.sur` |
| Supervisor | `supervisor.centro` | `supervisor.sur` |
| Auditoría | `auditoria.centro` | `auditoria.sur` |

La contraseña de prueba es `Gas2026!`. Centro también dispone de `operador2.centro` y `supervisor2.centro` para comprobar la autoría y la concurrencia.

El expediente 0001 pertenece a Centro. G1 registra 120 y 135 m³ en noviembre de 2026. Su versión inicial está en revisión y sin cargos. El resumen de Auditoría filtra las fechas de confirmación en hora de Lima.

## Mantenimiento

| Operación | Comando |
| --- | --- |
| Generar el cargador de clases | `composer install --no-dev` |
| Instalar dependencias de las vistas | `npm ci` |
| Compilar React y los estilos | `npm run build` |
| Verificar el cargo por MySQLi | `php sql/consulta_mysqli.php G1 2026-11` |
| Ejecutar las pruebas de integración | `node pruebas/casos.mjs` |

Las pruebas requieren Node.js 20 o superior y PHP disponible en la consola. Crean una base temporal independiente, con permisos para crear disparadores y eliminar esa base al terminar. El límite inicial de 10 m³ se configura con `GAS_LIMITE`. Los comprobantes conservan el límite aplicado.

[Resultados y consultas de control](evidencias.md) · [Casos de uso](diagramas/01_casos_de_uso.svg) · [Secuencia](diagramas/02_secuencia.svg) · [Clases](diagramas/03_clases.svg) · [Capturas de las pruebas](EVIDENCIA/EVIDENCIA.docx)
