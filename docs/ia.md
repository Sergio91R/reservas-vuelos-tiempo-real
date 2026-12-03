# Uso de inteligencia artificial

## 1. Herramientas utilizadas

| Herramienta | Versión | Uso |
| --- | --- | --- |
| **Claude Code**, extensión para VS Code | `anthropic.claude-code` 2.1.334 | Asistente de desarrollo dentro del editor: lee el repositorio, propone y escribe código, ejecuta comandos (build, servidor, pruebas) |
| **Modelo Claude Opus 5.5** (Anthropic) | `claude-opus-5-5` | Modelo que usa Claude Code |
| Validador de paleta del skill *dataviz* de Claude Code | — | Script que comprueba contraste y distinción para daltonismo de los colores del mapa y del dashboard |
| Playwright (con Microsoft Edge) | — | Pruebas end-to-end con dos navegadores a la vez, generadas con la IA y ejecutadas en local |

## 2. Forma de trabajo

La IA se usó como **par de programación**, no como generador de un solo paso:

1. **Por etapas pequeñas:** contratos (DTOs) → dominio → casos de uso → infraestructura → HTTP y WebSocket → frontend → documentación. Cada etapa terminaba en un commit.
2. **Explicación antes de avanzar:** en cada paso pedí que se explicara qué se hizo y por qué, para revisarlo y poder defenderlo. Las decisiones de diseño (monolito frente a microservicios, separar "agotado" del estado del vuelo, la UX del mapa) las tomé yo después de discutir las alternativas.
3. **Patrones de diseño:** elegí Express, Angular y la arquitectura hexagonal; de ahí se derivan los puertos y adaptadores, Repository, los casos de uso y la inyección de dependencias. Los patrones de detalle (aggregate root, modelo de bloqueo con estado efectivo, REST para órdenes y WebSocket para avisos) los propuso la IA; los revisé y los aprobé después de entender qué problema resolvía cada uno.
4. **Verificación con ejecución real:** cada etapa se compiló y se probó levantando el servidor; el frontend se probó con dos clientes simultáneos.

## 3. Prompts clave

Prompts reales de la sesión (en el orden en que se usaron):

