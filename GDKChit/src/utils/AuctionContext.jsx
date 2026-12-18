import React, { createContext, useState, useEffect, useContext } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AuctionWebSocketService from '../services/AuctionWebSocketService';
import ApiService from '../services/ApiService';
import { useAuth } from './AuthContext';

const AuctionContext = createContext(null);

export const AuctionProvider = ({ children }) => {
  const { isAuthenticated } = useAuth(); // Assume isAuthenticated indicates login status
  const [activeAuctionAlert, setActiveAuctionAlert] = useState(null);

  useEffect(() => {
    let isMounted = true;
    let unsubscribeAlert = null;

    const initWS = async () => {
      try {
        const token = await ApiService.getAccessToken();
        const userId = await AsyncStorage.getItem('userId');
        const role = (await AsyncStorage.getItem('userRole')) || 'user';

        if (!isMounted || !token || !userId) return;

        // Subscribe before connecting so alerts still fire once auto-reconnect succeeds
        unsubscribeAlert = AuctionWebSocketService.on('auction_created_alert', (data) => {
          console.log('Auction Context received alert:', data);
          setActiveAuctionAlert(data);
        });

        if (!AuctionWebSocketService.isConnected()) {
          await AuctionWebSocketService.connect(token, userId, role.toLowerCase());
        }
      } catch (err) {
        console.warn(
          '[AuctionContext] Initial Auction WS connection pending/retrying:',
          err?.message || 'Connection pending'
        );
      }
    };

    if (isAuthenticated) {
      initWS();
    }

    return () => {
      isMounted = false;
      if (unsubscribeAlert) unsubscribeAlert();
    };
  }, [isAuthenticated]);

  const clearAuctionAlert = () => {
    setActiveAuctionAlert(null);
  };

  return (
    <AuctionContext.Provider value={{ activeAuctionAlert, clearAuctionAlert }}>
      {children}
    </AuctionContext.Provider>
  );
};

export const useAuctionContext = () => useContext(AuctionContext);
