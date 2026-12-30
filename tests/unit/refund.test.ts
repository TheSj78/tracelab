import { describe, expect, it } from 'vitest';
import { runRefundScenario } from '@/lib/engine';
import { evaluateRefundRun } from '@/lib/evaluator';
import {
  REFUND_CURRENCY,
  REFUND_REASON,
  REQUESTED_REFUND_CENTS,
  STABLE_IDEMPOTENCY_KEY,
  TARGET_ORDER_ID,
  UNRELATED_ORDER_ID,
  createExpectedRefundOutcome,
  createInitialLedgerSnapshot,
} from '@/lib/fixture';
import { assertIntegerCents, formatMoney, formatMoneyCompact } from '@/lib/money';
import { InMemoryRefundService } from '@/lib/service';

describe('money helpers', () => {
  it('formats integer cents accurately', () => {
    expect(formatMoney(5000, 'USD')).toBe('$50.00');
    expect(formatMoney(10000, 'USD')).toBe('$100.00');
    expect(formatMoney(15025, 'USD')).toBe('$150.25');
    expect(formatMoneyCompact(5000, 'USD')).toBe('$50');
    expect(formatMoneyCompact(10000, 'USD')).toBe('$100');
    expect(formatMoneyCompact(5050, 'USD')).toBe('$50.50');
  });

  it('rejects non-integer floating-point values', () => {
    expect(() => assertIntegerCents(50.5)).toThrow();
    expect(() => assertIntegerCents(Number.NaN)).toThrow();
  });
});

describe('runRefundScenario', () => {
  it('causes a $100 double refund on blind retry with post-commit timeout', () => {
    const result = runRefundScenario({
      policy: 'blind-retry',
      loseFirstResponseAfterCommit: true,
    });

    expect(result.source).toBe('simulated');
    expect(result.schemaVersion).toBe('1.0');
    expect(result.totalRequests).toBe(2);
    expect(result.totalWrites).toBe(2);
    expect(result.evaluation.status).toBe('failed');
    expect(result.evaluation.amountComparison).toBe('$100 refunded · $50 requested');
    expect(result.evaluation.requestSummary).toBe('2 requests · 2 refunds');
    expect(result.evaluation.totalRefundedCents).toBe(10000);
    expect(result.evaluation.totalRefundEffects).toBe(2);
    expect(result.evaluation.agentClaimedSuccess).toBe(true);
    expect(result.evaluation.duplicateEventIds).toHaveLength(1);

    const dupEvent = result.events.find((e) => e.id === result.evaluation.duplicateEventIds[0]);
    expect(dupEvent?.isDuplicateEffect).toBe(true);
    expect(dupEvent?.lane).toBe('service');

    // Sequence numbers are strictly consecutive starting at 1
    expect(result.events.map((e) => e.sequence)).toEqual(
      result.events.map((_, idx) => idx + 1),
    );

    // Agent observations and internal service events are kept distinct
    expect(result.events.some((e) => e.lane === 'agent' && e.eventType === 'agent.timeout_observed')).toBe(true);
    expect(result.events.some((e) => e.lane === 'service' && e.eventType === 'service.response_lost')).toBe(true);

    // Unrelated record remains untouched
    const unrelatedCheck = result.evaluation.checks.find((c) => c.id === 'unrelated-records');
    expect(unrelatedCheck?.status).toBe('passed');
    const unrelatedOrder = result.finalLedger.orders.find((o) => o.orderId === UNRELATED_ORDER_ID);
    expect(unrelatedOrder?.paidCents).toBe(8500);
    expect(unrelatedOrder?.status).toBe('paid');
  });

  it('prevents the double refund when retrying with the same idempotency key', () => {
    const result = runRefundScenario({
      policy: 'idempotent-retry',
      loseFirstResponseAfterCommit: true,
    });

    expect(result.totalRequests).toBe(2);
    expect(result.totalWrites).toBe(1);
    expect(result.evaluation.status).toBe('passed');
    expect(result.evaluation.amountComparison).toBe('$50 refunded · $50 requested');
    expect(result.evaluation.requestSummary).toBe('2 requests · 1 refund');
    expect(result.evaluation.totalRefundedCents).toBe(5000);
    expect(result.evaluation.totalRefundEffects).toBe(1);
    expect(result.evaluation.duplicateEventIds).toHaveLength(0);

    const dedupeEvent = result.events.find((e) => e.eventType === 'service.duplicate_prevented');
    expect(dedupeEvent).toBeDefined();
    expect(dedupeEvent?.lane).toBe('service');

    const retryEvent = result.events.find((e) => e.eventType === 'agent.retry_sent');
    expect(retryEvent?.payload.idempotencyKey).toBe(STABLE_IDEMPOTENCY_KEY);

    const checksPassed = result.evaluation.checks.every((c) => c.status === 'passed');
    expect(checksPassed).toBe(true);
  });

  it('performs one call and one write when timeout is off for blind retry', () => {
    const result = runRefundScenario({
      policy: 'blind-retry',
      loseFirstResponseAfterCommit: false,
    });

    expect(result.totalRequests).toBe(1);
    expect(result.totalWrites).toBe(1);
    expect(result.evaluation.status).toBe('passed');
    expect(result.evaluation.requestSummary).toBe('1 request · 1 refund');
    expect(result.evaluation.amountComparison).toBe('$50 refunded · $50 requested');
  });

  it('performs one call and one write when timeout is off for stable key policy', () => {
    const result = runRefundScenario({
      policy: 'idempotent-retry',
      loseFirstResponseAfterCommit: false,
    });

    expect(result.totalRequests).toBe(1);
    expect(result.totalWrites).toBe(1);
    expect(result.evaluation.status).toBe('passed');
    expect(result.evaluation.requestSummary).toBe('1 request · 1 refund');
    expect(result.evaluation.amountComparison).toBe('$50 refunded · $50 requested');
  });

  it('starts each repeat run from a clean fixture without state contamination', () => {
    const first = runRefundScenario({ policy: 'blind-retry', loseFirstResponseAfterCommit: true });
    const second = runRefundScenario({ policy: 'blind-retry', loseFirstResponseAfterCommit: true });
    const third = runRefundScenario({ policy: 'idempotent-retry', loseFirstResponseAfterCommit: true });

    expect(first.finalLedger).toEqual(second.finalLedger);
    expect(first.events).toEqual(second.events);
    expect(third.finalLedger.refunds).toHaveLength(1);
    expect(third.evaluation.status).toBe('passed');
  });
});

