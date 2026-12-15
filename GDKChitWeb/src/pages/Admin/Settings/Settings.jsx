import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import { makeRequest, safeJson, resolveMediaUrl } from '../../../api/apiClient.js';
import {
  User,
  Lock,
  Bell,
  Download,
  ShieldCheck,
  Languages,
  HelpCircle,
  Share2,
  Star,
  FileText,
  ChevronRight,
  ShieldAlert,
  Zap,
  Camera,
  Mail,
  Phone,
  MapPin,
  CheckCircle2
} from 'lucide-react';

import AdminProfileModal from './Modals/AdminProfileModal.jsx';
import DataExportModal from './Modals/DataExportModal.jsx';
import AdminNotificationModal from './Modals/AdminNotificationModal.jsx';
import AdminOtpModal from './Modals/AdminOtpModal.jsx';
import AuctionSettingsModal from './Modals/AuctionSettingsModal.jsx';
import AdminSecurityModal from './Modals/AdminSecurityModal.jsx';
import AdminMyLocationModal from './Modals/AdminMyLocationModal.jsx';
import AdminLanguageModal from './Modals/AdminLanguageModal.jsx';
import AdminRulesModal from './Modals/AdminRulesModal.jsx';
import AdminHelpModal from './Modals/AdminHelpModal.jsx';
import AdminShareModal from './Modals/AdminShareModal.jsx';
import AdminRateModal from './Modals/AdminRateModal.jsx';
import AdminPlatformConfigModal from './Modals/AdminPlatformConfigModal.jsx';
import { Sliders } from 'lucide-react';

import './Settings.css';

