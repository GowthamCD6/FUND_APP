import React, { useState } from 'react';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import { ShieldCheck, X, Search, CheckCircle2, Lock, Gavel } from 'lucide-react';
import './ProfileModals.css';

const CHIT_RULES = [
  {
    num: 1,
    titleEn: 'New Member Policy',
    titleTa: 'புதிய உறுப்பினர் கொள்கை',
    descEn: 'New joining members will receive the chit amount at the end of the chit cycle.',
    descTa: 'புதிதாக சேரும் உறுப்பினர்கள் சிட் சுழற்சியின் இறுதியில் சிட் தொகையைப் பெறுவார்கள்.'
  },
  {
    num: 2,
    titleEn: 'Auction Attendance',
    titleTa: 'ஏலம் வருகை',
    descEn: 'All members must participate in or designate digital proxy for the monthly auction process.',
    descTa: 'சிட் ஏல செயல்முறையின் போது அனைத்து உறுப்பினர்களும் கலந்து கொள்ள வேண்டும்.'
  },
  {
    num: 3,
    titleEn: 'Monthly Payments',
    titleTa: 'மாதாந்திர பணம்',
    descEn: 'Monthly installment payments must be made on time without delay before the due date.',
    descTa: 'மாதாந்திர தவணை பணம் தாமதம் இல்லாமல் சரியான நேரத்தில் செலுத்த வேண்டும்.'
  },
  {
    num: 4,
    titleEn: 'Bidding Process',
    titleTa: 'ஏல செயல்முறை',
    descEn: 'The bidder with the lowest bid discount according to group cap rules wins that month\'s prize pool.',
    descTa: 'குறைந்த ஏலம் விடும் நபர் அந்த மாதத்திற்கான சிட் தொகையைப் பெறுவார்.'
  },
  {
    num: 5,
    titleEn: 'Guarantor Requirement',
    titleTa: 'உத்தரவாதம் தேவை',
    descEn: 'Prized subscribers must furnish verified surety/guarantors prior to disbursement.',
    descTa: 'ஒவ்வொரு உறுப்பினரும் தேவைப்படும் போது பணம் செலுத்துவதற்கு பொறுப்பான உத்தரவாதம் அளிக்க வேண்டும்.'
  },
  {
    num: 6,
    titleEn: 'Documentation & KYC',
    titleTa: 'ஆவணங்கள் மற்றும் கேஒய்சி',
    descEn: 'Subscribers must submit government ID proofs (Aadhaar & PAN) and verified bank details.',
    descTa: 'அனைத்து உறுப்பினர்களும் அடையாள சான்று மற்றும் முகவரி சான்று உள்ளிட்ட ஆவணங்களை சமர்பிக்க வேண்டும்.'
  },
  {
    num: 7,
    titleEn: 'Default Penalties',
    titleTa: 'தாமதத்திற்கான அபராதம்',
    descEn: 'Overdue installments incur late payment interest and forfeiture of dividend sharing for the missed month.',
    descTa: 'ஒப்புக்கொள்ளப்பட்ட விதிமுறைகளின்படி தாமதமான பணம் செலுத்துதலுக்கு அபராதம் விதிக்கப்படும்.'
  },
  {
    num: 8,
    titleEn: 'Chit Group Completion',
    titleTa: 'சிட் நிதி நிறைவு',
    descEn: 'The chit fund concludes cleanly when all cycle installments and prize disbursements complete.',
    descTa: 'அனைத்து உறுப்பினர்களும் தங்கள் சிட் தொகையைப் பெற்ற பிறகு சிட் நிதி முடிவடையும்.'
  },
  {
    num: 9,
    titleEn: 'Member Confidentiality',
    titleTa: 'உறுப்பினர் பொறுப்புகள்',
    descEn: 'Group financial records, bid increments, and personal information remain strictly confidential.',
    descTa: 'அனைத்து உறுப்பினர்களும் ரகசியத்தன்மையை பராமரிப்பதற்கும் குழு விதிகளை பின்பற்றுவதற்கும் பொறுப்பாவார்கள்.'
  },
  {
    num: 10,
    titleEn: 'Emergency Provisions',
    titleTa: 'அவசர சூழ்நிலைகள்',
    descEn: 'In critical verified emergencies, management may approve structured payment installment extensions.',
    descTa: 'அவசர சூழ்நிலைகளில், குழு நிர்வாகம் பணம் செலுத்தும் நீட்டிப்பு குறித்து முடிவு செய்யும்.'
  },
  {
    num: 11,
    titleEn: 'Dispute Resolution',
    titleTa: 'சர்ச்சை தீர்வு',
    descEn: 'All queries and disputes are resolved under Tamil Nadu Chit Funds Act statutory arbitration procedures.',
    descTa: 'அனைத்து சர்ச்சைகளும் உறுப்பினர்களிடையே விவாதம் மற்றும் சட்ட ஒப்பந்தத்தின் மூலம் தீர்க்கப்படும்.'
  },
  {
    num: 12,
    titleEn: 'Legal & Statutory Compliance',
    titleTa: 'சட்ட இணக்கம்',
    descEn: '100% compliant with Central Chit Funds Act 1982 and state registration guidelines.',
    descTa: 'அனைத்து சிட் நிதி செயல்பாடுகளும் இந்திய சிட் நிதி சட்டம் 1982 விதிமுறைகளுக்கு இணங்கும்.'
  }
];

