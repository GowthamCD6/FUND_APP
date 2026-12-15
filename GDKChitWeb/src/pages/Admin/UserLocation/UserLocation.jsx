import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import { 
  MapPin as RiMapPinLine, 
  MapPinOff as RiMapPinOffLine,
  Search as RiSearchLine, 
  Navigation as RiNavigationLine, 
  Phone as RiPhoneLine, 
  RefreshCw as RiRefreshLine, 
  AlertTriangle as RiAlertLine,
  Users as RiUsersLine,
  Compass as RiCompassLine,
  Info as RiInfoLine,
  CheckCircle2 as RiCheckCircleLine,
  Map as RiMapLine,
  ArrowLeft
} from 'lucide-react';
import './UserLocation.css';

// Loading skeleton for locations table
const UserLocationSkeleton = () => {
  const { t } = useLanguage();
  return (
  <div className="ul-table-container skeleton-pulse">
    <div className="ul-table-wrapper">
      <table className="ul-table">
        <thead>
          <tr>
            <th>{t('Member')}</th>
            <th>{t('Phone')}</th>
            <th>{t('Physical Address')}</th>
            <th>{t('GPS Status')}</th>
            <th style={{ width: 60, textAlign: 'center' }}>{t('Map')}</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 6 }).map((_, i) => (
            <tr key={i}>
              <td>
                <div className="ul-cell-member">
                  <div className="ul-avatar-skeleton" />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                    <div className="ul-line-title" style={{ width: 120 }} />
                  </div>
                </div>
              </td>
              <td><div className="ul-line-sub" style={{ width: 90 }} /></td>
              <td><div className="ul-line-sub" style={{ width: '85%' }} /></td>
              <td><div className="ul-btn-skeleton" style={{ width: 80, height: 24, borderRadius: 6 }} /></td>
              <td><div className="ul-btn-skeleton" style={{ width: 32, height: 32, borderRadius: 8, margin: '0 auto' }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
  );
};

const UserLocation = () => {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [lastSync, setLastSync] = useState('--:--:--');

  // Load locations from API
  const fetchLocations = useCallback(async (isInitial = false) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setError(t('You appear to be offline. Waiting for internet connection to sync member locations...'));
      if (isInitial) setLoading(false);
      return;
    }
    try {
      if (isInitial) setLoading(true);
      const response = await makeRequest('/admin/users/locations');
      const data = await safeJson(response);
      if (data.success) {
        const list = data.data || [];
        setUsers(list);
        setError(null);

        // Update sync timestamp
        const now = new Date();
        setLastSync(now.toLocaleTimeString(language === 'ta' ? 'ta-IN' : 'en-US', { hour12: false }));
        
        // Auto-select first user if none selected, or keep current selection updated
        setSelectedUser(prevSelected => {
          if (list.length === 0) return null;
          if (!prevSelected) return list[0];
          const updated = list.find(u => u.id === prevSelected.id);
          return updated || prevSelected;
        });
      } else {
        setError(data.message || t('Failed to fetch user locations'));
      }
    } catch (err) {
      if (!err?.isNetworkError) {
        console.error('Error fetching locations:', err);
      }
      setError(
        err?.isNetworkError
          ? t('No internet connection or server unreachable. Check your connection and retry.')
          : t('Connection failed. Make sure the database backend is running.')
      );
    } finally {
      if (isInitial) setLoading(false);
    }
  }, [t, language]);

  useEffect(() => {
    fetchLocations(true);
    const handleOnline = () => fetchLocations(false);
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [fetchLocations]);

  // Aggregate stats calculations
  const stats = useMemo(() => {
    const total = users.length;
    const gpsActive = users.filter(u => u.latitude && u.longitude).length;
    const unregistered = users.filter(u => !u.latitude && !u.longitude && (!u.address || u.address.trim() === '')).length;
    return { total, gpsActive, unregistered };
  }, [users]);

  // Filtered members list based on query
  const filteredUsers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.address || '').toLowerCase().includes(q) ||
        (u.phone || '').includes(q)
    );
  }, [users, searchQuery]);

  // Redirect link generator for navigation
  const handleNavigate = (user) => {
    if (!user) return;
    let url = '';
    if (user.latitude && user.longitude) {
      url = `https://www.google.com/maps/dir/?api=1&destination=${user.latitude},${user.longitude}`;
    } else {
      url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(user.address)}`;
    }
    window.open(url, '_blank');
  };

  return (
    <div className="ul-page">
      
      {/* ── KPI Metric Cards Row ── */}
      <div className="ul-metrics-row">
        <div className="ul-metric-card total">
          <div className="ul-metric-icon">
            <RiUsersLine size={22} />
          </div>
          <div className="ul-metric-info">
            <span className="ul-metric-val">{stats.total}</span>
            <span className="ul-metric-lbl">{t('Total Members')}</span>
          </div>
        </div>

        <div className="ul-metric-card gps">
          <div className="ul-metric-icon">
            <RiCompassLine size={22} />
          </div>
          <div className="ul-metric-info">
            <span className="ul-metric-val">{stats.gpsActive}</span>
            <span className="ul-metric-lbl">{t('Active GPS Locks')}</span>
          </div>
        </div>

        <div className="ul-metric-card offline">
          <div className="ul-metric-icon">
            <RiMapPinOffLine size={22} />
          </div>
          <div className="ul-metric-info">
            <span className="ul-metric-val">{stats.unregistered}</span>
            <span className="ul-metric-lbl">{t('No Address Registered')}</span>
          </div>
        </div>

        <div className="ul-metric-card sync">
          <div className="ul-metric-icon">
            <RiRefreshLine size={22} />
          </div>
          <div className="ul-metric-info">
            <span className="ul-metric-val">{lastSync}</span>
            <span className="ul-metric-lbl">{t('Last Sync Time')}</span>
          </div>
        </div>
      </div>

      {/* ── Search Toolbar with Inline Back Button ── */}
      <div className="ul-toolbar">
        <button
          type="button"
          className="ul-back-btn"
          onClick={() => navigate('/admin/admintool')}
          title={t('Back to Admin Tools')}
        >
          <ArrowLeft size={18} />
        </button>
        <div className="ul-search-wrapper">
          <RiSearchLine size={18} className="ul-search-icon" />
          <input
            type="text"
            className="ul-search-input"
            placeholder={t('Search by name, phone number, or street address...')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* ── Main Dashboard Split View ── */}
      <div className="ul-content">
        {loading ? (
          <UserLocationSkeleton />
        ) : error ? (
          <div className="ul-error-state">
            <RiAlertLine size={48} color="#EF4444" />
            <h3>{t('Connection Error')}</h3>
            <p>{error}</p>
            <button className="ul-retry-btn" onClick={() => fetchLocations(true)}>
              {t('Retry Connection')}
            </button>
          </div>
        ) : users.length === 0 ? (
          <div className="ul-empty-state">
            <RiMapPinLine size={64} color="#D1D5DB" />
            <h3>{t('No Shared Location Data')}</h3>
            <p>{t('No members have uploaded their GPS lock coordinates or shared their home addresses yet.')}</p>
          </div>
        ) : (
          <div className="ul-content-layout">
            
            {/* LEFT PANE: Table of Users */}
            <div className="ul-table-container">
              {filteredUsers.length === 0 ? (
                <div className="ul-empty-state" style={{ padding: '40px 20px' }}>
                  <RiSearchLine size={32} color="#D1D5DB" />
                  <h3 style={{ fontSize: 16 }}>{t('No Matches')}</h3>
                  <p style={{ margin: 0, fontSize: 13 }}>{t('Try searching for a different name, city, or phone number.')}</p>
                </div>
              ) : (
                <div className="ul-table-wrapper">
                  <table className="ul-table">
                    <thead>
                      <tr>
                        <th>{t('Member')}</th>
                        <th>{t('Phone')}</th>
                        <th>{t('Physical Address')}</th>
                        <th>{t('GPS Status')}</th>
                        <th style={{ width: 50, textAlign: 'center' }}>{t('Map')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((user) => {
                        const hasGPS = Boolean(user.latitude && user.longitude);
                        const hasAddress = Boolean(user.address && user.address.trim() !== '');
                        const isActive = selectedUser?.id === user.id;

                        return (
                          <tr 
                            key={user.id} 
                            className={`ul-table-row ${isActive ? 'active' : ''}`}
                            onClick={() => setSelectedUser(user)}
                          >
                            <td>
                              <div className="ul-cell-member">
                                <div className="ul-avatar">
                                  {user.profile_image || user.avatar ? (
                                    <img 
                                      src={user.profile_image || user.avatar} 
                                      alt={user.name} 
                                      className="ul-avatar-img"
                                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                    />
                                  ) : null}
                                  {(!user.profile_image && !user.avatar) && (user.name || 'U').substring(0, 2).toUpperCase()}
                                </div>
                                <div className="ul-cell-name-info">
                                  <span className="ul-cell-name">{user.name}</span>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="ul-cell-phone">
                                <RiPhoneLine size={12} />
                                {user.phone || t('No phone')}
                              </span>
                            </td>
                            <td>
                              <div className="ul-cell-address">
                                <RiMapPinLine size={13} className="ul-pin-icon" style={!hasAddress ? { color: '#94a3b8' } : {}} />
                                <span className="ul-address-text" style={!hasAddress ? { color: '#94a3b8', fontStyle: 'italic' } : {}}>
                                  {user.address || t('No physical address registered')}
                                </span>
                              </div>
                            </td>
                            <td>
                              {hasGPS ? (
                                <span className="ul-badge gps">
                                  <span className="dot pulse" />
                                  {t('GPS Lock')}
                                </span>
                              ) : hasAddress ? (
                                <span className="ul-badge address">
                                  {t('Address')}
                                </span>
                              ) : (
                                <span className="ul-badge missing">
                                  {t('Missing')}
                                </span>
                              )}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <button 
                                type="button" 
                                className={`ul-row-btn ${isActive ? 'active' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedUser(user);
                                }}
                                title={t('View on map')}
                              >
                                <RiMapLine size={15} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* RIGHT PANE: Interactive Map Preview Panel */}
            <div className="ul-map-preview-panel">
              {selectedUser ? (
                <>
                  <div className="ul-map-preview-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div className="ul-avatar">
                        {selectedUser.profile_image || selectedUser.avatar ? (
                          <img 
                            src={selectedUser.profile_image || selectedUser.avatar} 
                            alt={selectedUser.name} 
                            className="ul-avatar-img"
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        ) : null}
                        {(!selectedUser.profile_image && !selectedUser.avatar) && (selectedUser.name || 'U').substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="ul-map-preview-title">{selectedUser.name}</h3>
                        <p className="ul-map-preview-sub">
                          {selectedUser.latitude && selectedUser.longitude ? (
                            <span style={{ color: '#2e7d32', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <span className="dot pulse" /> {t('GPS Lock Connected')}
                            </span>
                          ) : (
                            <span style={{ color: '#a3704c', fontWeight: 700 }}>{t('Address Search Match')}</span>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Google Maps Embed Iframe */}
                  <div className="ul-map-frame-wrapper">
                    {selectedUser.latitude && selectedUser.longitude ? (
                      <iframe 
                        width="100%" 
                        height="100%" 
                        src={`https://maps.google.com/maps?q=${selectedUser.latitude},${selectedUser.longitude}&z=16&output=embed`}
                        frameBorder="0" 
                        style={{ border: 0 }} 
                        allowFullScreen 
                        title={t('Location Map of {name}', { name: selectedUser.name })}
                      />
                    ) : selectedUser.address ? (
                      <iframe 
                        width="100%" 
                        height="100%" 
                        src={`https://maps.google.com/maps?q=${encodeURIComponent(selectedUser.address)}&z=15&output=embed`}
                        frameBorder="0" 
                        style={{ border: 0 }} 
                        allowFullScreen 
                        title={t('Address Search of {name}', { name: selectedUser.name })}
                      />
                    ) : (
                      <div className="ul-map-placeholder">
                        <RiMapLine size={48} />
                        <p>{t('No map preview available')}</p>
                      </div>
                    )}
                  </div>

                  {/* Coordinates & Info Details Grid */}
                  <div className="ul-map-details">
                    <div className="ul-detail-row">
                      <RiMapPinLine size={16} className="ul-detail-icon" />
                      <div>
                        <div className="ul-detail-label">{t('Physical Address')}</div>
                        <div className="ul-detail-val">{selectedUser.address || t('Not Provided')}</div>
                      </div>
                    </div>

                    {selectedUser.latitude && selectedUser.longitude && (
                      <div className="ul-detail-row">
                        <RiCompassLine size={16} className="ul-detail-icon" style={{ color: '#10b981' }} />
                        <div>
                          <div className="ul-detail-label">{t('Office Coordinates')}</div>
                          <div className="ul-detail-val" style={{ fontFamily: 'monospace', fontSize: 13 }}>
                            {t('Lat: {lat}, Lng: {lng}', { lat: Number(selectedUser.latitude).toFixed(6), lng: Number(selectedUser.longitude).toFixed(6) })}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="ul-detail-row">
                      <RiInfoLine size={16} className="ul-detail-icon" style={{ color: '#3b82f6' }} />
                      <div>
                        <div className="ul-detail-label">{t('Contact Verification')}</div>
                        <div className="ul-detail-val">{t('Verified Mobile: {phone}', { phone: selectedUser.phone || t('N/A') })}</div>
                      </div>
                    </div>
                  </div>

                  {/* Large Navigation redirect button */}
                  <div className="ul-map-actions">
                    <button 
                      className="ul-btn-nav-large" 
                      onClick={() => handleNavigate(selectedUser)}
                    >
                      <RiNavigationLine size={16} />
                      {t('Navigate on Google Maps')}
                    </button>
                  </div>
                </>
              ) : (
                <div className="ul-map-placeholder" style={{ padding: '60px 20px' }}>
                  <RiMapLine size={48} style={{ color: '#cbd5e1' }} />
                  <h4 style={{ margin: '16px 0 6px 0', color: '#1f2937', fontWeight: 800 }}>{t('No Selection')}</h4>
                  <p style={{ margin: 0, fontSize: 13, color: '#6b7280' }}>
                    {t('Select a member from the sidebar list to view their interactive map location.')}
                  </p>
                </div>
              )}
            </div>

          </div>
        )}
      </div>

    </div>
  );
};

export default UserLocation;
