USE gas_caso01;

INSERT INTO sedes (id, nombre) VALUES (1,'Centro'), (2,'Sur');

SET @hash = '$2y$10$69u0f4YVEr0N/6m4uWyjNu1St4PNu1HDW6XsBaqQ.DDT.f4dbFw02';
INSERT INTO cuentas (id, sede_id, usuario, nombre, clave_hash, rol) VALUES
 (1,1,'operador.centro','Ana Torres',@hash,'operador'),
 (2,1,'supervisor.centro','Luis Vargas',@hash,'supervisor'),
 (3,1,'auditoria.centro','Clara Ríos',@hash,'auditoria'),
 (4,2,'operador.sur','Carlos Ramos',@hash,'operador'),
 (5,2,'supervisor.sur','Elena Díaz',@hash,'supervisor'),
 (6,2,'auditoria.sur','José Flores',@hash,'auditoria'),
 (7,1,'supervisor2.centro','María Soto',@hash,'supervisor'),
 (8,1,'operador2.centro','Diego León',@hash,'operador');

INSERT INTO medidores (id, sede_id, codigo) VALUES
 (1,1,'G1'),(2,1,'G2'),(3,1,'G3'),(4,2,'S1'),(5,2,'S2'),(6,2,'S3');

-- G1 parte en revisión. Aún no existe ningún cargo para noviembre.
START TRANSACTION;
INSERT INTO consumos (id, sede_id, autor_id, periodo) VALUES (1,1,1,'2026-11-01');
INSERT INTO lecturas (id, medidor_id, periodo, anterior, actual) VALUES (1,1,'2026-11-01',120,135);
INSERT INTO detalle_consumo (consumo_id, version, origen_id, medidor_id, medidor, periodo, anterior, actual)
VALUES (1,1,1,1,'G1','2026-11-01',120,135);
INSERT INTO historial (consumo_id, version, version_detalle, cuenta_id, evento, periodo, observacion)
VALUES (1,1,1,1,'ENVIO','2026-11-01','');
COMMIT;
