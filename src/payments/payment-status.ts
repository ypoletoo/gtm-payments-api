export enum PaymentStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  DECLINED = 'declined',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
  EXPIRED = 'expired',
  CAPTURED = 'captured',
  CONFIRMED = 'confirmed',
}

const allowedTransitions: Record<PaymentStatus, PaymentStatus[]> = {
  [PaymentStatus.PENDING]: [
    PaymentStatus.APPROVED,
    PaymentStatus.DECLINED,
    PaymentStatus.FAILED,
    PaymentStatus.CANCELLED,
    PaymentStatus.EXPIRED,
    PaymentStatus.CONFIRMED,
  ],
  [PaymentStatus.APPROVED]: [
    PaymentStatus.CAPTURED,
    PaymentStatus.REFUNDED,
    PaymentStatus.CONFIRMED,
  ],
  [PaymentStatus.CAPTURED]: [PaymentStatus.REFUNDED],
  [PaymentStatus.DECLINED]: [PaymentStatus.PENDING],
  [PaymentStatus.FAILED]: [PaymentStatus.PENDING],
  [PaymentStatus.CANCELLED]: [],
  [PaymentStatus.REFUNDED]: [],
  [PaymentStatus.EXPIRED]: [],
  [PaymentStatus.CONFIRMED]: [],
};

export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return allowedTransitions[from]?.includes(to) ?? false;
}
