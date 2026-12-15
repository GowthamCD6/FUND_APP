import React, { useState, useEffect } from 'react';
import { X as RiCloseLine, Check as RiCheckLine, AlertCircle as RiAlertCircle } from 'lucide-react';
import { useLanguage } from '../../../../context/LanguageContext.jsx';

const AuctionW = ({ isOpen, onClose, initialData, onSave, isSaving = false, groupMembers = [], pastWinners = [] }) => {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    chitWinnerName: '',
    chitWinnerMemberId: '',
    amountTaken: '',
    datePicked: '',
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        setForm({
          chitWinnerName: initialData.chitWinnerName || '',
          chitWinnerMemberId: initialData.chitWinnerMemberId || '',
          amountTaken: initialData.amountTaken?.toString() || '',
          datePicked: initialData.datePicked ? initialData.datePicked.split('T')[0] : '',
        });
      } else {
        setForm({
          chitWinnerName: '',
          chitWinnerMemberId: '',
          amountTaken: '',
          datePicked: new Date().toISOString().split('T')[0],
        });
      }
      setErrors({});
    }
  }, [isOpen, initialData]);

  const normalizeText = (value) => (value || '').toString().trim().replace(/\s+/g, ' ').toLowerCase();

  const checkEligibility = (name, phone) => {
    const normName = normalizeText(name);
    const normPhone = normalizeText(phone);

    if (!normName && !normPhone) return { alreadyWon: false, reason: '' };

    // 1. Check in groupMembers
    if (groupMembers && groupMembers.length > 0) {
      const match = groupMembers.find(m => {
        const mName = normalizeText(m.name || m.user_name);
        const mPhone = normalizeText(m.phone || m.id);
        return (normName && mName && normName === mName) || (normPhone && mPhone && normPhone === mPhone);
      });

      if (match && (match.hasWonAuction || match.has_taken_auction_amount)) {
        const reason = match.amountTaken
          ? t('STRICT RULE: {name} has ALREADY taken an auction prize (₹{amount}) for this group and cannot win again.', {
              name: match.name || name,
              amount: Number(match.amountTaken).toLocaleString('en-IN'),
            })
          : t('STRICT RULE: {name} has ALREADY taken an auction prize for this group and cannot win again.', {
              name: match.name || name,
            });
        return {
          alreadyWon: true,
          reason,
        };
      }
    }

    // 2. Check in pastWinners
    if (pastWinners && pastWinners.length > 0) {
      const pastMatch = pastWinners.find(w => {
        const pName = normalizeText(w.name || w.chitWinnerName || w.winner_name);
        const pPhone = normalizeText(w.memberId || w.chitWinnerMemberId || w.winner_member_phone || w.winner_user_id);
        return (normName && pName && normName === pName) || (normPhone && pPhone && normPhone === pPhone);
      });
      if (pastMatch) {
        return {
          alreadyWon: true,
          reason: t('STRICT RULE: This member has already won an auction in a previous cycle for this group.')
        };
      }
    }

    return { alreadyWon: false, reason: '' };
  };

  const handleChange = (field, value) => {
    setForm(prev => {
      const updated = { ...prev, [field]: value };
      // Auto fill phone if member name matches
      if (field === 'chitWinnerName' && groupMembers && groupMembers.length > 0) {
        const query = normalizeText(value);
        if (query) {
          const match = groupMembers.find(m => normalizeText(m.name).startsWith(query) || normalizeText(m.name) === query);
          if (match && match.phone) {
            updated.chitWinnerMemberId = String(match.phone).trim();
          }
        }
      }
      return updated;
    });

    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  const eligibility = checkEligibility(form.chitWinnerName, form.chitWinnerMemberId);

  const validate = () => {
    const newErrors = {};
    if (!form.chitWinnerName.trim()) {
      newErrors.chitWinnerName = t('Winner name is required');
    }
    if (!form.chitWinnerMemberId.trim()) {
      newErrors.chitWinnerMemberId = t('Member Phone Number is required');
    } else if (!/^\d{10}$/.test(form.chitWinnerMemberId)) {
      newErrors.chitWinnerMemberId = t('Please enter a valid 10-digit phone number');
    }
    if (!form.amountTaken || parseFloat(form.amountTaken) <= 0) {
      newErrors.amountTaken = t('Please enter a valid amount taken');
    }
    if (!form.datePicked) {
      newErrors.datePicked = t('Auction date is required');
    }

    if (eligibility.alreadyWon) {
      newErrors.chitWinnerName = eligibility.reason;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate() && !isSaving && !eligibility.alreadyWon) {
      onSave(form);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="rn-modal-backdrop" onClick={!isSaving ? onClose : undefined}>
      <div className="rn-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 450 }}>
        <div className="mg2-modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, borderBottom: '1px solid #e2e8f0', paddingBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>{t('Chit Auction Winner')}</h3>
          <button className="rp-close" onClick={onClose} disabled={isSaving} aria-label={t('Close')} style={{ border: 'none', background: 'transparent', cursor: isSaving ? 'not-allowed' : 'pointer' }}>
            <RiCloseLine size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {groupMembers && groupMembers.length > 0 && (
            <div className="mg2-input-group" style={{ marginBottom: 14 }}>
              <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                {t('Select From Enrolled Members (Quick Pick)')}
              </label>
              <select
                className="mg2-form-input"
                onChange={(e) => {
                  const selectedId = e.target.value;
                  if (!selectedId) return;
                  const match = groupMembers.find(m => String(m.userId || m.id) === String(selectedId));
                  if (match) {
                    setForm(prev => ({
                      ...prev,
                      chitWinnerName: match.name || match.user_name || '',
                      chitWinnerMemberId: match.phone ? String(match.phone).trim() : '',
                    }));
                  }
                }}
                disabled={isSaving}
                defaultValue=""
              >
                <option value="" disabled>{t('-- Choose a group member --')}</option>
                {groupMembers.map(m => {
                  const mId = m.userId || m.id;
                  const hasTaken = Boolean(m.hasWonAuction || m.has_taken_auction_amount);
                  return (
                    <option key={mId} value={mId} disabled={hasTaken}>
                      {m.name || t('Unnamed')} ({m.phone || t('No phone')}) {hasTaken ? t('⛔ [ALREADY WON]') : t('✓ Eligible')}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="mg2-input-group" style={{ marginBottom: 14 }}>
            <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>{t('Winner Name')} *</label>
            <input
              type="text"
              className={`mg2-form-input ${errors.chitWinnerName ? 'input-error' : ''}`}
              value={form.chitWinnerName}
              onChange={e => handleChange('chitWinnerName', e.target.value)}
              placeholder={t("Enter winner's name")}
              disabled={isSaving}
            />
            {errors.chitWinnerName && <p className="mg2-input-error-txt">{errors.chitWinnerName}</p>}
          </div>

          <div className="mg2-input-group" style={{ marginBottom: 14 }}>
            <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>{t('Member Phone Number')} *</label>
            <input
              type="text"
              className={`mg2-form-input ${errors.chitWinnerMemberId ? 'input-error' : ''}`}
              maxLength={10}
              value={form.chitWinnerMemberId}
              onChange={e => handleChange('chitWinnerMemberId', e.target.value)}
              placeholder={t('10-digit mobile number')}
              disabled={isSaving}
            />
            {errors.chitWinnerMemberId && <p className="mg2-input-error-txt">{errors.chitWinnerMemberId}</p>}
          </div>

          {eligibility.alreadyWon && (
            <div style={{
              background: '#fef2f2',
              border: '1px solid #f87171',
              borderRadius: '8px',
              padding: '12px',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px'
            }}>
              <RiAlertCircle size={20} color="#dc2626" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <p style={{ margin: '0 0 2px 0', fontSize: 12.5, fontWeight: 800, color: '#991b1b', letterSpacing: '0.4px' }}>
                  {t('NOT ELIGIBLE TO WIN')}
                </p>
                <p style={{ margin: 0, fontSize: 12, color: '#b91c1c', lineHeight: 1.4 }}>
                  {eligibility.reason}
                </p>
              </div>
            </div>
          )}

          <div className="mg2-input-group" style={{ marginBottom: 14 }}>
            <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>{t('Amount Taken')} *</label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontWeight: 600, color: '#64748b', fontSize: 14 }}>₹</span>
              <input
                type="number"
                className={`mg2-form-input ${errors.amountTaken ? 'input-error' : ''}`}
                style={{ paddingLeft: 26 }}
                value={form.amountTaken}
                onChange={e => handleChange('amountTaken', e.target.value)}
                placeholder="9300"
                disabled={isSaving}
              />
            </div>
            {errors.amountTaken && <p className="mg2-input-error-txt">{errors.amountTaken}</p>}
          </div>

          <div className="mg2-input-group" style={{ marginBottom: 20 }}>
            <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>{t('Auction Date')} *</label>
            <input
              type="date"
              className={`mg2-form-input ${errors.datePicked ? 'input-error' : ''}`}
              value={form.datePicked}
              onChange={e => handleChange('datePicked', e.target.value)}
              disabled={isSaving}
            />
            {errors.datePicked && <p className="mg2-input-error-txt">{errors.datePicked}</p>}
          </div>

          <div className="rn-form-row" style={{ marginTop: 20, borderTop: '1px solid #e2e8f0', paddingTop: 14 }}>
            <button type="button" className="mg2-modal-cancel-btn" onClick={onClose} disabled={isSaving}>{t('Cancel')}</button>
            <button 
              type="submit" 
              className="mg2-modal-save-btn" 
              disabled={isSaving || eligibility.alreadyWon} 
              style={{ 
                display: 'inline-flex', 
                alignItems: 'center', 
                justifyContent: 'center', 
                gap: 6,
                background: eligibility.alreadyWon ? '#94a3b8' : undefined,
                cursor: eligibility.alreadyWon ? 'not-allowed' : undefined
              }}
            >
              {isSaving ? (
                <>
                  <span className="spinner-border spinner-border-sm" style={{ width: 14, height: 14, border: '2px solid #ffffff', borderTopColor: 'transparent', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.6s linear infinite' }} />
                  {t('Saving...')}
                </>
              ) : (
                <>
                  <RiCheckLine size={16} /> {t('Save')}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AuctionW;
