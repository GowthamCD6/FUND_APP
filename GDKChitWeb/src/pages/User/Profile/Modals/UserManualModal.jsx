import React, { useState } from 'react';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import {
  BookOpen, X, ChevronRight, ChevronLeft, Users,
  Gavel, Landmark, Coins, CheckCircle2, Sparkles
} from 'lucide-react';
import './ProfileModals.css';

const STEPS = [
  {
    title: 'Welcome to DK Chit Fund',
    icon: Sparkles,
    desc: 'Sri Periyanayagi Amman Chit Fund provides safe, legally-compliant monthly chit investments and credit services trusted since 1999.',
    points: [
      'Transparent reverse auctions every month',
      'Guaranteed on-time prize fund disbursements',
      'Automated passbooks & ledger tracking',
    ],
  },
  {
    title: 'Popular Chit Investment Plans',
    icon: Landmark,
    desc: 'Choose from structured 20-month investment schemes tailored to your savings goals:',
    points: [
      '₹1 Lakh Plan — ₹5,000 / month (Popular entry plan)',
      '₹2 Lakh Plan — ₹10,000 / month (Best value family plan)',
      '₹3 Lakh Plan — ₹15,000 / month (Business growth plan)',
      '₹5 Lakh Plan — ₹25,000 / month (Premium corporate scheme)',
    ],
  },
  {
    title: 'Enrolling in a Chit Group',
    icon: Users,
    desc: 'Join your designated chit group seamlessly using the group invitation code provided by administration:',
    points: [
      'Navigate to "Join Chit Group" on your left sidebar',
      'Input the unique code (e.g. DK100K) or choose from active groups',
      'Verify group rules, monthly installment, and member list',
    ],
  },
  {
    title: 'Passbook & Monthly Statements',
    icon: BookOpen,
    desc: 'Track every rupee deposited and earned through your digital chit passbook:',
    points: [
      'Open "My Passbook" to inspect your active schemes',
      'View individual installment due dates, discounts, and payment status',
      'Download or print certified ledger statements anytime',
    ],
  },
  {
    title: 'Live Reverse Auctions',
    icon: Gavel,
    desc: 'Participate in fair, live reverse bidding to claim the monthly prize money pot:',
    points: [
      'Lowest bid wins the prize amount for that monthly cycle',
      'Real-time timer and instant decrement bid controls',
      'Foregone discount is divided equally as dividend among all members',
    ],
  },
  {
    title: 'Smart Finance & Credit',
    icon: Coins,
    desc: 'Access emergency financing and working capital loans with micro-repayment terms:',
    points: [
      'Shopkeeper Daily Plan — 100-day daily micro collections',
      'Personal Weekly Plan — 10-week weekend collections',
      'Zero penalty for prepayment and instant digital verification',
    ],
  },
];

const UserManualModal = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const [currentStep, setCurrentStep] = useState(0);

  if (!isOpen) return null;

  const step = STEPS[currentStep];
  const Icon = step.icon;

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <Icon size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('Interactive User Manual')}</h3>
              <p className="pm-subtitle">
                {t('Feature Guide · Step {current} of {total}', { current: currentStep + 1, total: STEPS.length })}
              </p>
            </div>
          </div>
          <button type="button" className="pm-close-btn" onClick={onClose} aria-label={t('Close modal')}>
            <X size={17} />
          </button>
        </div>

        <div className="pm-body">
          {/* Step progress indicators */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span className="pm-badge soft">
              {t('Section {current} / {total}', { current: currentStep + 1, total: STEPS.length })}
            </span>
            <div style={{ display: 'flex', gap: 5 }}>
              {STEPS.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setCurrentStep(i)}
                  aria-label={t('Go to step {num}', { num: i + 1 })}
                  style={{
                    width: i === currentStep ? 24 : 8,
                    height: 7,
                    padding: 0,
                    border: 'none',
                    borderRadius: 999,
                    background: i === currentStep ? '#1B3322' : '#DCE3DC',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                />
              ))}
            </div>
          </div>

          <div>
            <h4 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 800, color: '#0B140E', letterSpacing: '-0.01em' }}>
              {t(step.title)}
            </h4>
            <p className="pm-desc">{t(step.desc)}</p>
          </div>

          {/* Bullet points */}
          <div
            className="pm-card tinted"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 11,
              padding: 16
            }}
          >
            {step.points.map((pt, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13.5, color: '#0B140E', fontWeight: 500 }}>
                <CheckCircle2 size={16} color="#2E7D32" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{t(pt)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="pm-footer between">
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentStep === 0}
            className="pm-btn-secondary"
          >
            <ChevronLeft size={16} />
            <span>{t('Previous')}</span>
          </button>

          <button
            type="button"
            onClick={handleNext}
            className="pm-btn-primary"
          >
            <span>{currentStep === STEPS.length - 1 ? t('Finish Tour') : t('Next Step')}</span>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default UserManualModal;
