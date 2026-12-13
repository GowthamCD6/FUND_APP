import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import { makeRequest, safeJson, resolveMediaUrl } from '../../../api/apiClient.js';
import {
  User,
  Users,
  KeyRound,
  Lock,
  MapPin,
  Building2,
  Languages,
  BookOpen,
  FileText,
  HelpCircle,
  Share2,
  Star,
  ChevronRight,
  LogOut,
  Camera,
  Play,
  MessageCircle,
  ShieldAlert,
  CheckCircle2,
  Phone,
  Clock,
  Edit3
} from 'lucide-react';

// ── Connected Account Modals ──
import AccountDetailsModal from './Modals/AccountDetailsModal.jsx';
import NomineeModal from './Modals/NomineeModal.jsx';
import SecurityModal from './Modals/SecurityModal.jsx';
import OtpRequestsModal from './Modals/OtpRequestsModal.jsx';
import MyLocationModal from './Modals/MyLocationModal.jsx';
import AdminLocationModal from './Modals/AdminLocationModal.jsx';
import LanguageModal from './Modals/LanguageModal.jsx';
import PrivacyPolicyModal from './Modals/PrivacyPolicyModal.jsx';
import HelpSupportModal from './Modals/HelpSupportModal.jsx';
import UserManualModal from './Modals/UserManualModal.jsx';
import ShareModal from './Modals/ShareModal.jsx';
import RateModal from './Modals/RateModal.jsx';

import './Profile.css';

const MenuItem = ({ item }) => {
  const IconComp = item.icon;
  return (
    <button className="prof-menu-item" onClick={item.onClick} type="button">
      <div className="prof-menu-left">
        <div className={`prof-menu-icon ${item.tone || 'forest'}`}>
          <IconComp size={18} />
        </div>
        <div className="prof-menu-text">
          <div className="prof-menu-title-row">
            <span className="prof-menu-label">{item.label}</span>
            {item.badge && <span className="prof-menu-badge">{item.badge}</span>}
          </div>
          {item.subtitle && <p className="prof-menu-sub">{item.subtitle}</p>}
        </div>
      </div>
      <div className="prof-menu-right">
        <ChevronRight size={17} className="prof-chevron" />
      </div>
    </button>
  );
};

