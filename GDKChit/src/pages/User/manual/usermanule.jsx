import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Modal,
  StatusBar,
  Animated,
  Platform,
  DeviceEventEmitter,
  StyleSheet,
  Dimensions,
  NativeModules,
  InteractionManager,
  useWindowDimensions,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Svg, { Defs, Rect, Mask } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import styles from './usermanulesty';
import { useLanguage } from '../../../utils/LanguageContext';
import measureOnScreen from '../../../utils/measureOnScreen';

export const USER_MANUAL_STORAGE_KEY = 'has_seen_user_manual_v1';

export const getUserManualStorageKey = (userId) =>
  userId ? `${USER_MANUAL_STORAGE_KEY}_${userId}` : USER_MANUAL_STORAGE_KEY;

// ──────────────────────────────────────────────────────────
// Step definitions
// ──────────────────────────────────────────────────────────
const STEPS = [
  {
    id: 'notif_bell',
    title: 'Notification Bell',
    icon: 'bell-ring',
    iconColor: '#F59E0B',
    description: 'Press the notification bell to see your real-time alerts, payment reminders, and admin announcements!',
    waitForPress: true,
    routeName: 'Home',
    homeScrollY: 0,
    isCircle: true,
    textPosition: 'below',
  },
  {
    id: 'notif_close',
    title: 'Notification Center & Back',
    icon: 'arrow-left',
    iconColor: '#6B46C1',
    description: 'View all your alerts, payment updates, and OTP requests here. Tap the back arrow at the top left to return Home and continue the guide.',
    waitForPress: true,
    routeName: null,
    isCircle: true,
    textPosition: 'below',
  },
  {
    id: 'chit_plans',
    title: 'Popular Chit Plans',
    icon: 'format-list-bulleted-square',
    iconColor: '#6B46C1',
    description: 'Browse all chit investment plans here! Swipe through ₹1L, ₹2L, ₹3L, and ₹5L plans with transparent monthly installments.',
    waitForPress: false,
    routeName: 'Home',
    homeScrollY: 0,
    textPosition: 'below',
  },
  {
    id: 'community',
    title: 'WhatsApp & Instagram',
    icon: 'account-group',
    iconColor: '#25D366',
    description: 'Join our WhatsApp community and follow us on Instagram for daily news, announcements, and scheme updates!',
    waitForPress: false,
    routeName: 'Home',
    scrollToSocial: true,
    textPosition: 'above',
  },
  {
    id: 'portfolio_press',
    title: 'Open Portfolio',
    icon: 'briefcase',
    iconColor: '#10B981',
    description: 'Press the Portfolio tab to open your personal savings & dividend ledger!',
    waitForPress: true,
    routeName: 'Home',
    homeScrollY: 0,
    allowBottomBar: true,
    textPosition: 'above',
    pointFromTop: true,
  },
  {
    id: 'portfolio_explain',
    title: 'Your Savings Portfolio',
    icon: 'briefcase',
    iconColor: '#10B981',
    description: 'Track all active chits, total saved amount, dividend profits, paid dues, and download your statements right here!',
    waitForPress: false,
    routeName: 'Portfolio',
    textPosition: 'below',
  },
  {
    id: 'plus_press',
    title: 'Quick Actions (+)',
    icon: 'plus-circle',
    iconColor: '#EC4899',
    description: 'Press this (+) button to open the primary quick action options!',
    waitForPress: true,
    routeName: 'Home',
    homeScrollY: 0,
    isCircle: true,
    allowBottomBar: true,
    textPosition: 'above',
    pointFromTop: true,
  },
  {
    id: 'plus_join',
    title: 'Join the Group',
    icon: 'account-group',
    iconColor: '#EC4899',
    description: 'Enter a group code provided to join a new chit group instantly.',
    waitForPress: false,
    routeName: 'Home',
    textPosition: 'above',
  },
  {
    id: 'plus_group_card',
    title: 'Group Card',
    icon: 'credit-card',
    iconColor: '#EC4899',
    description: 'View and confirm your payment details and upcoming dues.',
    waitForPress: false,
    routeName: 'Home',
    textPosition: 'above',
  },
  {
    id: 'plus_auction',
    title: 'Auction',
    icon: 'gavel',
    iconColor: '#EC4899',
    description: 'Participate in live chit auction bidding directly from here.',
    waitForPress: false,
    routeName: 'Home',
    textPosition: 'above',
  },
  {
    id: 'plus_finance',
    title: 'Finance',
    icon: 'cash-multiple',
    iconColor: '#EC4899',
    description: 'Contribute funds and earn extra interest on your savings.',
    waitForPress: false,
    routeName: 'Home',
    textPosition: 'above',
  },
  {
    id: 'plus_close',
    title: 'Close Options',
    icon: 'close-circle',
    iconColor: '#EC4899',
    description: 'Press the X button to close the quick actions menu.',
    waitForPress: true,
    routeName: 'Home',
    isCircle: true,
    allowBottomBar: true,
    textPosition: 'above',
    pointFromTop: true,
  },
  {
    id: 'chat_tab',
    title: 'Direct Admin Chat',
    icon: 'message',
    iconColor: '#3B82F6',
    description: 'Use the Chat tab to communicate directly with chit fund administrators for instant assistance and document verification!',
    waitForPress: true,
    routeName: 'Home',
    allowBottomBar: true,
    textPosition: 'above',
    pointFromTop: true,
  },
  {
    id: 'chat_admin',
    title: 'Admin Support',
    icon: 'shield-account',
    iconColor: '#3B82F6',
    description: 'Tap here to chat with the official DK Chit Funds Admin. Get instant support for your account!',
    waitForPress: false,
    routeName: 'Chat',
    textPosition: 'below',
  },
  {
    id: 'profile_nominee',
    title: 'Nominee Details',
    icon: 'account-outline',
    iconColor: '#8B5CF6',
    description: 'Add or update your nominee details to secure your investments for your family!',
    waitForPress: false,
    routeName: 'Profile',
    textPosition: 'below',
  },
  {
    id: 'profile_security',
    title: 'Security & Permissions',
    icon: 'shield-lock-outline',
    iconColor: '#F59E0B',
    description: 'Manage your app security settings and permissions from here.',
    waitForPress: false,
    routeName: 'Profile',
    textPosition: 'below',
  },
  {
    id: 'profile_location',
    title: 'Admin & Branch Locations',
    icon: 'map-marker-radius',
    iconColor: '#EF4444',
    description: 'View physical office addresses, GPS maps, and registered branch details of Periyanayagi Amman Chit Fund!',
    waitForPress: false,
    routeName: 'Profile',
    textPosition: 'below',
  },
  {
    id: 'profile_language',
    title: 'Dual Language Support',
    icon: 'translate',
    iconColor: '#6B46C1',
    description: 'Switch between English and Tamil (தமிழ்) anytime from your profile settings!',
    waitForPress: false,
    routeName: 'Profile',
    textPosition: 'below',
  },
  {
    id: 'tour_end',
    title: "You're All Set! 🎉",
    icon: 'check-decagram',
    iconColor: '#10B981',
    description: 'You now know all the features of DK Chit Funds! Start investing, track your portfolio, and grow your wealth!',
    waitForPress: false,
    routeName: 'Home',
    homeScrollY: 0,
    textPosition: 'below',
    isLast: true,
  },
];

