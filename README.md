# Reservas de Vuelos en Tiempo Real

Prototipo de un sistema de reservas en el que varios usuarios eligen asientos sobre el mismo avión **a la vez**: cuando alguien bloquea, libera o compra un asiento, todos los demás lo ven al instante y nunca se vende el mismo asiento dos veces.

- **Backend:** Node.js · Express 5 · Socket.io · TypeScript, con arquitectura hexagonal.
- **Frontend:** Angular 22 (zoneless, signals) · Tailwind CSS 4 · socket.io-client.
- **Contratos compartidos:** `shared/contracts`, tipos de la API y de los eventos que usan backend y frontend.

## Ejecución local

Requisitos: **Node.js 22.22+, 24.15+ o 26+** (lo exige Angular 22; probado con Node 24) y npm.

```bash
git clone https://github.com/Sergio91R/reservas-vuelos-tiempo-real.git
cd reservas-vuelos-tiempo-real
npm install     # instala raíz, backend/ y frontend/
npm start       # levanta backend (puerto 3000) y frontend (puerto 4200)
```

Abrir **http://localhost:4200**. El backend carga 6 vuelos de prueba con fechas relativas a hoy; no necesita base de datos ni configuración.

También se puede levantar cada parte por separado:

```bash
cd backend  && npm run dev     # API REST + WebSocket en http://localhost:3000
cd frontend && npm start       # app en http://localhost:4200
```

### Pruebas

```bash
npm test        # verifica tipos y corre las pruebas del backend (87)
```

Cubren el dominio (`Seat`, `Flight`), los casos de uso con un publicador de eventos de prueba (double booking, compra todo o nada, vencimiento con aviso, retraso, cancelación que libera los bloqueos, salida del vuelo, agotado), la búsqueda por fecha en hora de Colombia, los mappers (que `lockedBy` nunca salga), la validación HTTP y el acceso de administrador (una prueba de integración levanta la API real y verifica que sin sesión responde 401). Usan `node:test`, sin dependencias extra, y un reloj simulado para probar el vencimiento sin esperar 5 minutos.

### Configuración opcional

Copiar `backend/.env.example` a `backend/.env` para cambiar valores:

| Variable | Por defecto | Uso |
| --- | --- | --- |
| `PORT` | `3000` | Puerto del backend (REST y WebSocket) |
| `CORS_ORIGIN` | `http://localhost:4200` | URL del frontend |
| `SEAT_LOCK_DURATION_MS` | `300000` (5 min) | Duración del bloqueo de un asiento. Para la demo, `30000` (30 s) |
| `LOCK_SWEEP_INTERVAL_MS` | `10000` | Cada cuánto se liberan los bloqueos vencidos |
| `ADMIN_USERNAME` | `admin` | Usuario administrador del dashboard (HU4) |
| `ADMIN_PASSWORD` | `admin123` | Contraseña del administrador. El valor por defecto es solo para la demo; el servidor avisa al arrancar si se usa |
| `ADMIN_SESSION_TTL_MS` | `28800000` (8 h) | Duración de la sesión del administrador |

## Cómo probar el tiempo real

1. Abrir **dos pestañas** en el mismo vuelo (botón *Elegir asientos*). Cada pestaña es un usuario distinto.
2. En la pestaña A, hacer clic en un asiento verde: se pone **azul** (tuyo) con una cuenta regresiva. En la pestaña B aparece **amarillo** y deshabilitado al instante.
3. En la pestaña A, *Continuar al pago* → *Usar datos de prueba* → *Confirmar y pagar*: se emite el boleto con su código (`RES-XXXXXX`) y en la pestaña B el asiento pasa a **gris** (ocupado).
4. En una tercera pestaña, entrar como **Administrador** (menú superior; usuario `admin`, contraseña `admin123`) y abrir el **Dashboard**: la ocupación cambia con cada bloqueo, liberación o compra. El botón *Cambiar estado* simula a la aerolínea: un retraso con sus minutos (la búsqueda y el mapa muestran la nueva hora al instante) o una cancelación con motivo, que libera los asientos que se estaban comprando. Los vuelos que ya salieron desaparecen solos de la búsqueda y del dashboard.
5. Dejar un asiento bloqueado sin pagar: al terminar la cuenta regresiva se libera solo, en todas las pestañas.

## Historias de usuario

| Historia | Dónde se ve | Evento en tiempo real |
| --- | --- | --- |
| **HU1** Búsqueda por origen, destino y fecha | Pantalla *Vuelos* | `flight.statusChanged`: el badge cambia a A tiempo / Retrasado N min (con la nueva hora) / Cancelado (con motivo) / Agotado. `flight.departed`: el vuelo que sale se retira de la lista |
| **HU2** Selección y bloqueo temporal | Mapa de asientos: aviso "Otro usuario está comprando el asiento 4A. Si no completa la compra en 5 min, el asiento se libera.", panel con la cuenta regresiva de cada bloqueo y aviso cuando el asiento vuelve a estar disponible (desmarcado o vencido) | `seat.locked` (incluye `lockExpiresAt`) / `seat.released` |
| **HU3** Confirmación con pago ficticio | Checkout y boleto | `seat.reserved` |
| **HU4** Dashboard de ocupación, solo administradores | Pantalla *Dashboard*, tras el login de administrador | `flight.occupancyUpdated` |

