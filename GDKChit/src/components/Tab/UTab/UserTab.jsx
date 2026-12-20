import React, { useState, useEffect } from 'react';
import { Text, View, TouchableOpacity, Platform, DeviceEventEmitter } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRef } from 'react';
import styles from './UserTabsty';

// Import actual page components
import Home from '../../../pages/User/Pages/Home/Home';
import Portfolio from '../../../pages/User/Pages/Portfolio/Portfolio';
import Profile from '../../../pages/User/Pages/Profile/Profile';
import ChatList from '../../../pages/User/Pages/Chat/ChatList/ChatList';

// Import MaterialCommunityIcons for consistent iconography
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import MoreModal from '../../../pages/User/Modals/More';
import UserManual, {
  USER_MANUAL_STORAGE_KEY,
  getUserManualStorageKey,
} from '../../../pages/User/manual/usermanule';
import { useLanguage } from '../../../utils/LanguageContext';
import measureOnScreen from '../../../utils/measureOnScreen';

const withSafe = (Component) => {
  return (props) => {
    return (
      <View style={{ flex: 1 }}>
        <Component {...props} />
      </View>
    );
  };
};

const HomeWithSafe = (props) => {
  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      <Home {...props} />
    </View>
  );
};

const PortfolioWithSafe = withSafe(Portfolio);
const ChatListWithSafe = withSafe(ChatList);
const ProfileWithSafe = (props) => {
  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      <Profile {...props} />
    </View>
  );
};

// ---- Screen Components ----
const MoreScreen = () => null; // Placeholder, modal will be shown instead

const Tab = createBottomTabNavigator();

const CustomTabBarButton = ({ children, onPress, viewRef }) => (
  <TouchableOpacity
    style={styles.customTabButton}
    onPress={onPress}
    activeOpacity={0.8}
  >
    <View ref={viewRef} collapsable={false} style={styles.customTabButtonInner}>
      {children}
    </View>
  </TouchableOpacity>
);

