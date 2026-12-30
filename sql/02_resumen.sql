USE gas_caso01;

-- El intervalo semiabierto incluye todo el último día y permite usar el índice.
CREATE PROCEDURE resumen_medidores(
    IN p_sede SMALLINT UNSIGNED, IN p_desde DATE, IN p_hasta DATE
)
SQL SECURITY INVOKER
READS SQL DATA
SELECT c.medidor, COUNT(*) AS cargos, SUM(c.consumo) AS consumo,
       SUM(f.fijo) AS fijo, SUM(c.subtotal_basico) AS basico,
       SUM(c.subtotal_exceso) AS exceso, SUM(c.importe) AS importe
  FROM confirmaciones f
  JOIN cargos c ON c.confirmacion_id = f.id
 WHERE f.sede_id = p_sede
   AND f.fecha >= p_desde AND f.fecha < DATE_ADD(p_hasta, INTERVAL 1 DAY)
 GROUP BY c.medidor
 ORDER BY c.medidor;
