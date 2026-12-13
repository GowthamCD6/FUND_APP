import React, { useState } from 'react';
import Lottie from 'lottie-react';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import financeAnimation from '../../../animation/Finance.json';
import personalFinanceImg from '../../../assets/Finance/personal-finance.png';
import shopFinanceImg from '../../../assets/Finance/shop-finance.png';
import approvalFinanceImg from '../../../assets/Finance/approval-finance.png';
import secureFinanceImg from '../../../assets/Finance/secure-finance.png';
import paperworkFinanceImg from '../../../assets/Finance/papperwork-finance.jpeg';
import supportFinanceImg from '../../../assets/Finance/support-finance.jpeg';
import {
  Coins, Briefcase, UserCheck, ShieldCheck, Headphones,
  CheckCircle2, ChevronDown, ChevronUp, Phone, Mail, Clock,
  ArrowRight, X, Sparkles, Calculator, HelpCircle, Check,
  ChevronRight, AlertCircle, Building2
} from 'lucide-react';
import './Finance.css';

const LottieComponent = Lottie.default || Lottie;

const formatINR = (amt) => {
  if (amt == null || amt === '' || Number.isNaN(Number(amt))) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amt));
};

const QUICK_AMOUNTS = [25000, 50000, 100000, 250000, 500000];

const LOAN_PRODUCTS = [
  {
    id: 'personal',
    badge: 'POPULAR · INDIVIDUALS',
    title: 'Personal Credit Loan',
    rate: '25%',
    rateNote: 'Flat service charge',
    defaultTenure: '10',
    limitText: '₹10,000 – ₹2,00,000',
    tenureText: '10 Weeks (Weekends)',
    image: personalFinanceImg,
    desc: 'Flexible short-term liquidity for family, medical, education, and household needs with predictable weekend installments.',
    points: [
      'Fixed weekly dues collected every weekend',
      'Disbursement within 24–48 business hours',
      'Zero penalty on early closure or prepayment'
    ],
    ctaLabel: 'Apply for Personal Loan'
  },
  {
    id: 'shopkeeper',
    badge: 'MERCHANTS & RETAILERS',
    title: 'Shopkeeper Working Capital',
    rate: '25%',
    rateNote: 'Flat service charge',
    defaultTenure: '100',
    limitText: '₹25,000 – ₹5,00,000',
    tenureText: '100 Days (Daily)',
    image: shopFinanceImg,
    featured: true,
    desc: 'High-frequency daily micro-installment business credit aligned around store sales cash flow and restocking cycles.',
    points: [
      'Minimal daily collections over 100 days',
      'Instant top-up facility on regular repayment',
      'No inventory, property, or asset collateral'
    ],
    ctaLabel: 'Apply for Business Capital'
  }
];

const SCHEDULE_MODELS = [
  {
    id: 'shopkeeper',
    title: 'Shopkeeper Accounts',
    pill: '100-Day Daily Collection',
    shortDesc: 'Daily collections tailored for continuous business cash flow.',
    image: shopFinanceImg,
    modalTitle: 'Shopkeeper Plan (100 Days)',
    modalMessage:
      'For our shopkeeper members, the repayment structure requires a fixed daily contribution over a strictly maintained 100-day schedule. This daily collection model remains constant regardless of your total borrowed amount, ensuring a predictable and stress-free repayment process that aligns with your daily sales.'
  },
  {
    id: 'personal',
    title: 'Personal Accounts',
    pill: '10-Week Weekend Collection',
    shortDesc: 'Convenient weekly collections scheduled for every weekend.',
    image: personalFinanceImg,
    modalTitle: 'Personal User Plan (10 Weeks)',
    modalMessage:
      'For personal loan users, the repayment is structured as a fixed weekly payment collected every weekend over a standard 10-week period. This straightforward weekend schedule is applied independently of the principal loan amount, providing a flexible and easily manageable plan for salaried households and individuals.'
  }
];

