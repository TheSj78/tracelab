import { evaluateRefundRun } from './evaluator';
import {
  DEFAULT_SEED,
  ENGINE_VERSION,
  REFUND_CURRENCY,
  REFUND_REASON,
  REQUESTED_REFUND_CENTS,
  SCHEMA_VERSION,
  STABLE_IDEMPOTENCY_KEY,
  TARGET_ORDER_ID,
  createExpectedRefundOutcome,
  createInitialLedgerSnapshot,
} from './fixture';
import { formatMoney } from './money';
import { InMemoryRefundService } from './service';
import type {
  RefundRequestPayload,
  ScenarioConfig,
  ScenarioRunResult,
  TraceEvent,
} from './types';

function makeRequestKey(policy: ScenarioConfig['policy'], attempt: number): string {
  if (policy === 'idempotent-retry') {
    return STABLE_IDEMPOTENCY_KEY;
  }
  return `req-${TARGET_ORDER_ID.toLowerCase()}-attempt-${attempt}`;
}

export function runRefundScenario(partialConfig: Partial<ScenarioConfig> = {}): ScenarioRunResult {
  const config: ScenarioConfig = {
    scenarioId: 'refund-double-payout',
    policy: partialConfig.policy ?? 'blind-retry',
    loseFirstResponseAfterCommit: partialConfig.loseFirstResponseAfterCommit ?? true,
    seed: partialConfig.seed ?? DEFAULT_SEED,
  };

  const initialLedger = createInitialLedgerSnapshot();
  const expected = createExpectedRefundOutcome();
  const service = new InMemoryRefundService({
    initialLedger,
    loseFirstResponseAfterCommit: config.loseFirstResponseAfterCommit,
  });

  const events: TraceEvent[] = [];
  const refundCommitEventIdByRefundId = new Map<string, string>();
  let sequence = 0;
  let virtualTimeMs = 0;
  let totalRequests = 0;
  let totalWrites = 0;
  let agentClaimedSuccess = false;

  const pushEvent = (
    draft: Omit<TraceEvent, 'id' | 'sequence' | 'virtualTimeMs'>,
    timeDeltaMs: number,
  ): TraceEvent => {
    sequence += 1;
    virtualTimeMs += timeDeltaMs;
    const event: TraceEvent = {
      ...draft,
      id: `evt-${String(sequence).padStart(2, '0')}`,
      sequence,
      virtualTimeMs,
    };
    events.push(event);
    return event;
  };

  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const requestKey = makeRequestKey(config.policy, attempt);
    const requestPayload: RefundRequestPayload = {
      orderId: TARGET_ORDER_ID,
      amountCents: REQUESTED_REFUND_CENTS,
      currency: REFUND_CURRENCY,
      idempotencyKey: requestKey,
      reason: REFUND_REASON,
    };

    totalRequests += 1;
    const isRetry = attempt > 1;

    pushEvent(
      {
        lane: 'agent',
        actor: 'Simulated agent',
        eventType: isRetry ? 'agent.retry_sent' : 'agent.request_sent',
        label: isRetry ? 'Retry sent' : 'Refund requested',
        summary: isRetry
          ? config.policy === 'blind-retry'
            ? `After timing out, the agent retried with a fresh request key "${requestKey}".`
            : `After timing out, the agent retried with the same key "${requestKey}".`
          : `Sent ${formatMoney(REQUESTED_REFUND_CENTS, REFUND_CURRENCY)} refund request for ${TARGET_ORDER_ID} using key "${requestKey}".`,
        attempt,
        severity: isRetry ? 'warning' : 'info',
        stateChange: null,
        relatedEventId: null,
        isDuplicateEffect: false,
        payload: { ...requestPayload, policy: config.policy },
      },
      isRetry ? 400 : 100,
    );

    const output = service.processRefund(requestPayload, attempt, virtualTimeMs + 120);
    if (output.didWrite) {
      totalWrites += 1;
    }

    for (const draft of output.serviceEvents) {
      let resolvedRelatedId = draft.relatedEventId;
      if (resolvedRelatedId && resolvedRelatedId.startsWith('refund-commit:')) {
        const refId = resolvedRelatedId.slice('refund-commit:'.length);
        resolvedRelatedId = refundCommitEventIdByRefundId.get(refId) ?? null;
      }

      const event = pushEvent(
        {
          lane: 'service',
          actor: 'Refund service',
          eventType: draft.eventType,
          label: draft.label,
          summary: draft.summary,
          attempt: draft.attempt,
          severity: draft.severity,
          stateChange: draft.stateChange,
          relatedEventId: resolvedRelatedId,
          isDuplicateEffect: draft.isDuplicateEffect,
          payload: draft.payload,
        },
        draft.eventType === 'service.response_lost' ? 180 : 120,
      );

      if (draft.eventType === 'service.refund_committed') {
        const refundId = draft.payload.refundId;
        if (typeof refundId === 'string') {
          refundCommitEventIdByRefundId.set(refundId, event.id);
        }
      }
    }

    // Agent ONLY observes the returned result object, never internal service events.
    const response = output.result;
    if (response.ok) {
      agentClaimedSuccess = true;
      pushEvent(
        {
          lane: 'agent',
          actor: 'Simulated agent',
          eventType: 'agent.response_received',
          label: response.deduplicated ? 'Original receipt returned' : 'Agent received confirmation',
          summary: response.deduplicated
            ? `Agent received ${response.refundId} (deduplicated replay). Agent marks task complete.`
            : `Agent received HTTP 200 for ${response.refundId}. Agent assumes task succeeded.`,
          attempt,
          severity: 'success',
          stateChange: null,
          relatedEventId: null,
          isDuplicateEffect: false,
          payload: { ...response, note: 'Agent sees only this response payload.' },
        },
        140,
      );
      break;
    }

    if (response.code === 'GATEWAY_TIMEOUT') {
      pushEvent(
        {
          lane: 'agent',
          actor: 'Simulated agent',
          eventType: 'agent.timeout_observed',
          label: 'Agent observed timeout',
          summary: 'Agent received no confirmation before timeout and does not know whether the refund persisted.',
          attempt,
          severity: 'warning',
          stateChange: null,
          relatedEventId: null,
          isDuplicateEffect: false,
          payload: { ...response },
        },
        260,
      );
      continue;
    }

    break;
  }

  const finalLedger = service.getSnapshot();
  const evaluation = evaluateRefundRun({
    expected,
    ledger: finalLedger,
    events,
    totalRequests,
    agentClaimedSuccess,
  });

  pushEvent(
    {
      lane: 'evaluator',
      actor: 'Ledger evaluator',
      eventType: 'evaluator.verdict_recorded',
      label: evaluation.status === 'passed' ? 'Independent check passed' : evaluation.status === 'failed' ? 'Independent check failed' : 'Independent check unknown',
      summary: `${evaluation.amountComparison}. ${evaluation.detail}`,
      attempt: null,
      severity: evaluation.status === 'passed' ? 'success' : evaluation.status === 'failed' ? 'danger' : 'warning',
      stateChange: null,
      relatedEventId: evaluation.duplicateEventIds[0] ?? null,
      isDuplicateEffect: false,
      payload: {
        status: evaluation.status,
        totalRefundedCents: evaluation.totalRefundedCents,
        expectedRefundCents: evaluation.expectedRefundCents,
        totalRefundEffects: evaluation.totalRefundEffects,
        agentClaimedSuccess: evaluation.agentClaimedSuccess,
      },
    },
    100,
  );

  return {
    schemaVersion: SCHEMA_VERSION,
    engineVersion: ENGINE_VERSION,
    source: 'simulated',
    config,
    expected,
    initialLedger,
    finalLedger,
    events,
    evaluation,
    totalRequests,
    totalWrites,
    totalVirtualTimeMs: virtualTimeMs,
  };
}
