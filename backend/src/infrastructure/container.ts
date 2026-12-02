import { AppConfig } from './config';
import { InMemoryFlightRepository, InMemoryReservationRepository, buildSeedFlights } from './persistence';
import { CryptoIdGenerator } from './ids/CryptoIdGenerator';
import { SocketIoEventPublisher, TypedIoServer } from './websocket/SocketIoEventPublisher';
import { FlightController } from './http/controllers/FlightController';
import { ReservationController } from './http/controllers/ReservationController';
import { IntervalJob } from './scheduler/IntervalJob';
import { AdminController } from './http/controllers/AdminController';
import { AdminAuthService } from './http/auth/AdminAuthService';
import {
  CloseDepartedFlightsUseCase,
  ConfirmReservationUseCase,
  GetFlightOccupancyUseCase,
  GetFlightUseCase,
  LockSeatUseCase,
  ReleaseExpiredLocksUseCase,
  ReleaseSeatUseCase,
  SearchFlightsUseCase,
  UpdateFlightStatusUseCase,
} from '../application/use-cases';

/**
 * Composition Root: el ÚNICO lugar que conoce las implementaciones
 * concretas y las conecta con los casos de uso (inyección de dependencias
 * manual, sin framework). Para cambiar la persistencia en memoria por una
 * base de datos, solo se toca este archivo.
 */
export function buildContainer(config: AppConfig, io: TypedIoServer) {
  // Adaptadores (implementaciones de los ports)
  const flightRepository = new InMemoryFlightRepository(buildSeedFlights());
  const reservationRepository = new InMemoryReservationRepository();
  const eventPublisher = new SocketIoEventPublisher(io);
  const idGenerator = new CryptoIdGenerator();

  // Casos de uso
  const getFlight = new GetFlightUseCase(flightRepository);
  const useCases = {
    searchFlights: new SearchFlightsUseCase(flightRepository),
    getFlight,
    getOccupancy: new GetFlightOccupancyUseCase(flightRepository),
    updateFlightStatus: new UpdateFlightStatusUseCase(flightRepository, eventPublisher),
    lockSeat: new LockSeatUseCase(flightRepository, eventPublisher, config.seatLockDurationMs),
    releaseSeat: new ReleaseSeatUseCase(flightRepository, eventPublisher),
    confirmReservation: new ConfirmReservationUseCase(flightRepository, reservationRepository, eventPublisher, idGenerator),
    releaseExpiredLocks: new ReleaseExpiredLocksUseCase(flightRepository, eventPublisher),
    closeDepartedFlights: new CloseDepartedFlightsUseCase(flightRepository, eventPublisher),
  };

  const adminAuth = new AdminAuthService(
    { username: config.admin.username, password: config.admin.password },
    config.admin.sessionTtlMs,
  );

  return {
    flightController: new FlightController(useCases.searchFlights, useCases.getFlight),
    adminAuth,
    adminController: new AdminController(
      adminAuth,
      useCases.searchFlights,
      useCases.getOccupancy,
      useCases.updateFlightStatus,
    ),
    reservationController: new ReservationController(
      useCases.lockSeat,
      useCases.releaseSeat,
      useCases.confirmReservation,
      useCases.getFlight,
    ),
    scheduler: new IntervalJob(
      [
        { name: 'liberar bloqueos vencidos', run: () => useCases.releaseExpiredLocks.execute() },
        { name: 'retirar vuelos que ya salieron', run: () => useCases.closeDepartedFlights.execute() },
      ],
      config.lockSweepIntervalMs,
    ),
  };
}