const BENEFITS = [
  {
    image: approvalFinanceImg,
    isPhoto: false,
    title: 'Swift Approvals',
    desc: 'Priority verification with funds disbursed rapidly within 24 to 48 hours.'
  },
  {
    image: secureFinanceImg,
    isPhoto: false,
    title: 'Secure & Reliable',
    desc: 'Enterprise-grade account safety backed by audited digital payment ledgers.'
  },
  {
    image: paperworkFinanceImg,
    isPhoto: true,
    title: 'Zero Paperwork',
    desc: 'Streamlined 100% digital evaluation for registered DK Chit Fund members.'
  },
  {
    image: supportFinanceImg,
    isPhoto: true,
    title: 'Dedicated Support',
    desc: 'Round-the-clock assistance directly from our branch finance executives.'
  }
];

const FAQS = [
  {
    q: 'How to contact the financier or branch executive?',
    a: 'You can reach our finance team directly by clicking "Financier Hotline" above, opening any Collection Schedule card and choosing "Call Financier", or calling +91 98765 43210.'
  },
  {
    q: 'How do I apply for a Personal or Shopkeeper loan?',
    a: 'Select either Personal Credit Loan or Shopkeeper Working Capital above, adjust your preferred amount in the calculator, and submit the quick application form. Our loan executive will reach out to confirm eligibility.'
  },
  {
    q: 'How fast is loan approval and disbursal?',
    a: 'Our fast-track digital evaluation approves most eligible applications within 24 to 48 hours. Some larger business credit requests may take up to 3 business days.'
  },
  {
    q: 'Are there any prepayment or foreclosure penalties?',
    a: 'Zero prepayment penalty! Sri Periyanayagi Amman Finance lets you close or prepay your balance ahead of schedule without any extra charges.'
  },
  {
    q: 'Is DK Finance separate from my monthly Chit Groups?',
    a: 'Yes. DK Smart Finance is our sister lending and working-capital division operating alongside DK Chit Funds. Active chit members can hold loans independently as long as dues remain current.'
  }
];

