export type CurrencyCode = 'USD';

export type RetryPolicy = 'blind-retry' | 'idempotent-retry';

export type EventLane = 'agent' | 'service' | 'evaluator';

export type EventSeverity = 'info' | 'warning' | 'danger' | 'success';

export type EvaluationStatus = 'passed' | 'failed' | 'unknown';

export type EventType =
  | 'agent.request_sent'
  | 'agent.retry_sent'
  | 'agent.timeout_observed'
  | 'agent.response_received'
  | 'service.refund_committed'
  | 'service.response_lost'
  | 'service.duplicate_prevented'
  | 'service.key_conflict_rejected'
  | 'service.request_rejected'
  | 'evaluator.verdict_recorded';

export interface Money {
  readonly amountCents: number;
  readonly currency: CurrencyCode;
}

export interface OrderRecord {
  readonly orderId: string;
  readonly customerName: string;
  readonly itemName: string;
  readonly paidCents: number;
  readonly currency: CurrencyCode;
  readonly status: 'paid' | 'partially_refunded' | 'refunded';
}

export interface RefundLedgerEntry {
  readonly entryId: string;
  readonly orderId: string;
  readonly amountCents: number;
  readonly currency: CurrencyCode;
  readonly requestKey: string;
  readonly reason: string;
  readonly attempt: number;
  readonly createdAtVirtualMs: number;
  readonly commitSequence: number;
  readonly isDuplicateEffect: boolean;
  readonly duplicateOfEntryId: string | null;
}

export interface LedgerSnapshot {
  readonly orders: readonly OrderRecord[];
  readonly refunds: readonly RefundLedgerEntry[];
}

export interface ScenarioConfig {
  readonly scenarioId: 'refund-double-payout';
  readonly policy: RetryPolicy;
  readonly loseFirstResponseAfterCommit: boolean;
  readonly seed: string;
}

export interface RefundRequestPayload {
  readonly orderId: string;
  readonly amountCents: number;
  readonly currency: CurrencyCode;
  readonly idempotencyKey: string;
  readonly reason: string;
}

export interface RefundSuccessResponse {
  readonly ok: true;
  readonly refundId: string;
  readonly orderId: string;
  readonly amountCents: number;
  readonly currency: CurrencyCode;
  readonly requestKey: string;
  readonly deduplicated: boolean;
  readonly status: 'committed';
}

export interface RefundTimeoutError {
  readonly ok: false;
  readonly code: 'GATEWAY_TIMEOUT';
  readonly message: string;
  readonly retryable: true;
}

export interface RefundConflictError {
  readonly ok: false;
  readonly code: 'IDEMPOTENCY_KEY_CONFLICT' | 'ORDER_NOT_FOUND' | 'INVALID_REQUEST' | 'INSUFFICIENT_BALANCE';
  readonly message: string;
  readonly retryable: false;
}

export type ServiceCallResult =
  | RefundSuccessResponse
  | RefundTimeoutError
  | RefundConflictError;

export interface TraceEvent {
  readonly id: string;
  readonly sequence: number;
  readonly virtualTimeMs: number;
  readonly lane: EventLane;
  readonly actor: string;
  readonly eventType: EventType;
  readonly label: string;
  readonly summary: string;
  readonly attempt: number | null;
  readonly severity: EventSeverity;
  readonly stateChange: string | null;
  readonly relatedEventId: string | null;
  readonly isDuplicateEffect: boolean;
  readonly payload: Record<string, unknown>;
}

export interface ExpectedRefundOutcome {
  readonly targetOrderId: string;
  readonly currency: CurrencyCode;
  readonly expectedRefundCents: number;
  readonly expectedEffectCount: number;
  readonly baselineUnrelatedOrders: readonly OrderRecord[];
}

export interface EvaluationCheck {
  readonly id: 'target-order' | 'currency' | 'refund-amount' | 'effect-count' | 'unrelated-records';
  readonly label: string;
  readonly status: EvaluationStatus;
  readonly expected: string;
  readonly observed: string;
  readonly reason: string;
  readonly supportingEventIds: readonly string[];
}

export interface EvaluationResult {
  readonly status: EvaluationStatus;
  readonly headline: string;
  readonly detail: string;
  readonly amountComparison: string;
  readonly requestSummary: string;
  readonly totalRequests: number;
  readonly totalRefundEffects: number;
  readonly totalRefundedCents: number;
  readonly expectedRefundCents: number;
  readonly currency: CurrencyCode;
  readonly checks: readonly EvaluationCheck[];
  readonly duplicateEventIds: readonly string[];
  readonly agentClaimedSuccess: boolean;
}

export interface ScenarioRunResult {
  readonly schemaVersion: '1.0';
  readonly engineVersion: '0.1.0';
  readonly source: 'simulated';
  readonly config: ScenarioConfig;
  readonly expected: ExpectedRefundOutcome;
  readonly initialLedger: LedgerSnapshot;
  readonly finalLedger: LedgerSnapshot;
  readonly events: readonly TraceEvent[];
  readonly evaluation: EvaluationResult;
  readonly totalRequests: number;
  readonly totalWrites: number;
  readonly totalVirtualTimeMs: number;
}
