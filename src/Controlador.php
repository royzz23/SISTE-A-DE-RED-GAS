<?php
declare(strict_types=1);

namespace GasRed;

use GasRed\Reportes\ReporteCSV;
use GasRed\Reportes\ReporteHTML;
use PDO;

final class Controlador
{
    private RepositorioPDO $repo;
    private ServicioConsumo $servicio;

    public function __construct(private PDO $pdo, private Tarifa $tarifa)
    {
        $this->repo = new RepositorioPDO($pdo);
        $this->servicio = new ServicioConsumo($this->repo, $tarifa);
    }

    private function respuesta(array $datos): void
    {
        echo json_encode($datos, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }

    private function id(): int
    {
        $id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        return $id ?: throw new ErrorHttp('Número de expediente inválido.', 400);
    }

    private function entrar(array $datos): void
    {
        $usuario = $datos['usuario'] ?? null;
        $clave = $datos['clave'] ?? null;
        $fila = is_string($usuario) ? $this->repo->credenciales(trim($usuario)) : null;
        if (!$fila || !is_string($clave) || !password_verify($clave, $fila['clave_hash'])) {
            throw new ErrorHttp('Usuario o contraseña incorrectos.', 401);
        }
        session_regenerate_id(true);
        $_SESSION = ['cuenta' => $fila['id'], 'csrf' => bin2hex(random_bytes(32))];
        $this->respuesta(['cuenta' => $this->repo->cuenta($fila['id']), 'csrf' => $_SESSION['csrf']]);
    }

    public function atender(string $metodo, string $ruta): void
    {
        $lecturas = ['sesion','expedientes','detalle','resumen','csv'];
        $cambios = ['entrar','salir','enviar','confirmar','devolver'];
        if (!in_array($ruta, array_merge($lecturas, $cambios), true)) {
            throw new ErrorHttp('Ruta inexistente.', 404);
        }
        $esperado = in_array($ruta, $lecturas, true) ? 'GET' : 'POST';
        if ($metodo !== $esperado) {
            header("Allow: $esperado");
            throw new ErrorHttp('Método no permitido.', 405);
        }
        $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
        $datos = [];
        if ($metodo === 'POST') {
            if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) {
                throw new ErrorHttp('Sesión desactualizada. Vuelve a cargar la página.', 403);
            }
            try {
                $datos = json_decode(file_get_contents('php://input'), true, 32, JSON_THROW_ON_ERROR);
            } catch (\JsonException) {
                throw new ErrorHttp('Solicitud JSON no válida.', 400);
            }
            if (!is_array($datos)) {
                throw new ErrorHttp('Se esperaba un objeto JSON.', 400);
            }
        }
        if ($ruta === 'entrar') {
            $this->entrar($datos);
            return;
        }
        if ($ruta === 'salir') {
            $_SESSION = [];
            session_destroy();
            $this->respuesta(['ok' => true]);
            return;
        }
        // De la sesión solo se toma el identificador. Rol y sede se consultan en cada petición.
        $idCuenta = $_SESSION['cuenta'] ?? 0;
        $csrf = $_SESSION['csrf'];
        session_write_close();
        if ($ruta === 'sesion') {
            $this->respuesta(['cuenta' => $idCuenta ? $this->repo->cuenta($idCuenta) : null,
                               'csrf' => $csrf, 'hoy' => date('Y-m-d')]);
            return;
        }
        $cuenta = $this->repo->cuenta($idCuenta);
        switch ($ruta) {
            case 'expedientes':
                if (!in_array($cuenta['rol'], ['operador','supervisor'], true)) {
                    throw new ErrorHttp('Acceso denegado.', 403);
                }
                $sede = $cuenta['sede_id'];
                $this->respuesta(['filas' => $this->repo->listar($sede),
                                  'medidores' => $this->repo->medidores($sede), 'tarifa' => $this->tarifa]);
                return;
            case 'detalle':
                $this->respuesta($this->servicio->ver($cuenta, $this->id()));
                return;
            case 'resumen':
            case 'csv':
                $reporte = $ruta === 'csv' ? new ReporteCSV($this->pdo) : new ReporteHTML($this->pdo);
                $reporte->consultar($cuenta, $_GET);
                return;
            case 'enviar':
                $id = $this->servicio->enviar($idCuenta, $datos);
                break;
            case 'devolver':
            case 'confirmar':
                $id = $this->id();
                $this->servicio->revisar($cuenta, $id, $datos, $ruta);
                break;
        }
        // El navegador recupera el expediente consolidado mediante una lectura independiente.
        header("Location: api.php?r=detalle&id=$id", true, 303);
    }
}
