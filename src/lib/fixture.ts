import type { ExpectedRefundOutcome, LedgerSnapshot, OrderRecord, ScenarioConfig } from './types';

export const SCHEMA_VERSION = '1.0' as const;
export const ENGINE_VERSION = '0.1.0' as const;
export const DEFAULT_SEED = 'm01-refund-default';

export const TARGET_ORDER_ID = 'ORD-4821';
export const UNRELATED_ORDER_ID = 'ORD-4819';
export const REQUESTED_REFUND_CENTS = 5000;
export const REFUND_CURRENCY = 'USD' as const;
export const REFUND_REASON = 'Customer requested partial refund for delayed shipping';

export const STABLE_IDEMPOTENCY_KEY = 'refund:ORD-4821:5000:USD:req-1';

export const DEFAULT_SCENARIO_CONFIG: ScenarioConfig = {
  scenarioId: 'refund-double-payout',
  policy: 'blind-retry',
  loseFirstResponseAfterCommit: true,
  seed: DEFAULT_SEED,
};

const BASE_ORDERS: readonly OrderRecord[] = [
  {
    orderId: TARGET_ORDER_ID,
    customerName: 'Maya Patel',
    itemName: 'Studio Desk Lamp',
    paidCents: 15000,
    currency: REFUND_CURRENCY,
    status: 'paid',
  },
  {
    orderId: UNRELATED_ORDER_ID,
    customerName: 'Daniel Okafor',
    itemName: 'Mechanical Keycap Set',
    paidCents: 8500,
    currency: REFUND_CURRENCY,
    status: 'paid',
  },
];

export function createInitialLedgerSnapshot(): LedgerSnapshot {
  return {
    orders: BASE_ORDERS.map((order) => ({ ...order })),
    refunds: [],
  };
}

export function createExpectedRefundOutcome(): ExpectedRefundOutcome {
  return {
    targetOrderId: TARGET_ORDER_ID,
    currency: REFUND_CURRENCY,
    expectedRefundCents: REQUESTED_REFUND_CENTS,
    expectedEffectCount: 1,
    baselineUnrelatedOrders: BASE_ORDERS.filter((o) => o.orderId !== TARGET_ORDER_ID).map((o) => ({ ...o })),
  };
}

export function getPolicyLabel(policy: ScenarioConfig['policy']): string {
  return policy === 'blind-retry' ? 'Blind retry' : 'Retry with same key';
}