## Arquitectura

Un **monolito modular con arquitectura hexagonal** en el backend: las reglas de negocio (dominio) y los casos de uso no dependen de Express, de Socket.io ni de la forma de guardar los datos.

```mermaid
flowchart LR
    subgraph Navegador["Navegador · Angular"]
        UI[Pantallas]
        API[FlightsApiService]
        WS[SocketService]
    end

    subgraph Backend["Backend · Node.js"]
        HTTP[Express<br/>controllers]
        GW[Socket.io<br/>gateway + publisher]
        UC[Casos de uso]
        DOM[Dominio<br/>Flight · Seat · Reservation]
        REPO[(Repositorios<br/>en memoria)]
        SW[Barrido de<br/>bloqueos vencidos]
    end

    UI --> API -- "REST: órdenes" --> HTTP --> UC
    UC --> DOM
    UC --> REPO
    SW --> UC
    UC -- "eventos" --> GW -- "WebSocket: avisos" --> WS --> UI
```

- **REST para las órdenes** (bloquear, liberar, confirmar): petición y respuesta, fácil de probar y de manejar errores.
- **WebSocket para los avisos**: el servidor notifica cambios sin que nadie pregunte.
- **Sin double booking:** un único objeto en memoria por vuelo y ejecución secuencial de Node; la compra es *todo o nada*.

Detalle completo, decisiones y concurrencia: **[docs/architecture.md](docs/architecture.md)**.

## Estructura

```
├── backend/            API REST + WebSocket
│   ├── src/
│   │   ├── domain/          reglas de negocio (Flight, Seat, Reservation)
│   │   ├── application/     casos de uso, puertos y mappers
│   │   ├── infrastructure/  Express, Socket.io, repositorios, scheduler
│   │   └── shared/          errores y constantes
│   └── test/                pruebas unitarias (dominio, casos de uso, infraestructura)
├── frontend/           Angular
│   └── src/app/
│       ├── core/            API, socket, reloj del servidor, notificaciones
│       ├── features/        búsqueda, mapa de asientos, boleto, dashboard, login de administrador
│       └── ui/              componentes reutilizables
├── shared/contracts/   tipos compartidos (DTOs y eventos de socket)
└── docs/               arquitectura y uso de IA
```

## API

| Método | Ruta | Para qué |
| --- | --- | --- |
| `GET` | `/api/flights?origin=&destination=&date=` | Buscar vuelos |
| `GET` | `/api/flights/:id` | Detalle y mapa de asientos |
| `POST` | `/api/flights/:id/seats/:seatId/lock` | Bloquear asiento |
| `DELETE` | `/api/flights/:id/seats/:seatId/lock` | Liberar asiento |
| `POST` | `/api/flights/:id/reservations` | Confirmar la compra |
| `POST` | `/api/admin/session` | Login del administrador: devuelve un token de sesión |
| `GET` / `DELETE` | `/api/admin/session` | Validar / cerrar la sesión |
| `GET` | `/api/admin/flights` | Datos del dashboard: todos los vuelos con su ocupación |
| `GET` | `/api/admin/flights/:id/occupancy` | Métricas de ocupación de un vuelo |
| `PATCH` | `/api/admin/flights/:id/status` | Cambiar el estado: `{status:'DELAYED', delayMinutes}`, `{status:'CANCELLED', reason?}` o `{status:'SCHEDULED'}` |

Las acciones sobre asientos requieren el header `X-Client-Id`; el frontend lo genera y lo envía solo. Las rutas `/api/admin/*` (salvo el login) requieren `Authorization: Bearer <token>` y responden `401` sin una sesión válida.

## Limitaciones conocidas

- Los datos viven **en memoria**: al reiniciar el backend se pierden las reservas, y la garantía contra el double booking vale para **una sola instancia**. Para escalar se reemplazaría el repositorio por una base de datos o Redis con operaciones atómicas, sin cambiar los casos de uso.
- Hay **un único administrador** con credenciales en variables de entorno y sesiones en memoria. En producción se usaría un proveedor de identidad (OIDC) con roles, y límite de intentos en el login.
- La cancelación es definitiva y no hay reprogramación ni reembolsos: las reservas pagadas de un vuelo cancelado se conservan tal cual.
- El boleto se muestra justo después de la compra; no hay un endpoint para consultarlo después por su código.

## Documentación

- **[docs/architecture.md](docs/architecture.md)**: diseño, justificación, manejo de concurrencia y decisiones técnicas.
- **[docs/ia.md](docs/ia.md)**: herramientas de IA usadas, prompts clave, correcciones aplicadas con criterio propio e impacto.