const Finance = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [expandedFAQ, setExpandedFAQ] = useState(0);
  const [applyModal, setApplyModal] = useState({ isOpen: false, product: null });
  const [supportModal, setSupportModal] = useState(false);
  const [scheduleModal, setScheduleModal] = useState({ isOpen: false, title: '', message: '' });

  // Interactive Live Calculator state
  const [calcAmount, setCalcAmount] = useState(50000);
  const [calcType, setCalcType] = useState('personal'); // 'personal' (10 weeks) | 'shopkeeper' (100 days)

  // Application Form State
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    amount: '50000',
    tenureType: 'personal'
  });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const toggleFAQ = (index) => {
    setExpandedFAQ(expandedFAQ === index ? null : index);
  };

  const handleApply = (product) => {
    const tenure = product?.defaultTenure === '100' ? 'shopkeeper' : 'personal';
    const rawPhone = String(user?.phone || '').replace(/\D/g, '').slice(-10);
    setFormData({
      name: user?.name || '',
      phone: rawPhone,
      amount: String(calcAmount || 50000),
      tenureType: tenure
    });
    setFormError('');
    setSubmitSuccess(false);
    setSubmitting(false);
    setApplyModal({ isOpen: true, product });
  };

  const closeApplyModal = () => {
    setApplyModal({ isOpen: false, product: null });
    setFormError('');
    setSubmitSuccess(false);
    setSubmitting(false);
  };

  const handleSubmitApplication = (e) => {
    e.preventDefault();
    const cleanName = formData.name.trim();
    const cleanPhone = formData.phone.replace(/\D/g, '');
    const numericAmount = Number(formData.amount);

    if (!cleanName) {
      setFormError(t('Please enter your full name.'));
      return;
    }
    if (cleanPhone.length !== 10) {
      setFormError(t('Please enter a valid 10-digit mobile number.'));
      return;
    }
    if (!numericAmount || numericAmount < 10000 || numericAmount > 500000) {
      setFormError(t('Requested amount must be between ₹10,000 and ₹5,00,000.'));
      return;
    }

    setFormError('');
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      setSubmitSuccess(true);
    }, 500);
  };

  // Calculator Estimates
  const calcTenureCount = calcType === 'shopkeeper' ? 100 : 10;
  const calcTotalRepay = Math.round(calcAmount * 1.25);
  const calcInstallment = Math.round(calcTotalRepay / calcTenureCount);
  const calcUnitLabel = calcType === 'shopkeeper' ? 'day' : 'week';

  // Modal Form Estimates
  const modalAmt = Number(formData.amount) || 0;
  const modalTotal = Math.round(modalAmt * 1.25);
  const modalCycles = formData.tenureType === 'shopkeeper' ? 100 : 10;
  const modalUnit = formData.tenureType === 'shopkeeper' ? 'day' : 'week';
  const modalInstallment = modalAmt > 0 ? Math.round(modalTotal / modalCycles) : 0;

  return (
    <div className="fin-container">
      {/* ── 1. Sister-Business Executive Hero Banner ── */}
      <section className="fin-hero-banner">
        <div className="fin-hero-content">
          <div className="fin-hero-tag">
            <Sparkles size={13} color="#F4E4B7" />
            <span>{t('Sister Business Division · Sri Periyanayagi Amman Finance')}</span>
          </div>

          <h1 className="fin-hero-title">
            {t('Smart Micro-Finance & Working Capital Loans')}
          </h1>

          <p className="fin-hero-desc">
            {t('Our dedicated personal & merchant lending arm built alongside DK Chit Funds—offering instant digital evaluation, transparent 100-day daily or 10-week weekend collections, and zero pre-closure charges.')}
          </p>

          <div className="fin-hero-actions">
            <button
              type="button"
              className="fin-btn-primary"
              onClick={() => handleApply({ title: 'Personal Credit Loan', defaultTenure: '10' })}
            >
              <span>{t('Apply for Loan')}</span>
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              className="fin-btn-secondary"
              onClick={() => setSupportModal(true)}
            >
              <Phone size={14} />
              <span>{t('Financier Hotline')}</span>
            </button>
          </div>
        </div>

        <div className="fin-hero-visual">
          <div className="fin-hero-animation-wrap">
            <LottieComponent
              animationData={financeAnimation}
              loop
              autoplay
              style={{ width: '100%', height: '100%' }}
            />
          </div>
        </div>

        {/* Division Trust Bar */}
        <div className="fin-hero-stats">
          <div className="fin-hero-stat">
            <span className="fin-hero-stat-val">{t('24–48 Hrs')}</span>
            <span className="fin-hero-stat-label">{t('Priority Approval')}</span>
          </div>
          <div className="fin-hero-stat">
            <span className="fin-hero-stat-val">{t('100 Days / 10 Wks')}</span>
            <span className="fin-hero-stat-label">{t('Structured Schedules')}</span>
          </div>
          <div className="fin-hero-stat">
            <span className="fin-hero-stat-val">₹10K – ₹5L</span>
            <span className="fin-hero-stat-label">{t('Credit Facility Range')}</span>
          </div>
          <div className="fin-hero-stat">
            <span className="fin-hero-stat-val">{t('Zero Fees')}</span>
            <span className="fin-hero-stat-label">{t('Early Pre-Closure')}</span>
          </div>
        </div>
      </section>

      {/* ── 2. Tailored Loan Products (Mobile App Showcase) ── */}
      <section className="fin-section-wrap">
        <div className="fin-section-head">
          <div>
            <h2 className="fin-section-title">
              <Coins size={18} color="#1B3322" />
              <span>{t('Loan Products')}</span>
            </h2>
            <p className="fin-section-sub">
              {t('Choose the credit facility designed for your household or retail business cash flow')}
            </p>
          </div>
          <span className="fin-division-pill">
            <Building2 size={13} />
            <span>{t('DK Finance Division')}</span>
          </span>
        </div>

        <div className="fin-products-grid">
          {LOAN_PRODUCTS.map((prod) => (
            <div
              key={prod.id}
              className={`fin-product-card${prod.featured ? ' highlight' : ''}`}
            >
              <div>
                <div className="fin-prod-top">
                  <div className="fin-prod-art-box">
                    <img src={prod.image} alt={t(prod.title)} className="fin-prod-art-img" />
                  </div>
                  <div className="fin-prod-heading">
                    <span className={`fin-prod-badge${prod.featured ? ' forest' : ''}`}>
                      {t(prod.badge)}
                    </span>
                    <h3 className="fin-prod-title">{t(prod.title)}</h3>
                  </div>
                  <div className="fin-prod-rate-box">
                    <span className="fin-prod-rate">{prod.rate}</span>
                    <span className="fin-prod-rate-sub">{t(prod.rateNote)}</span>
                  </div>
                </div>

                <p className="fin-prod-desc">{t(prod.desc)}</p>

                <div className="fin-prod-specs">
                  <div className="fin-spec-col">
                    <span className="fin-spec-label">{t('Credit Limit')}</span>
                    <strong className="fin-spec-val">{prod.limitText}</strong>
                  </div>
                  <div className="fin-spec-col end">
                    <span className="fin-spec-label">{t('Collection Cycle')}</span>
                    <strong className="fin-spec-val">{t(prod.tenureText)}</strong>
                  </div>
                </div>

                <ul className="fin-prod-checklist">
                  {prod.points.map((pt, i) => (
                    <li key={i}>
                      <Check size={14} color="#2E7D32" />
                      <span>{t(pt)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                className={`fin-btn-prod-apply${prod.featured ? ' solid' : ''}`}
                onClick={() => handleApply(prod)}
              >
                <span>{t(prod.ctaLabel)}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* ── 3. Interactive Live Repayment Estimator ── */}
      <section className="fin-section-card">
        <div className="fin-card-header">
          <div className="fin-card-icon-wrap">
            <Calculator size={20} />
          </div>
          <div>
            <h2 className="fin-card-title">{t('Instant Repayment Estimator')}</h2>
            <p className="fin-card-sub">
              {t('Adjust your required amount and toggle between Personal (10 Weeks) and Shopkeeper (100 Days) plans')}
            </p>
          </div>
        </div>

        <div className="fin-calc-grid">
          <div className="fin-calc-controls">
            <div className="fin-calc-group">
              <div className="fin-calc-label-row">
                <span className="fin-calc-label">{t('Borrow Amount')}</span>
                <span className="fin-calc-val-pill">{formatINR(calcAmount)}</span>
              </div>
              <input
                type="range"
                min="10000"
                max="500000"
                step="5000"
                value={calcAmount}
                aria-label={t('Borrow amount')}
                aria-valuetext={formatINR(calcAmount)}
                onChange={(e) => setCalcAmount(Number(e.target.value))}
                className="fin-range-slider"
              />
              <div className="fin-slider-markers">
                <span>₹10,000</span>
                <span>₹2,50,000</span>
                <span>₹5,00,000</span>
              </div>
              <div className="fin-preset-row">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCalcAmount(amt)}
                    className={`fin-preset-chip${calcAmount === amt ? ' active' : ''}`}
                  >
                    {amt >= 100000 ? `₹${amt / 100000}L` : `₹${amt / 1000}K`}
                  </button>
                ))}
              </div>
            </div>

            <div className="fin-calc-group">
              <span className="fin-calc-label">{t('Repayment Schedule Model')}</span>
              <div className="fin-type-toggles">
                <button
                  type="button"
                  className={`fin-type-btn${calcType === 'personal' ? ' active' : ''}`}
                  onClick={() => setCalcType('personal')}
                >
                  <UserCheck size={16} />
                  <span>{t('Personal (10 Weeks)')}</span>
                </button>
                <button
                  type="button"
                  className={`fin-type-btn${calcType === 'shopkeeper' ? ' active' : ''}`}
                  onClick={() => setCalcType('shopkeeper')}
                >
                  <Briefcase size={16} />
                  <span>{t('Shopkeeper (100 Days)')}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="fin-calc-summary">
            <div className="fin-summary-header">
              <span className="fin-summary-kicker">{t('ESTIMATED INSTALLMENT')}</span>
              <div className="fin-summary-large-val">
                {formatINR(calcInstallment)} <small>/{t(calcUnitLabel)}</small>
              </div>
              <span className="fin-summary-tenure">
                {calcType === 'shopkeeper'
                  ? t('Over {count} Daily Cycles', { count: calcTenureCount })
                  : t('Over {count} Weekend Cycles', { count: calcTenureCount })}
              </span>
            </div>

            <div className="fin-summary-breakdown">
              <div className="fin-breakdown-row">
                <span>{t('Principal Disbursal')}</span>
                <strong>{formatINR(calcAmount)}</strong>
              </div>
              <div className="fin-breakdown-row">
                <span>{t('Flat Service Charge')}</span>
                <strong className="text-forest">25% ({formatINR(calcTotalRepay - calcAmount)})</strong>
              </div>
              <div className="fin-breakdown-row total">
                <span>{t('Total Repayment')}</span>
                <strong>{formatINR(calcTotalRepay)}</strong>
              </div>
            </div>

            <p className="fin-summary-disclaimer">
              {t('Indicative calculation only. Final sanction terms are confirmed during approval review.')}
            </p>

            <button
              type="button"
              className="fin-btn-calc-apply"
              onClick={() =>
                handleApply({
                  title: calcType === 'shopkeeper' ? 'Shopkeeper Working Capital' : 'Personal Credit Loan',
                  defaultTenure: calcType === 'shopkeeper' ? '100' : '10'
                })
              }
            >
              <span>{t('Apply with This Calculation')}</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </section>

      {/* ── 4. Collection Schedules (Referencing Mobile Collection Cards) ── */}
      <section className="fin-section-wrap">
        <div className="fin-section-head">
          <div>
            <h2 className="fin-section-title">
              <Clock size={18} color="#1B3322" />
              <span>{t('Collection Schedule')}</span>
            </h2>
            <p className="fin-section-sub">
              {t('Tap a schedule below to review complete repayment rules or connect directly with our financier')}
            </p>
          </div>
          <span className="fin-important-badge">{t('IMPORTANT')}</span>
        </div>

        <div className="fin-schedules-grid">
          {SCHEDULE_MODELS.map((sched) => (
            <button
              key={sched.id}
              type="button"
              className="fin-sched-card"
              onClick={() =>
                setScheduleModal({
                  isOpen: true,
                  title: sched.modalTitle,
                  message: sched.modalMessage
                })
              }
            >
              <div className="fin-sched-art">
                <img src={sched.image} alt={t(sched.title)} />
              </div>
              <div className="fin-sched-info">
                <span className="fin-sched-pill">{t(sched.pill)}</span>
                <h3 className="fin-sched-title">{t(sched.title)}</h3>
                <p className="fin-sched-desc">{t(sched.shortDesc)}</p>
              </div>
              <ChevronRight size={18} className="fin-sched-chevron" />
            </button>
          ))}
        </div>
      </section>

      {/* ── 5. Why DK Finance? (4 Cards with Mobile Illustrations) ── */}
      <section className="fin-section-wrap">
        <div className="fin-section-head">
          <div>
            <h2 className="fin-section-title">
              <ShieldCheck size={18} color="#1B3322" />
              <span>{t('Why DK Finance?')}</span>
            </h2>
            <p className="fin-section-sub">
              {t('Built for community merchants and families with fast turnaround and transparent ledgers')}
            </p>
          </div>
        </div>

        <div className="fin-benefits-grid">
          {BENEFITS.map((b, idx) => (
            <div key={idx} className="fin-benefit-card">
              <div className={`fin-benefit-media${b.isPhoto ? ' photo' : ''}`}>
                <img src={b.image} alt={t(b.title)} />
              </div>
              <h4 className="fin-benefit-title">{t(b.title)}</h4>
              <p className="fin-benefit-desc">{t(b.desc)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── 6. Common Questions (FAQ) ── */}
      <section className="fin-section-wrap">
        <div className="fin-section-head">
          <div>
            <h2 className="fin-section-title">
              <HelpCircle size={18} color="#1B3322" />
              <span>{t('Common Questions')}</span>
            </h2>
            <p className="fin-section-sub">
              {t('Find clear answers to your loan, approval, and repayment queries')}
            </p>
          </div>
        </div>

        <div className="fin-faq-list">
          {FAQS.map((item, idx) => {
            const isOpen = expandedFAQ === idx;
            return (
              <div key={idx} className={`fin-faq-item${isOpen ? ' active' : ''}`}>
                <button
                  type="button"
                  className="fin-faq-btn"
                  onClick={() => toggleFAQ(idx)}
                  aria-expanded={isOpen}
                  aria-controls={`fin-faq-answer-${idx}`}
                >
                  <span>{t(item.q)}</span>
                  {isOpen ? <ChevronUp size={16} color="#1B3322" /> : <ChevronDown size={16} color="#6B7A6E" />}
                </button>
                <div
                  className="fin-faq-content"
                  id={`fin-faq-answer-${idx}`}
                  hidden={!isOpen}
                >
                  {t(item.a)}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── 7. Sister-Business Executive Assistance Footer ── */}
      <footer className="fin-footer-bar">
        <div className="fin-footer-left">
          <div className="fin-footer-icon">
            <Headphones size={18} />
          </div>
          <div>
            <div className="fin-footer-title">{t('Sri Periyanayagi Amman Finance Desk')}</div>
            <div className="fin-footer-sub">
              {t('Mon – Sat, 9:00 AM – 6:30 PM · Direct loan inquiries & collection support')}
            </div>
          </div>
        </div>
        <div className="fin-footer-actions">
          <a href="tel:+919876543210" className="fin-footer-btn secondary">
            <Phone size={14} />
            <span>+91 98765 43210</span>
          </a>
          <button
            type="button"
            className="fin-footer-btn primary"
            onClick={() => setSupportModal(true)}
          >
            <Headphones size={14} />
            <span>{t('Financier Help')}</span>
          </button>
        </div>
      </footer>

      {/* ── Modal 1: Loan Application ── */}
      {applyModal.isOpen && (
        <div className="fin-modal-overlay" onClick={closeApplyModal}>
          <div className="fin-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="fin-modal-head">
              <div>
                <h3 className="fin-modal-title">
                  {submitSuccess
                    ? t('Application Submitted')
                    : t('Apply for {product}', { product: t(applyModal.product?.title || 'Loan') })}
                </h3>
                <p className="fin-modal-subtitle">
                  {submitSuccess ? t('Request queued for financier verification') : t('Quick secure loan request · Zero paperwork')}
                </p>
              </div>
              <button type="button" className="fin-modal-close" onClick={closeApplyModal} aria-label={t('Close')}>
                <X size={17} />
              </button>
            </div>

            {submitSuccess ? (
              <div className="fin-modal-body center">
                <div className="fin-success-circle">
                  <CheckCircle2 size={30} />
                </div>
                <h4 className="fin-success-heading">{t('Application Received')}</h4>
                <p className="fin-modal-desc">
                  {t('Thank you, {name}. Your request for {amount} ({plan}) has been recorded. Our finance officer will call {phone} shortly.', {
                    name: formData.name,
                    amount: formatINR(formData.amount),
                    plan: formData.tenureType === 'shopkeeper' ? t('100-Day Shopkeeper') : t('10-Week Personal'),
                    phone: formData.phone
                  })}
                </p>
                <button type="button" className="fin-btn-submit" onClick={closeApplyModal}>
                  {t('Done')}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitApplication} className="fin-form">
                {formError && (
                  <div className="fin-form-error">
                    <AlertCircle size={15} />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="fin-form-group">
                  <label className="fin-form-label">{t('Loan Plan Type')}</label>
                  <div className="fin-modal-type-row">
                    <button
                      type="button"
                      className={`fin-modal-type-btn${formData.tenureType === 'personal' ? ' active' : ''}`}
                      onClick={() => setFormData({ ...formData, tenureType: 'personal' })}
                    >
                      {t('Personal (10 Wks)')}
                    </button>
                    <button
                      type="button"
                      className={`fin-modal-type-btn${formData.tenureType === 'shopkeeper' ? ' active' : ''}`}
                      onClick={() => setFormData({ ...formData, tenureType: 'shopkeeper' })}
                    >
                      {t('Shopkeeper (100 Days)')}
                    </button>
                  </div>
                </div>

                <div className="fin-form-group">
                  <label className="fin-form-label">{t('Full Name')} *</label>
                  <input
                    type="text"
                    className="fin-form-input"
                    required
                    placeholder={t('Enter your legal full name')}
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value.replace(/[^a-zA-Z\s.]/g, '') })}
                  />
                </div>

                <div className="fin-form-group">
                  <label className="fin-form-label">{t('10-Digit Mobile Number')} *</label>
                  <input
                    type="tel"
                    className="fin-form-input"
                    required
                    maxLength={10}
                    placeholder={t('Enter 10-digit mobile number')}
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/\D/g, '') })}
                  />
                </div>

                <div className="fin-form-group">
                  <label className="fin-form-label">{t('Requested Amount (₹)')} *</label>
                  <input
                    type="number"
                    className="fin-form-input"
                    required
                    step="5000"
                    min="10000"
                    max="500000"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  />
                </div>

                <div className="fin-modal-calc-box">
                  <div className="fin-modal-calc-row">
                    <span>{t('Principal Requested')}</span>
                    <strong>{formatINR(modalAmt)}</strong>
                  </div>
                  <div className="fin-modal-calc-row">
                    <span>{modalUnit === 'day' ? t('Estimated Daily Installment') : t('Estimated Weekly Installment')}</span>
                    <strong>
                      {formatINR(modalInstallment)} / {t(modalUnit)}
                    </strong>
                  </div>
                  <div className="fin-modal-calc-row">
                    <span>{t('Total Repayment (incl. 25%)')}</span>
                    <strong className="text-forest">{formatINR(modalTotal)}</strong>
                  </div>
                </div>

                <button type="submit" className="fin-btn-submit" disabled={submitting}>
                  {submitting ? t('Submitting Application...') : t('Confirm & Submit Application')}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ── Modal 2: Financier Support (Matching Mobile Call/Mail Actions) ── */}
      {supportModal && (
        <div className="fin-modal-overlay" onClick={() => setSupportModal(false)}>
          <div className="fin-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="fin-modal-head">
              <div>
                <h3 className="fin-modal-title">{t('Financier Customer Support')}</h3>
                <p className="fin-modal-subtitle">{t('Direct access to DK Finance executives')}</p>
              </div>
              <button type="button" className="fin-modal-close" onClick={() => setSupportModal(false)} aria-label={t('Close')}>
                <X size={17} />
              </button>
            </div>

            <div className="fin-modal-body">
              <p className="fin-modal-desc" style={{ marginBottom: 14 }}>
                {t('Our dedicated finance team is ready to assist with loan eligibility, quick evaluation, and daily/weekly collection schedules.')}
              </p>

              <div className="fin-support-contact-list">
                <div className="fin-support-row">
                  <Phone size={16} color="#1B3322" />
                  <div>
                    <div className="fin-support-label">{t('Direct Hotline')}</div>
                    <div className="fin-support-val">+91 98765 43210</div>
                  </div>
                </div>

                <div className="fin-support-row">
                  <Mail size={16} color="#1B3322" />
                  <div>
                    <div className="fin-support-label">{t('Email Support')}</div>
                    <div className="fin-support-val">support@dkfinance.com</div>
                  </div>
                </div>

                <div className="fin-support-row">
                  <Clock size={16} color="#1B3322" />
                  <div>
                    <div className="fin-support-label">{t('Business Hours')}</div>
                    <div className="fin-support-val">{t('Mon – Sat: 9:00 AM – 6:30 PM')}</div>
                  </div>
                </div>
              </div>

              <div className="fin-modal-action-row">
                <a href="tel:+919876543210" className="fin-modal-action-btn primary">
                  <Phone size={15} />
                  <span>{t('Call Financier')}</span>
                </a>
                <a href="mailto:support@dkfinance.com" className="fin-modal-action-btn soft">
                  <Mail size={15} />
                  <span>{t('Email Desk')}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal 3: Collection Schedule Detail (Matching Mobile Schedule Dialog) ── */}
      {scheduleModal.isOpen && (
        <div
          className="fin-modal-overlay"
          onClick={() => setScheduleModal({ isOpen: false, title: '', message: '' })}
        >
          <div className="fin-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="fin-modal-head">
              <div>
                <h3 className="fin-modal-title">{t(scheduleModal.title)}</h3>
                <p className="fin-modal-subtitle">{t('Repayment structure & collection rules')}</p>
              </div>
              <button
                type="button"
                className="fin-modal-close"
                onClick={() => setScheduleModal({ isOpen: false, title: '', message: '' })}
                aria-label={t('Close')}
              >
                <X size={17} />
              </button>
            </div>

            <div className="fin-modal-body">
              <p className="fin-modal-desc">{t(scheduleModal.message)}</p>

              <div className="fin-modal-action-row">
                <button
                  type="button"
                  className="fin-modal-action-btn neutral"
                  onClick={() => setScheduleModal({ isOpen: false, title: '', message: '' })}
                >
                  {t('Go Back')}
                </button>
                <a href="tel:+919876543210" className="fin-modal-action-btn primary">
                  <Phone size={15} />
                  <span>{t('Call Financier')}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Finance;
