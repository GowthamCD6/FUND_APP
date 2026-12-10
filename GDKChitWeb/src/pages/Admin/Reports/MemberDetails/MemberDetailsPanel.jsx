import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { makeRequest, safeJson } from '../../../../api/apiClient.js';
import { formatCurrency, formatDate } from '../../../../utils/formatters.js';
import {
  RefreshCw as RiRefreshLine, Users as RiGroupLine, Check as RiCheckLine, Clock as RiTimeLine, AlertTriangle as RiAlertLine,
  X as RiCloseLine, Loader2 as RiLoader4Line, Calendar as RiCalendarLine,
  History as RiHistoryLine, Pencil as RiEditLine, ChevronRight as RiArrowRightSLine,
  FileText as RiFileListLine, CircleDollarSign as RiMoneyDollarCircleLine, ArrowLeft as RiArrowLeftLine,
  CheckCircle as RiCheckCircleLine, Phone as RiPhoneLine, ShieldCheck, Search as RiSearchLine,
  Send, KeyRound, Lock
} from 'lucide-react';
import { MONTHS, scOf, StatusIcon } from '../Reports.jsx';

/* ════════════════════════════════════════════════════════════════
   PAYMENT OTP VERIFICATION MODAL (Matches Mobile OTP Workflow)
════════════════════════════════════════════════════════════════ */
const PaymentOtpModal = ({ target, group, onConfirmPayment, onClose }) => {
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [editAmount, setEditAmount] = useState(String(target?.amount || ''));
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [directSaving, setDirectSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sentNotice, setSentNotice] = useState('');

  if (!target) return null;

  const { member, month, year, monthName, dueDate } = target;
  const memberId = member.id || member.userId;
  const memberPhone = member.phone || '';
  const resolvedAmount =
    editAmount !== '' && !Number.isNaN(Number(editAmount))
      ? Number(editAmount)
      : Number(target.amount || 0);

  const busy = sending || verifying || directSaving;

  const handleSendOtp = async () => {
    setErrorMsg('');
    setSentNotice('');
    setSending(true);
    try {
      const res = await makeRequest('/admin/reports/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          phoneNumber: memberPhone,
          userId: Number(memberId),
          groupId: Number(group.id),
          groupName: group.name,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to send OTP request');
      }
      setOtpSent(true);
      setOtpInput('');
      setSentNotice(
        memberPhone
          ? `OTP request sent to ${member.name} (${memberPhone}) & mobile app. Valid for 10 minutes.`
          : `OTP request sent to ${member.name}'s mobile app. Valid for 10 minutes.`
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to send OTP request');
    } finally {
      setSending(false);
    }
  };

  const handleVerifyAndAccept = async (e) => {
    if (e) e.preventDefault();
    const cleanOtp = otpInput.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setErrorMsg('Please enter the 6-digit OTP provided by the member.');
      return;
    }

    setErrorMsg('');
    setVerifying(true);
    try {
      const verifyRes = await makeRequest('/admin/reports/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          phoneNumber: memberPhone,
          otp: cleanOtp,
          groupId: Number(group.id),
          userId: Number(memberId),
          month: Number(month),
          year: Number(year),
        }),
      });
      const verifyData = await safeJson(verifyRes);
      if (!verifyRes.ok || !verifyData?.success) {
        throw new Error(verifyData?.message || 'OTP verification failed');
      }

      const ok = await onConfirmPayment(memberId, 'paid', resolvedAmount, {
        month: Number(month),
        year: Number(year),
        dueDate,
        paymentMethod,
        notes: notes.trim() || 'Verified via OTP',
        viaOtp: true,
      });

      if (ok) {
        onClose();
      }
    } catch (err) {
      setErrorMsg(err?.message || 'OTP verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const handleDirectAcceptFromModal = async () => {
    setErrorMsg('');
    setDirectSaving(true);
    try {
      const ok = await onConfirmPayment(memberId, 'paid', resolvedAmount, {
        month: Number(month),
        year: Number(year),
        dueDate,
        paymentMethod,
        notes: notes.trim() || undefined,
      });
      if (ok) {
        onClose();
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to accept payment directly');
    } finally {
      setDirectSaving(false);
    }
  };

  return (
    <div className="rp-otp-backdrop" onClick={() => !busy && onClose()}>
      <div className="rp-otp-modal" onClick={(e) => e.stopPropagation()}>
        <div className="rp-otp-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="rp-otp-badge-icon">
              <KeyRound size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: '#0f172a' }}>
                Verify Payment via OTP
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
                {otpSent ? 'Enter the 6-digit OTP shared by the member' : 'Send OTP request to member app & phone'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="rp-close"
            onClick={onClose}
            disabled={busy}
            title="Close"
          >
            <RiCloseLine size={18} />
          </button>
        </div>

        {/* Summary Card */}
        <div className="rp-otp-summary-card">
          <div className="rp-otp-summary-item">
            <span>Subscriber</span>
            <strong>{member.name}</strong>
          </div>
          <div className="rp-otp-summary-item">
            <span>Phone</span>
            <strong>{memberPhone || '--'}</strong>
          </div>
          <div className="rp-otp-summary-item">
            <span>Cycle Period</span>
            <strong>{monthName || `${MONTHS[month]} ${year}`}</strong>
          </div>
          <div className="rp-otp-summary-item">
            <span>Collection Amount</span>
            <strong style={{ color: '#059669' }}>{formatCurrency(resolvedAmount)}</strong>
          </div>
        </div>

        {errorMsg && (
          <div style={{
            marginBottom: 14,
            padding: '10px 12px',
            borderRadius: 8,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#dc2626',
            fontSize: 12.5,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}>
            <RiAlertLine size={15} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {sentNotice && (
          <div style={{
            marginBottom: 14,
            padding: '10px 12px',
            borderRadius: 8,
            background: '#ecfdf5',
            border: '1px solid #a7f3d0',
            color: '#065f46',
            fontSize: 12.5,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}>
            <RiCheckCircleLine size={15} style={{ flexShrink: 0 }} />
            <span>{sentNotice}</span>
          </div>
        )}

        {!otpSent ? (
          <>
            <div className="rp-otp-send-box">
              <div style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: '#eef2ff',
                color: '#4f46e5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 10px',
              }}>
                <Send size={22} />
              </div>
              <p style={{ margin: '0 0 4px', fontWeight: 700, fontSize: 14.5, color: '#0f172a' }}>
                Ready to send OTP request?
              </p>
              <p style={{ margin: 0, fontSize: 12.5, color: '#64748b', lineHeight: 1.45 }}>
                This sends a 6-digit OTP to <strong>{member.name}</strong>&apos;s app (OTP Requests) and registered phone. Once they share the code, enter it to confirm payment.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  style={{ padding: '11px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700, fontSize: 13.5, color: '#334155', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendOtp}
                  style={{
                    padding: '11px',
                    borderRadius: 9,
                    border: 'none',
                    background: '#4f46e5',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: 13.5,
                    cursor: busy ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 7,
                  }}
                >
                  {sending ? <RiLoader4Line size={16} className="spin-anim" /> : <Send size={15} />}
                  <span>{sending ? 'Sending...' : 'Send OTP Request'}</span>
                </button>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleDirectAcceptFromModal}
                style={{
                  padding: '10px',
                  borderRadius: 9,
                  border: '1px solid #bbf7d0',
                  background: '#f0fdf4',
                  color: '#166534',
                  fontWeight: 700,
                  fontSize: 12.5,
                  cursor: busy ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                {directSaving ? <RiLoader4Line size={14} className="spin-anim" /> : <RiCheckLine size={14} />}
                <span>Or Direct Accept Without OTP</span>
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleVerifyAndAccept}>
            <div className="rp-otp-dots">
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <span key={idx} className={`rp-otp-dot ${idx < otpInput.length ? 'filled' : ''}`} />
              ))}
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Enter 6-Digit OTP from Member
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                disabled={busy}
                autoFocus
                className="rp-otp-input"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                  Amount (₹)
                </label>
                <input
                  type="number"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  disabled={busy}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13.5, fontWeight: 700, boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  disabled={busy}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff', boxSizing: 'border-box' }}
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4 }}>
                Note (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Remark or transaction reference"
                disabled={busy}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <button
                type="button"
                disabled={busy}
                onClick={handleSendOtp}
                style={{ border: 'none', background: 'transparent', padding: 0, color: '#4f46e5', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <RiRefreshLine size={13} className={sending ? 'spin-anim' : ''} />
                <span>{sending ? 'Resending...' : 'Resend OTP'}</span>
              </button>
              <span style={{ fontSize: 11.5, color: '#64748b' }}>
                {otpInput.length}/6 digits
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: 10 }}>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                style={{ padding: '11px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700, fontSize: 13.5, color: '#334155', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || otpInput.length !== 6}
                style={{
                  padding: '11px',
                  borderRadius: 9,
                  border: 'none',
                  background: otpInput.length === 6 ? '#2e7d32' : '#94a3b8',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: 13.5,
                  cursor: busy || otpInput.length !== 6 ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                {verifying ? <RiLoader4Line size={16} className="spin-anim" /> : <RiCheckCircleLine size={16} />}
                <span>{verifying ? 'Verifying...' : 'Verify & Confirm Paid'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════
   MEMBER CHIT CARD (Official Ledger with OTP & Direct Accept)
════════════════════════════════════════════════════════════════ */
const MemberChitCard = ({
  group,
  member,
  monthlyAmount,
  onClose,
  onOpenOtpForRow,
  onDirectAcceptRow,
  updatingKey,
  lastUpdatedRowKey,
}) => {
  const [fetchedRows, setFetchedRows] = useState(null);
  const [loadingCard, setLoadingCard] = useState(true);

  const memberId = member.id || member.userId;
  const groupId = group?.id;

  useEffect(() => {
    let active = true;
    const run = async () => {
      await Promise.resolve();
      if (!active) return;
      if (!groupId || !memberId) {
        setLoadingCard(false);
        return;
      }
      setLoadingCard(true);
      try {
        const res = await makeRequest(
          `/admin/reports/member-chit-card?groupId=${groupId}&userId=${memberId}`
        );
        const data = await safeJson(res);
        if (active && res.ok && data?.success && Array.isArray(data.data?.rows)) {
          setFetchedRows(data.data.rows);
        }
      } catch {
        // Fallback handled via derived rows below
      } finally {
        if (active) setLoadingCard(false);
      }
    };
    run();
    return () => {
      active = false;
    };
  }, [groupId, memberId]);

  const rows = useMemo(() => {
    const base = fetchedRows || member.paymentHistory || [];
    const parentHistory = member.paymentHistory || [];
    if (parentHistory.length === 0) return base;

    return base.map((r) => {
      const updated = parentHistory.find(
        (p) => Number(p.month) === Number(r.month) && Number(p.year) === Number(r.year)
      );
      if (!updated) return r;
      return {
        ...r,
        status: updated.status,
        paidDate: updated.paidDate,
        receiptNumber: updated.receiptNumber || r.receiptNumber,
        amount: updated.amount ?? r.amount,
      };
    });
  }, [fetchedRows, member.paymentHistory]);

  const currentMonthStart = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }, []);

  const summary = useMemo(() => {
    let paid = 0;
    let due = 0;
    let paidAmt = 0;
    rows.forEach((r) => {
      const rowMonthStart = new Date(r.year, r.month, 1);
      if (rowMonthStart > currentMonthStart) return;
      if (String(r.status).toLowerCase() === 'paid') {
        paid += 1;
        paidAmt += Number(r.amount || monthlyAmount || 0);
      } else {
        due += 1;
      }
    });
    return { paid, due, paidAmt };
  }, [rows, monthlyAmount, currentMonthStart]);

  return (
    <div className="rp-overlay" onClick={onClose}>
      <div className="rp-panel rp-panel-wide" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="rp-ph">
          <div
            className="md-avatar"
            style={{
              background: 'var(--primary-light)',
              color: 'var(--primary)',
              width: 48,
              height: 48,
              fontSize: 18,
              border: '2px solid rgba(27, 51, 34, 0.15)',
            }}
          >
            {String(member.name || '?')
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: '0 0 2px', fontWeight: 800, fontSize: 17, color: 'var(--text-heading, #0B140E)' }}>
              {member.name}
            </p>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--muted, #6B7A6E)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <RiPhoneLine size={13} /> {member.phone || '--'}
              <span>·</span>
              <span>{group?.name}</span>
            </p>
          </div>
          <button type="button" className="rp-close" onClick={onClose}>
            <RiCloseLine size={18} />
          </button>
        </div>

        {/* Ledger Summary Strip */}
        <div style={{
          padding: '12px 24px',
          background: '#f8fafc',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}>
          <p style={{ margin: 0, fontSize: 11, fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Official Ledger &amp; Chit Card ({rows.length} Cycles)
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, fontWeight: 700 }}>
            <span style={{ color: '#059669' }}>{summary.paid} Paid ({formatCurrency(summary.paidAmt)})</span>
            <span style={{ color: '#cbd5e1' }}>|</span>
            <span style={{ color: summary.due > 0 ? '#d97706' : '#64748b' }}>{summary.due} Unpaid Due</span>
          </div>
        </div>

        <div style={{ overflowY: 'auto', flex: 1 }}>
          {loadingCard ? (
            <div style={{ padding: '48px 24px', textAlign: 'center', color: '#64748b' }}>
              <RiLoader4Line size={28} className="spin-anim" style={{ margin: '0 auto 10px' }} />
              <p style={{ margin: 0, fontWeight: 600 }}>Loading official member chit card...</p>
            </div>
          ) : rows.length === 0 ? (
            <p style={{ textAlign: 'center', color: 'var(--muted)', padding: '36px 0' }}>
              No payment records found.
            </p>
          ) : (
            rows.map((p, i) => {
              const rowMonthStart = new Date(p.year, p.month, 1);
              const isFutureRow = rowMonthStart > currentMonthStart;
              const statusLower = String(p.status || 'pending').toLowerCase();
              const isPaid = statusLower === 'paid';
              const canCollect = !isFutureRow && !isPaid;
              const rowKey = `${p.month}-${p.year}`;
              const isHighlighted = lastUpdatedRowKey === rowKey;
              const isRowBusy = updatingKey === `${memberId}-${p.month}-${p.year}`;

              return (
                <div
                  key={`${p.year}-${p.month}-${i}`}
                  className={`rp-hist-row ${isHighlighted ? 'highlighted-row' : ''}`}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      {p.serialNo && (
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#64748b', background: '#f1f5f9', padding: '1px 7px', borderRadius: 6 }}>
                          #{p.serialNo}
                        </span>
                      )}
                      <p style={{ margin: 0, fontWeight: 700, fontSize: 14, color: 'var(--text-heading, #0B140E)' }}>
                        {p.monthName || `${MONTHS[p.month]} ${p.year}`}
                      </p>
                    </div>

                    <p style={{ margin: 0, fontSize: 12, color: 'var(--muted, #6B7A6E)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <RiCalendarLine size={12} />
                        {isFutureRow
                          ? `Scheduled: ${formatDate(p.dueDate)}`
                          : isPaid && p.paidDate
                            ? `Paid: ${formatDate(p.paidDate)}`
                            : `Due: ${formatDate(p.dueDate)}`}
                      </span>
                      {(Number(p.discountAmount) > 0 || Number(p.commissionAmount) > 0) && (
                        <span style={{ color: '#64748b' }}>
                          · Disc: {formatCurrency(p.discountAmount)} · Comm: {formatCurrency(p.commissionAmount)}
                        </span>
                      )}
                    </p>

                    {p.receiptNumber && (
                      <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--secondary, #A3704C)', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                        <RiFileListLine size={11} /> {p.receiptNumber}
                      </p>
                    )}
                  </div>

                  <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 800, fontSize: 15, color: '#0B140E' }}>
                        {isFutureRow ? '—' : formatCurrency(p.amount || monthlyAmount)}
                      </span>
                      {isFutureRow ? (
                        <span style={{ padding: '3px 9px', borderRadius: 100, fontSize: 10, fontWeight: 700, background: '#f1f5f9', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Lock size={10} /> LOCKED
                        </span>
                      ) : (
                        <span style={{ padding: '3px 10px', borderRadius: 100, fontSize: 10, fontWeight: 700, background: `${scOf(statusLower)}18`, color: scOf(statusLower), display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <StatusIcon status={statusLower} size={9} /> {statusLower.toUpperCase()}
                        </span>
                      )}
                    </div>

                    {canCollect && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className="rp-act-otp-btn"
                          style={{ height: 28, padding: '2px 9px', fontSize: 11.5 }}
                          disabled={isRowBusy}
                          onClick={() => onOpenOtpForRow(p)}
                          title="Send OTP to member & verify"
                        >
                          <KeyRound size={12} />
                          <span>Verify OTP</span>
                        </button>
                        <button
                          type="button"
                          className="rp-act-direct-btn"
                          style={{ height: 28, padding: '2px 9px', fontSize: 11.5 }}
                          disabled={isRowBusy}
                          onClick={() => onDirectAcceptRow(p)}
                          title="Direct Accept without OTP"
                        >
                          {isRowBusy ? <RiLoader4Line size={12} className="spin-anim" /> : <RiCheckLine size={12} />}
                          <span>Direct Accept</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════
   PAYMENT EDITOR MODAL (Direct Status, Amount, Method, Notes)
════════════════════════════════════════════════════════════════ */
const PaymentEditor = ({ member, payment, selMonth, selYear, monthlyAmount, onSave, onSwitchToOtp, onClose, isSubmitting }) => {
  const [newStatus, setNewStatus] = useState(payment?.status || 'pending');
  const [editAmount, setEditAmount] = useState(String(payment?.amount || monthlyAmount || ''));
  const [paymentMethod, setPaymentMethod] = useState(payment?.paymentMethod || 'cash');
  const [receiptNumber, setReceiptNumber] = useState(payment?.receiptNumber || '');
  const [notes, setNotes] = useState(payment?.notes || '');

  const OPTIONS = [
    { value: 'paid', label: 'Direct Accept (Mark Paid)', Icon: RiCheckLine, desc: 'Directly confirm payment in ledger without OTP' },
    { value: 'pending', label: 'Mark as Pending', Icon: RiTimeLine, desc: 'Awaiting payment from member' },
    { value: 'overdue', label: 'Mark as Overdue', Icon: RiAlertLine, desc: 'Payment past due date' },
  ];

  const resolvedAmount = editAmount !== '' && !Number.isNaN(Number(editAmount))
    ? Number(editAmount)
    : Number(payment?.amount || monthlyAmount || 0);

  return (
    <div className="rn-modal-backdrop" style={{ zIndex: 10040 }} onClick={onClose}>
      <div className="rn-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 460 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <RiEditLine size={20} color="var(--primary)" />
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Edit &amp; Direct Payment Access</h3>
          </div>
          {payment?.status !== 'paid' && onSwitchToOtp && (
            <button
              type="button"
              className="rp-act-otp-btn"
              style={{ height: 28, padding: '2px 9px', fontSize: 11.5 }}
              onClick={() => onSwitchToOtp(resolvedAmount)}
            >
              <KeyRound size={12} />
              <span>Use OTP</span>
            </button>
          )}
        </div>
        <p style={{ margin: '4px 0 14px', fontSize: 13.5, color: 'var(--muted)' }}>
          {member.name} · {MONTHS[selMonth]} {selYear}
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
              Amount (₹)
            </label>
            <input
              type="number"
              value={editAmount}
              onChange={e => setEditAmount(e.target.value)}
              disabled={isSubmitting}
              style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14, fontWeight: 700, boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
              Payment Method
            </label>
            <select
              value={paymentMethod}
              onChange={e => setPaymentMethod(e.target.value)}
              disabled={isSubmitting}
              style={{ width: '100%', padding: '9px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, background: '#fff', boxSizing: 'border-box' }}
            >
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="cheque">Cheque</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
              Custom Receipt # (Optional)
            </label>
            <input
              type="text"
              value={receiptNumber}
              onChange={e => setReceiptNumber(e.target.value)}
              placeholder="Auto-generated if blank"
              disabled={isSubmitting}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
              Admin Note (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Adjustment / remark"
              disabled={isSubmitting}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5, boxSizing: 'border-box' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
          {OPTIONS.map((opt) => (
            <button key={opt.value} type="button" onClick={() => setNewStatus(opt.value)}
              style={{
                padding: '11px 14px',
                border: `2px solid ${newStatus === opt.value ? scOf(opt.value) : 'var(--border)'}`,
                borderRadius: '8px',
                background: newStatus === opt.value ? `${scOf(opt.value)}12` : 'var(--surface)',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.15s',
                display: 'flex',
                alignItems: 'center',
                gap: 12
              }}>
              <div style={{ width: 32, height: 32, borderRadius: '50%', background: `${scOf(opt.value)}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <opt.Icon size={16} color={scOf(opt.value)} />
              </div>
              <div style={{ flex: 1 }}>
                <p style={{ margin: 0, fontWeight: 700, fontSize: 13.5, color: newStatus === opt.value ? scOf(opt.value) : 'var(--text)' }}>{opt.label}</p>
                <p style={{ margin: 0, fontSize: 11.5, color: 'var(--muted)' }}>{opt.desc}</p>
              </div>
              {newStatus === opt.value && <RiCheckLine size={16} color={scOf(opt.value)} />}
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            style={{ padding: '12px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--surface2, #E8ECE8)', fontWeight: 700, cursor: 'pointer', fontSize: 14, color: 'var(--text)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onSave(member.id || member.userId, newStatus, resolvedAmount, { paymentMethod, receiptNumber, notes })}
            style={{
              padding: '12px',
              borderRadius: '8px',
              border: 'none',
              background: scOf(newStatus),
              color: '#fff',
              fontWeight: 700,
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              fontSize: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6
            }}
          >
            {isSubmitting ? <RiLoader4Line size={16} className="spin-anim" /> : <RiCheckLine size={16} />}
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════
   MEMBER DETAILS PANEL  (Live Data Synchronized)
════════════════════════════════════════════════════════════════ */
const MemberDetailsPanel = ({ group, onClose, onRefreshParent }) => {
  const now = new Date();
  const [selMonth, setSelMonth] = useState(now.getMonth());
  const [selYear, setSelYear] = useState(now.getFullYear());
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [chitCardMember, setChitCardMember] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [editPayment, setEditPayment] = useState(null);
  const [otpTarget, setOtpTarget] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [updatingMemberId, setUpdatingMemberId] = useState(null);
  const [updatingRowKey, setUpdatingRowKey] = useState(null);
  const [lastUpdatedRowKey, setLastUpdatedRowKey] = useState(null);
  const [notice, setNotice] = useState(null);
  const noticeTimerRef = useRef(null);

  const showNotice = useCallback((text, success = true) => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    setNotice({ text, success, key: Date.now() });
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 3500);
  }, []);

  const dismissNotice = useCallback(() => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNotice(null);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Fetch real-time members and payments for this group and selected month
  const loadGroupMembers = useCallback(async (m = selMonth, y = selYear) => {
    if (!group?.id) return;
    setLoading(true);
    try {
      const res = await makeRequest(`/admin/reports/group-members?groupId=${group.id}&month=${m}&year=${y}`);
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setMembers(data.data?.members || []);
      } else {
        const fallbackRes = await makeRequest(`/admin/groups/getMembers?groupId=${group.id}`);
        const fallbackData = await safeJson(fallbackRes);
        if (fallbackRes.ok && fallbackData?.success) {
          const list = fallbackData.members || fallbackData.data || [];
          setMembers(list.map(mem => ({
            id: mem.userId || mem.id,
            name: mem.name || 'Member',
            phone: mem.phone || '--',
            currentPayment: {
              month: m,
              year: y,
              amount: group.monthlyAmount || Math.round((group.groupAmount || 0) / (group.duration || 20)),
              status: 'pending',
            },
            paymentHistory: [],
          })));
        }
      }
    } catch (err) {
      console.error('Error fetching real-time member payments:', err);
    } finally {
      setLoading(false);
    }
  }, [group, selMonth, selYear]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadGroupMembers(selMonth, selYear);
    });
    return () => {
      active = false;
    };
  }, [loadGroupMembers, selMonth, selYear]);

  const monthlyAmt = group.monthlyAmount || Math.round((group.groupAmount || 0) / (group.duration || 20));
  const isCurrentMonth = selMonth === now.getMonth() && selYear === now.getFullYear();

  // Compute live stats based on actual member payment records
  const stats = useMemo(() => {
    let paid = 0, pending = 0, overdue = 0, collected = 0;
    members.forEach(m => {
      const p = (m.paymentHistory || []).find(x => Number(x.month) === Number(selMonth) && Number(x.year) === Number(selYear)) || m.currentPayment;
      const s = String(p?.status || 'pending').toLowerCase();
      const amt = Number(p?.amount || monthlyAmt);
      if (s === 'paid') {
        paid++;
        collected += amt;
      } else if (s === 'overdue') {
        overdue++;
      } else {
        pending++;
      }
    });
    return { paid, pending, overdue, collected };
  }, [members, selMonth, selYear, monthlyAmt]);

  const [searchMember, setSearchMember] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filteredMembers = useMemo(() => {
    let list = members;
    if (statusFilter !== 'all') {
      list = list.filter(m => {
        const p = (m.paymentHistory || []).find(x => Number(x.month) === Number(selMonth) && Number(x.year) === Number(selYear)) || m.currentPayment;
        return String(p?.status || 'pending').toLowerCase() === statusFilter;
      });
    }
    if (searchMember.trim()) {
      const q = searchMember.toLowerCase();
      list = list.filter(m =>
        String(m.name || '').toLowerCase().includes(q) ||
        String(m.phone || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [members, statusFilter, searchMember, selMonth, selYear]);

  // Update payment directly to the backend API (supports current month or any specific cycle month/year)
  const handleUpdatePayment = async (memberId, newStatus, customAmount, extra = {}) => {
    const targetMonth = extra.month !== undefined ? Number(extra.month) : Number(selMonth);
    const targetYear = extra.year !== undefined ? Number(extra.year) : Number(selYear);

    setIsSaving(true);
    setUpdatingMemberId(memberId);
    setUpdatingRowKey(`${memberId}-${targetMonth}-${targetYear}`);

    try {
      const resolvedAmount = customAmount !== undefined && customAmount !== null ? Number(customAmount) : monthlyAmt;
      const res = await makeRequest('/admin/reports/payment-status', {
        method: 'POST',
        body: JSON.stringify({
          groupId: group.id,
          userId: memberId,
          month: targetMonth,
          year: targetYear,
          status: newStatus,
          amount: resolvedAmount,
          dueDate: extra.dueDate || undefined,
          paymentMethod: extra.paymentMethod || 'cash',
          receiptNumber: extra.receiptNumber ? extra.receiptNumber.trim() : undefined,
          notes: extra.notes !== undefined ? String(extra.notes).trim() : undefined,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || 'Failed to update payment status');

      const isSameSelectedMonth = targetMonth === Number(selMonth) && targetYear === Number(selYear);

      // Update locally immediately for instantaneous UI response
      setMembers(prev => prev.map(m => {
        if (Number(m.id || m.userId) !== Number(memberId)) return m;
        const existingHistory = m.paymentHistory || [];
        const hasEntry = existingHistory.some(p => Number(p.month) === targetMonth && Number(p.year) === targetYear);
        const updatedPaidDate = newStatus === 'paid' ? (data.data?.paidDate || new Date().toISOString()) : null;
        const updatedReceipt = data.data?.receiptNumber || (newStatus === 'paid' ? `RCP-${group.id}-${memberId}` : null);
        const updatedNotes = data.data?.notes ?? extra.notes;

        const updatedHistory = hasEntry
          ? existingHistory.map(p => {
              if (Number(p.month) !== targetMonth || Number(p.year) !== targetYear) return p;
              return {
                ...p,
                amount: resolvedAmount,
                status: newStatus,
                paidDate: updatedPaidDate,
                receiptNumber: updatedReceipt,
                notes: updatedNotes ?? p.notes,
              };
            })
          : [
              {
                month: targetMonth,
                year: targetYear,
                monthName: `${MONTHS[targetMonth]} ${targetYear}`,
                amount: resolvedAmount,
                status: newStatus,
                dueDate: `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-15`,
                paidDate: updatedPaidDate,
                receiptNumber: updatedReceipt,
                notes: updatedNotes ?? null,
              },
              ...existingHistory,
            ];

        return {
          ...m,
          currentPayment: isSameSelectedMonth
            ? {
                ...(m.currentPayment || {}),
                amount: resolvedAmount,
                status: newStatus,
                paidDate: updatedPaidDate,
                receiptNumber: updatedReceipt,
                notes: updatedNotes ?? null,
              }
            : m.currentPayment,
          paymentHistory: updatedHistory,
        };
      }));

      // Keep ChitCard drawer's member reference synced if currently open
      setChitCardMember((prev) => {
        if (!prev || Number(prev.id || prev.userId) !== Number(memberId)) return prev;
        const existingHistory = prev.paymentHistory || [];
        const hasEntry = existingHistory.some(p => Number(p.month) === targetMonth && Number(p.year) === targetYear);
        const updatedPaidDate = newStatus === 'paid' ? (data.data?.paidDate || new Date().toISOString()) : null;
        const updatedReceipt = data.data?.receiptNumber || (newStatus === 'paid' ? `RCP-${group.id}-${memberId}` : null);
        const updatedHistory = hasEntry
          ? existingHistory.map(p => (
              Number(p.month) === targetMonth && Number(p.year) === targetYear
                ? { ...p, amount: resolvedAmount, status: newStatus, paidDate: updatedPaidDate, receiptNumber: updatedReceipt }
                : p
            ))
          : [
              { month: targetMonth, year: targetYear, monthName: `${MONTHS[targetMonth]} ${targetYear}`, amount: resolvedAmount, status: newStatus, paidDate: updatedPaidDate, receiptNumber: updatedReceipt },
              ...existingHistory,
            ];
        return { ...prev, paymentHistory: updatedHistory };
      });

      const key = `${targetMonth}-${targetYear}`;
      setLastUpdatedRowKey(key);
      setTimeout(() => setLastUpdatedRowKey((curr) => (curr === key ? null : curr)), 2500);

      showNotice(
        extra.viaOtp
          ? `OTP verified & payment marked as PAID (${MONTHS[targetMonth]} ${targetYear})`
          : `Payment status updated to ${newStatus.toUpperCase()} (${MONTHS[targetMonth]} ${targetYear})`,
        true
      );

      if (onRefreshParent) onRefreshParent();
      return true;
    } catch (err) {
      showNotice(err.message || 'Error updating payment status', false);
      return false;
    } finally {
      setIsSaving(false);
      setUpdatingMemberId(null);
      setUpdatingRowKey(null);
      setEditTarget(null);
      setEditPayment(null);
    }
  };

  // Direct Accept: One-click direct approval without OTP
  const handleQuickAccept = (member, payment) => {
    handleUpdatePayment(member.id || member.userId, 'paid', payment?.amount || monthlyAmt);
  };

  // Open OTP Verification Modal for a member & month
  const openOtpModal = (member, payment, overrideMonth, overrideYear) => {
    const m = overrideMonth !== undefined ? Number(overrideMonth) : Number(selMonth);
    const y = overrideYear !== undefined ? Number(overrideYear) : Number(selYear);
    setOtpTarget({
      member,
      month: m,
      year: y,
      monthName: payment?.monthName || `${MONTHS[m]} ${y}`,
      amount: payment?.amount || monthlyAmt,
      dueDate: payment?.dueDate || `${y}-${String(m + 1).padStart(2, '0')}-15`,
    });
  };

  const STAT_CARDS = [
    { label: 'Paid / Accepted', value: stats.paid, Icon: RiCheckLine, color: '#10B981' },
    { label: 'Pending', value: stats.pending, Icon: RiTimeLine, color: '#F59E0B' },
    { label: 'Overdue', value: stats.overdue, Icon: RiAlertLine, color: '#EF4444' },
    { label: 'Collected This Month', value: formatCurrency(stats.collected), Icon: RiMoneyDollarCircleLine, color: 'var(--primary)' },
  ];

  const getAvailableMonths = () => {
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    let startYear = currentYear;
    let startMonth = 0;

    const groupStart = group.startDate || group.start_date;
    if (groupStart) {
      const parsedDate = typeof groupStart === 'string' ? groupStart.replace(' ', 'T') : groupStart;
      const startDate = new Date(parsedDate);
      if (!Number.isNaN(startDate.getTime())) {
        startYear = startDate.getFullYear();
        startMonth = startDate.getMonth();
      }
    }

    const availableMonths = [];
    const endYear = Math.max(currentYear, startYear);

    for (let y = startYear; y <= endYear; y++) {
      const sMonth = y === startYear ? startMonth : 0;
      let eMonth = 11;

      if (y === endYear) {
        if (endYear === currentYear) {
          eMonth = Math.max(currentMonth, y === startYear ? startMonth : 0);
        } else {
          eMonth = startMonth;
        }
      } else if (y === currentYear) {
        eMonth = currentMonth;
      }

      for (let m = sMonth; m <= eMonth; m++) {
        availableMonths.push({
          index: m,
          year: y,
          name: MONTHS[m],
          id: `${y}-${m}`
        });
      }
    }
    return availableMonths.reverse();
  };

  const availableMonthsList = getAvailableMonths();

  return (
    <>
      {/* ── Page Header & Action Bar Container ── */}
      <div className="reports-header-container">
        <div className="reports-toolbar-row" style={{ borderTop: 'none', padding: '16px 22px', alignItems: 'center' }}>
          {/* Left: Back Button & Title */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 1 }}>
            <button type="button" className="md-back-btn" onClick={onClose} title="Back to Groups">
              <RiArrowLeftLine size={18} />
            </button>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 2 }}>
                <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: 'var(--text-heading, #0B140E)' }}>
                  {group.name}
                </h3>
                {isCurrentMonth && (
                  <span style={{ background: '#2E7D32', color: '#fff', padding: '2px 8px', borderRadius: 100, fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <RiTimeLine size={10} /> CURRENT CYCLE
                  </span>
                )}
              </div>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted, #6B7A6E)', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500 }}>
                <RiMoneyDollarCircleLine size={14} color="#10b981" /> {formatCurrency(monthlyAmt)}/mo per member
                <span style={{ color: '#cbd5e1' }}>·</span>
                <RiGroupLine size={14} /> {members.length} registered members
              </p>
            </div>
          </div>

          {/* Right: Refresh & Month Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="reports-refresh-btn"
              onClick={() => loadGroupMembers(selMonth, selYear)}
              title="Refresh Live Payments"
            >
              <RiRefreshLine size={15} className={loading ? 'spin-anim' : ''} />
              <span>Refresh</span>
            </button>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="reports-refresh-btn"
                onClick={() => setShowMonthPicker(v => !v)}
                style={{ fontWeight: 700, borderColor: 'var(--primary-border, #C8DEC9)' }}
              >
                <RiCalendarLine size={16} color="var(--primary)" />
                <span>{MONTHS[selMonth]} {selYear}</span>
                <RiArrowRightSLine size={16} color="var(--primary)" style={{ transform: showMonthPicker ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }} />
              </button>

              {showMonthPicker && (
                <div className="md-month-picker" style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 50, width: 220, margin: 0 }}>
                  {availableMonthsList.map((mInfo) => (
                    <button
                      type="button"
                      key={mInfo.id}
                      className={`md-month-item${mInfo.index === selMonth && mInfo.year === selYear ? ' active' : ''}`}
                      onClick={() => { setSelMonth(mInfo.index); setSelYear(mInfo.year); setShowMonthPicker(false); }}
                    >
                      {mInfo.name} {mInfo.year}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div key={notice.key} className={`rp-toast ${notice.success ? 'success' : 'error'}`} role="status" aria-live="polite">
          <div className="rp-toast-icon">
            {notice.success ? <RiCheckCircleLine size={18} /> : <RiAlertLine size={18} />}
          </div>
          <span className="rp-toast-text">{notice.text}</span>
          <button type="button" className="rp-toast-close" onClick={dismissNotice} title="Dismiss">
            <RiCloseLine size={15} />
          </button>
          <span className="rp-toast-progress" />
        </div>
      )}

      {/* ── Stats Row ── */}
      <div className="md-stats-row" style={{ background: 'transparent', borderBottom: 'none', padding: '0 0 4px', gap: 14 }}>
        {STAT_CARDS.map(s => (
          <div key={s.label} className="md-stat-card" style={{ background: '#ffffff', border: '1px solid #DCE3DC', borderRadius: 12, boxShadow: '0 2px 6px rgba(27,51,34,0.03)', padding: '16px 12px' }}>
            <div style={{ background: `${s.color}15`, padding: 8, borderRadius: 8, marginBottom: 2 }}>
              <s.Icon size={20} color={s.color} />
            </div>
            <span className="md-stat-val" style={{ color: '#0B140E', fontSize: 20, fontWeight: 800 }}>{s.value}</span>
            <span className="md-stat-lbl" style={{ color: '#6B7A6E', fontWeight: 700, fontSize: 11, letterSpacing: '0.04em' }}>{s.label}</span>
          </div>
        ))}
      </div>

      {/* ── Table Toolbar (Search & Filter Pills) ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#f1f5f9', padding: '3px 4px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
          {[
            { key: 'all', label: `All (${members.length})` },
            { key: 'paid', label: `Paid (${stats.paid})` },
            { key: 'pending', label: `Pending (${stats.pending})` },
            { key: 'overdue', label: `Overdue (${stats.overdue})` },
          ].map(f => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              style={{
                padding: '5px 12px',
                border: 'none',
                borderRadius: 6,
                background: statusFilter === f.key ? '#ffffff' : 'transparent',
                color: statusFilter === f.key ? '#1B3322' : '#64748b',
                fontWeight: statusFilter === f.key ? 700 : 600,
                fontSize: 12.5,
                cursor: 'pointer',
                boxShadow: statusFilter === f.key ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                transition: 'all 0.15s ease',
              }}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, justifyContent: 'flex-end', minWidth: 280 }}>
          <div style={{ position: 'relative', width: '100%', maxWidth: 300 }}>
            <RiSearchLine size={15} color="#94a3b8" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            <input
              type="text"
              placeholder="Search member name or phone..."
              value={searchMember}
              onChange={e => setSearchMember(e.target.value)}
              style={{
                width: '100%',
                height: 36,
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: '6px 30px 6px 32px',
                fontSize: 13,
                outline: 'none',
              }}
            />
            {searchMember && (
              <button
                type="button"
                onClick={() => setSearchMember('')}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <RiCloseLine size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Table View ── */}
      <div className="rp-table-container">
        <div className="rp-table-wrapper">
          <table className="rp-table">
            <thead>
              <tr>
                <th style={{ width: 36, textAlign: 'center' }}>#</th>
                <th>Member</th>
                <th>Auction Status</th>
                <th>Monthly Due</th>
                <th>Status</th>
                <th>Collection Record</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="skeleton-pulse" style={{ pointerEvents: 'none' }}>
                    <td style={{ textAlign: 'center' }}><div style={{ width: 16, height: 12, background: '#e2e8f0', margin: '0 auto', borderRadius: 3 }} /></td>
                    <td>
                      <div className="rp-cell-member">
                        <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#e2e8f0' }} />
                        <div>
                          <div style={{ width: 110, height: 14, background: '#e2e8f0', borderRadius: 4, marginBottom: 5 }} />
                          <div style={{ width: 70, height: 11, background: '#e2e8f0', borderRadius: 4 }} />
                        </div>
                      </div>
                    </td>
                    <td><div style={{ width: 90, height: 20, background: '#e2e8f0', borderRadius: 100 }} /></td>
                    <td><div style={{ width: 65, height: 14, background: '#e2e8f0', borderRadius: 4 }} /></td>
                    <td><div style={{ width: 75, height: 20, background: '#e2e8f0', borderRadius: 100 }} /></td>
                    <td><div style={{ width: 100, height: 12, background: '#e2e8f0', borderRadius: 4 }} /></td>
                    <td><div style={{ width: 180, height: 30, background: '#e2e8f0', borderRadius: 6, marginLeft: 'auto' }} /></td>
                  </tr>
                ))
              ) : filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '48px 0', color: '#64748b' }}>
                    <RiGroupLine size={36} color="#cbd5e1" style={{ marginBottom: 8 }} />
                    <p style={{ margin: 0, fontWeight: 600 }}>No members found matching your filter</p>
                  </td>
                </tr>
              ) : (
                filteredMembers.map((m, idx) => {
                  const payment = (m.paymentHistory || []).find(p => Number(p.month) === Number(selMonth) && Number(p.year) === Number(selYear)) || m.currentPayment;
                  const status = payment?.status || 'pending';
                  const color = scOf(status);
                  const isPaid = status === 'paid';
                  const initials = String(m.name || '?').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
                  const memberId = m.id || m.userId;
                  const isUpdating = updatingMemberId === memberId;

                  return (
                    <tr key={memberId}>
                      <td style={{ textAlign: 'center', fontWeight: 700, color: '#94a3b8', fontSize: 12 }}>
                        {idx + 1}
                      </td>
                      <td>
                        <div className="rp-cell-member">
                          <div className="rp-avatar" style={{ background: `${color}18`, color, border: `1.5px solid ${color}33` }}>
                            {initials}
                          </div>
                          <div className="rp-name-info">
                            <span className="rp-name">{m.name}</span>
                            <span className="rp-sub">
                              <RiPhoneLine size={11} /> {m.phone || '--'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {m.hasWonAuction ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            background: '#fef3c7',
                            color: '#b45309',
                            border: '1px solid #fde68a',
                            padding: '3px 10px',
                            borderRadius: 100,
                            fontSize: 11,
                            fontWeight: 700
                          }}>
                            <ShieldCheck size={12} color="#d97706" /> Prize Received {m.auctionPrize?.amountTaken ? `(₹${Number(m.auctionPrize.amountTaken).toLocaleString('en-IN')})` : ''}
                          </span>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            background: '#f1f5f9',
                            color: '#64748b',
                            border: '1px solid #e2e8f0',
                            padding: '3px 10px',
                            borderRadius: 100,
                            fontSize: 11,
                            fontWeight: 600
                          }}>
                            Eligible for Auction
                          </span>
                        )}
                      </td>
                      <td>
                        <strong style={{ fontSize: 14, color: '#0f172a' }}>
                          {formatCurrency(payment?.amount || monthlyAmt)}
                        </strong>
                      </td>
                      <td>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '3px 10px',
                          borderRadius: 100,
                          fontSize: 11,
                          fontWeight: 700,
                          background: `${color}18`,
                          color: color,
                          border: `1px solid ${color}33`
                        }}>
                          <StatusIcon status={status} size={11} />
                          {status.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        {isPaid && payment?.paidDate ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <span style={{ fontSize: 12, color: '#2E7D32', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                              <RiCheckLine size={12} /> Paid: {formatDate(payment.paidDate)}
                            </span>
                            {payment.receiptNumber && (
                              <span style={{ fontSize: 11, color: '#64748b', display: 'flex', alignItems: 'center', gap: 4 }}>
                                <RiFileListLine size={10} /> {payment.receiptNumber}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: 12, color: status === 'overdue' ? '#dc2626' : '#64748b', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <RiCalendarLine size={12} /> Due: {formatDate(payment?.dueDate || `${selYear}-${String(selMonth + 1).padStart(2, '0')}-15`)}
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="rp-actions-group">
                          {!isPaid ? (
                            <>
                              <button
                                type="button"
                                className="rp-act-otp-btn rp-act-compact"
                                disabled={isUpdating}
                                onClick={() => openOtpModal(m, payment)}
                                title="Send OTP to user and verify to accept payment"
                              >
                                <KeyRound size={12} />
                                <span>Verify OTP</span>
                              </button>

                              <button
                                type="button"
                                className="rp-act-direct-btn rp-act-compact"
                                disabled={isUpdating}
                                onClick={() => handleQuickAccept(m, payment)}
                                title="Direct Accept & Confirm Payment without OTP"
                              >
                                {isUpdating ? <RiLoader4Line size={12} className="spin-anim" /> : <RiCheckLine size={12} />}
                                <span>Direct Accept</span>
                              </button>
                            </>
                          ) : (
                            <span className="rp-accepted-pill">
                              <RiCheckCircleLine size={12} /> Accepted
                            </span>
                          )}

                          <button
                            type="button"
                            className="reports-refresh-btn rp-act-compact"
                            onClick={() => { setEditTarget(m); setEditPayment(payment); }}
                            title="Edit Status & Payment Details"
                          >
                            <RiEditLine size={12} /> <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            className="reports-refresh-btn rp-act-compact"
                            onClick={() => setChitCardMember(m)}
                            title="View Full Ledger History & Chit Card"
                          >
                            <RiHistoryLine size={12} /> <span>Ledger</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Chit Card Panel */}
      {chitCardMember && (
        <MemberChitCard
          group={group}
          member={chitCardMember}
          monthlyAmount={monthlyAmt}
          onClose={() => setChitCardMember(null)}
          onOpenOtpForRow={(row) => openOtpModal(chitCardMember, row, row.month, row.year)}
          onDirectAcceptRow={(row) =>
            handleUpdatePayment(chitCardMember.id || chitCardMember.userId, 'paid', row.amount || monthlyAmt, {
              month: row.month,
              year: row.year,
              dueDate: row.dueDate,
            })
          }
          updatingKey={updatingRowKey}
          lastUpdatedRowKey={lastUpdatedRowKey}
        />
      )}

      {/* Payment Editor */}
      {editTarget && (
        <PaymentEditor
          member={editTarget}
          payment={editPayment}
          selMonth={selMonth}
          selYear={selYear}
          monthlyAmount={monthlyAmt}
          onSave={handleUpdatePayment}
          onSwitchToOtp={(customAmount) => {
            const targetMem = editTarget;
            const targetPay = editPayment;
            setEditTarget(null);
            setEditPayment(null);
            openOtpModal(targetMem, { ...(targetPay || {}), amount: customAmount });
          }}
          onClose={() => { setEditTarget(null); setEditPayment(null); }}
          isSubmitting={isSaving}
        />
      )}

      {/* OTP Verification Modal */}
      {otpTarget && (
        <PaymentOtpModal
          target={otpTarget}
          group={group}
          onConfirmPayment={handleUpdatePayment}
          onClose={() => setOtpTarget(null)}
        />
      )}
    </>
  );
};

export default MemberDetailsPanel;
