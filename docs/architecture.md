# Arquitectura y decisiones técnicas

El sistema es un **monolito modular con arquitectura hexagonal**: un solo proceso de Node.js que concentra el estado de los asientos, expone órdenes por **REST** y notifica los cambios por **WebSocket (Socket.io)** a un frontend **Angular**. Esta forma resuelve el reto central, evitar el double booking con todos los usuarios viendo lo mismo al instante, con la menor complejidad posible para el alcance del ejercicio.

## 1. Diagrama de arquitectura

```mermaid
flowchart TB
    subgraph Cliente["Navegador · Angular 22"]
        Pages["Pantallas<br/>Búsqueda · Mapa · Boleto · Dashboard"]
        Api["FlightsApiService<br/>(HttpClient + X-Client-Id)"]
        Sock["SocketService<br/>(socket.io-client)"]
        Clock["ServerClockService<br/>(desfase con el servidor)"]
        Pages --> Api
        Sock --> Pages
        Clock --> Pages
    end

    subgraph Servidor["Servidor · Node.js (un proceso, puerto 3000)"]
        subgraph Infra["infrastructure/ (adaptadores)"]
            Http["Express 5<br/>controllers + validación"]
            Gateway["SocketGateway<br/>flight.join / flight.leave"]
            Publisher["SocketIoEventPublisher"]
            Sweeper["LockSweeper<br/>cada 10 s"]
            Repo[("Repositorios<br/>en memoria")]
        end
        subgraph App["application/"]
            UseCases["Casos de uso<br/>Search · Lock · Release · Confirm<br/>ReleaseExpired · Occupancy · UpdateStatus"]
            Ports["Puertos (interfaces)<br/>FlightRepository · ReservationRepository<br/>RealtimeEventPublisher · IdGenerator"]
        end
        subgraph Domain["domain/"]
            Entities["Flight (aggregate root)<br/>Seat · Reservation"]
        end
        Http --> UseCases
        Sweeper --> UseCases
        UseCases --> Entities
        UseCases --> Ports
        Repo -. implementa .-> Ports
        Publisher -. implementa .-> Ports
    end

    Api -- "REST: órdenes<br/>(bloquear, liberar, confirmar)" --> Http
    Sock -- "suscripción a un vuelo" --> Gateway
    Publisher -- "WebSocket: avisos<br/>(seat.*, flight.*)" --> Sock
```

Las dependencias apuntan **hacia dentro**: la infraestructura conoce a la aplicación y la aplicación al dominio, nunca al revés. Los casos de uso hablan con el exterior solo a través de **puertos** (interfaces), y la infraestructura los implementa.

### Recorrido de un bloqueo

```mermaid
sequenceDiagram
    autonumber
    actor A as Usuario A
    actor B as Usuario B
    participant API as Express
    participant UC as LockSeatUseCase
    participant F as Flight (memoria)
    participant WS as Socket.io

    A->>API: POST /flights/:id/seats/5A/lock<br/>X-Client-Id: A
    API->>UC: execute(flightId, seatId, clientId)
    UC->>F: lockSeat(5A, A, 5 min)
    Note over F: Verifica y muta en el mismo<br/>tramo síncrono (sin await)
    F-->>UC: asiento LOCKED por A
    UC->>WS: publishSeatLocked + publishOccupancyUpdated
    WS-->>B: seat.locked 5A (room del vuelo)
    WS-->>A: seat.locked 5A
    UC-->>API: SeatDto
    API-->>A: 200 { seat, serverNow }
    B->>API: POST /flights/:id/seats/5A/lock<br/>X-Client-Id: B
    API-->>B: 409 SEAT_NOT_AVAILABLE
```

### Ciclo de vida de un asiento

```mermaid
stateDiagram-v2
    [*] --> AVAILABLE
    AVAILABLE --> LOCKED: lock (cliente X)
    LOCKED --> LOCKED: lock del mismo cliente (renueva)
    LOCKED --> AVAILABLE: release del dueño
    LOCKED --> AVAILABLE: vence (barrido del servidor)
    LOCKED --> RESERVED: confirm del dueño, con el bloqueo vigente
    RESERVED --> [*]
```

## 2. Justificación de la arquitectura

### Por qué un monolito modular y no microservicios

Se evaluó explícitamente una arquitectura de microservicios y se descartó:

