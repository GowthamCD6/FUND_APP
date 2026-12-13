import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { formatDate } from '../../../utils/formatters.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import {
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle2,
  Clock,
  AlertCircle,
  Calendar,
  TrendingDown,
  Percent,
  FileText,
  MessageCircle,
  Loader2,
  Info,
  Trophy
} from 'lucide-react';
import './GroupDetailedInfo.css';

const formatCurrency = (amount) => {
  if (amount == null || amount === '' || isNaN(amount)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amount));
};

const GroupDetailedInfo = ({ group, onClose }) => {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const today = new Date();
  const [selectedDate, setSelectedDate] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [monthlyData, setMonthlyData] = useState({});
  const [loading, setLoading] = useState(true);

  const monthNamesArray = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthKey = `${monthNamesArray[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`;

  let minDate = new Date(1900, 0, 1);
  if (group.startDate) {
    const parseStart = new Date(group.startDate);
    if (!isNaN(parseStart)) {
      minDate = new Date(parseStart.getFullYear(), parseStart.getMonth(), 1);
    }
  }

  const currentMonthDate = new Date(today.getFullYear(), today.getMonth(), 1);
  const isPrevDisabled = selectedDate <= minDate;
  const isNextDisabled = selectedDate >= currentMonthDate;

  useEffect(() => {
    const fetchMonthlyInfo = async () => {
      try {
        setLoading(true);
        const endpoint = `/user/portfolio/${group.id || group.groupId}/months`;
        const response = await makeRequest(endpoint);
        const result = await safeJson(response);
        if (result.success && result.data) {
          setMonthlyData(result.data);
        }
      } catch (error) {
        console.error('Error fetching monthly data:', error);
      } finally {
        setLoading(false);
      }
    };
    if (group.id || group.groupId) {
      fetchMonthlyInfo();
    } else {
      setLoading(false);
    }
  }, [group]);

  const monthData = monthlyData[monthKey] || {
    status: 'pending',
    paymentAmount: null,
    discount: null,
    commission: null,
    netAmount: null,
    dueDate: null,
    auctionWinner: null,
    amountTaken: null,
    auctionDate: null,
    paidDate: null,
    daysPending: 0,
  };

  const computeDefaultDueDate = (monthDate, startDate) => {
    if (!startDate || !monthDate) return null;
    const start = new Date(startDate);
    if (isNaN(start.getTime())) return null;

    const day = start.getDate();
    const dueDay = day > 1 ? day - 1 : 0;

    let dueDate;
    if (dueDay > 0) {
      dueDate = new Date(monthDate.getFullYear(), monthDate.getMonth(), dueDay);
    } else {
      dueDate = new Date(monthDate.getFullYear(), monthDate.getMonth(), 0);
    }

    return dueDate.toISOString().split('T')[0];
  };

  const effectiveDueDate = monthData.dueDate || computeDefaultDueDate(selectedDate, group.startDate);

  const getAmountToPay = () => {
    if (monthData.paymentAmount != null && !isNaN(monthData.paymentAmount)) return monthData.paymentAmount;
    if (monthData.netAmount != null && !isNaN(monthData.netAmount)) return monthData.netAmount;
    const pool = Number(group.investmentAmount) || 0;
    const totalMos = Number(group.totalMonths) || 20;
    return Number(group.monthlyContribution) || (pool > 0 ? Math.round(pool / totalMos) : null);
  };
  const amountToPayThisMonth = getAmountToPay();

  const getEffectiveStatus = () => {
    const raw = String(monthData.status || '').toLowerCase();
    if (raw === 'paid' || raw === 'completed') return 'paid';

    if (group?.startDate) {
      const start = new Date(group.startDate);
      if (!isNaN(start.getTime())) {
        const todayDate = new Date();
        const currentRunningMonth = (todayDate.getFullYear() - start.getFullYear()) * 12 + (todayDate.getMonth() - start.getMonth()) + 1;
        const selectedMonthNum = (selectedDate.getFullYear() - start.getFullYear()) * 12 + (selectedDate.getMonth() - start.getMonth()) + 1;
        if (selectedMonthNum < currentRunningMonth) {
          return 'overdue';
        }
        return 'pending';
      }
    }
    return raw === 'overdue' ? 'overdue' : 'pending';
  };

  const effectiveStatus = getEffectiveStatus();

  const renderStatusIcon = () => {
    switch (effectiveStatus) {
      case 'paid':
        return <CheckCircle2 size={22} />;
      case 'pending':
        return <Clock size={22} />;
      case 'overdue':
        return <AlertCircle size={22} />;
      default:
        return <Info size={22} />;
    }
  };

  const getSelectedMonthDisplay = () => {
    let monthNumber = null;
    if (group?.startDate) {
      const start = new Date(group.startDate);
      if (!isNaN(start.getTime())) {
        monthNumber = (selectedDate.getFullYear() - start.getFullYear()) * 12 + (selectedDate.getMonth() - start.getMonth()) + 1;
      }
    }
    const total = group?.totalMonths || group?.duration || group?.totalCycles || null;
    const monthName = selectedDate.toLocaleDateString(language === 'ta' ? 'ta-IN' : 'en-IN', { month: 'short', year: 'numeric' });

    if (monthNumber && monthNumber > 0) {
      if (total) {
        return t('Month {num} of {total} ({month})', { num: monthNumber, total, month: monthName });
      }
      return t('Month {num} ({month})', { num: monthNumber, month: monthName });
    }
    return monthName;
  };

  const selectedMonthDisplay = getSelectedMonthDisplay();

  return (
    <>
      <div className="gdi-overlay" onClick={onClose} />
      <div className="gdi-panel" role="dialog" aria-modal="true" aria-label={t('Scheme monthly statement')}>
        {/* Header */}
        <div className="gdi-header">
          <div>
            <span className="gdi-kicker">{t('Monthly Statement & Auction Breakdown')}</span>
            <h2 className="gdi-title">{group.groupName || group.name || t('Scheme Statement')}</h2>
            <p className="gdi-subtitle">{t('Cycle installments, dividend deductions & auction outcome')}</p>
          </div>
          <button type="button" className="gdi-close-btn" onClick={onClose} aria-label={t('Close panel')}>
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="gdi-content">
          {loading ? (
            <div className="gdi-loading">
              <Loader2 size={32} className="gdi-spin" />
              <p>{t('Loading monthly ledger data...')}</p>
            </div>
          ) : (
            <>
              {/* Month Selector */}
              <div className="gdi-month-selector">
                <button
                  type="button"
                  className={`gdi-month-nav ${isPrevDisabled ? 'disabled' : ''}`}
                  onClick={() => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() - 1, 1))}
                  disabled={isPrevDisabled}
                >
                  <ChevronLeft size={18} /> {t('Prev')}
                </button>

                <div className="gdi-month-display">
                  <span className="gdi-month-label">{t('Viewing Cycle')}</span>
                  <strong className="gdi-month-value">
                    {selectedDate.toLocaleDateString(language === 'ta' ? 'ta-IN' : 'en-IN', { month: 'long', year: 'numeric' })}
                  </strong>
                  {selectedDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) ===
                    today.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) && (
                    <span className="gdi-current-badge">{t('Current')}</span>
                  )}
                </div>

                <button
                  type="button"
                  className={`gdi-month-nav ${isNextDisabled ? 'disabled' : ''}`}
                  onClick={() => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 1))}
                  disabled={isNextDisabled}
                >
                  {t('Next')} <ChevronRight size={18} />
                </button>
              </div>

              {/* Status Banner */}
              <div className={`gdi-status-banner ${effectiveStatus}`}>
                <div className="gdi-status-icon-wrapper">
                  {renderStatusIcon()}
                </div>
                <div className="gdi-status-text">
                  <div className="gdi-status-header-line">
                    <span className="gdi-status-label">{t('Remittance Status')}</span>
                    <span className="gdi-status-month-badge">{selectedMonthDisplay}</span>
                  </div>
                  <div className="gdi-status-val">
                    {effectiveStatus === 'paid'
                      ? t('PAID')
                      : effectiveStatus === 'overdue'
                      ? t('OVERDUE')
                      : t('PENDING')}
                  </div>
                </div>

                <div className="gdi-status-extra">
                  {(effectiveStatus === 'pending' || effectiveStatus === 'overdue') && monthData.daysPending > 0 && (
                    <>
                      <div className="gdi-extra-val">{monthData.daysPending}</div>
                      <div className="gdi-extra-label">
                        {effectiveStatus === 'overdue' ? t('days overdue') : t('days left')}
                      </div>
                    </>
                  )}
                  {effectiveStatus === 'paid' && monthData.paidDate && (
                    <>
                      <div className="gdi-extra-label">{t('Paid on')}</div>
                      <div className="gdi-extra-val-date">{formatDate(monthData.paidDate)}</div>
                    </>
                  )}
                </div>
              </div>

              {/* Payment Breakdown Card */}
              <div className="gdi-card">
                <div className="gdi-card-header">
                  <h3>{t('Installment Breakdown')}</h3>
                </div>

                <div className="gdi-breakdown-row main-amount">
                  <div className="gdi-b-label">
                    {effectiveStatus === 'paid' ? t('Installment Remitted') : t('Installment Payable')}
                  </div>
                  <div className="gdi-b-val highlight">{formatCurrency(amountToPayThisMonth)}</div>
                </div>

                <div className="gdi-breakdown-grid">
                  <div className="gdi-b-item">
                    <div className="gdi-b-item-label">
                      <TrendingDown size={13} /> {t('Dividend Discount')}
                    </div>
                    <div className="gdi-b-item-val">
                      {monthData.discount != null ? formatCurrency(monthData.discount) : '—'}
                    </div>
                  </div>
                  <div className="gdi-b-item">
                    <div className="gdi-b-item-label">
                      <Percent size={13} /> {t('Foreman Commission')}
                    </div>
                    <div className="gdi-b-item-val">
                      {monthData.commission != null ? formatCurrency(monthData.commission) : '—'}
                    </div>
                  </div>
                </div>

                {(effectiveStatus === 'pending' || effectiveStatus === 'overdue') && effectiveDueDate && (
                  <div className={`gdi-due-alert ${effectiveStatus}`}>
                    <Calendar size={15} />
                    <span>
                      {effectiveStatus === 'overdue' ? t('Due date passed:') : t('Scheduled due date:')}{' '}
                      <strong>{formatDate(effectiveDueDate)}</strong>
                    </span>
                  </div>
                )}
              </div>

              {/* Auction Winner Card */}
              <div className="gdi-card">
                <div className="gdi-card-header">
                  <Trophy size={16} className="gdi-trophy-icon" />
                  <h3>{t('Cycle Auction Summary')}</h3>
                </div>

                <div className="gdi-auction-info">
                  <div className="gdi-a-row">
                    <span>{t('Declared Winner')}</span>
                    <strong>{monthData.auctionWinner && monthData.auctionWinner !== 'N/A' ? monthData.auctionWinner : t('Not Declared')}</strong>
                  </div>
                  <div className="gdi-a-row">
                    <span>{t('Prize Amount Disbursed')}</span>
                    <strong className="gdi-a-amount">{formatCurrency(monthData.amountTaken)}</strong>
                  </div>
                  <div className="gdi-a-row">
                    <span>{t('Auction Date')}</span>
                    <strong>{monthData.auctionDate ? formatDate(monthData.auctionDate) : '—'}</strong>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Actions Footer */}
        {!loading && (
          <div className="gdi-footer">
            <button
              type="button"
              className="gdi-btn-secondary"
              onClick={() => {
                onClose();
                navigate('/user/chat');
              }}
            >
              <MessageCircle size={16} />
              <span>{t('Message Admin')}</span>
            </button>
            <button
              type="button"
              className="gdi-btn-primary"
              onClick={() => {
                onClose();
                navigate('/user/group-card');
              }}
            >
              <FileText size={16} />
              <span>{t('Open Full Passbook')}</span>
            </button>
          </div>
        )}
      </div>
    </>
  );
};

export default GroupDetailedInfo;
