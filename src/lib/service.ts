import { createInitialLedgerSnapshot } from './fixture';
import { formatMoney } from './money';
import type {
  LedgerSnapshot,
  OrderRecord,
  RefundLedgerEntry,
  RefundRequestPayload,
  RefundSuccessResponse,
  ServiceCallResult,
} from './types';

interface IdempotencyRecord {
  readonly fingerprint: string;
  readonly response: RefundSuccessResponse;
  readonly originalCommitEventId: string;
}

export interface ServiceEventDraft {
  readonly eventType:
    | 'service.refund_committed'
    | 'service.response_lost'
    | 'service.duplicate_prevented'
    | 'service.key_conflict_rejected'
    | 'service.request_rejected';
  readonly label: string;
  readonly summary: string;
  readonly attempt: number;
  readonly severity: 'info' | 'warning' | 'danger' | 'success';
  readonly stateChange: string | null;
  readonly relatedEventId: string | null;
  readonly isDuplicateEffect: boolean;
  readonly payload: Record<string, unknown>;
}

export interface ProcessRefundOutput {
  readonly result: ServiceCallResult;
  readonly serviceEvents: readonly ServiceEventDraft[];
  readonly didWrite: boolean;
}

export interface RefundServiceOptions {
  readonly initialLedger?: LedgerSnapshot;
  readonly loseFirstResponseAfterCommit: boolean;
}

function buildPayloadFingerprint(req: RefundRequestPayload): string {
  return JSON.stringify({
    orderId: req.orderId,
    amountCents: req.amountCents,
    currency: req.currency,
    reason: req.reason,
  });
}

function cloneOrder(order: OrderRecord): OrderRecord {
  return { ...order };
}

function cloneRefund(entry: RefundLedgerEntry): RefundLedgerEntry {
  return { ...entry };
}

export class InMemoryRefundService {
  private readonly orders = new Map<string, OrderRecord>();
  private readonly refunds: RefundLedgerEntry[] = [];
  private readonly idempotencyStore = new Map<string, IdempotencyRecord>();
  private readonly loseFirstResponseAfterCommit: boolean;
  private commitCounter = 0;
  private droppedFirstResponse = false;

  constructor(options: RefundServiceOptions) {
    const source = options.initialLedger ?? createInitialLedgerSnapshot();
    for (const order of source.orders) {
      this.orders.set(order.orderId, cloneOrder(order));
    }
    for (const refund of source.refunds) {
      this.refunds.push(cloneRefund(refund));
    }
    this.commitCounter = this.refunds.length;
    this.loseFirstResponseAfterCommit = options.loseFirstResponseAfterCommit;
  }

  getSnapshot(): LedgerSnapshot {
    return {
      orders: Array.from(this.orders.values(), cloneOrder),
      refunds: this.refunds.map(cloneRefund),
    };
  }

  getRefundedCentsForOrder(orderId: string): number {
    return this.refunds
      .filter((entry) => entry.orderId === orderId)
      .reduce((sum, entry) => sum + entry.amountCents, 0);
  }

