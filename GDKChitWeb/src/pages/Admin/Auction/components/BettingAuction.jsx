import React from 'react';
import {
  Gavel as RiGavelLine, Users as RiGroupLine, Play as RiPlayLine, Pause as RiPauseLine,
  RotateCcw as RiResetLine, Timer as RiTimerLine, Trophy as RiTrophyLine, Crown as RiCrownLine,
  History as RiHistoryLine, Zap as RiZapLine, AlertTriangle as RiAlertLine
} from 'lucide-react';
import { useLanguage } from '../../../../context/LanguageContext.jsx';

import './BettingAuction.css';

const BettingAuction = ({
  selectedGroup,
  participants,
  joinedParticipants = new Set(),
  wsConnected,
  activeBidders,
  auctionHistory,
  auctionStarted,
  isAuctionActive,
  poolAmount,
  setPoolAmount,
  initialAmount,
  setInitialAmount,
  auctionDuration,
  setAuctionDuration,
  timeRemaining,
  setTimeRemaining,
  handleStartBettingAuction,
  handlePauseAuction,
  handleResumeAuction,
  handleResetBettingAuction,
  handleEndAuction,
  getCurrentLowestBid,
  formatTime,
  formatCurrency,
  errorMessage = ''
}) => {
  const { t, language } = useLanguage();
  const allJoined = participants.length > 0 && participants.every(p => joinedParticipants.has(String(p.userId || p.id)));
  const joinedCount = participants.filter(p => joinedParticipants.has(String(p.userId || p.id))).length;

  return (
    <div className="auc-betting-live-layout">
      <div className="auc-live-controls-card">
        <div className="auc-live-controls-header">
          <div className="auc-controls-icon-wrap" style={{ background: '#EBF3ED', color: '#1B3322' }}>
            <RiGavelLine size={24} color="#1B3322" />
          </div>
          <div>
            <h4 className="auc-controls-title">{t('Auction Monitor')}</h4>
            <p className="auc-controls-subtitle">{t('Real-time reverse bidding auction')}</p>
          </div>
        </div>

        {/* Member Readiness Status Banner */}
        {!auctionStarted && (
          <div style={{
            margin: '12px 0 16px',
            padding: '10px 14px',
            borderRadius: '8px',
            background: allJoined ? '#EBF3ED' : '#FDF6F0',
            border: `1px solid ${allJoined ? '#C8DEC9' : '#E8D5C4'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '13px',
            fontWeight: 600,
            color: allJoined ? '#1B3322' : '#A3704C'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: allJoined ? '#2E7D32' : '#A3704C',
                display: 'inline-block'
              }} />
              <span>
                {allJoined 
                  ? t('All members have joined and are ready!') 
                  : t('Waiting for members to apply/join: {joined}/{total} joined', { joined: joinedCount, total: participants.length })}
              </span>
            </div>
            <span style={{ fontSize: '12px', fontWeight: 700 }}>
              {Math.round((joinedCount / Math.max(participants.length, 1)) * 100)}%
            </span>
          </div>
        )}

        {errorMessage && (
          <div style={{
            marginBottom: 14,
            padding: '10px 14px',
            borderRadius: '6px',
            background: '#FDECEC',
            border: '1px solid #F5C6C6',
            color: '#D32F2F',
            fontSize: '13px',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}>
            <RiAlertLine size={16} />
            <span>{t(errorMessage)}</span>
          </div>
        )}

        {!auctionStarted && (
          <div className="auc-initial-amount-card">
            <div className="auc-form-grid-row">
              {/* Field 1: Pool Amount */}
              <div className="auc-form-col">
                <label className="auc-input-label">{t('Pool Amount')}</label>
                <div className="auc-amount-input-row">
                  <span className="auc-currency-symbol">₹</span>
                  <input
                    type="number"
                    className="auc-amount-input"
                    value={poolAmount}
                    onChange={e => setPoolAmount(e.target.value)}
                    placeholder={t('Enter Pool Amount...')}
                  />
                </div>
                <span className="auc-input-hint">{t('Total chit fund value')}</span>
              </div>

              {/* Field 2: Initial Bidding Start Amount */}
              <div className="auc-form-col">
                <label className="auc-input-label">{t('Initial Bidding Start Amount')}</label>
                <div className="auc-amount-input-row">
                  <span className="auc-currency-symbol">₹</span>
                  <input
                    type="number"
                    className="auc-amount-input"
                    value={initialAmount}
                    onChange={e => setInitialAmount(e.target.value)}
                    placeholder={selectedGroup ? String(selectedGroup.groupAmount / selectedGroup.duration) : ''}
                  />
                </div>
                <span className="auc-input-hint">{t('Multiples of ₹1,000')}</span>
              </div>

              {/* Field 3: Duration */}
              <div className="auc-form-col">
                <label className="auc-input-label">{t('Duration')}</label>
                <select
                  className="auc-duration-select"
                  value={auctionDuration}
                  onChange={e => {
                    const val = Number(e.target.value);
                    setAuctionDuration(val);
                    setTimeRemaining(val);
                  }}
                >
                  <option value={120}>{t('2 minutes')}</option>
                  <option value={180}>{t('3 minutes')}</option>
                  <option value={300}>{t('5 minutes (default)')}</option>
                  <option value={600}>{t('10 minutes')}</option>
                </select>
                <span className="auc-input-hint">{t('Bidding countdown')}</span>
              </div>
            </div>
          </div>
        )}

        <div className="auc-control-buttons">
          <button
            className="auc-ctrl-btn auc-ctrl-start"
            disabled={isAuctionActive || auctionStarted || !allJoined}
            onClick={handleStartBettingAuction}
            style={{
              opacity: (isAuctionActive || auctionStarted || !allJoined) ? 0.6 : 1,
              cursor: (isAuctionActive || auctionStarted || !allJoined) ? 'not-allowed' : 'pointer',
              background: allJoined ? '#2E7D32' : '#6B7A6E'
            }}
            title={!allJoined ? t('All selected members must join before starting the auction') : t('Start Auction')}
          >
            <RiPlayLine size={16} />
            {allJoined ? t('Start Auction') : t('Waiting for Users...')}
          </button>
          <button
            className="auc-ctrl-btn auc-ctrl-pause"
            disabled={!auctionStarted}
            onClick={isAuctionActive ? handlePauseAuction : handleResumeAuction}
          >
            {isAuctionActive ? <RiPauseLine size={16} /> : <RiPlayLine size={16} />}
            {isAuctionActive ? t('Pause') : t('Resume')}
          </button>
          <button
            className="auc-ctrl-btn auc-ctrl-reset"
            onClick={handleResetBettingAuction}
          >
            <RiResetLine size={16} />
            {t('Reset')}
          </button>
        </div>
      </div>

      <div className={`auc-timer-card ${timeRemaining < 60 ? 'warning' : ''}`}>
        <RiTimerLine size={36} color={timeRemaining < 60 ? '#EF4444' : '#6B46C1'} />
        <div className={`auc-timer-value ${timeRemaining < 60 ? 'warning' : ''}`}>
          {formatTime(timeRemaining)}
        </div>
        <span className="auc-timer-label">
          {isAuctionActive ? t('Time Remaining') : auctionStarted ? t('Paused') : t('Duration')}
        </span>
        {isAuctionActive && timeRemaining < 60 && (
          <div className="auc-timer-warning-badge">
            <RiAlertLine size={14} />
            {t('Less than 1 minute!')}
          </div>
        )}
      </div>

      <div className="auc-stats-row">
        <div className="auc-stat-card">
          <div className="auc-stat-icon blue">
            <RiGroupLine size={20} />
          </div>
          <div className="auc-stat-value">{participants.length}</div>
          <div className="auc-stat-label">{t('Participants')}</div>
        </div>
        <div className="auc-stat-card">
          <div className="auc-stat-icon purple">
            <RiTrophyLine size={20} />
          </div>
          <div className="auc-stat-value" style={{ fontSize: 14 }}>
            {formatCurrency(getCurrentLowestBid())}
          </div>
          <div className="auc-stat-label">{t('Lowest Bid')}</div>
        </div>
        <div className="auc-stat-card">
          <div className="auc-stat-icon green">
            <RiHistoryLine size={20} />
          </div>
          <div className="auc-stat-value">{auctionHistory.length}</div>
          <div className="auc-stat-label">{t('Total Bids')}</div>
        </div>
      </div>

      <div className="auc-live-grid">
        <div className="auc-section-card">
          <div className="auc-section-header">
            <RiGroupLine size={18} color="#1B3322" />
            <span>{t('Participants Joined ({joined}/{total})', { joined: joinedCount, total: participants.length })}</span>
          </div>
          <div className="auc-bidder-list" style={{ maxHeight: '240px', overflowY: 'auto' }}>
            {participants.map((p) => {
              const hasJoined = joinedParticipants.has(String(p.userId || p.id));
              return (
                <div key={p.userId || p.id} className="auc-bidder-row">
                  <div className="auc-bidder-info">
                    <div className="auc-m-avatar">
                      {(p.name || 'U').substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="auc-m-name">{p.name}</div>
                      <div className="auc-m-phone">{p.phone || '--'}</div>
                    </div>
                  </div>
                  <div>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: '11.5px',
                      fontWeight: 700,
                      padding: '3px 8px',
                      borderRadius: '12px',
                      background: hasJoined ? '#EBF3ED' : '#FDF6F0',
                      color: hasJoined ? '#2E7D32' : '#A3704C',
                      border: `1px solid ${hasJoined ? '#C8DEC9' : '#E8D5C4'}`
                    }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: hasJoined ? '#2E7D32' : '#A3704C' }} />
                      {hasJoined ? t('Ready') : t('Pending')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="auc-section-card">
          <div className="auc-section-header">
            <RiZapLine size={18} color="#10B981" />
            <span>{t('Live Bidders')}</span>
            {wsConnected && (
              <div className="auc-connection-badge">
                <div className="auc-connection-dot"></div>
                {t('Connected')}
              </div>
            )}
          </div>
          {activeBidders.length === 0 ? (
            <div className="auc-empty-section">
              <RiGroupLine size={32} color="#d1d5db" />
              <p>{t('Waiting for bids...')}</p>
            </div>
          ) : (
            <div className="auc-bidder-list">
              {activeBidders
                .sort((a, b) => a.amount - b.amount)
                .map((bidder, index) => (
                  <div key={bidder.userId} className={`auc-bidder-row ${index === 0 ? 'leader' : ''}`}>
                    <div className="auc-bidder-info">
                      <div className={`auc-m-avatar ${index === 0 ? 'leader' : ''}`}>
                        {(bidder.userName || 'U').substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="auc-m-name">{bidder.userName}</div>
                        <div className="auc-m-phone">
                          {new Date(bidder.timestamp).toLocaleTimeString(language === 'ta' ? 'ta-IN' : 'en-IN')}
                        </div>
                      </div>
                    </div>
                    <div className="auc-bidder-amount-wrap">
                      <span className={`auc-bidder-amount ${index === 0 ? 'leader' : ''}`}>
                        {formatCurrency(bidder.amount)}
                      </span>
                      {index === 0 && <RiCrownLine size={16} color="#FFD700" />}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>

        <div className="auc-section-card">
          <div className="auc-section-header">
            <RiTrophyLine size={18} color="#6B46C1" />
            <span>{t('Leaderboard')}</span>
          </div>
          {participants.filter(p => p.bid > 0).length === 0 ? (
            <div className="auc-empty-section">
              <RiGroupLine size={32} color="#d1d5db" />
              <p>{t('No bids placed yet')}</p>
            </div>
          ) : (
            <div className="auc-bidder-list">
              {participants
                .filter(p => p.bid > 0)
                .sort((a, b) => a.bid - b.bid)
                .map((p, index) => (
                  <div key={p.userId} className={`auc-bidder-row ${index === 0 ? 'leader' : ''}`}>
                    <div className="auc-bidder-info">
                      <div className={`auc-m-avatar ${index === 0 ? 'leader' : ''}`}>
                        {(p.name || 'U').substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="auc-m-name">{p.name}</div>
                        <div className="auc-m-phone">{p.phone}</div>
                      </div>
                    </div>
                    <div className="auc-bidder-amount-wrap">
                      <span className={`auc-bidder-amount ${index === 0 ? 'leader' : ''}`}>
                        {formatCurrency(p.bid)}
                      </span>
                      <span className="auc-rank">#{index + 1}</span>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      <div className="auc-section-card" style={{ marginTop: 16 }}>
        <div className="auc-section-header">
          <RiHistoryLine size={18} color="#6B46C1" />
          <span>{t('Bid History')}</span>
        </div>
        {auctionHistory.length === 0 ? (
          <div className="auc-empty-section">
            <RiHistoryLine size={32} color="#d1d5db" />
            <p>{t('No activity yet')}</p>
          </div>
        ) : (
          <div className="auc-history-list">
            {[...auctionHistory].reverse().map((entry, index) => (
              <div key={`${entry.userId}-${entry.bid}-${index}`} className="auc-history-row">
                <div>
                  <div className="auc-history-user">{entry.user}</div>
                  <div className="auc-history-time">{entry.time}</div>
                </div>
                <span className="auc-history-bid">{formatCurrency(entry.bid)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {auctionStarted && (
        <div className="auc-betting-footer" style={{ marginTop: 20 }}>
          <button className="auc-btn-finish" onClick={handleEndAuction}>
            {t('End Auction & Declare Winner')}
          </button>
        </div>
      )}
    </div>
  );
};

export default BettingAuction;
