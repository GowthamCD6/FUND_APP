import React, { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { tokenStore } from '../api/apiClient.js';
import AuctionWebSocketService from '../services/AuctionWebSocketService.js';

const AuctionContext = createContext(null);

export const AuctionProvider = ({ children }) => {
  const { user, status, isAdminRole } = useAuth();
  const [activeAuctionAlert, setActiveAuctionAlert] = useState(null);

  const isUserRole = status === 'authed' && user?.id && !isAdminRole(user?.role);

  useEffect(() => {
    if (!isUserRole) {
      setActiveAuctionAlert(null);
      return;
    }

    const token = tokenStore.getAccessToken();
    const userId = user?.id;
    if (!token || !userId) return;

    let unsubAlert = null;
    let unsubReset = null;

    AuctionWebSocketService.connect(token, userId, 'user')
      .then(() => {
        unsubAlert = AuctionWebSocketService.on('auction_created_alert', (data) => {
          if (!data || !data.groupId) return;
          const pIds = Array.isArray(data.participantIds) ? data.participantIds.map(String) : [];
          if (pIds.length === 0 || pIds.includes(String(userId))) {
            setActiveAuctionAlert(data);
          }
        });
        unsubReset = AuctionWebSocketService.on('auction_reset', (data) => {
          setActiveAuctionAlert(prev =>
            prev && String(prev.groupId) === String(data?.groupId) ? null : prev
          );
        });
      })
      .catch(() => {});

    return () => {
      if (typeof unsubAlert === 'function') unsubAlert();
      if (typeof unsubReset === 'function') unsubReset();
    };
  }, [isUserRole, user?.id]);

  const clearAuctionAlert = () => setActiveAuctionAlert(null);

  return (
    <AuctionContext.Provider value={{ activeAuctionAlert, clearAuctionAlert }}>
      {children}
    </AuctionContext.Provider>
  );
};

export const useAuctionContext = () => useContext(AuctionContext);