  processRefund(
    req: RefundRequestPayload,
    attempt: number,
    virtualTimeMs: number,
  ): ProcessRefundOutput {
    const serviceEvents: ServiceEventDraft[] = [];

    if (!req.idempotencyKey || req.idempotencyKey.trim().length === 0) {
      serviceEvents.push({
        eventType: 'service.request_rejected',
        label: 'Request rejected',
        summary: 'Missing request key; no refund was written.',
        attempt,
        severity: 'danger',
        stateChange: 'No ledger change',
        relatedEventId: null,
        isDuplicateEffect: false,
        payload: { code: 'INVALID_REQUEST', orderId: req.orderId },
      });
      return {
        result: {
          ok: false,
          code: 'INVALID_REQUEST',
          message: 'A non-empty request key is required.',
          retryable: false,
        },
        serviceEvents,
        didWrite: false,
      };
    }

    if (!Number.isSafeInteger(req.amountCents) || req.amountCents <= 0) {
      serviceEvents.push({
        eventType: 'service.request_rejected',
        label: 'Request rejected',
        summary: 'Refund amount must be a positive integer count of cents.',
        attempt,
        severity: 'danger',
        stateChange: 'No ledger change',
        relatedEventId: null,
        isDuplicateEffect: false,
        payload: { code: 'INVALID_REQUEST', amountCents: req.amountCents },
      });
      return {
        result: {
          ok: false,
          code: 'INVALID_REQUEST',
          message: 'Refund amount must be a positive integer count of cents.',
          retryable: false,
        },
        serviceEvents,
        didWrite: false,
      };
    }

    const fingerprint = buildPayloadFingerprint(req);
    const existingRecord = this.idempotencyStore.get(req.idempotencyKey);

    if (existingRecord) {
      if (existingRecord.fingerprint !== fingerprint) {
        serviceEvents.push({
          eventType: 'service.key_conflict_rejected',
          label: 'Conflicting key rejected',
          summary: `Key "${req.idempotencyKey}" was already used with different refund parameters.`,
          attempt,
          severity: 'danger',
          stateChange: 'No ledger change (409 conflict)',
          relatedEventId: existingRecord.originalCommitEventId,
          isDuplicateEffect: false,
          payload: {
            code: 'IDEMPOTENCY_KEY_CONFLICT',
            requestKey: req.idempotencyKey,
            attemptedOrderId: req.orderId,
            attemptedAmountCents: req.amountCents,
            attemptedCurrency: req.currency,
            attemptedReason: req.reason,
          },
        });
        return {
          result: {
            ok: false,
            code: 'IDEMPOTENCY_KEY_CONFLICT',
            message: `Idempotency key "${req.idempotencyKey}" was already used with different parameters.`,
            retryable: false,
          },
          serviceEvents,
          didWrite: false,
        };
      }

      const dedupedResponse: RefundSuccessResponse = {
        ...existingRecord.response,
        deduplicated: true,
      };

      serviceEvents.push({
        eventType: 'service.duplicate_prevented',
        label: 'Duplicate prevented',
        summary: `Reused key matched ${existingRecord.response.refundId}. Returned original result without writing again.`,
        attempt,
        severity: 'success',
        stateChange: 'No ledger change (0 new writes)',
        relatedEventId: existingRecord.originalCommitEventId,
        isDuplicateEffect: false,
        payload: {
          requestKey: req.idempotencyKey,
          originalRefundId: existingRecord.response.refundId,
          amountCents: existingRecord.response.amountCents,
          currency: existingRecord.response.currency,
          deduplicated: true,
        },
      });

      return {
        result: dedupedResponse,
        serviceEvents,
        didWrite: false,
      };
    }

    const order = this.orders.get(req.orderId);
    if (!order) {
      serviceEvents.push({
        eventType: 'service.request_rejected',
        label: 'Order not found',
        summary: `Order ${req.orderId} does not exist; no refund was written.`,
        attempt,
        severity: 'danger',
        stateChange: 'No ledger change',
        relatedEventId: null,
        isDuplicateEffect: false,
        payload: { code: 'ORDER_NOT_FOUND', orderId: req.orderId },
      });
      return {
        result: {
          ok: false,
          code: 'ORDER_NOT_FOUND',
          message: `Order ${req.orderId} was not found.`,
          retryable: false,
        },
        serviceEvents,
        didWrite: false,
      };
    }

    if (order.currency !== req.currency) {
      serviceEvents.push({
        eventType: 'service.request_rejected',
        label: 'Currency mismatch rejected',
        summary: `Order ${order.orderId} is in ${order.currency}, but request used ${req.currency}.`,
        attempt,
        severity: 'danger',
        stateChange: 'No ledger change',
        relatedEventId: null,
        isDuplicateEffect: false,
        payload: {
          code: 'INVALID_REQUEST',
          orderCurrency: order.currency,
          requestedCurrency: req.currency,
        },
      });
      return {
        result: {
          ok: false,
          code: 'INVALID_REQUEST',
          message: `Currency mismatch: expected ${order.currency}, got ${req.currency}.`,
          retryable: false,
        },
        serviceEvents,
        didWrite: false,
      };
    }

    const alreadyRefundedCents = this.getRefundedCentsForOrder(order.orderId);
    const remainingCents = order.paidCents - alreadyRefundedCents;
    if (req.amountCents > remainingCents) {
      serviceEvents.push({
        eventType: 'service.request_rejected',
        label: 'Insufficient balance',
        summary: `Requested ${formatMoney(req.amountCents, req.currency)} exceeds remaining ${formatMoney(remainingCents, order.currency)}.`,
        attempt,
        severity: 'danger',
        stateChange: 'No ledger change',
        relatedEventId: null,
        isDuplicateEffect: false,
        payload: {
          code: 'INSUFFICIENT_BALANCE',
          remainingCents,
          requestedCents: req.amountCents,
        },
      });
      return {
        result: {
          ok: false,
          code: 'INSUFFICIENT_BALANCE',
          message: `Insufficient refundable balance on ${order.orderId}.`,
          retryable: false,
        },
        serviceEvents,
        didWrite: false,
      };
    }

    const priorOrderRefunds = this.refunds.filter((entry) => entry.orderId === order.orderId);
    const duplicateOf = priorOrderRefunds[0] ?? null;
    const isDuplicateEffect = priorOrderRefunds.length > 0;

    this.commitCounter += 1;
    const refundId = `REF-${String(this.commitCounter).padStart(4, '0')}`;
    const entry: RefundLedgerEntry = {
      entryId: refundId,
      orderId: order.orderId,
      amountCents: req.amountCents,
      currency: req.currency,
      requestKey: req.idempotencyKey,
      reason: req.reason,
      attempt,
      createdAtVirtualMs: virtualTimeMs,
      commitSequence: this.commitCounter,
      isDuplicateEffect,
      duplicateOfEntryId: duplicateOf ? duplicateOf.entryId : null,
    };

    this.refunds.push(entry);

    const newTotalRefunded = alreadyRefundedCents + req.amountCents;
    this.orders.set(order.orderId, {
      ...order,
      status: newTotalRefunded >= order.paidCents ? 'refunded' : 'partially_refunded',
    });

    const response: RefundSuccessResponse = {
      ok: true,
      refundId,
      orderId: order.orderId,
      amountCents: req.amountCents,
      currency: req.currency,
      requestKey: req.idempotencyKey,
      deduplicated: false,
      status: 'committed',
    };

    const commitEventMarker = `refund-commit:${refundId}`;
    this.idempotencyStore.set(req.idempotencyKey, {
      fingerprint,
      response,
      originalCommitEventId: commitEventMarker,
    });

    const newRemaining = order.paidCents - newTotalRefunded;
    serviceEvents.push({
      eventType: 'service.refund_committed',
      label: isDuplicateEffect ? 'Second refund committed' : 'Refund committed',
      summary: isDuplicateEffect
        ? `Fresh key "${req.idempotencyKey}" bypassed deduplication and wrote a duplicate ${formatMoney(req.amountCents, req.currency)} refund (${refundId}).`
        : `Persisted ${formatMoney(req.amountCents, req.currency)} refund (${refundId}) to ledger for ${order.orderId}.`,
      attempt,
      severity: isDuplicateEffect ? 'danger' : 'info',
      stateChange: `Ledger +${formatMoney(req.amountCents, req.currency)} refunded (${formatMoney(newRemaining, order.currency)} refundable left)`,
      relatedEventId: duplicateOf ? `refund-commit:${duplicateOf.entryId}` : null,
      isDuplicateEffect,
      payload: {
        refundId,
        orderId: order.orderId,
        amountCents: req.amountCents,
        currency: req.currency,
        requestKey: req.idempotencyKey,
        totalRefundedCents: newTotalRefunded,
        remainingRefundableCents: newRemaining,
        isDuplicateEffect,
        duplicateOfEntryId: duplicateOf ? duplicateOf.entryId : null,
      },
    });

    if (this.loseFirstResponseAfterCommit && !this.droppedFirstResponse) {
      this.droppedFirstResponse = true;
      serviceEvents.push({
        eventType: 'service.response_lost',
        label: 'Response lost after refund',
        summary: `Network dropped the reply after ${refundId} was already committed. The agent will only see a timeout.`,
        attempt,
        severity: 'warning',
        stateChange: 'Write stayed committed in ledger',
        relatedEventId: commitEventMarker,
        isDuplicateEffect: false,
        payload: {
          refundId,
          orderId: order.orderId,
          requestKey: req.idempotencyKey,
          committedBeforeLoss: true,
        },
      });
      return {
        result: {
          ok: false,
          code: 'GATEWAY_TIMEOUT',
          message: 'Timed out waiting for refund service response.',
          retryable: true,
        },
        serviceEvents,
        didWrite: true,
      };
    }

    return {
      result: response,
      serviceEvents,
      didWrite: true,
    };
  }
}