1. **El double booking exige una única fuente de verdad.** Si vuelos, asientos y reservas vivieran en servicios separados, el estado de un asiento quedaría distribuido y harían falta locks distribuidos (Redis/Redlock) o transacciones con compensación. Eso no resuelve mejor el problema: lo traslada y lo complica.
2. **El dominio es pequeño y muy cohesionado.** Vuelo, asiento y reserva forman una sola transacción de negocio; no son contextos independientes con equipos o ciclos de vida distintos.
3. **Alcance de un día.** Descubrimiento de servicios, comunicación entre servicios y la coordinación de WebSockets entre procesos consumirían el tiempo que debe ir a la concurrencia y la calidad del código.

### Por qué hexagonal dentro del monolito

La separación por capas da lo que se pide evaluar (responsabilidades separadas, código testeable) sin el costo operativo de distribuir:

| Capa | Contenido | Depende de |
| --- | --- | --- |
| `domain/` | `Flight`, `Seat`, `Reservation` y sus reglas (bloquear, liberar, confirmar, vencer, agotado) | Nada |
| `application/` | 8 casos de uso, puertos, mappers a DTO y `publishAvailabilityChange` (avisos comunes de ocupación y "agotado") | `domain/`, `shared/contracts` |
| `infrastructure/` | Express, Socket.io, repositorios en memoria, barrido periódico, configuración, composition root | `application/` |
| `shared/contracts/` (raíz) | Tipos de la API y de los eventos, compartidos con Angular | Nada |

Consecuencia práctica: **cambiar la persistencia en memoria por PostgreSQL o Redis solo toca `infrastructure/persistence/` y `container.ts`**; los casos de uso y el dominio quedan iguales.

## 3. Manejo de concurrencia y estado en tiempo real

### 3.1 Prevención del double booking

- **Una sola instancia por vuelo.** El repositorio en memoria guarda un único objeto `Flight` por id y siempre devuelve esa misma referencia, nunca una copia.
- **`Flight` es el aggregate root.** Es el único punto de entrada para mutar sus asientos (`lockSeat`, `releaseSeat`, `confirmSeat`).
- **Atomicidad por el event loop.** Node.js ejecuta el JavaScript en un solo hilo. Cada caso de uso verifica y muta **en el mismo tramo síncrono, sin `await` en medio**, así que ninguna otra petición puede intercalarse. Si A y B piden el 5A "a la vez", una se procesa completa antes que la otra y la segunda recibe `409 SEAT_NOT_AVAILABLE`.
- **Confirmación todo o nada.** `ConfirmReservationUseCase` primero **valida** que todos los asientos sigan bloqueados por el mismo cliente y con el bloqueo vigente, y solo entonces **confirma** cada uno. Nunca queda una compra a medias.
- **Un vuelo cancelado no admite reservas**, ni bloqueos nuevos ni confirmaciones en curso (`FLIGHT_NOT_BOOKABLE`).

> **Límite:** esta garantía vale para **una instancia** del servidor. Con varias instancias, la sección 5 describe el cambio.

### 3.2 Bloqueo temporal y vencimiento

- Un bloqueo es `status = LOCKED` + `lockedBy` (cliente) + `lockExpiresAt`. Dura 5 minutos (configurable con `SEAT_LOCK_DURATION_MS`). Si el mismo cliente vuelve a bloquear el asiento, se renueva el tiempo.
- **Leer nunca muta.** Un bloqueo vencido **se ve** disponible de inmediato (estado efectivo), pero el estado guardado solo lo cambia el **barrido periódico** (`LockSweeper` → `ReleaseExpiredLocksUseCase`, cada 10 s). Como el barrido es el único que libera bloqueos vencidos, **siempre** emite `seat.released`. Una versión anterior liberaba al leer, y ese cambio silencioso hacía que los demás clientes nunca se enteraran (ver `docs/ia.md`).
- Si otro cliente toma un asiento cuyo bloqueo ya venció, antes de que pase el barrido, se permite, y su `seat.locked` actualiza a todos.

### 3.3 Reloj del servidor

La cuenta regresiva del frontend no usa el reloj del navegador. Las respuestas de bloqueo y de detalle incluyen `serverNow`; `ServerClockService` guarda el desfase (`serverNow − Date.now()`) y la vista calcula `lockExpiresAt − horaDelServidor`. Un PC con la hora mal configurada ve el mismo vencimiento que los demás.