const UserTabs = () => {
  const insets = useSafeAreaInsets();
  const { t, language } = useLanguage();
  const [showMoreModal, setShowMoreModal] = useState(false);
  const [preselectedGroup, setPreselectedGroup] = useState(null);
  const [manualVisible, setManualVisible] = useState(false);
  const [manualKey, setManualKey] = useState(1);
  
  const portfolioRef = useRef(null);
  const plusRef = useRef(null);
  const chatRef = useRef(null);

  // Auto-trigger App Feature Guide when user logs in for the first time (new entry)
  useEffect(() => {
    let mounted = true;
    let timer = null;

    const checkFirstTimeGuide = async () => {
      try {
        const isLoggedIn = await AsyncStorage.getItem('isLoggedIn');
        if (isLoggedIn !== 'true') return;

        const userId = await AsyncStorage.getItem('userId');
        const perUserKey = getUserManualStorageKey(userId);
        const [seenPerUser, seenGlobal] = await Promise.all([
          AsyncStorage.getItem(perUserKey),
          AsyncStorage.getItem(USER_MANUAL_STORAGE_KEY),
        ]);

        const hasSeen = seenPerUser === 'true' || (!userId && seenGlobal === 'true');
        if (!hasSeen && mounted) {
          timer = setTimeout(() => {
            if (mounted) {
              setManualKey((prev) => prev + 1);
              setManualVisible(true);
            }
          }, 700);
        }
      } catch (err) {
        console.warn('Error checking first-time user guide status:', err);
      }
    };

    checkFirstTimeGuide();

    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('TRIGGER_USER_MANUAL', () => {
      setManualKey((prev) => prev + 1);
      setManualVisible(true);
    });

    const moreSub = DeviceEventEmitter.addListener('OPEN_MORE_MODAL', () => {
      setShowMoreModal(true);
    });

    const closeMoreSub = DeviceEventEmitter.addListener('CLOSE_MORE_MODAL', () => {
      setShowMoreModal(false);
      setPreselectedGroup(null);
    });

    const layoutSub = DeviceEventEmitter.addListener('REQUEST_TAB_LAYOUT', async () => {
      const [portfolioRect, plusRect, chatRect] = await Promise.all([
        measureOnScreen(portfolioRef),
        measureOnScreen(plusRef),
        measureOnScreen(chatRef),
      ]);
      const layouts = {};
      if (portfolioRect) layouts.portfolio_press = portfolioRect;
      if (plusRect) layouts.plus_press = plusRect;
      if (chatRect) layouts.chat_tab = chatRect;
      DeviceEventEmitter.emit('TAB_LAYOUT_MEASURED', layouts);
    });

    return () => {
      subscription.remove();
      moreSub.remove();
      closeMoreSub.remove();
      layoutSub.remove();
    };
  }, []);

  const handleCloseMoreModal = () => {
    setShowMoreModal(false);
    setPreselectedGroup(null);
    DeviceEventEmitter.emit('MORE_MODAL_CLOSED');
  };

  return (
    <>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: false,
          tabBarStyle: [
            styles.tabBar,
            {
              height: Platform.OS === 'ios' ? 70 + insets.bottom : 60 + Math.max(insets.bottom, 10),
              paddingBottom: Platform.OS === 'ios' ? Math.max(insets.bottom, 15) : Math.max(insets.bottom, 6),
            },
          ],
          tabBarHideOnKeyboard: true,
        }}
      >
        {/* Home Tab */}
        <Tab.Screen
          name="Home"
          component={HomeWithSafe}
          options={{
            tabBarIcon: ({ focused }) => (
              <View style={styles.tabIconContainer}>
                <MaterialCommunityIcons
                  name="home"
                  size={24}
                  color={focused ? '#6B46C1' : '#6B7280'}
                  style={styles.iconStyle}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.tabLabel, { color: focused ? '#6B46C1' : '#6B7280' }, language === 'ta' && { fontSize: 9.5 }]}
                >
                  {t('Home')}
                </Text>
              </View>
            ),
          }}
        />

        {/* Portfolio Tab */}
        <Tab.Screen
          name="Portfolio"
          component={PortfolioWithSafe}
          options={{
            tabBarIcon: ({ focused }) => (
              <View ref={portfolioRef} collapsable={false} style={styles.tabIconContainer}>
                <MaterialCommunityIcons
                  name="briefcase"
                  size={24}
                  color={focused ? '#6B46C1' : '#6B7280'}
                  style={styles.iconStyle}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.tabLabel, { color: focused ? '#6B46C1' : '#6B7280' }, language === 'ta' && { fontSize: 9.5 }]}
                >
                  {t('Portfolio')}
                </Text>
              </View>
            ),
          }}
        />

        {/* Center "More" Tab */}
        <Tab.Screen
          name="More"
          component={MoreScreen}
          options={{
            tabBarIcon: () => (
              <MaterialCommunityIcons name="plus" size={28} color="#FFFFFF" />
            ),
            tabBarButton: (props) => (
              <CustomTabBarButton viewRef={plusRef} {...props} onPress={() => setShowMoreModal(true)} />
            ),
          }}
        />

        {/* Chat Tab */}
        <Tab.Screen
          name="Chat"
          component={ChatListWithSafe}
          options={{
            tabBarIcon: ({ focused }) => (
              <View ref={chatRef} collapsable={false} style={styles.tabIconContainer}>
                <MaterialCommunityIcons
                  name="message"
                  size={24}
                  color={focused ? '#6B46C1' : '#6B7280'}
                  style={styles.iconStyle}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.tabLabel, { color: focused ? '#6B46C1' : '#6B7280' }, language === 'ta' && { fontSize: 9.5 }]}
                >
                  {t('Chat')}
                </Text>
              </View>
            ),
          }}
        />

        {/* Profile Tab */}
        <Tab.Screen
          name="Profile"
          component={ProfileWithSafe}
          options={{
            tabBarIcon: ({ focused }) => (
              <View style={styles.tabIconContainer}>
                <MaterialCommunityIcons
                  name="account"
                  size={24}
                  color={focused ? '#6B46C1' : '#6B7280'}
                  style={styles.iconStyle}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.tabLabel, { color: focused ? '#6B46C1' : '#6B7280' }, language === 'ta' && { fontSize: 9.5 }]}
                >
                  {t('Profile')}
                </Text>
              </View>
            ),
          }}
        />
      </Tab.Navigator>

      <MoreModal visible={showMoreModal} onClose={handleCloseMoreModal} selectedGroup={preselectedGroup} />
      <UserManual
        key={manualKey}
        visible={manualVisible}
        forceShow={manualVisible}
        onClose={() => setManualVisible(false)}
      />
    </>
  );
};

export default UserTabs;