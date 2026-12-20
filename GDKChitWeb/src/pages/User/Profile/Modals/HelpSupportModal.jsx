import React, { useState } from 'react';
import Lottie from 'lottie-react';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import {
  HelpCircle,
  X,
  ChevronDown,
  ChevronUp,
  Phone,
  MessageSquare,
  Mail,
  Clock,
  Search
} from 'lucide-react';
import customerCareAnimation from '../../../../animation/Customer_care.json';
import './ProfileModals.css';

const LottieComponent = Lottie?.default || Lottie;

const FAQ_DATA = [
  {
    id: 1,
    question: 'How do I register in the DK Chit Fund app?',
    questionTamil: 'ஜிடிகே சிட் நிதி பயன்பாட்டில் எவ்வாறு பதிவு செய்வது?',
    answer: 'Enter your verified mobile number, verify OTP, complete your KYC profile with Aadhaar & PAN details, and link your bank account. Once reviewed by our compliance officer, you can participate in chit fund groups.',
    answerTamil: 'உங்கள் கைபேசி எண்ணை உள்ளிடவும், ஓடிபியை சரிபார்க்கவும், ஆதார் மற்றும் பான் விவரங்களுடன் உங்கள் சுயவிவரத்தை முடிக்கவும்.'
  },
  {
    id: 2,
    question: 'How do I join a chit fund group?',
    questionTamil: 'சிட் நிதி குழுவில் எவ்வாறு சேர்வது?',
    answer: 'Browse available chit groups under "Explore Chits", filter by monthly installment and chit value, click "Join Group", and pay the first installment. You will receive an automated Chit Agreement.',
    answerTamil: 'பயன்பாட்டில் கிடைக்கும் சிட் குழுக்களை உலாவுங்கள், தொகை மற்றும் கால அளவின் அடிப்படையில் தேர்ந்தெடுக்கவும், தவணை செலுத்துங்கள்.'
  },
  {
    id: 3,
    question: 'How can I make monthly payments through the portal?',
    questionTamil: 'பயன்பாட்டின் மூலம் எவ்வாறு பணம் செலுத்த முடியும்?',
    answer: 'Navigate to "Chits" -> "Pay Installment". We accept UPI (GPay, PhonePe, Paytm), Net Banking, NEFT/RTGS, and direct debit transfers with instant digital receipts.',
    answerTamil: 'யூபிஐ, நெட் பேங்கிங், டெபிட் அல்லது வங்கி பரிமாற்றம் மூலம் உடனடியாக பணம் செலுத்தலாம்.'
  },
  {
    id: 4,
    question: 'How does the online bidding process work?',
    questionTamil: 'ஏல செயல்முறை எவ்வாறு செயல்படுகிறது?',
    answer: 'Monthly auctions are hosted in the Auction Portal on designated dates. Subscribers submit their bid discount percentage. The subscriber with the lowest eligible discount wins the prize pool for that month.',
    answerTamil: 'மாதாந்திர ஏலங்கள் பயன்பாட்டின் மூலம் ஆன்லைனில் நடத்தப்படுகின்றன. குறைந்த ஏலதாரர் சிட் தொகையை வெல்வார்.'
  },
  {
    id: 5,
    question: 'How do I track my dividends and ledger payments?',
    questionTamil: 'எனது லாபப் பங்கு மற்றும் கணக்கை எவ்வாறு கண்காணிப்பது?',
    answer: 'Go to your Chit Details page. You will see an itemized breakdown of monthly installments paid, auction discounts earned as dividends, next due dates, and remaining balance.',
    answerTamil: 'சிட் விவரங்கள் பக்கத்தில் மாதாந்திர லாபப் பங்கு, செலுத்திய தொகை மற்றும் அடுத்த நிலுவைத் தேதியை பார்க்கலாம்.'
  },
  {
    id: 6,
    question: 'What if I miss a monthly installment payment?',
    questionTamil: 'மாதாந்திர பணம் செலுத்த தவறினால் என்ன நடக்கும்?',
    answer: 'Gentle SMS and email alerts are sent 3 days before the due date. Grace periods apply. For prolonged delays, nominal statutory late fees are assessed. Contact support if you need structured assistance.',
    answerTamil: 'காலாவதிக்கு முன் நினைவூட்டல் அறிவிப்புகள் வரும். தாமதமான பணம் செலுத்துதல் அபராத கட்டணங்களை ஏற்படுத்தலாம்.'
  },
  {
    id: 7,
    question: 'When will prize money be credited to my bank account?',
    questionTamil: 'வெற்றித் தொகை எப்போது வங்கி கணக்கில் வரவு வைக்கப்படும்?',
    answer: 'After auction completion and guarantor verification, prize disbursement is processed via direct RTGS/NEFT to your linked bank account within 3 to 5 business days.',
    answerTamil: 'ஏலம் மற்றும் உத்தரவாதம் சரிபார்க்கப்பட்ட பிறகு, 3 முதல் 5 வேலை நாட்களில் உங்கள் வங்கி கணக்கில் வரவு வைக்கப்படும்.'
  },
  {
    id: 8,
    question: 'Is my money and personal data safe with DK?',
    questionTamil: 'இந்த பயன்பாட்டில் எனது பணம் மற்றும் தரவு பாதுகாப்பானதா?',
    answer: 'Yes! DK Chit Funds is fully incorporated and regulated under the Central Chit Funds Act 1982. All web sessions utilize 256-bit TLS encryption with complete audit logging.',
    answerTamil: 'ஆம், நாங்கள் 256-பிட் எஸ்எஸ்எல் குறியாக்கத்துடன் முழுமையான சட்ட பாதுகாப்பை வழங்குகிறோம்.'
  }
];

