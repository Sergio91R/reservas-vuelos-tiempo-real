export interface PassengerInfo {
  fullName: string;
  email: string;
}

/** Datos de pago ficticios: nunca se procesa un pago real. */
export interface FakePaymentInfo {
  cardHolder: string;
  cardNumberLast4: string;
}

export interface ReservationProps {
  id: string;
  reservationCode: string;
  flightId: string;
  seatIds: string[];
  passenger: PassengerInfo;
  payment: FakePaymentInfo;
  createdAt?: Date;
}

export interface ReservationSnapshot {
  id: string;
  reservationCode: string;
  flightId: string;
  seatIds: string[];
  passenger: PassengerInfo;
  payment: FakePaymentInfo;
  createdAt: string;
}

/**
 * Reservation es inmutable una vez creada: representa el boleto ya
 * confirmado. No tiene reglas de mutación porque toda la lógica de
 * concurrencia/validación ocurre antes, sobre Flight/Seat.
 */
export class Reservation {
  readonly id: string;
  readonly reservationCode: string;
  readonly flightId: string;
  readonly seatIds: string[];
  readonly passenger: PassengerInfo;
  readonly payment: FakePaymentInfo;
  readonly createdAt: Date;

  constructor(props: ReservationProps) {
    this.id = props.id;
    this.reservationCode = props.reservationCode;
    this.flightId = props.flightId;
    this.seatIds = props.seatIds;
    this.passenger = props.passenger;
    this.payment = props.payment;
    this.createdAt = props.createdAt ?? new Date();
  }

  toSnapshot(): ReservationSnapshot {
    return {
      id: this.id,
      reservationCode: this.reservationCode,
      flightId: this.flightId,
      seatIds: this.seatIds,
      passenger: this.passenger,
      payment: this.payment,
      createdAt: this.createdAt.toISOString(),
    };
  }
}