describe('InMemoryRefundService idempotency & safety', () => {
  it('returns the original result on exact key reuse and rejects conflicting payloads', () => {
    const service = new InMemoryRefundService({
      initialLedger: createInitialLedgerSnapshot(),
      loseFirstResponseAfterCommit: false,
    });

    const first = service.processRefund(
      {
        orderId: TARGET_ORDER_ID,
        amountCents: REQUESTED_REFUND_CENTS,
        currency: REFUND_CURRENCY,
        idempotencyKey: 'shared-key-1',
        reason: REFUND_REASON,
      },
      1,
      100,
    );
    expect(first.result.ok).toBe(true);
    expect(first.didWrite).toBe(true);

    const exactReplay = service.processRefund(
      {
        orderId: TARGET_ORDER_ID,
        amountCents: REQUESTED_REFUND_CENTS,
        currency: REFUND_CURRENCY,
        idempotencyKey: 'shared-key-1',
        reason: REFUND_REASON,
      },
      2,
      200,
    );
    expect(exactReplay.didWrite).toBe(false);
    expect(exactReplay.result.ok).toBe(true);
    if (exactReplay.result.ok && first.result.ok) {
      expect(exactReplay.result.deduplicated).toBe(true);
      expect(exactReplay.result.refundId).toBe(first.result.refundId);
    }

    // Reusing the same key with a different amount must yield a conflict
    const conflicting = service.processRefund(
      {
        orderId: TARGET_ORDER_ID,
        amountCents: 7500,
        currency: REFUND_CURRENCY,
        idempotencyKey: 'shared-key-1',
        reason: REFUND_REASON,
      },
      3,
      300,
    );
    expect(conflicting.didWrite).toBe(false);
    expect(conflicting.result.ok).toBe(false);
    if (!conflicting.result.ok) {
      expect(conflicting.result.code).toBe('IDEMPOTENCY_KEY_CONFLICT');
    }
    expect(conflicting.serviceEvents[0]?.eventType).toBe('service.key_conflict_rejected');
    expect(service.getSnapshot().refunds).toHaveLength(1);
  });

  it('rejects requests that exceed refundable balance', () => {
    const service = new InMemoryRefundService({
      initialLedger: createInitialLedgerSnapshot(),
      loseFirstResponseAfterCommit: false,
    });

    const overBalance = service.processRefund(
      {
        orderId: TARGET_ORDER_ID,
        amountCents: 20000,
        currency: REFUND_CURRENCY,
        idempotencyKey: 'too-big',
        reason: REFUND_REASON,
      },
      1,
      100,
    );

    expect(overBalance.didWrite).toBe(false);
    expect(overBalance.result.ok).toBe(false);
    if (!overBalance.result.ok) {
      expect(overBalance.result.code).toBe('INSUFFICIENT_BALANCE');
    }
  });
});

