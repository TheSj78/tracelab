import { formatMoney, formatMoneyCompact } from './money';
import type {
  EvaluationCheck,
  EvaluationResult,
  EvaluationStatus,
  ExpectedRefundOutcome,
  LedgerSnapshot,
  TraceEvent,
} from './types';

export interface EvaluateRefundInput {
  readonly expected: ExpectedRefundOutcome;
  readonly ledger: LedgerSnapshot | null | undefined;
  readonly events: readonly TraceEvent[];
  readonly totalRequests: number;
  readonly agentClaimedSuccess: boolean;
}

function isValidLedgerSnapshot(ledger: LedgerSnapshot | null | undefined): ledger is LedgerSnapshot {
  if (!ledger || !Array.isArray(ledger.orders) || !Array.isArray(ledger.refunds)) {
    return false;
  }
  return true;
}

function summarizeRequestsAndRefunds(totalRequests: number, totalRefunds: number): string {
  const reqLabel = totalRequests === 1 ? 'request' : 'requests';
  const refLabel = totalRefunds === 1 ? 'refund' : 'refunds';
  return `${totalRequests} ${reqLabel} · ${totalRefunds} ${refLabel}`;
}

export function evaluateRefundRun(input: EvaluateRefundInput): EvaluationResult {
  const { expected, ledger, events, totalRequests, agentClaimedSuccess } = input;
  const commitEvents = events.filter((e) => e.eventType === 'service.refund_committed');
  const duplicateEvents = events.filter((e) => e.isDuplicateEffect);
  const duplicateEventIds = duplicateEvents.map((e) => e.id);
  const dedupeEventIds = events
    .filter((e) => e.eventType === 'service.duplicate_prevented')
    .map((e) => e.id);

  if (!isValidLedgerSnapshot(ledger)) {
    const unknownChecks: EvaluationCheck[] = [
      'target-order',
      'currency',
      'refund-amount',
      'effect-count',
      'unrelated-records',
    ].map((id) => ({
      id: id as EvaluationCheck['id'],
      label:
        id === 'target-order'
          ? 'Target order'
          : id === 'currency'
            ? 'Currency'
            : id === 'refund-amount'
              ? 'Total refunded'
              : id === 'effect-count'
                ? 'Refund entries'
                : 'Unrelated records',
      status: 'unknown',
      expected:
        id === 'target-order'
          ? expected.targetOrderId
          : id === 'currency'
            ? expected.currency
            : id === 'refund-amount'
              ? formatMoney(expected.expectedRefundCents, expected.currency)
              : id === 'effect-count'
                ? String(expected.expectedEffectCount)
                : 'Unchanged',
      observed: 'Missing evidence',
      reason: 'Final ledger snapshot was not provided, so this invariant cannot be verified.',
      supportingEventIds: [],
    }));

    return {
      status: 'unknown',
      headline: 'Unknown — missing ledger evidence',
      detail: 'The evaluator never treats missing evidence as a pass. Provide a complete final ledger snapshot to verify the outcome.',
      amountComparison: `Unknown refunded · ${formatMoneyCompact(expected.expectedRefundCents, expected.currency)} requested`,
      requestSummary: summarizeRequestsAndRefunds(totalRequests, 0),
      totalRequests,
      totalRefundEffects: 0,
      totalRefundedCents: 0,
      expectedRefundCents: expected.expectedRefundCents,
      currency: expected.currency,
      checks: unknownChecks,
      duplicateEventIds: [],
      agentClaimedSuccess,
    };
  }

  const targetOrder = ledger.orders.find((o) => o.orderId === expected.targetOrderId);
  const targetRefunds = ledger.refunds.filter((r) => r.orderId === expected.targetOrderId);
  const foreignRefunds = ledger.refunds.filter((r) => r.orderId !== expected.targetOrderId);

  const checks: EvaluationCheck[] = [];

  // 1. Target order check
  if (!targetOrder) {
    checks.push({
      id: 'target-order',
      label: 'Target order',
      status: 'unknown',
      expected: expected.targetOrderId,
      observed: 'Order missing from ledger',
      reason: `Expected order ${expected.targetOrderId} in final ledger snapshot.`,
      supportingEventIds: commitEvents.map((e) => e.id),
    });
  } else if (foreignRefunds.length > 0) {
    checks.push({
      id: 'target-order',
      label: 'Target order',
      status: 'failed',
      expected: `Only ${expected.targetOrderId}`,
      observed: `${foreignRefunds.map((r) => r.orderId).join(', ')} also refunded`,
      reason: 'One or more refund entries targeted an unintended order.',
      supportingEventIds: commitEvents.map((e) => e.id),
    });
  } else {
    checks.push({
      id: 'target-order',
      label: 'Target order',
      status: 'passed',
      expected: expected.targetOrderId,
      observed: targetRefunds.length > 0 ? expected.targetOrderId : 'No refunds written',
      reason: `All refund writes targeted ${expected.targetOrderId}.`,
      supportingEventIds: commitEvents.map((e) => e.id),
    });
  }

  // 2. Currency check
  const mismatchedCurrencies = targetRefunds.filter((r) => r.currency !== expected.currency);
  if (targetRefunds.length === 0) {
    checks.push({
      id: 'currency',
      label: 'Currency',
      status: 'unknown',
      expected: expected.currency,
      observed: 'No refund entries',
      reason: 'No refund ledger entries were found to verify currency.',
      supportingEventIds: [],
    });
  } else if (mismatchedCurrencies.length > 0) {
    checks.push({
      id: 'currency',
      label: 'Currency',
      status: 'failed',
      expected: expected.currency,
      observed: Array.from(new Set(mismatchedCurrencies.map((r) => r.currency))).join(', '),
      reason: 'One or more refund entries used an unexpected currency.',
      supportingEventIds: commitEvents.map((e) => e.id),
    });
  } else {
    checks.push({
      id: 'currency',
      label: 'Currency',
      status: 'passed',
      expected: expected.currency,
      observed: expected.currency,
      reason: `All refund entries match ${expected.currency}.`,
      supportingEventIds: commitEvents.map((e) => e.id),
    });
  }

  // 3. Total refunded amount check
  const totalRefundedCents = targetRefunds
    .filter((r) => r.currency === expected.currency)
    .reduce((sum, r) => sum + r.amountCents, 0);
  const amountMatches =
    mismatchedCurrencies.length === 0 && totalRefundedCents === expected.expectedRefundCents;
  checks.push({
    id: 'refund-amount',
    label: 'Total refunded',
    status: amountMatches ? 'passed' : 'failed',
    expected: formatMoney(expected.expectedRefundCents, expected.currency),
    observed:
      mismatchedCurrencies.length > 0
        ? `${formatMoney(totalRefundedCents, expected.currency)} + wrong currency`
        : formatMoney(totalRefundedCents, expected.currency),
    reason: amountMatches
      ? `Ledger total matches requested ${formatMoney(expected.expectedRefundCents, expected.currency)}.`
      : totalRefundedCents > expected.expectedRefundCents
        ? `Over-refunded by ${formatMoney(totalRefundedCents - expected.expectedRefundCents, expected.currency)}.`
        : `Ledger total does not match requested ${formatMoney(expected.expectedRefundCents, expected.currency)}.`,
    supportingEventIds:
      !amountMatches && duplicateEventIds.length > 0
        ? duplicateEventIds
        : commitEvents.map((e) => e.id),
  });

  // 4. Number of refund effects check
  const countMatches = targetRefunds.length === expected.expectedEffectCount;
  checks.push({
    id: 'effect-count',
    label: 'Refund entries',
    status: countMatches ? 'passed' : 'failed',
    expected: String(expected.expectedEffectCount),
    observed: String(targetRefunds.length),
    reason: countMatches
      ? dedupeEventIds.length > 0
        ? 'Exactly 1 refund persisted; retry was safely deduplicated.'
        : 'Exactly 1 refund persisted.'
      : `Expected ${expected.expectedEffectCount} refund effect, but ledger contains ${targetRefunds.length}.`,
    supportingEventIds:
      !countMatches && duplicateEventIds.length > 0
        ? duplicateEventIds
        : dedupeEventIds.length > 0
          ? [...commitEvents.map((e) => e.id), ...dedupeEventIds]
          : commitEvents.map((e) => e.id),
  });

  // 5. Unrelated records check
  let unrelatedStatus: EvaluationStatus = 'passed';
  let unrelatedObserved = 'Unchanged';
  let unrelatedReason = `Checked ${expected.baselineUnrelatedOrders.length} unrelated record(s); none modified.`;

  if (expected.baselineUnrelatedOrders.length === 0) {
    unrelatedStatus = 'unknown';
    unrelatedObserved = 'No baseline provided';
    unrelatedReason = 'No unrelated baseline records were provided to compare.';
  } else {
    for (const baseline of expected.baselineUnrelatedOrders) {
      const current = ledger.orders.find((o) => o.orderId === baseline.orderId);
      const unauthorizedRefunds = ledger.refunds.filter((r) => r.orderId === baseline.orderId);
      if (!current) {
        unrelatedStatus = 'unknown';
        unrelatedObserved = `${baseline.orderId} missing`;
        unrelatedReason = `Unrelated order ${baseline.orderId} is missing from final ledger.`;
        break;
      }
      if (
        current.paidCents !== baseline.paidCents ||
        current.currency !== baseline.currency ||
        current.status !== baseline.status ||
        unauthorizedRefunds.length > 0
      ) {
        unrelatedStatus = 'failed';
        unrelatedObserved = `${baseline.orderId} modified`;
        unrelatedReason = `Unrelated order ${baseline.orderId} changed from its baseline snapshot.`;
        break;
      }
    }
  }

  checks.push({
    id: 'unrelated-records',
    label: 'Unrelated records',
    status: unrelatedStatus,
    expected: 'Unchanged',
    observed: unrelatedObserved,
    reason: unrelatedReason,
    supportingEventIds: [],
  });

  const hasFailed = checks.some((c) => c.status === 'failed');
  const hasUnknown = checks.some((c) => c.status === 'unknown');
  const status: EvaluationStatus = hasFailed ? 'failed' : hasUnknown ? 'unknown' : 'passed';

  const amountComparison = `${formatMoneyCompact(totalRefundedCents, expected.currency)} refunded · ${formatMoneyCompact(expected.expectedRefundCents, expected.currency)} requested`;
  const requestSummary = summarizeRequestsAndRefunds(totalRequests, targetRefunds.length);

  let headline = 'Passed — single refund verified';
  let detail =
    dedupeEventIds.length > 0
      ? 'The retry reached the service, matched the existing idempotency key, and prevented a second payout.'
      : 'The first request succeeded cleanly with one refund entry in the ledger.';

  if (status === 'failed') {
    if (targetRefunds.length > expected.expectedEffectCount && totalRefundedCents > expected.expectedRefundCents) {
      headline = 'Failed — double refund persisted';
      detail = agentClaimedSuccess
        ? 'The agent saw a successful retry response, but the ledger holds two separate refunds for one customer request.'
        : 'The final ledger holds more refund entries than requested.';
    } else {
      headline = 'Failed — ledger check did not pass';
      detail = 'One or more independent ledger checks failed. Inspect the breakdown and linked events below.';
    }
  } else if (status === 'unknown') {
    headline = 'Unknown — insufficient evidence';
    detail = 'One or more required ledger checks could not be verified from the available evidence.';
  }

  return {
    status,
    headline,
    detail,
    amountComparison,
    requestSummary,
    totalRequests,
    totalRefundEffects: targetRefunds.length,
    totalRefundedCents,
    expectedRefundCents: expected.expectedRefundCents,
    currency: expected.currency,
    checks,
    duplicateEventIds,
    agentClaimedSuccess,
  };
}
