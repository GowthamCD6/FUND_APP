import React, { useEffect } from 'react';
import AppNavigation from './Navigation/AppNavigation.jsx';
import GlobalAuctionModal from './components/GlobalAuctionModal/GlobalAuctionModal.jsx';
import GlobalOtpAlert from './components/GlobalOtpAlert/GlobalOtpAlert.jsx';
import GlobalSlowScroll from './components/GlobalSlowScroll/GlobalSlowScroll.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { tokenStore } from './api/apiClient.js';
import WebNotificationService from './services/WebNotificationService.js';

const WebNotificationBridge = () => {
  const { user, status } = useAuth();

  useEffect(() => {
    const token = tokenStore.getAccessToken();
    if (status === 'authed' && user?.id && token) {
      WebNotificationService.connect(token, user.id, user.role || 'User');
    } else {
      WebNotificationService.disconnect();
    }
    return () => {
      if (status !== 'authed') WebNotificationService.disconnect();
    };
  }, [status, user?.id, user?.role]);

  return null;
};

function App() {
  return (
    <GlobalSlowScroll>
      <WebNotificationBridge />
      <AppNavigation />
      <GlobalAuctionModal />
      <GlobalOtpAlert />
    </GlobalSlowScroll>
  );
}

export default App;
