import React, { useState, useEffect } from 'react';
import { makeRequest, safeJson } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import {
  FileText,
  X,
  Search,
  Edit3,
  Plus,
  Trash2,
  Check,
  Loader2,
  AlertCircle
} from 'lucide-react';
import './AdminModals.css';

const DEFAULT_RULES = [
  { num: 1, title: 'New Member Policy', desc: 'New joining members will receive the chit amount at the end of the chit cycle after completion of baseline cycle.' },
  { num: 2, title: 'Auction Attendance & Proxy', desc: 'All members must participate in or designate authorized electronic proxy for monthly auction proceedings.' },
  { num: 3, title: 'Installment Schedules', desc: 'Monthly installments are payable prior to auction date without default to qualify for dividend distribution.' },
  { num: 4, title: 'Bidding Mechanism', desc: 'The eligible subscriber submitting the lowest bid within statutory discount cap wins that month\'s prize pool.' },
  { num: 5, title: 'Guarantor Mandate', desc: 'Winning subscribers must submit verified surety and guarantor documentation prior to fund disbursement.' },
  { num: 6, title: 'Statutory Documentation', desc: 'Mandatory Aadhaar KYC, PAN card, and verified active bank accounts required for all registered participants.' },
  { num: 7, title: 'Late Payment Penalties', desc: 'Delayed payments incur agreed statutory interest penalties and loss of dividend shares for delinquent months.' },
  { num: 8, title: 'Chit Group Completion', desc: 'A group cleanly concludes when all monthly cycles are executed and 100% of subscribers have prized.' },
  { num: 9, title: 'Financial Confidentiality', desc: 'All bid registers, member personal information, and ledger records remain strictly confidential.' },
  { num: 10, title: 'Emergency Management', desc: 'In verified emergencies, admin management possesses statutory discretion for structured payment plans.' },
  { num: 11, title: 'Dispute Arbitration', desc: 'Disputes are resolved under the Tamil Nadu Chit Funds Act registrar arbitration mechanism.' },
  { num: 12, title: 'Regulatory Compliance', desc: '100% adherence to Central Chit Funds Act 1982 and state registration guidelines.' },
];