- **Arranque y arquitectura.** Se entregó el enunciado completo de la prueba. Ante la primera propuesta (monolito modular), pregunté:
  > "¿No sería mejor una arquitectura de microservicios?"

  La respuesta comparó ambas opciones frente al problema concreto (double booking, alcance de un día) y confirmó el monolito modular con hexagonal. La decisión y su justificación están en [architecture.md](architecture.md#2-justificación-de-la-arquitectura).
- **Contratos primero:**
  > "Empecemos con los DTOs"

  Definir primero `shared/contracts` fijó la API y los eventos antes de escribir lógica, y evitó que el frontend y el backend divergieran.
- **Revisión de cobertura:**
  > "Quiero confirmar algo: ¿las historias de usuario ya están cubiertas?"

  Esta revisión, historia por historia, encontró el problema de los vuelos retrasados que no podían quedar agotados (ver la sección 4).
- **Requisitos de UX** para el frontend, redactados por mí:
  > "Empecemos con el front. Me gustaría que a la UX se le agregara esto: colores de asiento (verde disponible, amarillo bloqueado por otro, azul mío, gris ocupado y deshabilitado) con leyenda; mapa realista con filas numeradas, columnas A–F con pasillo y clase ejecutiva; cuenta regresiva que libere al llegar a cero usando el `expiresAt` del servidor; badges de estado en vivo; animación breve al cambiar; indicador Conectado/Reconectando con resincronización por REST al reconectar."
- **Comando único de arranque:**
  > "agrega un comando para correr todo de una vez"
- **HU2 incompleta:**
  > "Revisando el ejercicio, dos historias no están completamente cubiertas: la HU2 no está notificando en tiempo real que ha sido bloqueado un asiento durante X minutos"

  Al ver el primer aviso, pedí cambiarlo:
  > "Ese mensaje no es claro, cámbialo: el asiento se bloqueó porque otro usuario está seleccionando las sillas, pero si pasan 5 min sin hacer la compra se libera"

  > "Si se desmarca el asiento también debería notificar en tiempo real"

  Ver el error 17.
- **HU4 sin control de acceso:**
  > "En la HU4 el dashboard debe verlo un usuario administrador, pero no hay un control para eso"

  Ver el error 18.
- **Estado del vuelo:**
  > "Lo del estado del vuelo no me convence, no sé cómo lo podemos mejorar, ¿qué sugerencia tienes?"

  La IA propuso, entre otras cosas, un estado "Despegó". Lo descarté:
  > "El estado despegó no me suena, mejor no mostrarlos"

  Ver el error 19.
- **Revisión de calidad antes de entregar:**
  > "Confirma que el código está limpio, con un buen manejo de errores y separación de responsabilidades"

  La revisión encontró lógica repetida al liberar asientos en la cancelación y en la salida del vuelo; se extrajo a `publishReleasedSeats`.
- **Cancelación en el dashboard:**
  > "Detecté otro error: cuando cancelas un vuelo aparece 'Se liberan 3 asiento(s) que otros usuarios están comprando'. Está mal, porque si el vuelo se cancela no debería decir eso. Y el mensaje 'Las 30 reserva(s) ya pagada(s) se conservan' está mal: eso se debería borrar del dashboard de ocupados, porque es un vuelo que se pierde"

  El aviso del diálogo ahora dice solo qué pasa con el vuelo. En el dashboard, la fila del vuelo cancelado queda sin barra de ocupación y sus asientos ya no cuentan en los totales. Las reservas no se borran de los datos, porque reembolsarlas o reubicarlas queda fuera del alcance.

## 4. Casos en que la IA generó código incorrecto o subóptimo

Todos se detectaron al revisar el código, al preguntar por casos límite o al ejecutar pruebas. Cada corrección se revisó y se aprobó antes de hacer commit.

| # | Qué generó la IA | Cómo se detectó | Corrección |
| --- | --- | --- | --- |
| 1 | **Ejecutar el backend con `ts-node-dev`.** | El servidor no arrancaba: `Cannot read properties of undefined (reading 'fileExists')`. `ts-node` no es compatible con TypeScript 7. | Se reemplazó por `tsx` para desarrollo; `tsc` sigue verificando los tipos en el build. |
| 2 | **Vencimiento "perezoso" de bloqueos:** al leer un asiento vencido, el dominio lo liberaba en ese momento. | En revisión: si la lectura ya había liberado el asiento, el barrido periódico no encontraba nada que liberar y **nunca emitía `seat.released`**. Los demás clientes seguían viendo el asiento amarillo, y un vuelo podía quedar "agotado" sin estarlo. | **Leer nunca muta:** un bloqueo vencido se *ve* disponible (estado efectivo), pero solo el barrido lo libera, así que siempre se notifica. |
| 3 | **Un vuelo cancelado aceptaba bloqueos y compras.** | Revisando las reglas de negocio contra la HU1. | `Flight.assertBookable()` se valida al bloquear y al confirmar (`FLIGHT_NOT_BOOKABLE`). |
| 4 | **"Agotado" (`SOLD_OUT`) era un valor más del estado del vuelo.** Un vuelo retrasado no podía quedar agotado, y pasar un vuelo lleno a "A tiempo" borraba el agotado. | Surgió de mi pregunta sobre la cobertura de las historias de usuario. | Se separaron el **estado operacional** (`status`) y **`soldOut`**, derivado de la ocupación; el badge muestra ambos y se emite `flight.statusChanged` cuando cambia cualquiera de los dos. |
| 5 | **Riesgo de exponer `lockedBy`** (el id del cliente dueño del bloqueo). | En el diseño de los DTOs: con ese id, otro cliente podría suplantar al dueño y comprar o liberar su asiento. | Ningún DTO ni evento lo incluye; el cliente recibe solo `myLockedSeatIds`. |
| 6 | **Filtro de búsqueda por fecha con la hora local del servidor.** | Un vuelo de las 9 p. m. en Colombia es otro día en UTC; el filtro dependía de dónde corriera el servidor. | Zona horaria explícita (`APP_TIMEZONE = 'America/Bogota'`) con `Intl` en backend y frontend. |
| 7 | **Cuenta regresiva con el reloj del navegador.** | Un equipo con la hora desajustada vería un vencimiento distinto al real. Es parte de los requisitos de UX que definí. | Las respuestas incluyen `serverNow`; `ServerClockService` guarda el desfase y la cuenta regresiva usa la hora del servidor. |
| 8 | **Identidad del cliente en `localStorage`.** | Al probar con dos pestañas: compartían el mismo id y el sistema las trataba como el mismo usuario. | `sessionStorage`: cada pestaña es un cliente distinto y aun así recupera sus asientos al recargar. |
| 9 | **Paleta inicial** (`emerald-500`, `amber-400`, `slate-300`). | El validador de paleta la reprobó por contraste insuficiente y por poca distinción para daltonismo. | Se cambió a `emerald-600`, `amber-500` y `slate-400`. El gris sigue sin pasar el chequeo de croma; se aceptó a conciencia porque siempre va con números y leyenda. |
| 10 | **Clase `capitalize` en las fechas:** mostraba "Mié, 2 De Dic". | En capturas de las pruebas con Playwright. | `first-letter:uppercase`: "Mié, 2 de dic". |
| 11 | **Error `TS6059` (`rootDir`) al compilar** con los contratos compartidos fuera de `backend/`. | Al ejecutar el build. | `rootDir: ".."` explícito en `tsconfig.json`; la salida queda en `dist/backend/src/...` y los scripts se ajustaron a esa ruta. |
| 12 | **Dependencia `uuid` instalada sin necesidad.** | Revisión final de dependencias: Node ya trae `crypto.randomUUID()`. | Se desinstalaron `uuid` y `@types/uuid`. |
| 13 | **Tooltip del dashboard recortado** por `overflow-hidden` en las barras apiladas. | Prueba visual. | Se quitó `overflow-hidden` y se redondearon solo el primer y el último segmento (`first:` / `last:`). |
| 14 | **Backend construido sin pruebas unitarias.** La IA verificó cada etapa con scripts manuales que no quedaron en el repositorio. | Al revisar la estructura del código pregunté: *"¿No era mejor meter las pruebas unitarias cuando se construyó el backend?"* | Se agregaron 65 pruebas (`node:test`) del dominio, los casos de uso y la infraestructura, sin cambiar el diseño para poder probarlo. En un proyecto real se escriben junto con el dominio: los errores 2, 3 y 4 se habrían detectado antes. |
| 15 | **Compra con asientos repetidos** (`['1A', '1A']`): validaba dos veces el mismo asiento, confirmaba el primero y fallaba en el segundo, dejando la compra a medias. Solo lo impedía la validación HTTP. | Una prueba unitaria del "todo o nada" (error 14). | El caso de uso elimina duplicados antes de validar: se protege solo, sin depender de la capa HTTP. |
| 16 | **Liberar un asiento no bloqueado emitía `seat.released`** a todos, incluso si el asiento estaba comprado. | Una prueba unitaria de eventos (error 14). | `Seat.release()` devuelve si hubo un cambio real, y el caso de uso solo notifica en ese caso. |
| 17 | **HU2 cubierta a medias:** el servidor enviaba `lockExpiresAt` en `seat.locked`, pero el frontend solo pintaba el asiento amarillo. Los demás usuarios no recibían aviso ni sabían por cuánto tiempo estaba bloqueado; solo el dueño veía la cuenta regresiva. | Al revisar las historias de usuario contra la aplicación: *"la HU2 no está notificando en tiempo real que ha sido bloqueado un asiento durante X minutos"*. | Aviso al recibir el evento ("Otro usuario está comprando el asiento 4A. Si no completa la compra en 5 min, el asiento se libera."), panel *Bloqueados por otros usuarios* con la cuenta regresiva de cada uno (también para quien entra después del bloqueo) y el tiempo restante en el tooltip del asiento. Al pedirlo también para la liberación, se agregó el aviso "El asiento 4A vuelve a estar disponible", que distingue si el otro usuario lo desmarcó o si no completó la compra a tiempo, y sale una sola vez aunque la vista y el servidor detecten el vencimiento por separado. Verificado con tres navegadores, adelantando el reloj para el vencimiento. |
| 18 | **El dashboard (HU4) no tenía control de acceso:** cualquiera podía abrirlo, y el endpoint para retrasar o cancelar vuelos (`PATCH /status`) estaba abierto. La IA lo había dejado anotado como "herramienta de demo" en vez de cumplir la historia. | Al revisar la HU4: *"el dashboard debe verlo un usuario administrador pero no hay un control para eso"*. | Login de administrador con token opaco y sesiones que vencen; los endpoints del dashboard y del cambio de estado se movieron a `/api/admin/*` y exigen el token en el backend (no solo se ocultan en la interfaz). En el frontend: pantalla de login, guard de ruta e interceptor que vuelve al login ante un `401`. Se agregaron pruebas unitarias y una prueba de integración HTTP. |
| 19 | **El estado del vuelo era solo una etiqueta:** el dashboard tenía tres botones (*A tiempo*, *Retrasar*, *Cancelar*) que cambiaban el badge y nada más. Un retraso no decía cuánto ni movía la hora; una cancelación dejaba los asientos bloqueados hasta que vencían y se podía revertir; un vuelo de la mañana seguía apareciendo y aceptando reservas en la tarde. | Le dije a la IA: *"lo del estado del vuelo no me convence"*. Propuso además un estado "Despegó", que descarté: *"mejor no mostrarlos"*. | Retraso con minutos (total, no acumulado) que mueve las horas estimadas, mostradas con la programada tachada; cancelación definitiva con motivo opcional que libera los bloqueos en la misma operación y avisa una sola vez; la salida se **deriva** de la hora estimada: el vuelo deja de mostrarse y de aceptar reservas, y un trabajo periódico emite `flight.departed`. En el dashboard, un diálogo *Cambiar estado* con los minutos y el aviso de qué implica cancelar. 10 pruebas nuevas y verificación con Playwright, incluida la salida de un vuelo de prueba. |

**Decisión guiada por criterio propio:** la pregunta sobre microservicios no fue un error de la IA. Sirvió para forzar una comparación explícita y dejar documentado por qué un monolito es la opción correcta para este problema.

## 5. Verificación realizada

- **Pruebas unitarias del backend:** `npm test`, 87 pruebas que pasan (ver [architecture.md](architecture.md#6-pruebas)).
- **Backend:** pruebas con peticiones reales (`fetch`):
  - dos clientes compitiendo por el mismo asiento: uno recibe `200` y el otro `409`;
  - confirmación todo o nada;
  - vencimiento de bloqueos con evento `seat.released`;
  - vuelo cancelado rechaza reservas.
- **Frontend:** pruebas end-to-end con Playwright y **dos navegadores simultáneos**:
  - el bloqueo se ve en el otro cliente al instante;
  - un asiento ocupado no se puede tomar;
  - el badge de estado cambia en vivo;
  - un retraso muestra la nueva hora en la búsqueda, el mapa y el dashboard; una cancelación libera los asientos en compra y avisa con el motivo; un vuelo que sale desaparece de la búsqueda y del dashboard;
  - se emite el boleto;
  - el bloqueo vence con aviso;
  - al reconectar, la app se resincroniza y el indicador cambia.
- **Build de producción** de ambos proyectos sin errores.

## 6. Impacto y tiempo ahorrado

| Aspecto | Impacto |
| --- | --- |
| **Tiempo** | Desarrollo completo (backend, frontend, pruebas y documentación) en aproximadamente **1 día de trabajo**. Estimo que sin IA habría tomado **3 a 4 días** para el mismo alcance y nivel de detalle. |
| **Código repetitivo** | DTOs, mappers, controladores, configuración de Tailwind y de Socket.io tipado: la mayor parte del ahorro. |
| **Revisión de casos límite** | Preguntar "¿qué pasa si…?" a la IA y pedirle revisar historia por historia encontró los errores 2, 3 y 4 antes de entregar. |
| **Pruebas** | Las 87 pruebas automatizadas y los scripts de Playwright con dos navegadores habrían sido costosos de escribir a mano para un prototipo. Las pruebas unitarias encontraron los errores 15 y 16. |
| **Límite** | La IA no reemplaza el criterio: varios de sus primeros resultados eran incorrectos (sección 4). Todo el código se revisó, se ejecutó y se puede explicar línea por línea. |