const HelpSupportModal = ({ isOpen, onClose }) => {
  const { t, language } = useLanguage();
  const [expandedId, setExpandedId] = useState(1);
  const [search, setSearch] = useState('');

  if (!isOpen) return null;

  const filteredFaqs = FAQ_DATA.filter(f => {
    const q = search.toLowerCase();
    return (
      f.question.toLowerCase().includes(q) ||
      f.answer.toLowerCase().includes(q) ||
      f.questionTamil.includes(search) ||
      f.answerTamil.includes(search)
    );
  });

  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet wide" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <HelpCircle size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('Help & Customer Support')}</h3>
              <p className="pm-subtitle">{t('Frequently Asked Questions and dedicated subscriber helpline')}</p>
            </div>
          </div>
          <button type="button" className="pm-close-btn" onClick={onClose} aria-label={t('Close modal')}>
            <X size={17} />
          </button>
        </div>

        <div className="pm-body">
          <div className="pm-lottie-hero">
            <div className="pm-lottie-box sm">
              <LottieComponent
                animationData={customerCareAnimation}
                loop
                autoplay
                style={{ width: '100%', height: '100%' }}
              />
            </div>
          </div>

          {/* Quick Contact Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
            <a
              href="tel:+914433445566"
              className="pm-card tinted"
              style={{ display: 'flex', alignItems: 'center', gap: 11, textDecoration: 'none', color: 'inherit', padding: 12 }}
            >
              <div style={{ width: 36, height: 36, borderRadius: 9, background: '#EBF3ED', border: '1px solid #C8DEC9', color: '#1B3322', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Phone size={16} />
              </div>
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: 11, color: '#6B7A6E', display: 'block', fontWeight: 600 }}>{t('Direct Helpline')}</span>
                <strong style={{ fontSize: 13, color: '#0B140E' }}>+91 44 3344 5566</strong>
              </div>
            </a>

            <a
              href="https://wa.me/919876543210?text=Hello%2C%20I%20need%20help%20with%20DK%20Chit%20Fund"
              target="_blank"
              rel="noopener noreferrer"
              className="pm-card highlight"
              style={{ display: 'flex', alignItems: 'center', gap: 11, textDecoration: 'none', color: 'inherit', padding: 12 }}
            >
              <div style={{ width: 36, height: 36, borderRadius: 9, background: '#1B3322', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <MessageSquare size={16} />
              </div>
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: 11, color: '#2E7D32', display: 'block', fontWeight: 700 }}>{t('WhatsApp Support')}</span>
                <strong style={{ fontSize: 13, color: '#0B140E' }}>+91 98765 43210</strong>
              </div>
            </a>

            <a
              href="mailto:support@dkchitfunds.com"
              className="pm-card tinted"
              style={{ display: 'flex', alignItems: 'center', gap: 11, textDecoration: 'none', color: 'inherit', padding: 12 }}
            >
              <div style={{ width: 36, height: 36, borderRadius: 9, background: '#EBF3ED', border: '1px solid #C8DEC9', color: '#1B3322', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Mail size={16} />
              </div>
              <div style={{ minWidth: 0 }}>
                <span style={{ fontSize: 11, color: '#6B7A6E', display: 'block', fontWeight: 600 }}>{t('Email Desk')}</span>
                <strong style={{ fontSize: 12.5, color: '#0B140E', wordBreak: 'break-all' }}>support@dkchitfunds.com</strong>
              </div>
            </a>
          </div>

          {/* Operating hours note */}
          <div className="pm-info-banner">
            <Clock size={14} />
            <span><strong>{t('Operating Hours:')}</strong> {t('Monday – Friday: 9:00 AM – 6:00 PM | Saturday: 9:00 AM – 1:00 PM')}</span>
          </div>

          {/* FAQ Search */}
          <div className="pm-search-wrap">
            <Search size={14} className="pm-search-icon" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search frequently asked questions...')}
              className="pm-search-input"
            />
          </div>

          {/* FAQ Accordions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredFaqs.map((faq) => {
              const isOpenFaq = expandedId === faq.id;
              return (
                <div
                  key={faq.id}
                  className={`pm-faq-item${isOpenFaq ? ' active' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpenFaq ? null : faq.id)}
                    className="pm-faq-header"
                  >
                    <div>
                      <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0B140E', display: 'block' }}>
                        {language === 'ta' ? faq.questionTamil : faq.question}
                      </span>
                      {language !== 'ta' && (
                        <span style={{ fontSize: 12, color: '#1B3322', fontWeight: 600, marginTop: 2, display: 'block' }}>
                          {faq.questionTamil}
                        </span>
                      )}
                    </div>
                    {isOpenFaq ? <ChevronUp size={18} color="#1B3322" /> : <ChevronDown size={18} color="#6B7A6E" />}
                  </button>

                  {isOpenFaq && (
                    <div className="pm-faq-body">
                      <p style={{ margin: 0, fontSize: 13, color: '#334136', lineHeight: 1.6 }}>
                        {language === 'ta' ? faq.answerTamil : faq.answer}
                      </p>
                      {language !== 'ta' && (
                        <p style={{ margin: '8px 0 0', fontSize: 12, color: '#6B7A6E', fontStyle: 'italic', lineHeight: 1.5 }}>
                          {faq.answerTamil}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="pm-footer">
          <button type="button" className="pm-btn-secondary" onClick={onClose} style={{ width: '100%' }}>
            {t('Close Support')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default HelpSupportModal;
