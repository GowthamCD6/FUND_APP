import React, { useState, useEffect, useCallback } from 'react';
import Lottie from 'lottie-react';
import { makeRequest } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import { MapPin, X, Navigation, Check, AlertCircle, Loader2, Compass, ExternalLink } from 'lucide-react';
import shareLocationAnimation from '../../../../animation/Share_Location.json';
import './ProfileModals.css';

const LottieComponent = Lottie?.default || Lottie;

const MyLocationModal = ({ isOpen, onClose }) => {
  const { t, language } = useLanguage();
  const [currentLocation, setCurrentLocation] = useState(null);
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(true);
  const [detecting, setDetecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fetchSavedLocation = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await makeRequest('/user/location');
      const data = await res.json();
      if (data.success && data.data?.location) {
        const loc = data.data.location;
        setCurrentLocation({
          latitude: Number(loc.latitude),
          longitude: Number(loc.longitude),
          accuracy: loc.accuracy || null,
          updatedAt: loc.updatedAt || loc.capturedAt || null
        });
        setAddress(loc.address || '');
      } else {
        // Fallback to local storage if saved
        const stored = localStorage.getItem('user_last_location');
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            setCurrentLocation(parsed);
            setAddress(parsed.address || '');
          } catch {
            // Ignore malformed cached location
          }
        }
      }
    } catch (err) {
      console.warn('Could not load location from backend:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      fetchSavedLocation();
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen, fetchSavedLocation]);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setErrorMsg(t('Geolocation is not supported by your web browser.'));
      return;
    }

    setDetecting(true);
    setErrorMsg('');
    setSuccessMsg('');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const newLoc = {
          latitude,
          longitude,
          accuracy: Math.round(accuracy),
          updatedAt: new Date().toISOString()
        };
        setCurrentLocation(newLoc);

        // Simple reverse geocoding via OpenStreetMap Nominatim for user friendliness
        try {
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=16&addressdetails=1`,
            { headers: { 'Accept-Language': 'en' } }
          );
          if (geoRes.ok) {
            const geoData = await geoRes.json();
            if (geoData?.display_name) {
              setAddress(geoData.display_name);
              newLoc.address = geoData.display_name;
            }
          }
        } catch {
          // If nominatim fails, default format
          if (!address) {
            setAddress(`${latitude.toFixed(5)}° N, ${longitude.toFixed(5)}° E`);
          }
        }

        setDetecting(false);
        setSuccessMsg(t('Coordinates detected successfully! Click "Save Coordinates" to update your profile.'));
      },
      (err) => {
        setDetecting(false);
        if (err.code === 1) {
          setErrorMsg(t('Location permission was denied. Please allow location access in your browser address bar.'));
        } else if (err.code === 2) {
          setErrorMsg(t('Location position is unavailable. Please check your network/GPS connection.'));
        } else {
          setErrorMsg(t('Failed to detect location: {message}', { message: err.message }));
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleSaveLocation = async () => {
    if (!currentLocation?.latitude || !currentLocation?.longitude) {
      setErrorMsg(t('Please detect your current location first.'));
      return;
    }

    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const payload = {
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        accuracy: currentLocation.accuracy,
        address: address.trim() || `${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}`
      };

      const res = await makeRequest('/user/save-location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success) {
        localStorage.setItem('user_last_location', JSON.stringify({ ...currentLocation, address }));
        setSuccessMsg(t('Your location coordinates have been securely saved to your account!'));
        setTimeout(() => setSuccessMsg(''), 4000);
      } else {
        setErrorMsg(data.message || t('Failed to save location.'));
      }
    } catch (err) {
      setErrorMsg(err.message || t('Network error saving location.'));
    } finally {
      setSaving(false);
    }
  };

  const openMap = () => {
    if (!currentLocation) return;
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${currentLocation.latitude},${currentLocation.longitude}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  if (!isOpen) return null;

  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <MapPin size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('My Registered Location')}</h3>
              <p className="pm-subtitle">{t('Verify and link your physical coordinates for chit safety')}</p>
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
                animationData={shareLocationAnimation}
                loop
                autoplay
                style={{ width: '100%', height: '100%' }}
              />
            </div>
          </div>
          {errorMsg && (
            <div className="pm-alert-error">
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="pm-alert-success">
              <Check size={16} />
              <span>{successMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="pm-loading">
              <Loader2 size={26} color="#1B3322" className="pm-spin" />
              <p>{t('Loading saved location...')}</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {currentLocation ? (
                <div className="pm-card tinted">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Compass size={16} color="#1B3322" />
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#0B140E' }}>
                        {t('Active GPS Coordinates')}
                      </span>
                    </div>
                    {currentLocation.accuracy && (
                      <span className="pm-badge success">
                        {t('Accuracy ±{meters}m', { meters: currentLocation.accuracy })}
                      </span>
                    )}
                  </div>

                  <div className="pm-form-row" style={{ marginBottom: 12 }}>
                    <div style={{ background: '#FFFFFF', border: '1px solid #DCE3DC', borderRadius: 8, padding: '8px 12px' }}>
                      <span style={{ fontSize: 11, color: '#6B7A6E', display: 'block', fontWeight: 600 }}>{t('Latitude')}</span>
                      <strong style={{ fontSize: 13.5, color: '#0B140E', fontVariantNumeric: 'tabular-nums' }}>{currentLocation.latitude.toFixed(6)}°</strong>
                    </div>
                    <div style={{ background: '#FFFFFF', border: '1px solid #DCE3DC', borderRadius: 8, padding: '8px 12px' }}>
                      <span style={{ fontSize: 11, color: '#6B7A6E', display: 'block', fontWeight: 600 }}>{t('Longitude')}</span>
                      <strong style={{ fontSize: 13.5, color: '#0B140E', fontVariantNumeric: 'tabular-nums' }}>{currentLocation.longitude.toFixed(6)}°</strong>
                    </div>
                  </div>

                  <div className="pm-form-group">
                    <label className="pm-label">{t('Verified Address Description')}</label>
                    <textarea
                      className="pm-textarea"
                      style={{ minHeight: 68 }}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t('e.g. 12/4 Nehru Street, Tiruppur')}
                    />
                  </div>

                  {currentLocation.updatedAt && (
                    <div style={{ fontSize: 11.5, color: '#6B7A6E', marginTop: 8 }}>
                      {t('Last updated: {date}', { date: new Date(currentLocation.updatedAt).toLocaleString(language === 'ta' ? 'ta-IN' : 'en-IN') })}
                    </div>
                  )}

                  <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
                    <button
                      onClick={openMap}
                      type="button"
                      className="pm-btn-secondary"
                      style={{ padding: '7px 12px', fontSize: 12 }}
                    >
                      <ExternalLink size={13} />
                      <span>{t('View on Google Maps')}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    padding: 24,
                    textAlign: 'center',
                    background: '#F8FAF8',
                    border: '1px dashed #C8DEC9',
                    borderRadius: 12
                  }}
                >
                  <MapPin size={30} color="#6B7A6E" style={{ margin: '0 auto 8px' }} />
                  <h4 style={{ margin: 0, fontSize: 14, color: '#0B140E', fontWeight: 700 }}>{t('No Location Linked Yet')}</h4>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#6B7A6E' }}>
                    {t('Click "Detect Browser Location" below to retrieve your browser coordinates.')}
                  </p>
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  disabled={detecting}
                  className="pm-btn-soft"
                  style={{ flex: 1 }}
                >
                  {detecting ? <Loader2 size={15} className="pm-spin" /> : <Navigation size={15} />}
                  <span>{detecting ? t('Detecting GPS...') : t('Detect Browser Location')}</span>
                </button>

                {currentLocation && (
                  <button
                    type="button"
                    onClick={handleSaveLocation}
                    disabled={saving}
                    className="pm-btn-primary"
                    style={{ flex: 1 }}
                  >
                    {saving ? <Loader2 size={15} className="pm-spin" /> : <Check size={15} />}
                    <span>{saving ? t('Saving...') : t('Save Coordinates')}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="pm-footer">
          <button type="button" className="pm-btn-secondary" onClick={onClose} style={{ width: '100%' }}>
            {t('Close')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default MyLocationModal;
