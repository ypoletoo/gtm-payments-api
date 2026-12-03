import { canCapture, PaymentMethod } from './payment-method';
import { canTransition, PaymentStatus } from './payment-status';

describe('regras de pagamento', () => {
  const allowed = [
    [PaymentStatus.PENDING, PaymentStatus.APPROVED],
    [PaymentStatus.PENDING, PaymentStatus.DECLINED],
    [PaymentStatus.PENDING, PaymentStatus.FAILED],
    [PaymentStatus.PENDING, PaymentStatus.CANCELLED],
    [PaymentStatus.PENDING, PaymentStatus.EXPIRED],
    [PaymentStatus.PENDING, PaymentStatus.CONFIRMED],
    [PaymentStatus.APPROVED, PaymentStatus.CAPTURED],
    [PaymentStatus.APPROVED, PaymentStatus.REFUNDED],
    [PaymentStatus.APPROVED, PaymentStatus.CONFIRMED],
    [PaymentStatus.CAPTURED, PaymentStatus.REFUNDED],
    [PaymentStatus.DECLINED, PaymentStatus.PENDING],
    [PaymentStatus.FAILED, PaymentStatus.PENDING],
  ] as const;

  it.each(allowed)('permite %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it('nega todas as combinações não relacionadas', () => {
    const allowedSet = new Set(allowed.map(([from, to]) => `${from}:${to}`));

    for (const from of Object.values(PaymentStatus)) {
      for (const to of Object.values(PaymentStatus)) {
        if (!allowedSet.has(`${from}:${to}`)) {
          expect(canTransition(from, to)).toBe(false);
        }
      }
    }
  });

  it('permite captura somente com cartão de crédito', () => {
    expect(canCapture(PaymentMethod.CREDIT_CARD)).toBe(true);
    expect(canCapture(PaymentMethod.PIX)).toBe(false);
  });
});