### 3.4 Identidad del cliente

- Cada pestaña genera un UUID y lo guarda en `sessionStorage`. Se envía en el header `X-Client-Id` en cada orden.
- `sessionStorage` en lugar de `localStorage`: sobrevive a recargar la pestaña (el usuario recupera sus asientos mediante `myLockedSeatIds`), y **cada pestaña es un cliente distinto**, que es lo que permite la prueba con dos pestañas.
- **`lockedBy` nunca sale del servidor.** Exponerlo permitiría a otro cliente suplantar al dueño de un bloqueo. Los mappers lo omiten de todo DTO y de todo evento.

### 3.5 Distribución de eventos

| Evento | Alcance | Motivo |
| --- | --- | --- |
| `seat.locked`, `seat.released`, `seat.reserved` | Room del vuelo (`flight:<id>`) | Solo interesa a quien está viendo ese mapa |
| `flight.occupancyUpdated` | Todos | El dashboard (HU4) muestra todos los vuelos |
| `flight.statusChanged` | Todos | La lista de búsqueda (HU1) debe reflejar retrasos, cancelaciones y agotados |

- **"Agotado" no es un estado operacional.** `status` (A tiempo / Retrasado / Cancelado) lo decide la aerolínea; `soldOut` se deriva de la ocupación. Así un vuelo puede estar retrasado **y** agotado, y los casos de uso emiten `flight.statusChanged` cuando cambia cualquiera de los dos.
- **Reconexión.** El frontend muestra *Conectado / Reconectando*. Al reconectar, vuelve a unirse a sus rooms y **vuelve a pedir el estado por REST**, porque durante la desconexión pudo perder eventos.
- **Al salir del mapa** se liberan los asientos que el usuario bloqueó y no compró.

## 4. Decisiones técnicas clave

| Decisión | Alternativas consideradas | Por qué |
| --- | --- | --- |
| **Express 5** | NestJS | Pedido explícito; con la estructura hexagonal manual no hace falta el andamiaje de NestJS. Express 5 captura los errores de handlers sin `try/catch`. |
| **Socket.io** | WebSocket nativo, SSE | Rooms por vuelo, reconexión automática y tipado de eventos incluidos. SSE es unidireccional y no tiene rooms. |
| **REST para órdenes, WebSocket solo para avisos** | Todo por socket | Petición y respuesta con códigos HTTP claros (409, 400, 404), fácil de probar con curl o Postman; el socket queda como canal de solo lectura. |
| **Persistencia en memoria** | PostgreSQL, SQLite, Redis | Cero configuración para el evaluador y consistencia fuerte trivial en una instancia. El puerto `FlightRepository` permite reemplazarla. |
| **Contratos compartidos solo de tipos** (`shared/contracts`, `import type`) | Paquete npm compilado, duplicar tipos | Front y back usan exactamente los mismos DTOs y eventos; al ser solo tipos, desaparecen al compilar y no requieren publicar ni empaquetar nada. |
| **TypeScript estricto + `tsx`** | `ts-node-dev` | `ts-node-dev` es incompatible con TypeScript 7; `tsx` ejecuta en desarrollo y `tsc` sigue verificando los tipos en el build. |
| **IDs con `node:crypto`** | Librería `uuid`, `Math.random` | Sin dependencias; `randomInt` es criptográficamente seguro, así que los códigos `RES-XXXXXX` no son predecibles. El alfabeto evita caracteres ambiguos (0/O, 1/I). |
| **Validación manual en el borde HTTP** | zod, class-validator | Pocas reglas y sin dependencias extra; los errores de forma (400) se separan de los de negocio (409/404). |
| **Zona horaria explícita `America/Bogota`** | Hora del servidor | El filtro por fecha y las horas mostradas no dependen de dónde corra el servidor o el navegador. |
| **Angular 22 zoneless + signals** | RxJS store, NgRx | Estado de pantalla simple y reactivo; cada pantalla tiene su store (`SeatMapStore`) y los componentes visuales solo pintan. |
| **Tailwind CSS 4** | Angular Material | Control total sobre el mapa de asientos (forma, colores por estado, animaciones). |
| **Paleta validada** | Colores a ojo | El verde, el ámbar y el gris se validaron para daltonismo (protanopía/tritanopía) y se acompañan siempre de leyenda y números. |

