# Verificación del cobro por tramos

PHP 8.3.37 · MySQL 8.4.3 · Node.js 24.15.0 · Chrome

Cada caso independiente parte de G1, Centro, noviembre de 2026, con lectura anterior de 120 m³, expediente 1, versión 1 en revisión y ningún cargo. La cuenta de autor es `operador.centro`. El programa de pruebas restablece los datos en una base temporal antes de cada caso.

## Pruebas de integración

| Caso | Cuenta, datos y operación | Resultado esperado | Resultado observado | SQL | Commit |
| --- | --- | --- | --- | --- | --- |
| P01 | `supervisor.centro` confirma la lectura 135. | 15 m³ por S/ 39. | HTTP 303. Un cargo, con S/ 4 fijos, S/ 20 básicos y S/ 15 de excedente. | Q1, Q2 | `b8dbb66` |
| P02 | `supervisor.centro` confirma la lectura 130. | 10 m³ por S/ 24. | HTTP 303. S/ 20 en el tramo básico y S/ 0 en el excedente. | Q1 | `b8dbb66` |
| P03 | Se carga 119 en el origen y en el detalle de prueba. `supervisor.centro` intenta confirmar. | HTTP 409 sin cobro. | HTTP 409. Versión 1, un evento de envío y cero cargos. | Q1, Q2 | `b8dbb66` |
| P04 | `supervisor.centro` confirma la lectura 120. | Consumo cero y S/ 4. | HTTP 303. Ambos subtotales variables en cero. | Q1 | `b8dbb66` |
| P05 | `supervisor.sur` solicita el detalle y envía el POST de Centro. Luego de confirmar con `supervisor.centro`, `auditoria.sur` exporta. | Dos respuestas 403. G1 debe quedar fuera del CSV de Sur. | GET y POST devolvieron 403. El CSV de Sur mostró cero cargos. Forzar la sede 1 también devolvió 403. | Q2, Q3 | `b8dbb66` |
| P06 | Un disparador interrumpe el primer cargo tras insertar la confirmación. `supervisor.centro` repite el POST con la misma clave sin el disparador. | HTTP 500, reversión y reintento válido. | Tras el error quedaron cero comprobantes y cargos, versión 1 y un evento. El reintento devolvió 303 y dejó un solo cargo. | Q2, Q4 | `b8dbb66` |
| P07 | `supervisor.centro` confirma 135, repite el envío y luego modifica la revisión con la misma clave. | Mismo comprobante y 409 al cambiar los datos. | La ubicación y el contenido del comprobante coincidieron. El cambio dio 409. Quedó un cargo de S/ 39. | Q1, Q2 | `b8dbb66` |
| P08 | `supervisor.centro` y `supervisor2.centro` remiten la versión 1 a la vez con claves diferentes. `auditoria.centro` consulta y exporta. | Un éxito, un conflicto y versión 2. | HTTP 303 y 409. Solo una confirmación. Pantalla, CSV y MySQLi coincidieron en 15 m³ y S/ 39. | Q1, Q2, Q3 | `b8dbb66` |

## P01 en el navegador

1. Con `supervisor.centro` se abrió el [expediente 0001](pruebas/capturas/detalle.png). La lectura actual de 135 menos la anterior de 120 dio 15 m³.
2. Se confirmó el importe de S/ 39. El [comprobante](pruebas/capturas/comprobante.png) quedó asociado a la versión 2 y el historial mantuvo el envío de la versión 1.
3. Con `auditoria.centro` se consultó el [resumen de confirmaciones](pruebas/capturas/resumen.png). La fila descargada fue `G1;1;15;4;20;15;39`.

## Comparación del límite para G1

Para un consumo de 15 m³, reducir el límite de 10 a 8 m³ traslada dos unidades del primer tramo al segundo. El aumento previsto es de S/ 2. Con `GAS_LIMITE=8`, la consulta Q1 devolvió un importe de S/ 41.

| Límite | Cargo fijo | Básico | Excedente | Total previsto | Total en MySQL |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 m³ | S/ 4 | 10 × 2 = S/ 20 | 5 × 3 = S/ 15 | S/ 39 | S/ 39 |
| 8 m³ | S/ 4 | 8 × 2 = S/ 16 | 7 × 3 = S/ 21 | S/ 41 | S/ 41 |

## Controles de integridad

- La sesión identifica la cuenta. PHP consulta su sede vigente y la compara con `consumos.sede_id`. El campo `autor_id` impide que el autor confirme su propio envío aunque cambie de rol.
- En `ServicioConsumo::revisar`, la autorización se comprueba antes de la transacción y se repite dentro de ella. `RepositorioPDO::expediente` usa `SELECT … FOR UPDATE`. Después se bloquean el detalle, el origen y los medidores ordenados por identificador.
- La sugerencia de probar la concurrencia con dos procesos PHP se verificó con dos sesiones y claves distintas. Para asegurar que ambas solicitudes coincidieran durante la escritura, se añadió una pausa de 300 ms en un disparador exclusivo de la base de prueba.
- La clave se compara antes de revisar la versión. El índice único de `confirmaciones.consumo_id` limita cada expediente a una confirmación. La unicidad de `cargos(medidor_id, periodo)` cubre dos expedientes diferentes para el mismo período.
- Se comprobó también la devolución con motivo, el reenvío restringido al autor, la facturación de dos medidores y la lectura del comprobante original después de modificar el origen.

## Consultas de control

### Q1 · Cargo por medidor y período

```sql
SELECT medidor, periodo, COUNT(*) AS cargos, SUM(consumo) AS consumo,
       SUM(subtotal_basico) AS basico, SUM(subtotal_exceso) AS exceso,
       SUM(importe) AS total
FROM cargos
WHERE medidor = 'G1' AND periodo = '2026-11-01'
GROUP BY medidor, periodo;
```

### Q2 · Estado y número de escrituras

```sql
SELECT c.estado, c.version,
       (SELECT COUNT(*) FROM confirmaciones WHERE consumo_id = c.id) AS comprobantes,
       (SELECT COUNT(*) FROM historial WHERE consumo_id = c.id) AS eventos,
       (SELECT COUNT(*) FROM cargos g JOIN confirmaciones f
          ON f.id = g.confirmacion_id WHERE f.consumo_id = c.id) AS cargos
FROM consumos c WHERE c.id = 1;
```

### Q3 · Comparación entre sedes

```sql
SET time_zone = '-05:00';
CALL resumen_medidores(1, CURDATE(), CURDATE());
CALL resumen_medidores(2, CURDATE(), CURDATE());
```

### Q4 · Simulación de P06 en la base temporal

```sql
CREATE TRIGGER fallo BEFORE INSERT ON cargos FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fallo de prueba';
-- El primer intento se realiza con el disparador activo. Q2 comprueba la reversión.
DROP TRIGGER fallo;
-- El segundo intento conserva la clave y la versión de la primera petición.
```
