import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { config, usesDefaultAdminPassword } from './config';
import { buildContainer } from './container';
import { createApp } from './http/app';
import { registerSocketGateway } from './websocket/SocketGateway';
import { TypedIoServer } from './websocket/SocketIoEventPublisher';
import { CLIENT_ID_HEADER } from './http/clientId';

/**
 * Express y Socket.io comparten el MISMO servidor HTTP y puerto: el front
 * solo necesita conocer una URL. Socket.io atiende /socket.io/* y Express
 * el resto.
 */
const httpServer = createServer();

const io: TypedIoServer = new Server(httpServer, {
  cors: { origin: config.corsOrigin, allowedHeaders: [CLIENT_ID_HEADER] },
});

const container = buildContainer(config, io);
const app = createApp({ ...container, corsOrigin: config.corsOrigin });
httpServer.on('request', app);

registerSocketGateway(io);
container.scheduler.runOnce(); // por si algún vuelo ya salió al arrancar
container.scheduler.start();

httpServer.listen(config.port, () => {
  console.log(`[server] API REST   -> http://localhost:${config.port}/api`);
  console.log(`[server] WebSocket  -> ws://localhost:${config.port}`);
  console.log(`[server] CORS para  -> ${config.corsOrigin}`);
  console.log(`[server] Bloqueo de asiento: ${config.seatLockDurationMs / 1000}s, barrido cada ${config.lockSweepIntervalMs / 1000}s`);
  if (usesDefaultAdminPassword(config)) {
    console.warn(`[server] Administrador con la contraseña de demo (usuario "${config.admin.username}"). Define ADMIN_PASSWORD fuera de la demo.`);
  }
});

/** Cierre ordenado (Ctrl+C o el reinicio de `tsx watch`). */
function shutdown(signal: string): void {
  console.log(`[server] ${signal} recibido, cerrando...`);
  container.scheduler.stop();
  io.close(); // cierra también httpServer
  setTimeout(() => process.exit(0), 1000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