const AdminRulesModal = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [rules, setRules] = useState(DEFAULT_RULES);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setEditing(false);
    setStatusMsg(null);
    const loadRules = async () => {
      setLoading(true);
      try {
        const res = await makeRequest('/admin/settings/platform');
        const data = await safeJson(res);
        if (data.success && Array.isArray(data.data?.complianceRules) && data.data.complianceRules.length > 0) {
          setRules(data.data.complianceRules);
        }
      } catch (e) {
        // fallback to DEFAULT_RULES
      } finally {
        setLoading(false);
      }
    };
    loadRules();
  }, [isOpen]);

  const handleSaveRules = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const cleaned = rules
        .filter(r => r.title.trim() || r.desc.trim())
        .map((r, idx) => ({ num: idx + 1, title: r.title.trim(), desc: r.desc.trim() }));
      const res = await makeRequest('/admin/settings/platform', {
        method: 'POST',
        body: JSON.stringify({ complianceRules: cleaned }),
      });
      const data = await safeJson(res);
      if (res.ok && data.success) {
        setRules(data.data?.complianceRules || cleaned);
        setEditing(false);
        setStatusMsg({ type: 'success', text: t('Compliance rules saved!') });
      } else {
        setStatusMsg({ type: 'error', text: data.message || t('Failed to save rules.') });
      }
    } catch (e) {
      setStatusMsg({ type: 'error', text: t('Network error saving rules.') });
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const q = search.toLowerCase();
  const filtered = rules.filter(r =>
    editing ||
    r.title.toLowerCase().includes(q) ||
    r.desc.toLowerCase().includes(q) ||
    t(r.title).toLowerCase().includes(q) ||
    t(r.desc).toLowerCase().includes(q)
  );

  return (
    <div className="adm-modal-backdrop" onClick={onClose}>
      <div className="adm-modal-card" style={{ maxWidth: 680 }} onClick={e => e.stopPropagation()}>
        <div className="adm-modal-header">
          <div className="adm-modal-title-group">
            <div className="adm-modal-icon-badge" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
              <FileText size={20} />
            </div>
            <div>
              <h2 className="adm-modal-title">{t('Chit Fund Compliance Rules')}</h2>
              <p className="adm-modal-subtitle">{t('View or customize Central Chit Funds Act 1982 operational directives')}</p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="adm-btn-secondary"
              style={{ padding: '6px 12px', fontSize: 12 }}
              onClick={() => setEditing(v => !v)}
            >
              <Edit3 size={13} />
              <span>{editing ? t('Preview Mode') : t('Customize Rules')}</span>
            </button>
            <button className="adm-modal-close-btn" onClick={onClose} aria-label={t('Close modal')}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="adm-modal-body">
          {statusMsg && (
            <div className={`adm-alert ${statusMsg.type === 'success' ? 'adm-alert-success' : 'adm-alert-error'}`} style={{ marginBottom: 12 }}>
              {statusMsg.type === 'success' ? <Check size={15} /> : <AlertCircle size={15} />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {!editing && (
            <div style={{ position: 'relative', marginBottom: 14 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: '#94a3b8' }} />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t('Search compliance directives...')}
                className="adm-form-input"
                style={{ paddingLeft: 32, height: 36, fontSize: 13 }}
              />
            </div>
          )}

          {loading ? (
            <div style={{ textAlign: 'center', padding: 32, color: '#64748b' }}>
              <Loader2 size={22} className="spin-anim" />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {filtered.map((r, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    gap: 12,
                    padding: 12,
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    alignItems: 'flex-start'
                  }}
                >
                  <div style={{
                    minWidth: 26,
                    height: 26,
                    borderRadius: '50%',
                    background: '#7c3aed',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {idx + 1}
                  </div>
                  {editing ? (
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <input
                        type="text"
                        className="adm-form-input"
                        style={{ fontWeight: 700, fontSize: 13, padding: '6px 10px' }}
                        value={r.title}
                        placeholder={t('Rule Title')}
                        onChange={e => {
                          const val = e.target.value;
                          setRules(prev => prev.map((item, i) => (i === idx ? { ...item, title: val } : item)));
                        }}
                      />
                      <textarea
                        className="adm-form-input"
                        rows={2}
                        style={{ fontSize: 12, padding: '6px 10px', resize: 'vertical' }}
                        value={r.desc}
                        placeholder={t('Rule description...')}
                        onChange={e => {
                          const val = e.target.value;
                          setRules(prev => prev.map((item, i) => (i === idx ? { ...item, desc: val } : item)));
                        }}
                      />
                    </div>
                  ) : (
                    <div style={{ flex: 1 }}>
                      <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#1e293b' }}>
                        {t(r.title)}
                      </h4>
                      <p style={{ margin: '3px 0 0', fontSize: 12, color: '#475569', lineHeight: 1.5 }}>
                        {t(r.desc)}
                      </p>
                    </div>
                  )}
                  {editing && (
                    <button
                      type="button"
                      onClick={() => setRules(prev => prev.filter((_, i) => i !== idx))}
                      style={{ background: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: 6, padding: 6, cursor: 'pointer' }}
                      title={t('Delete rule')}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}

              {editing && (
                <button
                  type="button"
                  className="adm-btn-secondary"
                  style={{ borderStyle: 'dashed', justifyContent: 'center' }}
                  onClick={() => setRules(prev => [...prev, { num: prev.length + 1, title: '', desc: '' }])}
                >
                  <Plus size={15} /> {t('Add Compliance Rule')}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="adm-modal-footer">
          {editing ? (
            <>
              <button className="adm-btn-secondary" onClick={() => setRules(DEFAULT_RULES)} disabled={saving}>
                {t('Reset Defaults')}
              </button>
              <button className="adm-btn-primary" onClick={handleSaveRules} disabled={saving}>
                {saving ? <Loader2 size={15} className="spin-anim" /> : <Check size={15} />}
                <span>{saving ? t('Saving...') : t('Save Rules')}</span>
              </button>
            </>
          ) : (
            <button className="adm-btn-secondary" onClick={onClose} style={{ width: '100%' }}>
              {t('Done')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminRulesModal;
