import type { CurrencyCode } from './types';

export function assertIntegerCents(amountCents: number, label = 'amountCents'): void {
  if (!Number.isSafeInteger(amountCents)) {
    throw new Error(`${label} must be a safe integer count of cents; received ${String(amountCents)}`);
  }
}

export function formatMoney(amountCents: number, currency: CurrencyCode = 'USD'): string {
  assertIntegerCents(amountCents);
  const sign = amountCents < 0 ? '-' : '';
  const abs = Math.abs(amountCents);
  const dollars = Math.floor(abs / 100);
  const cents = abs % 100;
  const symbol = currency === 'USD' ? '$' : `${currency} `;
  const formattedDollars = dollars.toLocaleString('en-US');
  return `${sign}${symbol}${formattedDollars}.${String(cents).padStart(2, '0')}`;
}

export function formatMoneyCompact(amountCents: number, currency: CurrencyCode = 'USD'): string {
  assertIntegerCents(amountCents);
  const abs = Math.abs(amountCents);
  if (abs % 100 === 0) {
    const sign = amountCents < 0 ? '-' : '';
    const dollars = abs / 100;
    const symbol = currency === 'USD' ? '$' : `${currency} `;
    return `${sign}${symbol}${dollars.toLocaleString('en-US')}`;
  }
  return formatMoney(amountCents, currency);
}