const Profile = () => {
  const { user, logout } = useAuth();
  const { language, changeLanguage } = useLanguage();
  const location = useLocation();

  const [profileData, setProfileData] = useState(null);
  const [profileImage, setProfileImage] = useState('');
  const [imgError, setImgError] = useState(false);

  // ── Modal State Toggles ──
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showNomineeModal, setShowNomineeModal] = useState(false);
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [showMyLocationModal, setShowMyLocationModal] = useState(false);
  const [showAdminLocationModal, setShowAdminLocationModal] = useState(false);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showRateModal, setShowRateModal] = useState(false);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await makeRequest('/auth/profile');
      const data = await safeJson(res);
      if (data?.success && data.data) {
        setProfileData(data.data?.user || data.data);
        const rawImg =
          data.data?.profile?.userImage ||
          data.data?.profile?.avatar ||
          data.data?.user?.avatar ||
          '';
        setProfileImage(rawImg ? resolveMediaUrl(rawImg) : '');
        setImgError(false);
      }
    } catch (e) {
      console.warn('Profile fetch error:', e);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // Handle URL query param trigger e.g. /user/profile?modal=bank
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const m = params.get('modal');
    if (!m) return;
    if (m === 'account') setShowAccountModal(true);
    else if (m === 'nominee') setShowNomineeModal(true);
    else if (m === 'security') setShowSecurityModal(true);
    else if (m === 'otp') setShowOtpModal(true);
    else if (m === 'my-location') setShowMyLocationModal(true);
    else if (m === 'admin-location') setShowAdminLocationModal(true);
    else if (m === 'language') setShowLanguageModal(true);
    else if (m === 'privacy') setShowPrivacyModal(true);
    else if (m === 'help') setShowHelpModal(true);
    else if (m === 'manual') setShowManualModal(true);
    else if (m === 'share') setShowShareModal(true);
    else if (m === 'rate') setShowRateModal(true);
  }, [location.search]);

  const displayName = profileData?.username || profileData?.name || user?.name || 'Subscriber';
  const displayPhone = profileData?.phone || user?.phone || 'No phone number linked';
  const displayEmail = profileData?.email || user?.email || 'subscriber@dkchitfunds.com';
  const initial = displayName.charAt(0).toUpperCase();

  // ── Menu List Groups (Uniform Executive Forest Green & Neutral Slate) ──
  const SETTINGS_GROUP = [
    {
      icon: User,
      label: 'Personal Account Details',
      subtitle: 'Name, email, registered mobile & residential address',
      tone: 'forest',
      badge: 'Profile',
      onClick: () => setShowAccountModal(true),
    },
    {
      icon: Users,
      label: 'Nominee Beneficiary Details',
      subtitle: 'Designated legal beneficiaries, relationship & contacts',
      tone: 'neutral',
      badge: 'Nominee',
      onClick: () => setShowNomineeModal(true),
    },
    {
      icon: KeyRound,
      label: 'Authorization OTP Requests',
      subtitle: 'Active verification codes & session authorization tokens',
      tone: 'forest',
      badge: 'Live Codes',
      onClick: () => setShowOtpModal(true),
    },
  ];

  const ADVANCED_GROUP = [
    {
      icon: Lock,
      label: 'Security & Web Session Lock',
      subtitle: 'PIN passcode protection, session timeout & lock',
      tone: 'neutral',
      badge: 'PIN Lock',
      onClick: () => setShowSecurityModal(true),
    },
    {
      icon: MapPin,
      label: 'My Registered Location',
      subtitle: 'Registered GPS coordinates & home service area',
      tone: 'neutral',
      badge: 'GPS Location',
      onClick: () => setShowMyLocationModal(true),
    },
    {
      icon: Building2,
      label: 'Headquarters & Branch Offices',
      subtitle: 'Sri Periyanayagi Amman Chit branches & navigation',
      tone: 'forest',
      badge: 'Locations',
      onClick: () => setShowAdminLocationModal(true),
    },
    {
      icon: Languages,
      label: 'Language Settings',
      subtitle: 'Switch application interface between English and தமிழ்',
      tone: 'forest',
      badge: language === 'ta' ? 'தமிழ் (Tamil)' : 'English',
      onClick: () => setShowLanguageModal(true),
    },
  ];

  const GENERAL_GROUP = [
    {
      icon: BookOpen,
      label: 'Interactive User Manual & Guide',
      subtitle: 'Step-by-step visual tutorial and platform feature guide',
      tone: 'forest',
      badge: 'Tutorial',
      onClick: () => setShowManualModal(true),
    },
    {
      icon: FileText,
      label: 'Privacy Policy & Chit Fund Guidelines',
      subtitle: 'Central Chit Funds Act compliance & 12 golden operational rules',
      tone: 'neutral',
      badge: '12 Rules',
      onClick: () => setShowPrivacyModal(true),
    },
    {
      icon: HelpCircle,
      label: 'Help & Customer Support Desk',
      subtitle: '24/7 dedicated support desk, executive hotline & inquiries',
      tone: 'forest',
      badge: 'Helpline',
      onClick: () => setShowHelpModal(true),
    },
    {
      icon: Share2,
      label: 'Share DK Chit Fund Portal',
      subtitle: 'Invite relatives and acquaintances to secure chit schemes',
      tone: 'neutral',
      badge: 'Invite Link',
      onClick: () => setShowShareModal(true),
    },
    {
      icon: Star,
      label: 'Rate & Review Chit Platform',
      subtitle: 'Submit customer feedback and review your chit experience',
      tone: 'neutral',
      badge: 'Feedback',
      onClick: () => setShowRateModal(true),
    },
  ];

  return (
    <div className="prof-page">
      {/* ── 1. Executive Account Identity Card (Clean Horizontal Layout) ── */}
      <div className="prof-hero-card">
        <div className="prof-hero-left">
          <div className="prof-avatar-wrap">
            {profileImage && !imgError ? (
              <img
                src={profileImage}
                alt={displayName}
                className="prof-avatar-img"
                onError={() => setImgError(true)}
              />
            ) : (
              <div className="prof-avatar">{initial}</div>
            )}
            <button
              className="prof-avatar-edit-btn"
              onClick={() => setShowAccountModal(true)}
              title="Edit Profile & Photo"
              aria-label="Edit Profile & Photo"
              type="button"
            >
              <Camera size={13} />
            </button>
          </div>

          <div className="prof-identity-block">
            <div className="prof-name-row">
              <h2 className="prof-name">{displayName}</h2>
            </div>

            <div className="prof-contact-row">
              <span className="prof-contact-val">{displayPhone}</span>
              <span className="prof-meta-dot">·</span>
              <span>{displayEmail}</span>
            </div>

            <div className="prof-badge-row">
              <span className="prof-status-badge">
                <CheckCircle2 size={12} />
                <span>Periyanayagi Amman Chit Subscriber</span>
              </span>
            </div>
          </div>
        </div>

        <div className="prof-hero-actions">
          <button
            className="prof-hero-chip primary"
            onClick={() => setShowAccountModal(true)}
            type="button"
          >
            <Edit3 size={14} />
            <span>Edit Account</span>
          </button>
          <button
            className="prof-hero-chip"
            onClick={() => setShowSecurityModal(true)}
            type="button"
          >
            <Lock size={14} />
            <span>PIN Passcode</span>
          </button>
          <button
            className="prof-hero-chip"
            onClick={() => setShowLanguageModal(true)}
            type="button"
          >
            <Languages size={14} />
            <span>{language === 'ta' ? 'தமிழ்' : 'English'}</span>
          </button>
        </div>
      </div>

      {/* ── 2. Dual-Column Account & Settings Panels ── */}
      <div className="prof-columns-grid">
        {/* Left Column */}
        <div className="prof-column-stack">
          <div className="prof-section-card">
            <div className="prof-section-header">
              <div className="prof-section-header-left">
                <div className="prof-section-icon-badge forest">
                  <User size={17} />
                </div>
                <div>
                  <h3 className="prof-section-title">Profile &amp; Account Settings</h3>
                  <p className="prof-section-desc">Account identity, beneficiaries &amp; OTP codes</p>
                </div>
              </div>
              <span className="prof-section-count">3 Items</span>
            </div>
            <div className="prof-menu-group">
              {SETTINGS_GROUP.map((item, i) => (
                <MenuItem key={i} item={item} />
              ))}
            </div>
          </div>

          <div className="prof-section-card">
            <div className="prof-section-header">
              <div className="prof-section-header-left">
                <div className="prof-section-icon-badge neutral">
                  <ShieldAlert size={17} />
                </div>
                <div>
                  <h3 className="prof-section-title">Security &amp; Environment</h3>
                  <p className="prof-section-desc">PIN authentication, branch locations &amp; language</p>
                </div>
              </div>
              <span className="prof-section-count">4 Items</span>
            </div>
            <div className="prof-menu-group">
              {ADVANCED_GROUP.map((item, i) => (
                <MenuItem key={i} item={item} />
              ))}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="prof-column-stack">
          <div className="prof-section-card">
            <div className="prof-section-header">
              <div className="prof-section-header-left">
                <div className="prof-section-icon-badge neutral">
                  <FileText size={17} />
                </div>
                <div>
                  <h3 className="prof-section-title">Guidelines, Support &amp; Ratings</h3>
                  <p className="prof-section-desc">Chit Funds Act rules, user manual &amp; care</p>
                </div>
              </div>
              <span className="prof-section-count">5 Items</span>
            </div>
            <div className="prof-menu-group">
              {GENERAL_GROUP.map((item, i) => (
                <MenuItem key={i} item={item} />
              ))}
            </div>
          </div>

          {/* Executive Customer Assistance Box */}
          <div className="prof-support-card">
            <div className="prof-support-top">
              <div className="prof-support-icon-wrap">
                <HelpCircle size={20} />
              </div>
              <div className="prof-support-info">
                <h4 className="prof-support-title">Need Subscriber Assistance?</h4>
                <p className="prof-support-desc">
                  Our support desk is available Monday to Saturday, 9:00 AM to 6:30 PM.
                </p>
              </div>
            </div>

            <div className="prof-support-meta-row">
              <div className="prof-support-pill">
                <Phone size={12} />
                <span>+91 98765 43210</span>
              </div>
              <div className="prof-support-pill">
                <Clock size={12} />
                <span>Mon – Sat · 9 AM – 6:30 PM</span>
              </div>
            </div>

            <div className="prof-support-actions">
              <button
                className="prof-support-primary-btn"
                onClick={() => setShowHelpModal(true)}
                type="button"
              >
                <HelpCircle size={15} />
                <span>Open Help Desk</span>
              </button>
              <button
                className="prof-support-secondary-btn"
                onClick={() => setShowManualModal(true)}
                type="button"
              >
                <BookOpen size={15} />
                <span>Interactive Manual</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── 3. Channels, Sign Out & Build Metadata Footer ── */}
      <div className="prof-footer">
        <div className="prof-footer-left">
          <span className="prof-follow-text">
            Sri Periyanayagi Amman Chit Funds · Member Portal v2.4.0
          </span>
          <div className="prof-socials">
            <a
              href="https://wa.me/919876543210"
              target="_blank"
              rel="noopener noreferrer"
              className="prof-social-btn"
              title="WhatsApp Support"
              aria-label="WhatsApp Support"
            >
              <MessageCircle size={16} />
            </a>
            <a
              href="https://youtube.com"
              target="_blank"
              rel="noopener noreferrer"
              className="prof-social-btn"
              title="YouTube Channel"
              aria-label="YouTube Channel"
            >
              <Play size={16} />
            </a>
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noopener noreferrer"
              className="prof-social-btn"
              title="Instagram"
              aria-label="Instagram"
            >
              <Camera size={16} />
            </a>
          </div>
        </div>

        <button className="prof-logout" onClick={logout} type="button">
          <LogOut size={15} />
          <span>Secure Sign Out</span>
        </button>
      </div>

      {/* ── 4. Connected Dialog Modals ── */}
      <AccountDetailsModal
        isOpen={showAccountModal}
        onClose={() => setShowAccountModal(false)}
        onUpdated={fetchProfile}
      />

      <NomineeModal
        isOpen={showNomineeModal}
        onClose={() => setShowNomineeModal(false)}
      />

      <SecurityModal
        isOpen={showSecurityModal}
        onClose={() => setShowSecurityModal(false)}
      />

      <OtpRequestsModal
        isOpen={showOtpModal}
        onClose={() => setShowOtpModal(false)}
      />

      <MyLocationModal
        isOpen={showMyLocationModal}
        onClose={() => setShowMyLocationModal(false)}
      />

      <AdminLocationModal
        isOpen={showAdminLocationModal}
        onClose={() => setShowAdminLocationModal(false)}
      />

      <LanguageModal
        isOpen={showLanguageModal}
        onClose={() => setShowLanguageModal(false)}
        onLanguageChanged={(lang) => changeLanguage(lang)}
      />

      <PrivacyPolicyModal
        isOpen={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
      />

      <HelpSupportModal
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
      />

      <UserManualModal
        isOpen={showManualModal}
        onClose={() => setShowManualModal(false)}
      />

      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
      />

      <RateModal
        isOpen={showRateModal}
        onClose={() => setShowRateModal(false)}
      />
    </div>
  );
};

export default Profile;