const Settings = () => {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  const [adminProfile, setAdminProfile] = useState(null);
  const [profileImage, setProfileImage] = useState('');
  const [imageError, setImageError] = useState(false);
  const [currentLang, setCurrentLang] = useState(localStorage.getItem('app_language') || 'en');
  const activeLang = language || currentLang;

  // ── Modal State Toggles ──
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [showAuctionModal, setShowAuctionModal] = useState(false);
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showRateModal, setShowRateModal] = useState(false);
  const [showPlatformModal, setShowPlatformModal] = useState(false);

  const [loadingProfile, setLoadingProfile] = useState(true);

  const fetchProfile = async () => {
    try {
      setLoadingProfile(true);
      const res = await makeRequest('/auth/profile');
      const data = await safeJson(res);
      if (data.success) {
        const u = data.data?.user || data.data;
        const p = data.data?.profile || {};
        setAdminProfile({ ...u, profile: p });
        setProfileImage(p.userImage || u.userImage || '');
        setImageError(false);
      }
    } catch (e) {
      console.warn('Admin profile fetch error:', e);
    } finally {
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  // Handle URL query param deep linking
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const m = params.get('modal');
    if (!m) return;
    if (m === 'profile' || m === 'edit-profile') setShowProfileModal(true);
    else if (m === 'export') setShowExportModal(true);
    else if (m === 'notifications') setShowNotificationModal(true);
    else if (m === 'otp') setShowOtpModal(true);
    else if (m === 'auction') setShowAuctionModal(true);
    else if (m === 'security') setShowSecurityModal(true);
    else if (m === 'location' || m === 'my-location') setShowLocationModal(true);
    else if (m === 'language') setShowLanguageModal(true);
    else if (m === 'rules' || m === 'privacy') setShowRulesModal(true);
    else if (m === 'help') setShowHelpModal(true);
    else if (m === 'share') setShowShareModal(true);
    else if (m === 'rate') setShowRateModal(true);
    else if (m === 'platform') setShowPlatformModal(true);
  }, [location.search]);

  const displayName = adminProfile?.profile?.name || adminProfile?.name || adminProfile?.username || user?.name || t('Administrator');
  const displayPhone = adminProfile?.phone || user?.phone || '+91 98422 12345';
  const displayEmail = adminProfile?.profile?.email || adminProfile?.mail || adminProfile?.email || user?.email || 'admin@dkchitfunds.com';
  const displayLocation = adminProfile?.profile?.city
    ? `${t(adminProfile.profile.city)}, ${t(adminProfile.profile.state || 'Tamil Nadu')}`
    : `${t('Tiruppur')}, ${t('Tamil Nadu')}`;
  const initial = displayName.charAt(0).toUpperCase();


  // ── Administrative Sections ──
  const ACCOUNT_GROUP = [
    {
      icon: User,
      label: t('Administrator Profile Details'),
      sub: t('Update administrator identity, contact phone, and avatar'),
      color: '#1B3322',
      badge: t('Profile'),
      onClick: () => setShowProfileModal(true),
    },
    {
      icon: Lock,
      label: t('Web Session Passcode Lock'),
      sub: t('Configure 4-digit PIN lock screen and session auto-lock'),
      color: '#D32F2F',
      badge: t('PIN Security'),
      onClick: () => setShowSecurityModal(true),
    },
  ];

  const PREFERENCES_GROUP = [
    {
      icon: Sliders,
      label: t('Platform Governance & Customization'),
      sub: t('Edit org branding, receipt prefix, late penalty, and feature permissions'),
      color: '#059669',
      badge: t('Admin Privilege'),
      onClick: () => setShowPlatformModal(true),
    },
    {
      icon: Languages,
      label: t('Regional Interface Language'),
      sub: t('Switch between English and தமிழ் (Tamil)'),
      color: '#2E7D32',
      badge: activeLang === 'ta' ? 'தமிழ்' : t('English'),
      onClick: () => setShowLanguageModal(true),
    },
    {
      icon: Bell,
      label: t('System Notification Announcements'),
      sub: t('Broadcast administrative notices and collection reminders'),
      color: '#A3704C',
      badge: t('Alerts'),
      onClick: () => setShowNotificationModal(true),
    },
  ];

  const COMPLIANCE_GROUP = [
    {
      icon: FileText,
      label: t('Chit Funds Act 1982 Compliance Rules'),
      sub: t('Statutory rules, bye-laws, and dispute arbitration framework'),
      color: '#1B3322',
      badge: t('Compliance'),
      onClick: () => setShowRulesModal(true),
    },
    {
      icon: HelpCircle,
      label: t('Technical Operations Help Desk'),
      sub: t('Hotline, support contacts, and system status audit'),
      color: '#2E7D32',
      badge: t('Support'),
      onClick: () => setShowHelpModal(true),
    },
    {
      icon: Share2,
      label: t('Share Platform Access URL'),
      sub: t('Copy official web portal domain for subscribers and staff'),
      color: '#A3704C',
      badge: t('Share'),
      onClick: () => setShowShareModal(true),
    },
    {
      icon: Star,
      label: t('Platform Performance Feedback'),
      sub: t('Submit administrative operational feedback and rating'),
      color: '#2E7D32',
      badge: t('Rating'),
      onClick: () => setShowRateModal(true),
    },
  ];

  const MenuItem = ({ icon: Icon, label, sub, color, badge, onClick }) => (
    <button className="adm-menu-item" onClick={onClick} type="button">
      <div className="adm-menu-left">
        <div className="adm-menu-icon" style={{ background: `${color}15`, color }}>
          <Icon size={18} />
        </div>
        <div>
          <span className="adm-menu-label">{label}</span>
          <span className="adm-menu-sub">{sub}</span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {badge && <span className="adm-menu-badge">{badge}</span>}
        <ChevronRight size={16} color="#94a3b8" />
      </div>
    </button>
  );

  if (loadingProfile) {
    return (
      <div className="set-page">
        {/* Profile Card Skeleton */}
        <div className="skeleton-pulse" style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '24px 28px', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ width: 68, height: 68, borderRadius: '50%', background: '#e2e8f0' }} />
            <div>
              <div style={{ width: 160, height: 20, background: '#e2e8f0', borderRadius: 4, marginBottom: 8 }} />
              <div style={{ width: 220, height: 12, background: '#e2e8f0', borderRadius: 4 }} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ width: 100, height: 36, background: '#e2e8f0', borderRadius: 8 }} />
            <div style={{ width: 100, height: 36, background: '#e2e8f0', borderRadius: 8 }} />
          </div>
        </div>

        {/* Dual Columns Skeleton */}
        <div className="adm-sections-grid">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="adm-section-box skeleton-pulse">
              <div style={{ width: 180, height: 16, background: '#e2e8f0', borderRadius: 4, marginBottom: 16 }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {Array.from({ length: 4 }).map((_, j) => (
                  <div key={j} style={{ height: 48, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8 }} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="set-page">
      {/* ── 1. Executive Admin Profile Card ── */}
      <div className="adm-profile-banner">
        <div className="adm-profile-left">
          {/* Avatar with image preview, live online ring & hover camera overlay */}
          <div
            className="adm-profile-avatar-wrap"
            onClick={() => setShowProfileModal(true)}
            role="button"
            tabIndex={0}
            title={t('Click to view or update admin profile photo')}
          >
            {profileImage && !imageError ? (
              <img
                src={resolveMediaUrl(profileImage)}
                alt={displayName}
                className="adm-profile-img"
                onError={() => setImageError(true)}
              />
            ) : (
              <div className="adm-profile-avatar-fallback">
                {initial}
              </div>
            )}
            
            {/* Live Session Online Pulse Indicator */}
            <span className="adm-profile-status-dot" title={t('Live Authenticated Admin Session')}>
              <span className="adm-status-pulse" />
            </span>

            {/* Hover Camera Overlay */}
            <div className="adm-profile-avatar-overlay">
              <Camera size={16} />
              <span>{t('Change')}</span>
            </div>
          </div>

          {/* Admin Info */}
          <div className="adm-profile-text">
            <div className="adm-profile-name-row">
              <h2 className="adm-profile-name">
                {displayName}
              </h2>
              <span className="adm-profile-badge">
                <ShieldCheck size={13} strokeWidth={2.5} />
                {t('SUPER ADMIN')}
              </span>
              <span className="adm-profile-subbadge">
                <CheckCircle2 size={12} strokeWidth={2.5} />
                {t('HQ Verified')}
              </span>
            </div>

            {/* Contact Details Meta Row */}
            <div className="adm-profile-meta-row">
              <span className="adm-meta-item">
                <Phone size={13} className="adm-meta-icon" />
                {displayPhone}
              </span>
              <span className="adm-meta-divider">•</span>
              <span className="adm-meta-item">
                <Mail size={13} className="adm-meta-icon" />
                {displayEmail}
              </span>
              <span className="adm-meta-divider">•</span>
              <span className="adm-meta-item">
                <MapPin size={13} className="adm-meta-icon" />
                {displayLocation}
              </span>
            </div>

            {/* Quick Status Pill Bar */}
            <div className="adm-profile-chips-row">
              <span className="adm-chip">
                <span className="adm-chip-dot green" />
                {t('Central Ledger Auth')}
              </span>
              <span className="adm-chip">
                <span className="adm-chip-dot blue" />
                {t('Chit Funds Act 1982')}
              </span>
              <span className="adm-chip">
                <span className="adm-chip-dot amber" />
                {t('256-Bit Encrypted')}
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="adm-profile-actions">
          <button
            onClick={() => setShowProfileModal(true)}
            className="adm-btn-secondary"
            type="button"
          >
            <Camera size={15} />
            {t('Edit Profile & Avatar')}
          </button>
          <button
            onClick={() => setShowExportModal(true)}
            className="adm-btn-primary"
            type="button"
          >
            <Download size={15} />
            {t('Export Data')}
          </button>
        </div>
      </div>

      {/* ── 3. Administrative Operational Sections (Dual Columns) ── */}
      <div className="adm-sections-grid">
        {/* Left Column: Account & Security + Operational Tools */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="adm-section-box">
            <h3 className="adm-section-title">
              <ShieldAlert size={16} color="#D32F2F" />
              {t('Account & Credentials Management')}
            </h3>
            <div className="adm-menu-list">
              {ACCOUNT_GROUP.map((item, i) => (
                <MenuItem key={i} {...item} />
              ))}
            </div>
          </div>

          <div className="adm-section-box">
            <h3 className="adm-section-title">
              <Languages size={16} color="#2E7D32" />
              {t('Application Preferences & Alerts')}
            </h3>
            <div className="adm-menu-list">
              {PREFERENCES_GROUP.map((item, i) => (
                <MenuItem key={i} {...item} />
              ))}
            </div>
          </div>

          {/* Operational Workbench Callout */}
          <div className="adm-workbench-callout">
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
                <Zap size={16} color="#2E7D32" />
                <strong style={{ fontSize: 14.5, color: '#1B3322' }}>{t('Administrative Operations Workbench')}</strong>
              </div>
              <p style={{ margin: 0, fontSize: 12.5, color: '#4A564C', lineHeight: 1.5 }}>
                {t('Data Export, 2FA OTP Stream, Reverse Auction Config, Member Vault, and GPS Location are partitioned in Admin Tools.')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/admin/admintool')}
              className="adm-btn-primary"
              style={{ whiteSpace: 'nowrap' }}
            >
              {t('Open Tools')} <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {/* Right Column: Policies, Compliance & Support */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="adm-section-box">
            <h3 className="adm-section-title">
              <ShieldCheck size={16} color="#059669" />
              {t('Compliance, Directives & Support')}
            </h3>
            <div className="adm-menu-list">
              {COMPLIANCE_GROUP.map((item, i) => (
                <MenuItem key={i} {...item} />
              ))}
            </div>
          </div>

          {/* Uptime Box */}
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 8
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} />
              <strong style={{ fontSize: 13, color: '#1e293b' }}>
                {t('System Status: Operational')}
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>
              {t('Central Chit Fund ledger integrity verified. All automated auctions, SMS alerts, and collections active.')}
            </p>
          </div>
        </div>
      </div>

      {/* ── 4. All Administrative Modals ── */}
      <AdminProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        onUpdated={fetchProfile}
      />

      <DataExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
      />

      <AdminNotificationModal
        isOpen={showNotificationModal}
        onClose={() => setShowNotificationModal(false)}
      />

      <AdminOtpModal
        isOpen={showOtpModal}
        onClose={() => setShowOtpModal(false)}
      />

      <AuctionSettingsModal
        isOpen={showAuctionModal}
        onClose={() => setShowAuctionModal(false)}
      />

      <AdminSecurityModal
        isOpen={showSecurityModal}
        onClose={() => setShowSecurityModal(false)}
      />

      <AdminMyLocationModal
        isOpen={showLocationModal}
        onClose={() => setShowLocationModal(false)}
      />

      <AdminLanguageModal
        isOpen={showLanguageModal}
        onClose={() => setShowLanguageModal(false)}
        onLanguageChanged={(l) => setCurrentLang(l)}
      />

      <AdminRulesModal
        isOpen={showRulesModal}
        onClose={() => setShowRulesModal(false)}
      />

      <AdminHelpModal
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
      />

      <AdminShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
      />

      <AdminRateModal
        isOpen={showRateModal}
        onClose={() => setShowRateModal(false)}
      />

      <AdminPlatformConfigModal
        isOpen={showPlatformModal}
        onClose={() => setShowPlatformModal(false)}
      />
    </div>
  );
};

export default Settings;
