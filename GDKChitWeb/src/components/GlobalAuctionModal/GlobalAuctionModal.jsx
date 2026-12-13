import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gavel, Sparkles, Check, X, ShieldCheck, RefreshCw } from 'lucide-react';
import { useAuctionContext } from '../../context/AuctionContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import AuctionWebSocketService from '../../services/AuctionWebSocketService.js';
import { makeRequest } from '../../api/apiClient.js';
import './GlobalAuctionModal.css';

const GlobalAuctionModal = () => {
  const { activeAuctionAlert, clearAuctionAlert } = useAuctionContext() || {};
  const { user } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  if (!activeAuctionAlert) return null;

  const { groupId, groupName, auctionType, cycleMonth, isRerun } = activeAuctionAlert;
  const isRandom = auctionType === 'random';

  const handleJoin = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const userId = user?.id || localStorage.getItem('userId');
      if (userId) {
        AuctionWebSocketService.joinAuction(groupId, userId);
      }
      makeRequest('/user/auctions/respond', {
        method: 'POST',
        body: JSON.stringify({ groupId, status: 'joined' }),
      }).catch(() => {});

      clearAuctionAlert();
      navigate(`/user/auction?groupId=${encodeURIComponent(groupId)}&auctionType=${encodeURIComponent(auctionType || 'betting')}&joined=1`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecline = async () => {
    const userId = user?.id || localStorage.getItem('userId');
    if (userId) {
      AuctionWebSocketService.declineAuction(groupId, userId);
    }
    makeRequest('/user/auctions/respond', {
      method: 'POST',
      body: JSON.stringify({ groupId, status: 'declined' }),
    }).catch(() => {});
    clearAuctionAlert();
  };

  return (
    <div className="gam-backdrop" onClick={handleDecline}>
      <div className="gam-modal" onClick={(e) => e.stopPropagation()}>
        <div className="gam-handle-bar" />

        <div className="gam-badge-row">
          <span className={`gam-type-badge ${isRandom ? 'random' : 'betting'}`}>
            {isRandom ? <Sparkles size={13} /> : <Gavel size={13} />}
            <span>{isRandom ? t('LUCKY DRAW') : t('BETTING AUCTION')}</span>
          </span>
          {cycleMonth && (
            <span className="gam-cycle-pill">{t('Month')} {cycleMonth}</span>
          )}
          {isRerun && (
            <span className="gam-rerun-pill">
              <RefreshCw size={11} />
              {t('Re-run Session')}
            </span>
          )}
        </div>

        <div className="gam-header">
          <div className={`gam-icon-wrap ${isRandom ? 'random' : 'betting'}`}>
            {isRandom ? <Sparkles size={24} /> : <Gavel size={24} />}
          </div>
          <div>
            <h3 className="gam-title">{t('Auction Invitation')}</h3>
            <p className="gam-subtitle">{t('Real-time Chit Auction • Approval Required')}</p>
          </div>
        </div>

        <div className="gam-body-box">
          <p className="gam-message">
            {isRandom
              ? t('You have been invited to participate in the live lucky draw for {group}.', { group: groupName || `${t('Group')} #${groupId}` })
              : t('You have been invited to participate in the live reverse betting auction for {group}.', { group: groupName || `${t('Group')} #${groupId}` })}
          </p>
          <div className="gam-note-row">
            <ShieldCheck size={15} color="#059669" />
            <span>
              {t('Approve and join now to enter the waiting room. The session will start as soon as members are ready.')}
            </span>
          </div>
        </div>

        <div className="gam-actions">
          <button type="button" className="gam-btn-decline" onClick={handleDecline} disabled={submitting}>
            <X size={16} />
            <span>{t('Decline')}</span>
          </button>
          <button type="button" className="gam-btn-join" onClick={handleJoin} disabled={submitting}>
            <Check size={16} />
            <span>{submitting ? t('Joining...') : t('Approve & Join')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default GlobalAuctionModal;