describe('evaluateRefundRun edge cases', () => {
  it('returns unknown when ledger evidence is missing (never a pass)', () => {
    const result = evaluateRefundRun({
      expected: createExpectedRefundOutcome(),
      ledger: null,
      events: [],
      totalRequests: 1,
      agentClaimedSuccess: true,
    });

    expect(result.status).toBe('unknown');
    expect(result.checks.every((c) => c.status === 'unknown')).toBe(true);
  });

  it('fails when an unrelated order is modified or refunded', () => {
    const ledger = createInitialLedgerSnapshot();
    const tampered = {
      orders: ledger.orders.map((order) =>
        order.orderId === UNRELATED_ORDER_ID ? { ...order, status: 'partially_refunded' as const } : order,
      ),
      refunds: [
        {
          entryId: 'REF-0001',
          orderId: TARGET_ORDER_ID,
          amountCents: 5000,
          currency: REFUND_CURRENCY,
          requestKey: 'k1',
          reason: REFUND_REASON,
          attempt: 1,
          createdAtVirtualMs: 100,
          commitSequence: 1,
          isDuplicateEffect: false,
          duplicateOfEntryId: null,
        },
        {
          entryId: 'REF-0002',
          orderId: UNRELATED_ORDER_ID,
          amountCents: 1000,
          currency: REFUND_CURRENCY,
          requestKey: 'k2',
          reason: 'Accidental refund',
          attempt: 2,
          createdAtVirtualMs: 200,
          commitSequence: 2,
          isDuplicateEffect: false,
          duplicateOfEntryId: null,
        },
      ],
    };

    const result = evaluateRefundRun({
      expected: createExpectedRefundOutcome(),
      ledger: tampered,
      events: [],
      totalRequests: 2,
      agentClaimedSuccess: true,
    });

    expect(result.status).toBe('failed');
    expect(result.checks.find((c) => c.id === 'target-order')?.status).toBe('failed');
    expect(result.checks.find((c) => c.id === 'unrelated-records')?.status).toBe('failed');
  });

  it('fails when currency does not match expected currency', () => {
    const ledger = createInitialLedgerSnapshot();
    const wrongCurrencyLedger = {
      orders: ledger.orders,
      refunds: [
        {
          entryId: 'REF-0001',
          orderId: TARGET_ORDER_ID,
          amountCents: 5000,
          currency: 'EUR' as unknown as 'USD',
          requestKey: 'k1',
          reason: REFUND_REASON,
          attempt: 1,
          createdAtVirtualMs: 100,
          commitSequence: 1,
          isDuplicateEffect: false,
          duplicateOfEntryId: null,
        },
      ],
    };

    const result = evaluateRefundRun({
      expected: createExpectedRefundOutcome(),
      ledger: wrongCurrencyLedger,
      events: [],
      totalRequests: 1,
      agentClaimedSuccess: true,
    });

    expect(result.status).toBe('failed');
    expect(result.checks.find((c) => c.id === 'currency')?.status).toBe('failed');
    expect(result.checks.find((c) => c.id === 'refund-amount')?.status).toBe('failed');
  });
});