## 5. Patrones de diseño

La mayoría se derivan de la decisión de usar arquitectura hexagonal; se listan solo los que el código aplica de verdad.

| Patrón | Dónde | Problema que resuelve aquí |
| --- | --- | --- |
| **Puertos y adaptadores** | `application/ports/` ↔ `infrastructure/` | El negocio no depende de Express, Socket.io ni de la persistencia |
| **Repository** | `FlightRepository` / `InMemoryFlightRepository` | Cambiar la memoria por una base de datos sin tocar los casos de uso |
| **Caso de uso** (una clase por acción) | `application/use-cases/` | Cada regla de negocio cambia en un solo lugar |
| **Aggregate root** | `domain/Flight.ts` | Los asientos solo se modifican a través del vuelo: ahí se garantiza que no hay double booking |
| **Inyección de dependencias + Composition Root** | `infrastructure/container.ts` | Un único lugar conecta todo; en las pruebas se sustituye Socket.io por un publicador de prueba |
| **DTO + Mapper** | `shared/contracts/`, `application/mappers/` | Lo que viaja por la red está separado de la entidad; `lockedBy` nunca sale del servidor |
| **Observer / Pub-Sub** | `RealtimeEventPublisher`, rooms de Socket.io | Los casos de uso anuncian cambios sin saber quién escucha |

En el frontend: componentes de presentación (`seat-map`, `flight-status-badge`) separados de las páginas que orquestan, un store con signals por pantalla (`SeatMapStore`), un interceptor HTTP para `X-Client-Id` y lazy loading de rutas.

## 6. Pruebas

`npm test` corre 65 pruebas unitarias con `node:test` (incluido en Node) y `tsx`. La arquitectura hexagonal permite probar el núcleo **sin Express ni Socket.io**: los casos de uso reciben un `RecordingEventPublisher` (doble de prueba del puerto `RealtimeEventPublisher`) que guarda los eventos en una lista en lugar de emitirlos, y el reloj se simula con `mock.timers` para probar vencimientos al milisegundo.

| Archivo | Qué garantiza |
| --- | --- |
| `test/domain/Seat.test.ts` | Bloqueo, renovación, conflicto entre clientes, vencimiento sin mutar al leer, liberación y confirmación solo por el dueño |
| `test/domain/Flight.test.ts` | Vuelo cancelado no reservable, agotado independiente del estado operacional, barrido que solo libera lo vencido |
| `test/application/seat-locking.test.ts` | Dos clientes a la vez sobre el mismo asiento: uno gana y el otro recibe `SeatNotAvailableError`; eventos emitidos solo cuando hay cambio real |
| `test/application/confirm-reservation.test.ts` | Compra todo o nada (asiento ajeno, bloqueo vencido, asiento inexistente, asientos repetidos), cancelación durante el pago, no recompra |
| `test/application/expiry-and-status.test.ts` | El barrido siempre emite `seat.released`, también si hubo lecturas antes (regresión del vencimiento silencioso) |
| `test/infrastructure/*.test.ts` | Búsqueda por fecha en hora de Colombia, `lockedBy` nunca expuesto, solo últimos 4 dígitos de la tarjeta, validación HTTP |

Al escribirlas aparecieron **dos errores** que se corrigieron (detalle en `docs/ia.md`): una compra con asientos repetidos fallaba a mitad del commit, y liberar un asiento no bloqueado emitía un `seat.released` falso.

## 7. Qué cambiaría para producción

- **Varias instancias del backend:** persistir en PostgreSQL y bloquear con una actualización condicional atómica (`UPDATE seats SET status='LOCKED' … WHERE id=$1 AND (status='AVAILABLE' OR lock_expires_at < now())`) o con Redis (`SET NX PX`). Los eventos se distribuirían entre instancias con el adapter de Redis para Socket.io.
- **Autenticación:** usuarios reales en lugar de `X-Client-Id`, y `PATCH /status` restringido a administradores.
- **Idempotencia** en la confirmación (clave de idempotencia por intento de pago) y una pasarela de pagos real.
- **Más pruebas:** de integración HTTP y WebSocket, end-to-end en CI, y pruebas unitarias del frontend.
- **Consulta de reservas** por código y envío real del correo de confirmación.