// Responsive device-proportional fallback cutouts used only before dynamic measureInWindow responds
const getFallbackCutout = (stepId, W, H, topInset, bottomInset) => {
  const safeTop = topInset || (Platform.OS === 'ios' ? 47 : StatusBar.currentHeight || 24);
  const safeBottom = Math.max(bottomInset || 0, 12);
  const padX = Math.round(W * 0.03);

  switch (stepId) {
    case 'notif_bell':
      return { x: W - 56, y: safeTop + 8, w: 44, h: 44 };
    case 'notif_close':
      return { x: 10, y: safeTop + 10, w: 42, h: 42 };
    case 'chit_plans':
      return { x: padX, y: Math.round(H * 0.3), w: W - padX * 2, h: Math.round(H * 0.28) };
    case 'community':
      return { x: padX, y: Math.round(H * 0.36), w: W - padX * 2, h: Math.round(H * 0.32) };
    case 'portfolio_press':
      return { x: Math.round(W * 0.2), y: H - safeBottom - 56, w: Math.round(W * 0.2), h: 52 };
    case 'portfolio_explain':
      return { x: padX, y: safeTop + 56, w: W - padX * 2, h: Math.round(H * 0.32) };
    case 'plus_press':
      return { x: Math.round(W * 0.5) - 30, y: H - safeBottom - 74, w: 60, h: 60 };
    case 'plus_join':
    case 'plus_group_card':
    case 'plus_auction':
    case 'plus_finance':
      return { x: padX, y: Math.round(H * 0.45), w: W - padX * 2, h: 72 };
    case 'plus_close':
      return { x: Math.round(W * 0.5) - 32, y: H - safeBottom - 80, w: 64, h: 64 };
    case 'chat_tab':
      return { x: Math.round(W * 0.6), y: H - safeBottom - 56, w: Math.round(W * 0.2), h: 52 };
    case 'chat_admin':
      return { x: padX, y: safeTop + 130, w: W - padX * 2, h: Math.round(H * 0.35) };
    case 'profile_nominee':
    case 'profile_security':
    case 'profile_location':
    case 'profile_language':
      return { x: padX, y: Math.round(H * 0.28), w: W - padX * 2, h: 58 };
    case 'tour_end':
      return { x: padX, y: safeTop + 12, w: W - padX * 2, h: Math.round(H * 0.42) };
    default:
      return { x: padX, y: Math.round(H * 0.25), w: W - padX * 2, h: Math.round(H * 0.25) };
  }
};