const PRIVACY_SECTIONS = [
  {
    title: 'Data Collection & Identity Protection',
    desc: 'We collect only statutory KYC documents (Aadhaar, PAN, Bank IFSC) mandated by the Chit Funds Act. Your data is stored in bank-grade encrypted vaults.'
  },
  {
    title: 'Payment & Bank Account Security',
    desc: 'All payment gateway integrations comply with PCI-DSS standards. We never store debit/credit card CVV or netbanking passwords on our servers.'
  },
  {
    title: 'Zero Third-Party Marketing',
    desc: 'We do not sell, rent, or trade your personal or financial records to third-party telemarketers or external advertisers.'
  },
  {
    title: 'Data Retention & Audit Trail',
    desc: 'Transaction logs are archived for 8 years as required by Indian financial compliance, accessible to authorized government auditors upon request.'
  }
];

const PrivacyPolicyModal = ({ isOpen, onClose }) => {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState('rules'); // 'rules' | 'privacy'
  const [langView, setLangView] = useState(language === 'ta' ? 'ta' : 'both'); // 'both' | 'en' | 'ta'
  const [search, setSearch] = useState('');

  if (!isOpen) return null;

  const filteredRules = CHIT_RULES.filter(r => {
    const q = search.toLowerCase();
    return (
      r.titleEn.toLowerCase().includes(q) ||
      r.descEn.toLowerCase().includes(q) ||
      r.titleTa.includes(search) ||
      r.descTa.includes(search)
    );
  });

  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet wide" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('Privacy Policy & Chit Fund Rules')}</h3>
              <p className="pm-subtitle">{t('100% compliant with Chit Funds Act 1982 & statutory guidelines')}</p>
            </div>
          </div>
          <button type="button" className="pm-close-btn" onClick={onClose} aria-label={t('Close modal')}>
            <X size={17} />
          </button>
        </div>

        <div className="pm-body">
          {/* Tab switches */}
          <div className="pm-tabs" style={{ alignSelf: 'flex-start' }}>
            <button
              type="button"
              onClick={() => setActiveTab('rules')}
              className={`pm-tab-btn${activeTab === 'rules' ? ' active' : ''}`}
            >
              <Gavel size={14} />
              <span>{t('12 Chit Fund Rules')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className={`pm-tab-btn${activeTab === 'privacy' ? ' active' : ''}`}
            >
              <Lock size={14} />
              <span>{t('Data Privacy & Security')}</span>
            </button>
          </div>

          {activeTab === 'rules' && (
            <>
              {/* Search & Language Toggle */}
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <div className="pm-search-wrap">
                  <Search size={14} className="pm-search-icon" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t('Search rules...')}
                    className="pm-search-input"
                  />
                </div>
                <div className="pm-tabs">
                  <button
                    type="button"
                    onClick={() => setLangView('both')}
                    className={`pm-tab-btn${langView === 'both' ? ' active' : ''}`}
                    style={{ padding: '5px 10px', fontSize: 11.5 }}
                  >
                    {t('Both')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLangView('en')}
                    className={`pm-tab-btn${langView === 'en' ? ' active' : ''}`}
                    style={{ padding: '5px 10px', fontSize: 11.5 }}
                  >
                    {t('English')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLangView('ta')}
                    className={`pm-tab-btn${langView === 'ta' ? ' active' : ''}`}
                    style={{ padding: '5px 10px', fontSize: 11.5 }}
                  >
                    தமிழ்
                  </button>
                </div>
              </div>

              {/* Rules List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {filteredRules.map((rule) => (
                  <div
                    key={rule.num}
                    className="pm-card"
                    style={{ display: 'flex', gap: 12, padding: 13 }}
                  >
                    <div
                      style={{
                        minWidth: 28,
                        height: 28,
                        borderRadius: 8,
                        background: '#EBF3ED',
                        border: '1px solid #C8DEC9',
                        color: '#1B3322',
                        fontWeight: 800,
                        fontSize: 12,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        fontVariantNumeric: 'tabular-nums'
                      }}
                    >
                      {rule.num}
                    </div>
                    <div style={{ flex: 1 }}>
                      {(langView === 'both' || langView === 'en') && (
                        <div>
                          <strong style={{ fontSize: 13.5, color: '#0B140E' }}>{rule.titleEn}</strong>
                          <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#334136', lineHeight: 1.5 }}>
                            {rule.descEn}
                          </p>
                        </div>
                      )}
                      {(langView === 'both' || langView === 'ta') && (
                        <div style={{ marginTop: langView === 'both' ? 7 : 0, borderTop: langView === 'both' ? '1px dashed #E2E8E2' : 'none', paddingTop: langView === 'both' ? 6 : 0 }}>
                          <strong style={{ fontSize: 13, color: '#1B3322' }}>{rule.titleTa}</strong>
                          <p style={{ margin: '2px 0 0', fontSize: 12, color: '#536457', lineHeight: 1.5 }}>
                            {rule.descTa}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeTab === 'privacy' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {PRIVACY_SECTIONS.map((sec, idx) => (
                <div key={idx} className="pm-card tinted">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <CheckCircle2 size={16} color="#2E7D32" />
                    <h4 style={{ margin: 0, fontSize: 14, color: '#0B140E', fontWeight: 700 }}>{t(sec.title)}</h4>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: '#334136', lineHeight: 1.55 }}>
                    {t(sec.desc)}
                  </p>
                </div>
              ))}

              <div className="pm-info-banner">
                <span><strong>{t('Last Updated:')}</strong> {t('March 2026. Certified under Chit Funds (Regulation) Act 1982.')}</span>
              </div>
            </div>
          )}
        </div>

        <div className="pm-footer">
          <button type="button" className="pm-btn-primary" onClick={onClose} style={{ width: '100%' }}>
            {t('I Understand & Acknowledge')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrivacyPolicyModal;
