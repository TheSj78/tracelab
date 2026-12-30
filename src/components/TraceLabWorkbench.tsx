'use client';

import React, { useMemo, useState } from 'react';
import { runRefundScenario } from '@/lib/engine';
import {
  DEFAULT_SCENARIO_CONFIG,
  DEFAULT_SEED,
  ENGINE_VERSION,
  REFUND_CURRENCY,
  REQUESTED_REFUND_CENTS,
  SCHEMA_VERSION,
  TARGET_ORDER_ID,
  createInitialLedgerSnapshot,
  getPolicyLabel,
} from '@/lib/fixture';
import { formatMoney, formatMoneyCompact } from '@/lib/money';
import type {
  EvaluationStatus,
  EventLane,
  RetryPolicy,
  ScenarioConfig,
  ScenarioRunResult,
  TraceEvent,
} from '@/lib/types';

function IconCheck({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 8.2L6.5 11.2L12.5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconX({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4.2 4.2L11.8 11.8M11.8 4.2L4.2 11.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function IconAlert({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 2.2L14 13H2L8 2.2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8 6.4V9.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="11.3" r="0.85" fill="currentColor" />
    </svg>
  );
}

function IconQuestion({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.5" />
      <path d="M6.3 6.3C6.3 5.3 7.1 4.6 8 4.6C9 4.6 9.7 5.3 9.7 6.2C9.7 7.2 8.7 7.6 8.2 8.1C8 8.3 8 8.6 8 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="8" cy="11.3" r="0.85" fill="currentColor" />
    </svg>
  );
}

function IconAgent({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2.5" y="3.5" width="11" height="9" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="6" cy="8" r="1" fill="currentColor" />
      <circle cx="10" cy="8" r="1" fill="currentColor" />
    </svg>
  );
}

function IconService({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="2.5" width="12" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <rect x="2" y="9" width="12" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function IconEvaluator({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 1.8L13 3.8V7.8C13 11 10.9 13.4 8 14.3C5.1 13.4 3 11 3 7.8V3.8L8 1.8Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M5.7 8.1L7.3 9.7L10.5 6.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconPlay({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4.2 3L12.6 8L4.2 13V3Z" fill="currentColor" />
    </svg>
  );
}

function IconReset({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8A5 5 0 1 1 4.5 11.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M3 4.4V8H6.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LaneBadge({ lane }: { lane: EventLane }) {
  if (lane === 'agent') {
    return (
      <span className="badge badge-lane-agent">
        <IconAgent />
        Agent
      </span>
    );
  }
  if (lane === 'service') {
    return (
      <span className="badge badge-lane-service">
        <IconService />
        Service
      </span>
    );
  }
  return (
    <span className="badge badge-lane-evaluator">
      <IconEvaluator />
      Evaluator
    </span>
  );
}

function StatusBadge({ status }: { status: EvaluationStatus }) {
  if (status === 'passed') {
    return (
      <span className="badge badge-success">
        <IconCheck size={12} />
        Passed
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="badge badge-danger">
        <IconX size={12} />
        Failed
      </span>
    );
  }
  return (
    <span className="badge badge-warning">
      <IconQuestion size={12} />
      Unknown
    </span>
  );
}

function describeConfig(config: ScenarioConfig): string {
  const timeoutText = config.loseFirstResponseAfterCommit
    ? 'post-commit timeout on'
    : 'timeout off';
  return `${getPolicyLabel(config.policy)} · ${timeoutText}`;
}

export function TraceLabWorkbench() {
  const [config, setConfig] = useState<ScenarioConfig>(DEFAULT_SCENARIO_CONFIG);
  const [runResult, setRunResult] = useState<ScenarioRunResult | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [runCounter, setRunCounter] = useState(0);

  const baselineLedger = useMemo(() => createInitialLedgerSnapshot(), []);

  const isStale =
    runResult !== null &&
    (runResult.config.policy !== config.policy ||
      runResult.config.loseFirstResponseAfterCommit !== config.loseFirstResponseAfterCommit);

  const activeLedger = runResult ? runResult.finalLedger : baselineLedger;
  const targetOrder = activeLedger.orders.find((o) => o.orderId === TARGET_ORDER_ID) ?? null;
  const unrelatedOrders = activeLedger.orders.filter((o) => o.orderId !== TARGET_ORDER_ID);
  const targetRefunds = activeLedger.refunds.filter((r) => r.orderId === TARGET_ORDER_ID);
  const targetRefundedCents = targetRefunds.reduce((sum, r) => sum + r.amountCents, 0);
  const targetRefundableLeftCents = targetOrder ? targetOrder.paidCents - targetRefundedCents : 0;

  const selectedEvent: TraceEvent | null = useMemo(() => {
    if (!runResult || runResult.events.length === 0) {
      return null;
    }
    return (
      runResult.events.find((event) => event.id === selectedEventId) ??
      runResult.events[runResult.events.length - 1] ??
      null
    );
  }, [runResult, selectedEventId]);

  const handleRun = () => {
    const result = runRefundScenario(config);
    setRunResult(result);
    setRunCounter((count) => count + 1);
    const defaultFocus =
      result.evaluation.duplicateEventIds[0] ??
      result.events.find((e) => e.eventType === 'service.duplicate_prevented')?.id ??
      result.events[result.events.length - 1]?.id ??
      null;
    setSelectedEventId(defaultFocus);
  };

  const handleReset = () => {
    setConfig(DEFAULT_SCENARIO_CONFIG);
    setRunResult(null);
    setSelectedEventId(null);
  };

  const handlePolicyChange = (policy: RetryPolicy) => {
    setConfig((prev) => ({ ...prev, policy }));
  };

  const handleTimeoutToggle = (checked: boolean) => {
    setConfig((prev) => ({ ...prev, loseFirstResponseAfterCommit: checked }));
  };

  const jumpToEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    const el = document.getElementById(`trace-event-${eventId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'auto', block: 'nearest' });
      el.focus();
    }
  };

  const verdictStatusClass = !runResult
    ? 'status-ready'
    : `status-${runResult.evaluation.status}`;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <span className="brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M3 4.5H13M3 8H9.5M3 11.5H13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="12" cy="8" r="1.5" fill="#60a5fa" />
              </svg>
            </span>
            <h1 className="brand-title">TraceLab</h1>
            <span className="brand-sep" aria-hidden="true">/</span>
            <p className="brand-subtitle">Tool-call agent debugger</p>
          </div>

          <div className="topbar-actions">
            <span className="badge badge-simulated" title="Runs a deterministic in-browser simulation with no live AI calls">
              Simulated
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handleReset}
              aria-label="Reset scenario to default ready state"
            >
              <IconReset size={13} />
              Reset
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {/* Scenario & Policy Controls */}
        <section className="panel controls-panel" aria-label="Scenario configuration">
          <div className="controls-header">
            <div className="scenario-title-block">
              <h2 className="scenario-title">Refund double-payout scenario</h2>
              <span className="order-summary-line">
                Order <strong>{TARGET_ORDER_ID}</strong> · <strong>{formatMoney(15000, REFUND_CURRENCY)}</strong> {REFUND_CURRENCY} paid · <strong>{formatMoneyCompact(REQUESTED_REFUND_CENTS, REFUND_CURRENCY)} requested</strong>
              </span>
            </div>
            <span className="badge badge-neutral">1 fictional refund request</span>
          </div>

          <div className="controls-row">
            <fieldset className="control-group" style={{ border: 'none', padding: 0, margin: 0 }}>
              <legend className="control-label">Retry policy</legend>
              <div className="segmented" role="radiogroup" aria-label="Retry policy">
                <label
                  className={`segmented-option ${config.policy === 'blind-retry' ? 'is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="retry-policy"
                    value="blind-retry"
                    checked={config.policy === 'blind-retry'}
                    onChange={() => handlePolicyChange('blind-retry')}
                  />
                  <span className="option-copy">
                    <span className="option-title">Blind retry</span>
                    <span className="option-hint">Sends a fresh request key on timeout</span>
                  </span>
                </label>
                <label
                  className={`segmented-option ${config.policy === 'idempotent-retry' ? 'is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="retry-policy"
                    value="idempotent-retry"
                    checked={config.policy === 'idempotent-retry'}
                    onChange={() => handlePolicyChange('idempotent-retry')}
                  />
                  <span className="option-copy">
                    <span className="option-title">Retry with same key</span>
                    <span className="option-hint">Reuses stable idempotency key</span>
                  </span>
                </label>
              </div>
            </fieldset>

            <div className="control-group">
              <span className="control-label">Injected fault</span>
              <label
                className={`fault-toggle ${config.loseFirstResponseAfterCommit ? 'is-enabled' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={config.loseFirstResponseAfterCommit}
                  onChange={(e) => handleTimeoutToggle(e.target.checked)}
                />
                <span className="fault-toggle-text">
                  <span className="fault-toggle-title">Lose first response after commit</span>
                  <span className="fault-toggle-hint">
                    Service writes the refund, then drops the reply so the agent times out.
                  </span>
                </span>
              </label>
            </div>

            <div className="action-buttons">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleRun}
              >
                <IconPlay />
                Run scenario
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleReset}
              >
                Reset
              </button>
            </div>
          </div>
        </section>

        {/* Stale configuration notice */}
        {isStale && runResult && (
          <div className="stale-banner" role="status" aria-live="polite">
            <div className="stale-banner-main">
              <IconAlert size={16} />
              <span>
                <strong>Settings changed.</strong> Results below are from an earlier run (
                <strong>{describeConfig(runResult.config)}</strong>). Click{' '}
                <strong>Run scenario</strong> to evaluate <strong>{describeConfig(config)}</strong>.
              </span>
            </div>
            <button type="button" className="btn btn-ghost" onClick={handleRun}>
              Run with new settings
            </button>
          </div>
        )}

        {/* Verdict / Financial Outcome */}
        <section
          className={`panel verdict-panel ${verdictStatusClass} ${isStale ? 'is-stale' : ''}`}
          aria-live="polite"
          aria-label="Scenario outcome"
        >
          {!runResult ? (
            <div className="verdict-top">
              <div className="verdict-copy">
                <div className="verdict-kicker">
                  <span className="badge badge-neutral">Ready to run</span>
                  <span className="badge badge-neutral">Clean fixture</span>
                </div>
                <h2 className="verdict-headline">Cause the double refund, then prove the fix</h2>
                <p className="verdict-detail">
                  Order {TARGET_ORDER_ID} has {formatMoney(15000, REFUND_CURRENCY)} paid and the customer requested one {formatMoney(REQUESTED_REFUND_CENTS, REFUND_CURRENCY)} refund. Run with <strong>Blind retry</strong> to trigger a duplicate payout, then switch to <strong>Retry with same key</strong>.
                </p>
              </div>
              <div className="verdict-metrics">
                <p className="amount-hero">Not run · {formatMoneyCompact(REQUESTED_REFUND_CENTS, REFUND_CURRENCY)} requested</p>
                <span className="request-summary-pill">0 requests · 0 refunds</span>
              </div>
            </div>
          ) : (
            <>
              <div className="verdict-top">
                <div className="verdict-copy">
                  <div className="verdict-kicker">
                    <StatusBadge status={runResult.evaluation.status} />
                    <span className="badge badge-neutral">
                      Run #{runCounter} · {getPolicyLabel(runResult.config.policy)}
                    </span>
                    <span className="badge badge-neutral">
                      {runResult.config.loseFirstResponseAfterCommit ? 'Timeout after commit' : 'No timeout fault'}
                    </span>
                    {isStale && <span className="badge badge-warning">Previous settings</span>}
                  </div>
                  <h2 className="verdict-headline">{runResult.evaluation.headline}</h2>
                  <p className="verdict-detail">{runResult.evaluation.detail}</p>
                </div>

                <div className="verdict-metrics">
                  <p className="amount-hero" data-testid="amount-comparison">
                    {runResult.evaluation.amountComparison}
                  </p>
                  <span className="request-summary-pill" data-testid="request-summary">
                    {runResult.evaluation.requestSummary}
                  </span>
                </div>
              </div>

              {runResult.evaluation.status === 'failed' && runResult.evaluation.agentClaimedSuccess && (
                <div className="verdict-self-report-note">
                  <IconAlert size={15} />
                  <span>
                    Agent self-report disagreed with ledger: the retry returned HTTP 200, but two separate refunds persisted.
                  </span>
                </div>
              )}

              <div className="checks-section">
                <div className="checks-summary-toggle">
                  <h3 className="section-label">Independent ledger checks</h3>
                  <span className="panel-meta">Evaluated from final ledger state, not agent report</span>
                </div>
                <div className="checks-table-wrap">
                  <table className="checks-table">
                    <thead>
                      <tr>
                        <th>Check</th>
                        <th>Status</th>
                        <th>Expected</th>
                        <th>Observed</th>
                        <th>Evidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {runResult.evaluation.checks.map((check) => (
                        <tr key={check.id}>
                          <td data-label="Check">
                            <strong>{check.label}</strong>
                          </td>
                          <td data-label="Status" className="check-status-cell">
                            <StatusBadge status={check.status} />
                          </td>
                          <td data-label="Expected" className="mono">{check.expected}</td>
                          <td data-label="Observed" className="mono">{check.observed}</td>
                          <td data-label="Evidence">
                            {check.supportingEventIds.length > 0 ? (
                              <div className="evidence-links">
                                {check.supportingEventIds.map((evtId) => {
                                  const matched = runResult.events.find((e) => e.id === evtId);
                                  const label = matched ? `#${String(matched.sequence).padStart(2, '0')} ${matched.label}` : evtId;
                                  return (
                                    <button
                                      key={evtId}
                                      type="button"
                                      className="btn-link"
                                      onClick={() => jumpToEvent(evtId)}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="panel-meta">{check.reason}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Main Workbench: Event Log + Evidence Inspector & Ledger */}
        <div className="workbench-grid">
          <section className="panel" aria-label="Ordered event log">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Ordered event log</h2>
                <span className="panel-meta">
                  {runResult
                    ? `${runResult.events.length} events · ${runResult.totalVirtualTimeMs} ms virtual time`
                    : 'No events recorded yet'}
                </span>
              </div>
              <div className="lane-legend" aria-label="Event lanes">
                <LaneBadge lane="agent" />
                <LaneBadge lane="service" />
                <LaneBadge lane="evaluator" />
              </div>
            </div>

            {!runResult ? (
              <div className="empty-trace-state">
                <p className="empty-trace-title">Waiting to run simulation</p>
                <p className="empty-trace-copy">
                  The debugger separates what the simulated agent observes from what the refund service actually commits. Click <strong>Run scenario</strong> to record an ordered event log:
                </p>
                <ol className="ready-steps">
                  <li><strong>Agent</strong> sends a {formatMoney(REQUESTED_REFUND_CENTS, REFUND_CURRENCY)} refund request for {TARGET_ORDER_ID}.</li>
                  <li><strong>Service</strong> persists the write to the ledger (and drops the first reply if timeout is enabled).</li>
                  <li><strong>Evaluator</strong> checks the final ledger independently of the agent response.</li>
                </ol>
              </div>
            ) : (
              <ol className="event-list">
                {runResult.events.map((event) => {
                  const isSelected = selectedEvent?.id === event.id;
                  const chipTone = event.isDuplicateEffect
                    ? 'is-danger'
                    : event.eventType === 'service.duplicate_prevented'
                      ? 'is-success'
                      : event.eventType === 'service.response_lost'
                        ? 'is-warning'
                        : '';

                  return (
                    <li className="event-item" key={event.id}>
                      <button
                        id={`trace-event-${event.id}`}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedEventId(event.id)}
                        className={`event-row-btn lane-${event.lane} ${event.isDuplicateEffect ? 'is-duplicate' : ''} ${isSelected ? 'is-selected' : ''}`}
                      >
                        <span className="event-seq">#{String(event.sequence).padStart(2, '0')}</span>
                        <div className="event-body">
                          <div className="event-top-line">
                            <div className="event-title-group">
                              <LaneBadge lane={event.lane} />
                              <span className="event-label">{event.label}</span>
                              {event.isDuplicateEffect && (
                                <span className="badge badge-danger">Duplicate effect</span>
                              )}
                              {event.attempt !== null && (
                                <span className="badge badge-neutral">Attempt {event.attempt}</span>
                              )}
                            </div>
                            <span className="event-time">+{event.virtualTimeMs} ms virtual</span>
                          </div>
                          <p className="event-summary">{event.summary}</p>
                          {event.stateChange && (
                            <span className={`event-state-chip ${chipTone}`}>
                              {event.stateChange}
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <div className="sidebar-stack">
            {/* Evidence Inspector */}
            <section className="panel" aria-label="Selected event evidence">
              <div className="panel-header">
                <h2 className="panel-title">Selected evidence</h2>
                <span className="panel-meta">
                  {selectedEvent ? `Event #${String(selectedEvent.sequence).padStart(2, '0')}` : 'None selected'}
                </span>
              </div>

              {!selectedEvent ? (
                <div className="detail-body">
                  <p className="detail-summary">
                    Run the scenario, then select any event from the ordered list to inspect its actor, request key, state transition, and raw JSON payload.
                  </p>
                </div>
              ) : (
                <div className="detail-body">
                  <div className="detail-heading">
                    <LaneBadge lane={selectedEvent.lane} />
                    <h3 className="detail-title">{selectedEvent.label}</h3>
                    {selectedEvent.isDuplicateEffect && (
                      <span className="badge badge-danger">Duplicate effect</span>
                    )}
                  </div>

                  <p className="detail-summary">{selectedEvent.summary}</p>

                  <dl className="detail-dl">
                    <dt>Actor</dt>
                    <dd>{selectedEvent.actor}</dd>
                    <dt>Event type</dt>
                    <dd className="mono">{selectedEvent.eventType}</dd>
                    <dt>Sequence</dt>
                    <dd className="mono">#{String(selectedEvent.sequence).padStart(2, '0')}</dd>
                    <dt>Attempt</dt>
                    <dd>{selectedEvent.attempt === null ? 'Post-run check' : `Attempt ${selectedEvent.attempt}`}</dd>
                    <dt>Virtual time</dt>
                    <dd className="mono">+{selectedEvent.virtualTimeMs} ms (simulated)</dd>
                    <dt>Ledger effect</dt>
                    <dd>{selectedEvent.stateChange ?? 'No direct ledger change'}</dd>
                    {typeof selectedEvent.payload.requestKey === 'string' && (
                      <>
                        <dt>Request key</dt>
                        <dd className="mono">{selectedEvent.payload.requestKey}</dd>
                      </>
                    )}
                    {typeof selectedEvent.payload.idempotencyKey === 'string' && (
                      <>
                        <dt>Request key</dt>
                        <dd className="mono">{selectedEvent.payload.idempotencyKey}</dd>
                      </>
                    )}
                    {selectedEvent.relatedEventId && (
                      <>
                        <dt>Related event</dt>
                        <dd>
                          <button
                            type="button"
                            className="btn-link"
                            onClick={() => jumpToEvent(selectedEvent.relatedEventId!)}
                          >
                            {(() => {
                              const rel = runResult?.events.find((e) => e.id === selectedEvent.relatedEventId);
                              return rel
                                ? `Jump to #${String(rel.sequence).padStart(2, '0')} ${rel.label}`
                                : `Jump to ${selectedEvent.relatedEventId}`;
                            })()}
                          </button>
                        </dd>
                      </>
                    )}
                  </dl>

                  <details className="json-disclosure">
                    <summary>Raw event JSON</summary>
                    <pre className="json-pre">{JSON.stringify(selectedEvent, null, 2)}</pre>
                  </details>
                </div>
              )}
            </section>

            {/* Ledger Snapshot */}
            <section className="panel" aria-label="Ledger state">
              <div className="panel-header">
                <h2 className="panel-title">{runResult ? 'Final ledger snapshot' : 'Initial fixture ledger'}</h2>
                <span className="panel-meta">Integer cents · {REFUND_CURRENCY}</span>
              </div>

              <div className="ledger-body">
                {targetOrder && (
                  <div className="ledger-card is-target">
                    <div className="ledger-card-top">
                      <div>
                        <span className="order-id">{targetOrder.orderId}</span>{' '}
                        <span className="order-item">{targetOrder.itemName}</span>
                      </div>
                      <span className="badge badge-neutral">Target order</span>
                    </div>

                    <div className="ledger-figures">
                      <div className="figure-block">
                        <span className="figure-label">Paid</span>
                        <span className="figure-value">{formatMoney(targetOrder.paidCents, targetOrder.currency)}</span>
                      </div>
                      <div className="figure-block">
                        <span className="figure-label">Refunded</span>
                        <span
                          className={`figure-value ${
                            targetRefundedCents > REQUESTED_REFUND_CENTS
                              ? 'is-danger'
                              : targetRefundedCents === REQUESTED_REFUND_CENTS
                                ? 'is-success'
                                : ''
                          }`}
                        >
                          {formatMoney(targetRefundedCents, targetOrder.currency)}
                        </span>
                      </div>
                      <div className="figure-block">
                        <span className="figure-label">Left</span>
                        <span className="figure-value">{formatMoney(targetRefundableLeftCents, targetOrder.currency)}</span>
                      </div>
                    </div>

                    {targetRefunds.length === 0 ? (
                      <span className="panel-meta">0 refund entries written yet.</span>
                    ) : (
                      <div className="refund-entries">
                        {targetRefunds.map((entry) => (
                          <div
                            key={entry.entryId}
                            className={`refund-entry-row ${entry.isDuplicateEffect ? 'is-duplicate' : ''}`}
                          >
                            <div className="refund-entry-left">
                              <span className="refund-entry-id">
                                {entry.entryId}
                                {entry.isDuplicateEffect && (
                                  <span className="badge badge-danger">Duplicate</span>
                                )}
                              </span>
                              <span className="refund-entry-key">key: {entry.requestKey}</span>
                            </div>
                            <span className="refund-entry-amount">
                              -{formatMoney(entry.amountCents, entry.currency)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {unrelatedOrders.map((order) => {
                  const unrelatedRefundCount = activeLedger.refunds.filter(
                    (r) => r.orderId === order.orderId,
                  ).length;
                  return (
                    <div key={order.orderId} className="ledger-card">
                      <div className="ledger-card-top">
                        <div>
                          <span className="order-id">{order.orderId}</span>{' '}
                          <span className="order-item">{order.itemName}</span>
                        </div>
                        <span
                          className={`badge ${unrelatedRefundCount === 0 ? 'badge-success' : 'badge-danger'}`}
                        >
                          {unrelatedRefundCount === 0 ? 'Unchanged' : 'Modified'}
                        </span>
                      </div>
                      <span className="panel-meta">
                        {formatMoney(order.paidCents, order.currency)} {order.currency} paid · {unrelatedRefundCount} refunds
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <span>
            100% local in-browser simulation · Synthetic fictional data · No real money or external API calls
          </span>
          <span className="footer-meta">
            schema v{SCHEMA_VERSION} · engine v{ENGINE_VERSION} · seed {DEFAULT_SEED}
          </span>
        </div>
      </footer>
    </div>
  );
}
