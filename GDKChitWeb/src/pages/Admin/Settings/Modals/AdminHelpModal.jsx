import React, { useState, useEffect } from 'react';
import { makeRequest, safeJson } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import {
  HelpCircle,
  X,
  Phone,
  MessageSquare,
  Mail,
  Server,
  Edit3,
  Check,
  Loader2,
  AlertCircle
} from 'lucide-react';
import './AdminModals.css';

const AdminHelpModal = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [desk, setDesk] = useState({
    supportPhone: '+91 44 3344 5566',
    supportWhatsapp: '+91 98765 43210',
    supportEmail: 'tech-ops@dkchitfunds.com',
    serverNote: 'MySQL 8.0 & Node.js backend operational with zero latency.',
  });

  useEffect(() => {
    if (!isOpen) return;
    setEditing(false);
    setStatusMsg(null);
    makeRequest('/admin/settings/platform')
      .then(r => safeJson(r))
      .then(data => {
        if (data?.success && data.data) {
          setDesk(prev => ({
            supportPhone: data.data.supportPhone || prev.supportPhone,
            supportWhatsapp: data.data.supportWhatsapp || prev.supportWhatsapp,
            supportEmail: data.data.supportEmail || prev.supportEmail,
            serverNote: data.data.serverNote || prev.serverNote,
          }));
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const handleSaveDesk = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await makeRequest('/admin/settings/platform', {
        method: 'POST',
        body: JSON.stringify(desk),
      });
      const data = await safeJson(res);
      if (res.ok && data.success) {
        setEditing(false);
        setStatusMsg({ type: 'success', text: t('Support desk contact details updated!') });
      } else {
        setStatusMsg({ type: 'error', text: data.message || t('Failed to update.') });
      }
    } catch (e) {
      setStatusMsg({ type: 'error', text: t('Network error updating contacts.') });
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const waDigits = String(desk.supportWhatsapp || '').replace(/\D/g, '');

  return (
    <div className="adm-modal-backdrop" onClick={onClose}>
      <div className="adm-modal-card" style={{ maxWidth: 580 }} onClick={e => e.stopPropagation()}>
        <div className="adm-modal-header">
          <div className="adm-modal-title-group">
            <div className="adm-modal-icon-badge" style={{ background: '#eff6ff', color: '#2563eb' }}>
              <HelpCircle size={20} />
            </div>
            <div>
              <h2 className="adm-modal-title">{t('Admin Support & Operations Desk')}</h2>
              <p className="adm-modal-subtitle">{t('Dedicated technical assistance and customizable support contacts')}</p>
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
              <span>{editing ? t('Cancel Edit') : t('Customize Contacts')}</span>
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

          {editing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="adm-form-label">{t('Administrator Direct Line')}</label>
                <input
                  type="text"
                  className="adm-form-input"
                  value={desk.supportPhone}
                  onChange={e => setDesk(prev => ({ ...prev, supportPhone: e.target.value }))}
                />
              </div>
              <div>
                <label className="adm-form-label">{t('Priority WhatsApp Ops Number')}</label>
                <input
                  type="text"
                  className="adm-form-input"
                  value={desk.supportWhatsapp}
                  onChange={e => setDesk(prev => ({ ...prev, supportWhatsapp: e.target.value }))}
                />
              </div>
              <div>
                <label className="adm-form-label">{t('Technical Escalation Email')}</label>
                <input
                  type="email"
                  className="adm-form-input"
                  value={desk.supportEmail}
                  onChange={e => setDesk(prev => ({ ...prev, supportEmail: e.target.value }))}
                />
              </div>
              <div>
                <label className="adm-form-label">{t('System Status Note')}</label>
                <input
                  type="text"
                  className="adm-form-input"
                  value={desk.serverNote}
                  onChange={e => setDesk(prev => ({ ...prev, serverNote: e.target.value }))}
                />
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10, marginBottom: 16 }}>
                <a
                  href={`tel:${desk.supportPhone}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 8,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    textDecoration: 'none',
                    color: 'inherit'
                  }}
                >
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Phone size={18} />
                  </div>
                  <div>
                    <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>{t('Administrator Direct Line')}</span>
                    <strong style={{ fontSize: 13, color: '#1e293b' }}>{desk.supportPhone}</strong>
                  </div>
                </a>

                <a
                  href={`https://wa.me/${waDigits}?text=Hello%20DK%20Admin%20Support`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 8,
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    textDecoration: 'none',
                    color: 'inherit'
                  }}
                >
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <MessageSquare size={18} />
                  </div>
                  <div>
                    <span style={{ fontSize: 11, color: '#15803d', display: 'block' }}>{t('Priority WhatsApp Ops')}</span>
                    <strong style={{ fontSize: 13, color: '#166534' }}>{desk.supportWhatsapp}</strong>
                  </div>
                </a>

                <a
                  href={`mailto:${desk.supportEmail}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 8,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    textDecoration: 'none',
                    color: 'inherit'
                  }}
                >
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#f5f3ff', color: '#7c3aed', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Mail size={18} />
                  </div>
                  <div>
                    <span style={{ fontSize: 11, color: '#64748b', display: 'block' }}>{t('Technical Escalation Email')}</span>
                    <strong style={{ fontSize: 13, color: '#1e293b' }}>{desk.supportEmail}</strong>
                  </div>
                </a>
              </div>

              <div style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 12,
                color: '#64748b'
              }}>
                <Server size={18} color="#059669" />
                <div>
                  <strong style={{ color: '#1e293b', display: 'block' }}>{t('Server Uptime & Database Status')}</strong>
                  <span>{t(desk.serverNote)}</span>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="adm-modal-footer">
          {editing ? (
            <button className="adm-btn-primary" onClick={handleSaveDesk} disabled={saving} style={{ width: '100%' }}>
              {saving ? <Loader2 size={15} className="spin-anim" /> : <Check size={15} />}
              <span>{saving ? t('Saving...') : t('Save Contact Details')}</span>
            </button>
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

export default AdminHelpModal;
