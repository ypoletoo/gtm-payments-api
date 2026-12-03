export enum PaymentMethod {
  PIX = 'pix',
  CREDIT_CARD = 'credit_card',
}

export function canCapture(method: PaymentMethod): boolean {
  return method === PaymentMethod.CREDIT_CARD;
}
