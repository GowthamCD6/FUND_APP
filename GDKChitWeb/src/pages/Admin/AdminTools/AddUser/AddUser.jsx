import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../../api/apiClient.js';
import Lottie from 'lottie-react';
import addUserAnimation from '../../../../animation/Add-user.json';
import {
  User as RiUserLine, Phone as RiPhoneLine, Lock as RiLockPasswordLine,
  Check as RiCheckLine, Loader2 as RiLoader4Line, ShieldCheck as RiShieldUserLine, AlertTriangle as RiAlertLine,
  UserPlus, Calendar, Lightbulb, CheckCircle2, X, Key, AtSign, ShieldCheck, Info as RiInformationLine
} from 'lucide-react';
import './AddUser.css';
import { useLanguage } from '../../../../context/LanguageContext.jsx';

const AddUser = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [formData, setFormData] = useState({ name: '', phoneNumber: '', dateOfBirth: '', yearOfBirth: '', role: 'user', nickname: '' });
  const [errors, setErrors]   = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice]   = useState({ text: '', success: false });
  const [completion, setCompletion] = useState(0);

  const LottieComponent = Lottie?.default || Lottie;

  // Calculate completion percentage
  useEffect(() => {
    let fields = 0;
    if (formData.name) fields++;
    if (formData.phoneNumber) fields++;
    if (formData.dateOfBirth || formData.yearOfBirth) fields++;
    // Role is always set
    setCompletion(Math.round((fields / 3) * 100));
  }, [formData]);

  const updateField = e => {
    const { name, value } = e.target;
    if (name === 'phoneNumber') {
      const clean = value.replace(/\D/g, '').slice(0, 10);
      setFormData(p => ({ ...p, phoneNumber: clean }));
    } else if (name === 'yearOfBirth') {
      const clean = value.replace(/\D/g, '').slice(0, 4);
      setFormData(p => {
        let newDob = p.dateOfBirth;
        if (newDob && newDob.includes('-') && clean.length === 4) {
          const parts = newDob.split('-');
          newDob = `${clean}-${parts[1] || '01'}-${parts[2] || '01'}`;
        }
        return { ...p, yearOfBirth: clean, dateOfBirth: newDob };
      });
    } else {
      setFormData(p => ({ ...p, [name]: value }));
    }
    if (errors[name]) setErrors(p => ({ ...p, [name]: '' }));
  };

  const handleDateChange = e => {
    const val = e.target.value;
    const y = val && val.length >= 4 ? val.substring(0, 4) : '';
    setFormData(p => ({
      ...p,
      dateOfBirth: val,
      yearOfBirth: y || p.yearOfBirth
    }));
    if (errors.yearOfBirth) setErrors(p => ({ ...p, yearOfBirth: '' }));
  };

  const validate = () => {
    const errs = {};
    if (!formData.name.trim()) errs.name = t('Full name is required');
    const cleanPhone = formData.phoneNumber.replace(/\D/g, '');
    if (!cleanPhone) errs.phoneNumber = t('Phone number is required');
    else if (cleanPhone.length !== 10) errs.phoneNumber = t('Enter a valid 10-digit number');
    if (!formData.dateOfBirth && !formData.yearOfBirth) errs.yearOfBirth = t('Birth date/year is required');
    else if (formData.yearOfBirth) { 
      const y = parseInt(formData.yearOfBirth, 10); 
      const currentYear = new Date().getFullYear();
      if (!/^\d{4}$/.test(formData.yearOfBirth) || y < 1900 || y > currentYear) {
        errs.yearOfBirth = t('Enter a valid year (e.g. 1990)'); 
      }
    }
    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setSubmitting(true);
    setNotice({ text: '', success: false });
    try {
      const finalYob = formData.yearOfBirth || (formData.dateOfBirth ? formData.dateOfBirth.substring(0, 4) : '');
      const finalDob = formData.dateOfBirth || (finalYob ? `${finalYob}-01-01` : null);
      const res  = await makeRequest('/admin/users/addUser', { 
        method: 'POST', 
        body: JSON.stringify({
          name: formData.name.trim(),
          nickname: formData.nickname.trim() || null,
          phoneNumber: formData.phoneNumber.trim(),
          yearOfBirth: finalYob,
          dateOfBirth: finalDob,
          role: formData.role
        }) 
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || t('Failed to add user'));
      setNotice({ text: t('User "{name}" added successfully!', { name: formData.name }), success: true });
      setFormData({ name: '', phoneNumber: '', dateOfBirth: '', yearOfBirth: '', role: 'user', nickname: '' });
      setErrors({});
    } catch (err) {
      setNotice({ text: err?.message || t('Failed to add user'), success: false });
    } finally {
      setSubmitting(false);
    }
  };

  const isAdmin = formData.role === 'admin';

  return (
    <div className="au-layout">
      {/* ── LEFT COLUMN: MAIN FORM ── */}
      <div className="au-main">
        
        {/* Personal Information */}
        <div className="au-section-title">
          <RiUserLine size={14} /> {t('PERSONAL INFORMATION')}
        </div>
        
        <form className="au-form" onSubmit={handleSubmit}>
          
          <div className="au-form-row">
            <div className="au-input-group">
              <label className="au-label"><RiUserLine size={14} /> {t('Full Name')} <span className="au-label-req">*</span></label>
              <input 
                name="name" 
                value={formData.name} 
                onChange={updateField} 
                className={`au-input ${errors.name ? 'error' : ''}`}
                placeholder={t("Enter member's full name")} 
              />
              {errors.name && <p className="au-error-text"><RiAlertLine size={12} /> {errors.name}</p>}
            </div>
            
            <div className="au-input-group">
              <label className="au-label"><AtSign size={14} /> {t('Nickname')} <span style={{ color: '#6B7280', fontSize: 11, fontWeight: 500 }}>{t('(optional)')}</span></label>
              <input 
                name="nickname" 
                value={formData.nickname} 
                onChange={updateField} 
                className="au-input"
                placeholder={t('Short name or alias')} 
              />
            </div>
          </div>
          
          <div className="au-form-row">
            <div className="au-input-group">
              <label className="au-label"><RiPhoneLine size={14}/> {t('Phone Number')} <span className="au-label-req">*</span></label>
              <input 
                name="phoneNumber" 
                type="tel"
                maxLength={10}
                value={formData.phoneNumber} 
                onChange={updateField} 
                className={`au-input ${errors.phoneNumber ? 'error' : ''}`}
                placeholder={t('10-digit mobile number')} 
              />
              {errors.phoneNumber && <p className="au-error-text"><RiAlertLine size={12} /> {errors.phoneNumber}</p>}
            </div>
            
            <div className="au-input-group">
              <label className="au-label"><Calendar size={14}/> {t('Date of Birth')} <span className="au-label-req">*</span></label>
              <input 
                name="dateOfBirth" 
                type="date"
                value={formData.dateOfBirth || ''} 
                onChange={handleDateChange} 
                className="au-input" 
              />
            </div>

            <div className="au-input-group">
              <label className="au-label"><Calendar size={14}/> {t('Year of Birth')} <span className="au-label-req">*</span></label>
              <input 
                name="yearOfBirth" 
                value={formData.yearOfBirth} 
                onChange={updateField} 
                maxLength={4}
                className={`au-input ${errors.yearOfBirth ? 'error' : ''}`}
                placeholder={t('e.g. 1990')} 
              />
              {errors.yearOfBirth 
                ? <p className="au-error-text"><RiAlertLine size={12} /> {errors.yearOfBirth}</p>
                : <p className="au-input-help">{t('Used as default PIN for first login')}</p>
              }
            </div>
          </div>

          {/* Account Role */}
          <div className="au-section-title">
            <ShieldCheck size={14} /> {t('ACCOUNT ROLE')}
          </div>

          <div className="au-role-grid">
            <div className={`au-role-card ${!isAdmin ? 'active' : ''}`} onClick={() => setFormData(p => ({ ...p, role: 'user' }))}>
              <div className="au-role-icon"><RiUserLine size={16} /></div>
              <div className="au-role-info">
                <div className="au-role-name">{t('User')} <div className="au-role-radio" /></div>
                <p className="au-role-desc">{t('Regular chit fund member. Mobile app access only.')}</p>
              </div>
            </div>

            <div className={`au-role-card ${isAdmin ? 'active' : ''}`} onClick={() => setFormData(p => ({ ...p, role: 'admin' }))}>
              <div className="au-role-icon"><RiShieldUserLine size={16} /></div>
              <div className="au-role-info">
                <div className="au-role-name">{t('Admin')} <div className="au-role-radio" /></div>
                <p className="au-role-desc">{t('Can manage users, groups & collections via web dashboard.')}</p>
              </div>
            </div>
          </div>

          <div className="au-role-banner">
            <RiInformationLine size={16} style={{ flexShrink: 0 }} />
            <span>
              {isAdmin
                ? t('Admin users can log in to this web dashboard and manage groups, users, and collections.')
                : t('User accounts are regular chit fund members. They access the DK Chit Fund mobile app only.')}
            </span>
          </div>

          {/* Progress Bar */}
          <div className="au-progress-wrap">
            <div className="au-progress-bar">
              <div className="au-progress-fill" style={{ width: `${completion}%` }} />
            </div>
            <div className="au-progress-labels">
              <span>{t('Form completion')}</span>
              <span className="au-progress-pct">{completion}%</span>
            </div>
          </div>

          {notice.text && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px', borderRadius: '6px', background: notice.success ? '#d1fae5' : '#fee2e2', color: notice.success ? '#065f46' : '#991b1b', fontWeight: 600, fontSize: 13, marginBottom: 12 }}>
              {notice.success ? <RiCheckLine size={16} /> : <RiAlertLine size={16} />} {notice.text}
            </div>
          )}

          {/* Action Buttons */}
          <div className="au-actions">
            <button type="button" className="au-btn-cancel" onClick={() => navigate('/admin/admintool')}>
              <X size={18} /> {t('Cancel')}
            </button>

            <button type="submit" className="au-btn-primary" disabled={submitting}>
              {submitting ? <RiLoader4Line size={18} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} /> : <UserPlus size={18} />}
              {submitting ? t('Adding User...') : t('Add User')}
            </button>
          </div>

        </form>
      </div>

      {/* ── RIGHT COLUMN: SIDEBAR ── */}
      <div className="au-sidebar">
        
        {/* Preview Card */}
        <div className="au-side-card">
          <div 
            className="au-preview-avatar" 
            style={{ 
              background: formData.name ? 'var(--primary)' : 'transparent',
              overflow: formData.name ? 'hidden' : 'visible',
              width: formData.name ? 64 : 164,
              height: formData.name ? 64 : 164
            }}
          >
            {formData.name ? formData.name.charAt(0).toUpperCase() : (
              <LottieComponent animationData={addUserAnimation} loop={true} style={{ width: 156, height: 156 }} />
            )}
          </div>
          <p className="au-preview-name">{formData.name || t('Waiting for name...')}</p>
          <p className="au-preview-nick">{formData.nickname || t('Nickname not set')}</p>
          
          <div className="au-preview-badge">
            {isAdmin ? <RiShieldUserLine size={14} /> : <RiUserLine size={14} />} 
            {isAdmin ? t('Admin') : t('User')}
          </div>
          
          <div className="au-preview-info-row">
            <div className="au-preview-info-icon"><RiPhoneLine size={14} /></div>
            <p className={`au-preview-info-text ${formData.phoneNumber ? 'filled' : ''}`}>
              {formData.phoneNumber || t('No phone added')}
            </p>
          </div>
          
          <div className="au-preview-info-row">
            <div className="au-preview-info-icon"><Calendar size={14} /></div>
            <p className={`au-preview-info-text ${formData.yearOfBirth ? 'filled' : ''}`}>
              {formData.yearOfBirth || t('Year of birth not set')}
            </p>
          </div>

          <div className="au-preview-info-row">
            <div className="au-preview-info-icon"><Key size={14} /></div>
            <p className="au-preview-info-text">
              {formData.yearOfBirth ? t('PIN: {pin}', { pin: formData.yearOfBirth }) : t('PIN will use birth year')}
            </p>
          </div>
        </div>

        {/* Steps Card */}
        <div className="au-side-card">
          <h3 className="au-side-title">{t('WHAT HAPPENS NEXT')}</h3>
          <div className="au-steps">
            <div className="au-step active">
              <div className="au-step-num">1</div>
              <div className="au-step-text">{t('Fill in user details')}</div>
            </div>
            <div className="au-step">
              <div className="au-step-num">2</div>
              <div className="au-step-text">{t('Account is created')}</div>
            </div>
            <div className="au-step">
              <div className="au-step-num">3</div>
              <div className="au-step-text">{t('User receives login info')}</div>
            </div>
            <div className="au-step">
              <div className="au-step-num">4</div>
              <div className="au-step-text">{t('User logs in via mobile app')}</div>
            </div>
          </div>
        </div>

      </div>

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default AddUser;
