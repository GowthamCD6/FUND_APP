import React, { useState } from 'react';
import { Star, X, CheckCircle2, Loader2 } from 'lucide-react';
import { makeRequest } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import './ProfileModals.css';

const RATING_LABELS = {
  1: 'Needs Improvement',
  2: 'Fair Experience',
  3: 'Good Service',
  4: 'Very Good Experience',
  5: 'Excellent Service'
};

const RateModal = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const activeRating = hoverRating || rating;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await makeRequest('/user/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, feedback }),
      });
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1500);
    } catch {
      // Local fallback save
      localStorage.setItem('user_app_rating', JSON.stringify({ rating, feedback, date: Date.now() }));
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1500);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet compact" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <Star size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('Rate DK Chit Fund')}</h3>
              <p className="pm-subtitle">{t('Share your experience with our portal')}</p>
            </div>
          </div>
          <button type="button" className="pm-close-btn" onClick={onClose} aria-label={t('Close modal')}>
            <X size={17} />
          </button>
        </div>

        {success ? (
          <>
            <div className="pm-body" style={{ textAlign: 'center', padding: '32px 22px', alignItems: 'center' }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: '50%',
                  background: '#EBF3ED',
                  border: '1px solid #C8DEC9',
                  color: '#1B3322',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CheckCircle2 size={30} />
              </div>
              <h4 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0B140E' }}>
                {t('Thank You for Your Feedback')}
              </h4>
              <p className="pm-desc" style={{ maxWidth: 320 }}>
                {t('Your rating has been recorded. We appreciate your continued trust in DK Chit Fund.')}
              </p>
            </div>
            <div className="pm-footer">
              <button type="button" className="pm-btn-primary" onClick={onClose} style={{ width: '100%' }}>
                {t('Done')}
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="pm-form">
            <div className="pm-body">
              <p className="pm-desc">
                {t('How has your experience been with our chit savings schemes, passbooks, and auction floor?')}
              </p>

              {/* Stars */}
              <div
                className="pm-card tinted"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  padding: '16px 14px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
                  {[1, 2, 3, 4, 5].map((star) => {
                    const filled = activeRating >= star;
                    return (
                      <button
                        key={star}
                        type="button"
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => setRating(star)}
                        aria-label={t('Rate {star} out of 5 stars', { star })}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          padding: 4,
                          transition: 'transform 0.15s ease',
                          transform: filled ? 'scale(1.12)' : 'scale(1)',
                        }}
                      >
                        <Star
                          size={30}
                          color={filled ? '#1B3322' : '#C8DEC9'}
                          fill={filled ? '#2E7D32' : 'transparent'}
                        />
                      </button>
                    );
                  })}
                </div>
                <span className="pm-badge soft">
                  {t(RATING_LABELS[activeRating])} ({activeRating}/5)
                </span>
              </div>

              <div className="pm-form-group">
                <label className="pm-label">{t('Additional Comments (Optional)')}</label>
                <textarea
                  placeholder={t('Tell us what you appreciate or how we can improve...')}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  rows={3}
                  className="pm-textarea"
                />
              </div>
            </div>

            <div className="pm-footer">
              <button type="button" className="pm-btn-secondary" onClick={onClose}>
                {t('Cancel')}
              </button>
              <button type="submit" disabled={submitting} className="pm-btn-primary">
                {submitting ? (
                  <>
                    <Loader2 size={15} className="pm-spin" />
                    <span>{t('Submitting...')}</span>
                  </>
                ) : (
                  <span>{t('Submit Rating')}</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default RateModal;