// ──────────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────────
const UserManual = ({ visible = false, onClose = null, forceShow = false }) => {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { t, language } = useLanguage();

  const [isVisible, setIsVisible] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [displayedText, setDisplayedText] = useState('');
  const [isNotifScreenOpen, setIsNotifScreenOpen] = useState(false);
  const [isMoreModalOpen, setIsMoreModalOpen] = useState(false);
  const [textBoxHeight, setTextBoxHeight] = useState(180);
  const screenDims = Dimensions.get('screen');
  const [overlaySize, setOverlaySize] = useState({
    width: screenDims.width || W,
    height: screenDims.height || H,
  });

  // Dynamic cutout overrides from measured layouts
  const [dynamicCutouts, setDynamicCutouts] = useState({});

  // Measure the modal's own root overlay origin in physical screen dp so targets match 1:1
  const overlayRef = useRef(null);
  const defaultTopInset = Platform.OS === 'ios' ? insets.top || 47 : StatusBar.currentHeight || insets.top || 24;
  const overlayOriginRef = useRef({ x: 0, y: 0 });

  // Animated values
  const handPos = useRef(new Animated.ValueXY({ x: W / 2, y: H })).current;
  const handOpacity = useRef(new Animated.Value(0)).current;
  const handBounce = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const nextButtonRef = useRef(null);
  const hasAnimatedToNextBtn = useRef(false);
  const bounceLoopRef = useRef(null);
  const isAdvancingRef = useRef(false);
  const isClosingRef = useRef(false);
  const lastRouteRef = useRef(null);
  const stepTimersRef = useRef([]);

  const clearStepTimers = useCallback(() => {
    stepTimersRef.current.forEach((id) => clearTimeout(id));
    stepTimersRef.current = [];
  }, []);

  const scheduleStepTimer = useCallback((fn, ms) => {
    const id = setTimeout(fn, ms);
    stepTimersRef.current.push(id);
    return id;
  }, []);

  const smoothFadeOut = useCallback(
    (onDone) => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start(() => {
        if (onDone) onDone();
      });
    },
    [fadeAnim]
  );

  const measureOverlayOrigin = useCallback(async (e) => {
    const layout = e?.nativeEvent?.layout;
    if (layout?.width > 0 && layout?.height > 0) {
      setOverlaySize({ width: layout.width, height: layout.height });
    }
    if (Platform.OS === 'android') {
      NativeModules.DeviceIdentity?.setModalNavigationBarDark?.(true);
    }
    const rect = await measureOnScreen(overlayRef);
    if (rect) {
      overlayOriginRef.current = { x: rect.x, y: rect.y };
      setOverlaySize({ width: rect.width, height: rect.height });
    }
  }, []);

  // Convert window coords from measureInWindow into modal overlay coords
  const toOverlayRect = useCallback(
    (rawX, rawY, rawW, rawH, pad = 0, allowBottomBar = false) => {
      const origin = overlayOriginRef.current;
      const effW = overlaySize.width || W;
      const effH = overlaySize.height || H;
      const x = rawX - origin.x - pad;
      const y = rawY - origin.y - pad;
      const w = rawW + pad * 2;
      const h = rawH + pad * 2;

      const margin = 4;
      const minTop = Math.max(4, Platform.OS === 'ios' ? insets.top : 4);
      const maxBottom = allowBottomBar
        ? effH - 4
        : effH - Math.max(insets.bottom, 8) - 4;

      const clampedX = Math.max(margin, Math.min(x, effW - margin - 24));
      const clampedY = Math.max(minTop, Math.min(y, maxBottom - 24));
      const clampedW = Math.max(24, Math.min(w, effW - clampedX - margin));
      const clampedH = Math.max(24, Math.min(h, maxBottom - clampedY));

      return {
        x: Math.round(clampedX),
        y: Math.round(clampedY),
        w: Math.round(clampedW),
        h: Math.round(clampedH),
      };
    },
    [W, H, overlaySize.width, overlaySize.height, insets.top, insets.bottom]
  );

  // ─── Get active cutout for current step ───
  const getCutout = useCallback(
    (stepIdx) => {
      const step = STEPS[stepIdx];
      if (!step) return { x: 0, y: 0, w: W, h: H, measured: false };

      if (dynamicCutouts[step.id]) {
        return { ...dynamicCutouts[step.id], measured: true };
      }
      if (step.id === 'tour_end') {
        return { ...getFallbackCutout(step.id, W, H, defaultTopInset, insets.bottom), measured: true };
      }
      // Do not assume/draw a guessed box before the real element is measured
      return { x: 0, y: 0, w: 0, h: 0, measured: false };
    },
    [dynamicCutouts, W, H, defaultTopInset, insets.bottom]
  );

  // ─── Typewriter effect ───
  useEffect(() => {
    const step = STEPS[currentStep];
    if (!step || !isVisible) return;

    const fullText = t(step.description) || '';

    setDisplayedText('');
    let currentLength = 0;

    const timer = setInterval(() => {
      currentLength++;
      setDisplayedText(fullText.slice(0, currentLength));
      if (currentLength >= fullText.length) {
        clearInterval(timer);
      }
    }, 16);

    return () => clearInterval(timer);
  }, [currentStep, isVisible, isNotifScreenOpen, t]);

  useEffect(() => {
    hasAnimatedToNextBtn.current = false;
  }, [currentStep]);

  const stopBounceLoop = useCallback(() => {
    if (bounceLoopRef.current) {
      bounceLoopRef.current.stop();
      bounceLoopRef.current = null;
    }
  }, []);

  const startBounceLoop = useCallback(
    (pointFromTop = false) => {
      stopBounceLoop();
      bounceLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(handBounce, {
            toValue: pointFromTop ? 12 : -12,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(handBounce, {
            toValue: 0,
            duration: 500,
            useNativeDriver: true,
          }),
        ])
      );
      bounceLoopRef.current.start();
    },
    [handBounce, stopBounceLoop]
  );

  const animateHandTo = useCallback(
    (cutout, shouldBounce = true, pointFromTop = false) => {
      if (!cutout || cutout.w <= 0 || cutout.h <= 0) return;
      const targetX = Math.max(8, Math.min(cutout.x + cutout.w / 2 - 18, W - 48));
      const rawTargetY = pointFromTop ? cutout.y - 44 : cutout.y + cutout.h + 6;
      const targetY = Math.max(defaultTopInset + 4, Math.min(rawTargetY, H - 52));

      handOpacity.setValue(1);
      handBounce.setValue(0);

      Animated.spring(handPos, {
        toValue: { x: targetX, y: targetY },
        tension: 30,
        friction: 8,
        useNativeDriver: true,
      }).start(() => {
        if (shouldBounce) {
          startBounceLoop(pointFromTop);
        }
      });
    },
    [W, H, defaultTopInset, handPos, handOpacity, handBounce, startBounceLoop]
  );

  const hideHand = useCallback(() => {
    stopBounceLoop();
    Animated.timing(handOpacity, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [handOpacity, stopBounceLoop]);

  // ─── Navigate to a step ───
  const goToStep = useCallback(
    (stepIdx) => {
      const step = STEPS[stepIdx];
      if (!step) return;

      clearStepTimers();
      setCurrentStep(stepIdx);
      hideHand();

      DeviceEventEmitter.emit('USER_MANUAL_STEP_CHANGED', {
        stepIndex: stepIdx,
        stepId: step.id,
      });

      const didSwitchRoute = Boolean(step.routeName && step.routeName !== lastRouteRef.current);
      if (step.routeName) {
        lastRouteRef.current = step.routeName;
        if (didSwitchRoute) {
          DeviceEventEmitter.emit('SWITCH_TAB', step.routeName);
        }
      }

      const runLayoutRequests = () => {
        // Scroll handling
        if (step.routeName === 'Home') {
          if (step.scrollToSocial) {
            scheduleStepTimer(() => DeviceEventEmitter.emit('SCROLL_TO_SOCIAL'), 100);
          } else if (step.homeScrollY !== undefined) {
            DeviceEventEmitter.emit('SCROLL_HOME', step.homeScrollY);
          }
        } else if (step.routeName === 'Profile') {
          scheduleStepTimer(() => {
            DeviceEventEmitter.emit('SCROLL_PROFILE_TO_ITEM', { stepId: step.id });
          }, 120);
        }

        // Request dynamic layout measurements
        if (step.id === 'notif_bell') {
          DeviceEventEmitter.emit('REQUEST_NOTIF_LAYOUT');
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_NOTIF_LAYOUT'), 120);
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_NOTIF_LAYOUT'), 320);
        } else if (step.id === 'notif_close') {
          DeviceEventEmitter.emit('REQUEST_NOTIF_CROSS_LAYOUT');
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_NOTIF_CROSS_LAYOUT'), 120);
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_NOTIF_CROSS_LAYOUT'), 300);
        } else if (step.id === 'chit_plans') {
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_PLANS_LAYOUT'), 150);
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_PLANS_LAYOUT'), 400);
        } else if (step.id === 'community') {
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_SOCIAL_LAYOUT'), 380);
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_SOCIAL_LAYOUT'), 700);
        } else if (['portfolio_press', 'plus_press', 'chat_tab'].includes(step.id)) {
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_TAB_LAYOUT'), 120);
        } else if (step.id === 'portfolio_explain') {
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_PORTFOLIO_LAYOUT'), 160);
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_PORTFOLIO_LAYOUT'), 480);
        } else if (
          ['plus_join', 'plus_group_card', 'plus_auction', 'plus_finance', 'plus_close'].includes(
            step.id
          )
        ) {
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_MORE_LAYOUT'), 100);
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_MORE_LAYOUT'), 340);
        } else if (step.id === 'chat_admin') {
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_CHAT_LAYOUT'), 180);
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_CHAT_LAYOUT'), 520);
        } else if (
          ['profile_nominee', 'profile_security', 'profile_location', 'profile_language'].includes(
            step.id
          )
        ) {
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_PROFILE_LAYOUT'), 380);
          scheduleStepTimer(() => DeviceEventEmitter.emit('REQUEST_PROFILE_LAYOUT'), 680);
        }
      };

      if (didSwitchRoute) {
        InteractionManager.runAfterInteractions(() => {
          if (!isClosingRef.current) {
            runLayoutRequests();
          }
        });
      } else {
        runLayoutRequests();
      }

      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }).start();

      // Fallback hand animation for waitForPress steps if dynamic layout takes longer
      if (step.waitForPress) {
        scheduleStepTimer(() => {
          const fallback = getCutout(stepIdx);
          animateHandTo(fallback, true, step.pointFromTop);
        }, 420);
      }
    },
    [clearStepTimers, scheduleStepTimer, hideHand, fadeAnim, getCutout, animateHandTo]
  );

  // ─── Handle completion / skip ───
  const handleComplete = useCallback(async () => {
    isClosingRef.current = true;
    clearStepTimers();
    DeviceEventEmitter.emit('USER_MANUAL_STEP_CHANGED', { stepIndex: -1, stepId: null });
    stopBounceLoop();

    // Close any modals/screens that the tour opened
    if (isMoreModalOpen) {
      DeviceEventEmitter.emit('CLOSE_MORE_MODAL');
      setIsMoreModalOpen(false);
    }
    if (isNotifScreenOpen) {
      DeviceEventEmitter.emit('CLOSE_NOTIFICATIONS_TOUR');
      setIsNotifScreenOpen(false);
    }

    try {
      const userId = await AsyncStorage.getItem('userId');
      await AsyncStorage.setItem(USER_MANUAL_STORAGE_KEY, 'true');
      if (userId) {
        await AsyncStorage.setItem(getUserManualStorageKey(userId), 'true');
      }
    } catch (err) {
      console.error('Error saving manual completion:', err);
    }

    DeviceEventEmitter.emit('SCROLL_HOME', 0);
    DeviceEventEmitter.emit('SCROLL_PROFILE', 0);
    DeviceEventEmitter.emit('SWITCH_TAB', 'Home');

    setIsVisible(false);
    if (onClose) onClose();
  }, [clearStepTimers, stopBounceLoop, isMoreModalOpen, isNotifScreenOpen, onClose]);

  // ─── Handle "Next Step" button ───
  const handleNext = useCallback(() => {
    if (currentStep < STEPS.length - 1) {
      goToStep(currentStep + 1);
    } else {
      handleComplete();
    }
  }, [currentStep, goToStep, handleComplete]);

  // ─── Listen for notification & More modal events ───
  useEffect(() => {
    const notifOpenSub = DeviceEventEmitter.addListener('OPEN_NOTIFICATIONS', () => {
      setIsNotifScreenOpen(true);
    });

    const notifCloseSub = DeviceEventEmitter.addListener('NOTIFICATIONS_CLOSED', () => {
      setIsNotifScreenOpen(false);
      if (isVisible && !isClosingRef.current && STEPS[currentStep]?.id === 'notif_close') {
        scheduleStepTimer(() => goToStep(currentStep + 1), 400);
      }
    });

    const moreOpenSub = DeviceEventEmitter.addListener('OPEN_MORE_MODAL', () => {
      setIsMoreModalOpen(true);
    });

    const moreSub = DeviceEventEmitter.addListener('MORE_MODAL_CLOSED', () => {
      setIsMoreModalOpen(false);
      if (isVisible && !isClosingRef.current && STEPS[currentStep]?.id === 'plus_close') {
        scheduleStepTimer(() => goToStep(currentStep + 1), 300);
      }
    });

    return () => {
      notifOpenSub.remove();
      notifCloseSub.remove();
      moreOpenSub.remove();
      moreSub.remove();
    };
  }, [currentStep, isVisible, goToStep, scheduleStepTimer]);

  // ─── Listen for dynamic layout measurements ───
  useEffect(() => {
    const padSmall = Math.max(6, Math.round(W * 0.015));
    const padCard = Math.max(4, Math.round(W * 0.01));

    const notifSub = DeviceEventEmitter.addListener(
      'NOTIF_LAYOUT_MEASURED',
      ({ x, y, width: bw, height: bh }) => {
        const cutout = toOverlayRect(x, y, bw, bh, padSmall, false);
        setDynamicCutouts((prev) => ({ ...prev, notif_bell: cutout }));
        if (STEPS[currentStep]?.id === 'notif_bell' && isVisible) {
          animateHandTo(cutout, true, false);
        }
      }
    );

    const notifCrossSub = DeviceEventEmitter.addListener(
      'NOTIF_CROSS_LAYOUT_MEASURED',
      ({ x, y, width: cw, height: ch }) => {
        const cutout = toOverlayRect(x, y, cw, ch, 12, false);
        setDynamicCutouts((prev) => ({ ...prev, notif_close: cutout }));
        if (STEPS[currentStep]?.id === 'notif_close' && isVisible) {
          animateHandTo(cutout, true, false);
        }
      }
    );

    const plansSub = DeviceEventEmitter.addListener(
      'PLANS_LAYOUT_MEASURED',
      ({ x, y, width: pw, height: ph }) => {
        const maxPlansH = Math.round(H * 0.44);
        const cutout = toOverlayRect(x, y, pw, Math.min(ph, maxPlansH), padCard, false);
        setDynamicCutouts((prev) => ({ ...prev, chit_plans: cutout }));
      }
    );

    const socialSub = DeviceEventEmitter.addListener(
      'SOCIAL_LAYOUT_MEASURED',
      ({ x, y, width: sw, height: sh }) => {
        const maxSocialH = Math.round(H * 0.46);
        const cutout = toOverlayRect(x, y, sw, Math.min(sh, maxSocialH), padCard, false);
        setDynamicCutouts((prev) => ({ ...prev, community: cutout }));
      }
    );

    const portfolioSub = DeviceEventEmitter.addListener(
      'PORTFOLIO_LAYOUT_MEASURED',
      ({ x, y, width: pw, height: ph }) => {
        const maxPortH = Math.round(H * 0.48);
        const cutout = toOverlayRect(x, y, pw, Math.min(ph, maxPortH), padCard, false);
        setDynamicCutouts((prev) => ({ ...prev, portfolio_explain: cutout }));
      }
    );

    const chatSub = DeviceEventEmitter.addListener(
      'CHAT_LAYOUT_MEASURED',
      ({ x, y, width: cw, height: ch }) => {
        const maxChatH = Math.round(H * 0.46);
        const cutout = toOverlayRect(x, y, cw, Math.min(ch, maxChatH), padCard, false);
        setDynamicCutouts((prev) => ({ ...prev, chat_admin: cutout }));
      }
    );

    const moreLayoutSub = DeviceEventEmitter.addListener('MORE_LAYOUT_MEASURED', (layouts) => {
      const cutouts = {};
      if (layouts.plus_join) {
        cutouts.plus_join = toOverlayRect(
          layouts.plus_join.x,
          layouts.plus_join.y,
          layouts.plus_join.width,
          layouts.plus_join.height,
          padCard,
          false
        );
      }
      if (layouts.plus_group_card) {
        cutouts.plus_group_card = toOverlayRect(
          layouts.plus_group_card.x,
          layouts.plus_group_card.y,
          layouts.plus_group_card.width,
          layouts.plus_group_card.height,
          padCard,
          false
        );
      }
      if (layouts.plus_auction) {
        cutouts.plus_auction = toOverlayRect(
          layouts.plus_auction.x,
          layouts.plus_auction.y,
          layouts.plus_auction.width,
          layouts.plus_auction.height,
          padCard,
          false
        );
      }
      if (layouts.plus_finance) {
        cutouts.plus_finance = toOverlayRect(
          layouts.plus_finance.x,
          layouts.plus_finance.y,
          layouts.plus_finance.width,
          layouts.plus_finance.height,
          padCard,
          false
        );
      }
      if (layouts.plus_close) {
        cutouts.plus_close = toOverlayRect(
          layouts.plus_close.x,
          layouts.plus_close.y,
          layouts.plus_close.width,
          layouts.plus_close.height,
          padSmall,
          true
        );
      }
      setDynamicCutouts((prev) => ({ ...prev, ...cutouts }));

      const step = STEPS[currentStep];
      if (step?.id === 'plus_close' && cutouts.plus_close && isVisible) {
        animateHandTo(cutouts.plus_close, true, step.pointFromTop);
      }
    });

    const profileLayoutSub = DeviceEventEmitter.addListener(
      'PROFILE_LAYOUT_MEASURED',
      (layouts) => {
        const cutouts = {};
        const keys = ['profile_nominee', 'profile_security', 'profile_location', 'profile_language'];
        keys.forEach((k) => {
          if (layouts[k]) {
            cutouts[k] = toOverlayRect(
              layouts[k].x,
              layouts[k].y,
              layouts[k].width,
              layouts[k].height,
              padCard,
              false
            );
          }
        });
        setDynamicCutouts((prev) => ({ ...prev, ...cutouts }));
      }
    );

    const tabLayoutSub = DeviceEventEmitter.addListener('TAB_LAYOUT_MEASURED', (layouts) => {
      const cutouts = {};
      const tabPad = Math.max(8, Math.round(W * 0.02));
      if (layouts.portfolio_press) {
        cutouts.portfolio_press = toOverlayRect(
          layouts.portfolio_press.x,
          layouts.portfolio_press.y,
          layouts.portfolio_press.width,
          layouts.portfolio_press.height,
          tabPad,
          true
        );
      }
      if (layouts.plus_press) {
        cutouts.plus_press = toOverlayRect(
          layouts.plus_press.x,
          layouts.plus_press.y,
          layouts.plus_press.width,
          layouts.plus_press.height,
          tabPad,
          true
        );
      }
      if (layouts.chat_tab) {
        cutouts.chat_tab = toOverlayRect(
          layouts.chat_tab.x,
          layouts.chat_tab.y,
          layouts.chat_tab.width,
          layouts.chat_tab.height,
          tabPad,
          true
        );
      }
      setDynamicCutouts((prev) => ({ ...prev, ...cutouts }));

      const currentStepObj = STEPS[currentStep];
      if (
        ['portfolio_press', 'plus_press', 'chat_tab'].includes(currentStepObj?.id) &&
        cutouts[currentStepObj.id] &&
        currentStepObj.waitForPress &&
        isVisible
      ) {
        animateHandTo(cutouts[currentStepObj.id], true, currentStepObj.pointFromTop);
      }
    });

    return () => {
      notifSub.remove();
      notifCrossSub.remove();
      plansSub.remove();
      socialSub.remove();
      portfolioSub.remove();
      chatSub.remove();
      moreLayoutSub.remove();
      profileLayoutSub.remove();
      tabLayoutSub.remove();
    };
  }, [W, H, currentStep, isVisible, toOverlayRect, animateHandTo]);

  // ─── Listen for tab navigation events ───
  useEffect(() => {
    const tabPressSub = DeviceEventEmitter.addListener('TAB_PRESSED_DURING_TOUR', ({ tabName }) => {
      const step = STEPS[currentStep];
      if (step?.id === 'portfolio_press' && tabName === 'Portfolio') {
        scheduleStepTimer(() => goToStep(currentStep + 1), 300);
      }
    });

    return () => tabPressSub.remove();
  }, [currentStep, goToStep, scheduleStepTimer]);

  // ─── Handle spotlight area press (for waitForPress steps) ───
  const handleCutoutPress = useCallback(() => {
    if (isAdvancingRef.current) return;
    const step = STEPS[currentStep];
    if (!step?.waitForPress) return;

    isAdvancingRef.current = true;
    scheduleStepTimer(() => {
      isAdvancingRef.current = false;
    }, 650);

    if (step.id === 'notif_bell') {
      hideHand();
      smoothFadeOut(() => {
        DeviceEventEmitter.emit('OPEN_NOTIFICATIONS');
        setIsNotifScreenOpen(true);
        scheduleStepTimer(() => {
          InteractionManager.runAfterInteractions(() => {
            if (!isClosingRef.current) goToStep(currentStep + 1);
          });
        }, 320);
      });
    } else if (step.id === 'notif_close') {
      hideHand();
      smoothFadeOut(() => {
        DeviceEventEmitter.emit('CLOSE_NOTIFICATIONS_TOUR');
      });
    } else if (step.id === 'portfolio_press') {
      hideHand();
      smoothFadeOut(() => {
        lastRouteRef.current = 'Portfolio';
        DeviceEventEmitter.emit('SWITCH_TAB', 'Portfolio');
        scheduleStepTimer(() => {
          InteractionManager.runAfterInteractions(() => {
            if (!isClosingRef.current) goToStep(currentStep + 1);
          });
        }, 260);
      });
    } else if (step.id === 'plus_press') {
      hideHand();
      smoothFadeOut(() => {
        DeviceEventEmitter.emit('OPEN_MORE_MODAL');
        setIsMoreModalOpen(true);
        scheduleStepTimer(() => {
          InteractionManager.runAfterInteractions(() => {
            if (!isClosingRef.current) goToStep(currentStep + 1);
          });
        }, 340);
      });
    } else if (step.id === 'plus_close') {
      hideHand();
      smoothFadeOut(() => {
        DeviceEventEmitter.emit('CLOSE_MORE_MODAL');
        setIsMoreModalOpen(false);
        scheduleStepTimer(() => {
          if (!isClosingRef.current) goToStep(currentStep + 1);
        }, 240);
      });
    } else if (step.id === 'chat_tab') {
      hideHand();
      smoothFadeOut(() => {
        lastRouteRef.current = 'Chat';
        DeviceEventEmitter.emit('SWITCH_TAB', 'Chat');
        scheduleStepTimer(() => {
          InteractionManager.runAfterInteractions(() => {
            if (!isClosingRef.current) goToStep(currentStep + 1);
          });
        }, 260);
      });
    }
  }, [currentStep, goToStep, hideHand, scheduleStepTimer, smoothFadeOut]);

  // ─── Initialization ───
  useEffect(() => {
    if (forceShow || visible) {
      isClosingRef.current = false;
      lastRouteRef.current = null;
      setIsVisible(true);
      setCurrentStep(0);
      scheduleStepTimer(() => goToStep(0), 200);
    } else {
      lastRouteRef.current = null;
      setIsVisible(false);
    }
  }, [forceShow, visible]);

  useEffect(() => {
    return () => {
      stopBounceLoop();
      clearStepTimers();
    };
  }, [stopBounceLoop, clearStepTimers]);

  if (!isVisible) return null;

  const step = STEPS[currentStep];
  const cutout = getCutout(currentStep);
  const isLast = step?.isLast || currentStep === STEPS.length - 1;
  const showNextButton = !step?.waitForPress;

  const effW = overlaySize.width || W;
  const effH = overlaySize.height || H;

  // Responsive text card placement that never clips off top/bottom or covers Skip
  const skipTop = defaultTopInset + 10;
  const minTextTop = skipTop + 44;
  const maxTextTop = Math.max(minTextTop, effH - Math.max(insets.bottom, 12) - textBoxHeight - 10);
  const belowTop = cutout.measured ? cutout.y + cutout.h + 16 : Math.round(effH * 0.35);
  const aboveTop = cutout.measured ? cutout.y - textBoxHeight - 16 : Math.round(effH * 0.35);

  let textTop;
  if (step?.textPosition === 'above') {
    if (aboveTop >= minTextTop) {
      textTop = aboveTop;
    } else if (belowTop <= maxTextTop) {
      textTop = belowTop;
    } else {
      textTop = Math.max(minTextTop, Math.min(aboveTop, maxTextTop));
    }
  } else {
    if (belowTop <= maxTextTop) {
      textTop = belowTop;
    } else if (aboveTop >= minTextTop) {
      textTop = aboveTop;
    } else {
      textTop = Math.max(minTextTop, Math.min(belowTop, maxTextTop));
    }
  }

  // Keep Skip button neatly at top-right, nudged left only if cutout occupies top-right
  const cutoutOverlapsTopRight =
    cutout.measured && cutout.x + cutout.w > effW - 125 && cutout.y < skipTop + 48;
  const skipRight = cutoutOverlapsTopRight ? Math.max(16, effW - cutout.x + 12) : 16;

  const hasCutout = cutout.measured && cutout.w > 0 && cutout.h > 0;
  const circleSize = Math.max(cutout.w, cutout.h);
  const circleX = cutout.x + cutout.w / 2 - circleSize / 2;
  const circleY = cutout.y + cutout.h / 2 - circleSize / 2;

  return (
    <Modal
      transparent
      visible={isVisible}
      animationType="fade"
      onRequestClose={handleComplete}
      onShow={() => {
        if (Platform.OS === 'android') {
          NativeModules.DeviceIdentity?.setModalNavigationBarDark?.(true);
          setTimeout(() => {
            NativeModules.DeviceIdentity?.setModalNavigationBarDark?.(true);
          }, 80);
        }
      }}
      statusBarTranslucent={true}
      navigationBarTranslucent={true}
    >
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <View
        ref={overlayRef}
        collapsable={false}
        onLayout={measureOverlayOrigin}
        style={styles.rootOverlay}
      >
        {/* ─── SVG DIM OVERLAY (True circular and rounded holes) ─── */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%">
            <Defs>
              <Mask id="cutout-mask">
                <Rect x="0" y="0" width="100%" height="100%" fill="white" />
                {hasCutout &&
                  (step?.isCircle ? (
                    <Rect
                      x={circleX}
                      y={circleY}
                      width={circleSize}
                      height={circleSize}
                      rx={circleSize / 2}
                      fill="black"
                    />
                  ) : (
                    <Rect
                      x={cutout.x}
                      y={cutout.y}
                      width={cutout.w}
                      height={cutout.h}
                      rx={16}
                      fill="black"
                    />
                  ))}
              </Mask>
            </Defs>
            <Rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              fill="rgba(0, 0, 0, 0.78)"
              mask="url(#cutout-mask)"
            />
          </Svg>
        </View>

        {/* ─── TOP-RIGHT SKIP BUTTON ─── */}
        <TouchableOpacity
          style={[styles.skipButton, { top: skipTop, right: skipRight }]}
          onPress={handleComplete}
          activeOpacity={0.8}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.skipButtonText}>{t('Skip')}</Text>
          <MaterialCommunityIcons name="skip-next" size={16} color="#FFFFFF" />
        </TouchableOpacity>

        {/* ─── CUTOUT BORDER (glowing frame) ─── */}
        {hasCutout && (
          <View
            pointerEvents="none"
            style={[
              styles.cutoutWindow,
              {
                width: (step?.isCircle ? circleSize : cutout.w) + 5,
                height: (step?.isCircle ? circleSize : cutout.h) + 5,
                left: (step?.isCircle ? circleX : cutout.x) - 2.5,
                top: (step?.isCircle ? circleY : cutout.y) - 2.5,
                borderRadius: step?.isCircle ? 999 : 16,
              },
            ]}
          />
        )}

        {/* ─── TOUCH AREA over cutout (for waitForPress steps) ─── */}
        {hasCutout && step?.waitForPress && (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={handleCutoutPress}
            style={{
              position: 'absolute',
              left: step?.isCircle ? circleX - 6 : cutout.x,
              top: step?.isCircle ? circleY - 6 : cutout.y,
              width: step?.isCircle ? circleSize + 12 : cutout.w,
              height: step?.isCircle ? circleSize + 12 : cutout.h,
              zIndex: 10010,
              backgroundColor: 'transparent',
            }}
          />
        )}

        {/* ─── ANIMATED HAND POINTER ─── */}
        <Animated.View
          style={[
            styles.handContainer,
            {
              opacity: handOpacity,
              transform: [
                { translateX: handPos.x },
                { translateY: Animated.add(handPos.y, handBounce) },
              ],
            },
          ]}
          pointerEvents="none"
        >
          <MaterialCommunityIcons
            name={step?.pointFromTop ? 'hand-pointing-down' : 'hand-pointing-up'}
            size={40}
            color="#FFFFFF"
          />
        </Animated.View>

        {/* ─── TEXT CONTENT (typewriter) ─── */}
        <TouchableWithoutFeedback onPress={showNextButton ? handleNext : undefined}>
          <View
            style={[
              styles.textContainer,
              {
                top: textTop,
                left: Math.round(W * 0.05),
                width: Math.round(W * 0.9),
              },
            ]}
            onLayout={(e) => {
              const measuredH = e.nativeEvent.layout.height;
              if (measuredH > 0 && Math.abs(measuredH - textBoxHeight) > 4) {
                setTextBoxHeight(measuredH);
              }
              if (!STEPS[currentStep]?.waitForPress && nextButtonRef.current) {
                setTimeout(async () => {
                  if (nextButtonRef.current) {
                    const rect = await measureOnScreen(nextButtonRef);
                    if (rect && rect.width > 0 && rect.height > 0) {
                      const origin = overlayOriginRef.current;
                      const btnRect = {
                        x: rect.x - origin.x,
                        y: rect.y - origin.y,
                        w: rect.width,
                        h: rect.height,
                      };
                      if (!hasAnimatedToNextBtn.current) {
                        hasAnimatedToNextBtn.current = true;
                        animateHandTo(btnRect, true, false);
                      } else {
                        const targetX = Math.max(8, Math.min(btnRect.x + btnRect.w / 2 - 18, effW - 48));
                        const targetY = Math.max(defaultTopInset + 4, Math.min(btnRect.y + btnRect.h + 6, effH - 52));
                        if (!isNaN(targetX) && !isNaN(targetY)) {
                          Animated.spring(handPos, {
                            toValue: { x: targetX, y: targetY },
                            tension: 30,
                            friction: 8,
                            useNativeDriver: true,
                          }).start();
                        }
                      }
                    }
                  }
                }, 60);
              }
            }}
          >
            {/* Title Row */}
            <View style={styles.titleRow}>
              <View style={[styles.titleIconCircle, { backgroundColor: step?.iconColor || '#6B46C1' }]}>
                <MaterialCommunityIcons
                  name={step?.icon || 'information'}
                  size={18}
                  color="#FFFFFF"
                />
              </View>
              <Text style={[styles.titleText, language === 'ta' && { fontSize: 16 }]}>
                {step?.title ? t(step.title) : ''}
              </Text>
            </View>

            {/* Description with typewriter cursor */}
            <Text style={[styles.descriptionText, language === 'ta' && { fontSize: 13, lineHeight: 20 }]}>
              {displayedText}
              {displayedText.length < (step?.description ? t(step.description)?.length || 0 : 0) && (
                <Text style={styles.typewriterCursor}>|</Text>
              )}
            </Text>

            {/* Footer: dots + next button */}
            <View style={styles.footerRow}>
              <View style={styles.dotsContainer}>
                {STEPS.map((_, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.dot,
                      idx === currentStep
                        ? styles.activeDot
                        : idx < currentStep
                          ? styles.completedDot
                          : styles.inactiveDot,
                    ]}
                  />
                ))}
              </View>

              {showNextButton && (
                <View ref={nextButtonRef} collapsable={false} style={{ alignSelf: 'flex-start' }}>
                  <TouchableOpacity
                    style={[
                      styles.nextButton,
                      { backgroundColor: step?.iconColor || '#6B46C1' },
                    ]}
                    onPress={isLast ? handleComplete : handleNext}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.nextButtonText, language === 'ta' && { fontSize: 13 }]}>
                      {isLast ? t('Explore App') : t('Next Step')}
                    </Text>
                    <MaterialCommunityIcons
                      name={isLast ? 'check' : 'arrow-right'}
                      size={16}
                      color="#FFFFFF"
                    />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </TouchableWithoutFeedback>
      </View>
    </Modal>
  );
};

export default UserManual;
