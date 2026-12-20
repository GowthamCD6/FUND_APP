import React, { useState, useEffect, useCallback } from 'react';
import Lottie from 'lottie-react';
import { makeRequest } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import { X, Building2, Phone, Navigation, Compass, RefreshCw, Check, Copy } from 'lucide-react';
import navigateAnimation from '../../../../animation/Navigate_House_Address.json';
import './ProfileModals.css';

const LottieComponent = Lottie?.default || Lottie;

const DEFAULT_OFFICES = [
  {
    id: 1,
    name: 'DK Chit Funds - Tiruppur Main Headquarters',
    location: 'Kumaran Road, Tiruppur, Tamil Nadu 641601',
    address: 'No. 45/A, Kumaran Road, Near Railway Station, Tiruppur - 641601, Tamil Nadu',
    phone: '+91 98422 12345',
    latitude: 11.1085,
    longitude: 77.3411,
    timing: 'Mon - Sat: 9:00 AM - 6:30 PM',
    isHQ: true,
  },
  {
    id: 2,
    name: 'DK Chit Funds - Coimbatore Regional Branch',
    location: 'Avinashi Road, Peelamedu, Coimbatore 641004',
    address: 'SF No. 112, Avinashi Road, Peelamedu, Coimbatore - 641004, Tamil Nadu',
    phone: '+91 98422 67890',
    latitude: 11.0268,
    longitude: 77.0028,
    timing: 'Mon - Sat: 9:30 AM - 6:00 PM',
    isHQ: false,
  }
];

const AdminLocationModal = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const [locations, setLocations] = useState(DEFAULT_OFFICES);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const fetchAdminLocations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await makeRequest('/user/admins/locations');
      const data = await res.json();
      if (data.success && Array.isArray(data.data) && data.data.length > 0) {
        setLocations(data.data);
      }
    } catch (err) {
      console.warn('Using default office locations', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      fetchAdminLocations();
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen, fetchAdminLocations]);

  const handleCopy = (loc) => {
    navigator.clipboard.writeText(`${loc.name}\n${loc.address}\nPhone: ${loc.phone || 'N/A'}`);
    setCopiedId(loc.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const openMap = (lat, lng) => {
    const url = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  if (!isOpen) return null;

  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet wide" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <Building2 size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('Registered Branch Locations')}</h3>
              <p className="pm-subtitle">{t('Official DK Chit Fund headquarters and branch offices')}</p>
            </div>
          </div>
          <button type="button" className="pm-close-btn" onClick={onClose} aria-label={t('Close modal')}>
            <X size={17} />
          </button>
        </div>

        <div className="pm-body">
          <div className="pm-lottie-hero">
            <div className="pm-lottie-box">
              <LottieComponent
                animationData={navigateAnimation}
                loop
                autoplay
                style={{ width: '100%', height: '100%' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, color: '#6B7A6E', fontWeight: 600 }}>
              {t('Authorized Locations ({count})', { count: locations.length })}
            </span>
            <button
              type="button"
              onClick={fetchAdminLocations}
              disabled={loading}
              className="pm-btn-soft"
              style={{ padding: '5px 11px', fontSize: 12 }}
            >
              <RefreshCw size={13} className={loading ? 'pm-spin' : ''} />
              <span>{t('Refresh')}</span>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {locations.map((loc) => {
              const lat = Number(loc.latitude) || 11.1085;
              const lng = Number(loc.longitude) || 77.3411;
              return (
                <div
                  key={loc.id}
                  className={loc.isHQ ? 'pm-card highlight' : 'pm-card'}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                    <h4 style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#0B140E' }}>
                      {t(loc.name)}
                    </h4>
                    {loc.isHQ && (
                      <span className="pm-badge forest">{t('HEADQUARTERS')}</span>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: '#334136', lineHeight: 1.5 }}>
                    {t(loc.address || loc.location)}
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 10, fontSize: 12, color: '#6B7A6E' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Phone size={13} color="#1B3322" />
                      <a href={`tel:${loc.phone || '+919842212345'}`} style={{ color: '#1B3322', textDecoration: 'none', fontWeight: 700 }}>
                        {loc.phone || '+91 98422 12345'}
                      </a>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Compass size={13} color="#6B7A6E" />
                      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{lat.toFixed(4)}° N, {lng.toFixed(4)}° E</span>
                    </div>
                    {loc.timing && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ color: '#2E7D32', fontWeight: 700 }}>•</span>
                        <span>{t(loc.timing)}</span>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 8, marginTop: 14, borderTop: '1px solid #EEF2EE', paddingTop: 12 }}>
                    <button
                      type="button"
                      onClick={() => openMap(lat, lng)}
                      className="pm-btn-primary"
                      style={{ flex: 1, padding: '8px 12px', fontSize: 12.5 }}
                    >
                      <Navigation size={13} />
                      <span>{t('Open Google Maps')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(loc)}
                      className={copiedId === loc.id ? 'pm-btn-soft' : 'pm-btn-secondary'}
                      style={{ padding: '8px 14px', fontSize: 12.5 }}
                    >
                      {copiedId === loc.id ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedId === loc.id ? t('Copied') : t('Copy Info')}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pm-footer">
          <button type="button" className="pm-btn-secondary" onClick={onClose} style={{ width: '100%' }}>
            {t('Done')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminLocationModal;
