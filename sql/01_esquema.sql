CREATE DATABASE IF NOT EXISTS gas_caso01 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE gas_caso01;

-- El medidor pertenece a una sola sede. El par (medidor, período)
-- identifica la obligación de pago, incluso entre dos expedientes distintos.
CREATE TABLE sedes (
    id SMALLINT UNSIGNED PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE cuentas (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    sede_id SMALLINT UNSIGNED NOT NULL,
    usuario VARCHAR(60) NOT NULL UNIQUE,
    nombre VARCHAR(90) NOT NULL,
    clave_hash VARCHAR(255) NOT NULL,
    rol ENUM('operador','supervisor','auditoria') NOT NULL,
    activa BOOLEAN NOT NULL DEFAULT TRUE,
    FOREIGN KEY (sede_id) REFERENCES sedes(id)
) ENGINE=InnoDB;

CREATE TABLE medidores (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    sede_id SMALLINT UNSIGNED NOT NULL,
    codigo VARCHAR(24) NOT NULL UNIQUE,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    FOREIGN KEY (sede_id) REFERENCES sedes(id)
) ENGINE=InnoDB;

CREATE TABLE consumos (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    sede_id SMALLINT UNSIGNED NOT NULL,
    autor_id INT UNSIGNED NOT NULL,
    periodo DATE NOT NULL,
    observacion VARCHAR(400) NOT NULL DEFAULT '',
    estado ENUM('EN_REVISION','DEVUELTA','CONFIRMADA') NOT NULL DEFAULT 'EN_REVISION',
    version INT UNSIGNED NOT NULL DEFAULT 1,
    creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (sede_id) REFERENCES sedes(id),
    FOREIGN KEY (autor_id) REFERENCES cuentas(id),
    INDEX listado (sede_id, actualizado, id),
    CHECK (DAY(periodo) = 1)
) ENGINE=InnoDB;

-- Una lectura es el dato de campo. La copia enviada se conserva en el detalle.
-- Si cambia el origen, el supervisor debe devolver la versión para corregirla.
CREATE TABLE lecturas (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    medidor_id INT UNSIGNED NOT NULL,
    periodo DATE NOT NULL,
    anterior INT UNSIGNED NOT NULL,
    actual INT UNSIGNED NOT NULL,
    FOREIGN KEY (medidor_id) REFERENCES medidores(id)
) ENGINE=InnoDB;

CREATE TABLE detalle_consumo (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    consumo_id INT UNSIGNED NOT NULL,
    version INT UNSIGNED NOT NULL,
    origen_id INT UNSIGNED NOT NULL,
    medidor_id INT UNSIGNED NOT NULL,
    medidor VARCHAR(24) NOT NULL,
    periodo DATE NOT NULL,
    anterior INT UNSIGNED NOT NULL,
    actual INT UNSIGNED NOT NULL,
    UNIQUE (consumo_id, version, medidor_id),
    FOREIGN KEY (consumo_id) REFERENCES consumos(id),
    FOREIGN KEY (origen_id) REFERENCES lecturas(id),
    FOREIGN KEY (medidor_id) REFERENCES medidores(id)
) ENGINE=InnoDB;

-- Cada transición crea una versión. En devolución y confirmación se referencia
-- el último detalle enviado, sin duplicar las filas de todas las lecturas.
CREATE TABLE historial (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    consumo_id INT UNSIGNED NOT NULL,
    version INT UNSIGNED NOT NULL,
    version_detalle INT UNSIGNED NOT NULL,
    cuenta_id INT UNSIGNED NOT NULL,
    evento ENUM('ENVIO','DEVOLUCION','REENVIO','CONFIRMACION') NOT NULL,
    periodo DATE NOT NULL,
    observacion VARCHAR(400) NOT NULL,
    motivo VARCHAR(400) NOT NULL DEFAULT '',
    fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (consumo_id, version),
    FOREIGN KEY (consumo_id) REFERENCES consumos(id),
    FOREIGN KEY (cuenta_id) REFERENCES cuentas(id)
) ENGINE=InnoDB;

-- Una sola confirmación por expediente y una sola operación por clave.
-- La identidad del comprobante se conserva si el cliente reintenta el POST.
CREATE TABLE confirmaciones (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    consumo_id INT UNSIGNED NOT NULL UNIQUE,
    sede_id SMALLINT UNSIGNED NOT NULL,
    cuenta_id INT UNSIGNED NOT NULL,
    version INT UNSIGNED NOT NULL,
    clave VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
    huella CHAR(64) CHARACTER SET ascii NOT NULL,
    limite INT UNSIGNED NOT NULL,
    fijo INT UNSIGNED NOT NULL,
    tarifa_base INT UNSIGNED NOT NULL,
    tarifa_extra INT UNSIGNED NOT NULL,
    total BIGINT UNSIGNED NOT NULL,
    fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (consumo_id) REFERENCES consumos(id),
    FOREIGN KEY (sede_id) REFERENCES sedes(id),
    FOREIGN KEY (cuenta_id) REFERENCES cuentas(id),
    INDEX reporte (sede_id, fecha)
) ENGINE=InnoDB;

CREATE TABLE cargos (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    confirmacion_id INT UNSIGNED NOT NULL,
    detalle_id INT UNSIGNED NOT NULL UNIQUE,
    medidor_id INT UNSIGNED NOT NULL,
    medidor VARCHAR(24) NOT NULL,
    periodo DATE NOT NULL,
    anterior INT UNSIGNED NOT NULL,
    actual INT UNSIGNED NOT NULL,
    consumo INT UNSIGNED NOT NULL,
    basico INT UNSIGNED NOT NULL,
    exceso INT UNSIGNED NOT NULL,
    subtotal_basico BIGINT UNSIGNED NOT NULL,
    subtotal_exceso BIGINT UNSIGNED NOT NULL,
    importe BIGINT UNSIGNED NOT NULL,
    CONSTRAINT periodo_facturado UNIQUE (medidor_id, periodo),
    FOREIGN KEY (confirmacion_id) REFERENCES confirmaciones(id),
    FOREIGN KEY (detalle_id) REFERENCES detalle_consumo(id),
    FOREIGN KEY (medidor_id) REFERENCES medidores(id),
    CHECK (actual >= anterior AND consumo = actual - anterior),
    CHECK (consumo = basico + exceso)
) ENGINE=InnoDB;
