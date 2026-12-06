import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StatusBar, StyleSheet, Animated, Dimensions, Easing, Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, {
  Defs,
  LinearGradient as SvgLinearGradient,
  Stop,
  Rect as SvgRect,
  Circle,
  Path,
} from 'react-native-svg';

import styles from './SplashStyle';

const { width } = Dimensions.get('window');
const FLOWER_SIZE = width * 1.8;

const RangoliPurple = require('../../../assets/splash/RangoliPurple.jpeg');
const RangoliWhite = require('../../../assets/splash/RangoliWhite.jpeg'); // The white version

// The 4-pointed star path
const STAR_PATH = "M 50 5 C 50 32 68 50 95 50 C 68 50 50 68 50 95 C 50 68 32 50 5 50 C 32 50 50 32 50 5 Z";
// Vector trace of DK emblem inside 256x256 viewBox
const DK_LOGO_PATH =
  "M 139.08 36.06 L 117.16 48.79 L 117.16 90.75 L 112.44 94.05 L 92.87 105.37 L 92.17 105.37 L 91.22 106.31 L 60.81 123.52 L 57.04 126.11 L 53.27 130.12 L 51.38 132.95 L 48.55 139.79 L 47.84 148.28 L 49.26 155.58 L 52.32 161.48 L 54.92 164.54 L 59.16 168.31 L 101.60 192.83 L 107.25 194.72 L 114.33 195.19 L 120.22 194.25 L 126.35 191.65 L 129.65 189.30 L 134.84 183.87 L 138.61 175.86 L 139.32 171.61 L 139.32 155.11 L 140.26 154.40 L 196.84 194.72 L 196.84 165.25 L 157.47 138.61 L 158.41 137.43 L 196.84 109.85 L 197.08 82.03 L 196.84 81.56 L 195.66 82.03 L 140.02 122.58 L 139.32 121.63 Z M 116.45 117.16 L 117.16 117.86 L 117.16 164.54 L 115.98 167.37 L 114.09 169.26 L 111.73 170.44 L 107.49 170.44 L 75.90 152.52 L 74.01 150.87 L 72.60 148.75 L 72.36 144.97 L 73.30 142.85 L 75.43 140.73 Z";

export const SplashScreen = ({ navigation, onFinish, loop = false }) => {
  const rotation = useRef(new Animated.Value(0)).current;
  const overlayOpacity = useRef(new Animated.Value(1)).current; // Opaque cover overlay
  const waveSize = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.45)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const haloScale = useRef(new Animated.Value(0.85)).current;
  const haloOpacity = useRef(new Animated.Value(0.25)).current;
  const targetRouteRef = useRef('Welcome');

  // Background Auth Check & Asset Pre-decoding
  useEffect(() => {
    let isMounted = true;

    const checkAuthAndPrepare = async () => {
      // 1. Resolve Auth Route in background
      try {
        const phone = await AsyncStorage.getItem('userPhone');
        const role = await AsyncStorage.getItem('userRole');
        const userId = await AsyncStorage.getItem('userId');
        const accessToken = await AsyncStorage.getItem('accessToken');
        const isLoggedIn = await AsyncStorage.getItem('isLoggedIn');

        const hasSession = (isLoggedIn === 'true' || !!accessToken || !!userId) && (!!phone || !!role);

        if (hasSession) {
          if (String(role || '').toLowerCase() === 'admin') {
            targetRouteRef.current = 'AdminTabs';
          } else {
            targetRouteRef.current = 'TabRouter';
          }
        } else {
          targetRouteRef.current = 'Welcome';
        }
      } catch (error) {
        targetRouteRef.current = 'Welcome';
      }

      // 2. Prefetch Both Image Assets to eliminate bitmap decoding delay
      try {
        const purpleUri = Image.resolveAssetSource(RangoliPurple)?.uri;
        const whiteUri = Image.resolveAssetSource(RangoliWhite)?.uri;
        if (purpleUri) await Image.prefetch(purpleUri).catch(() => {});
        if (whiteUri) await Image.prefetch(whiteUri).catch(() => {});
      } catch (e) {
        // Fallback gracefully
      }

      // 3. Wait 2 frames for Android layout engine to draw full opacity screen under overlay
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!isMounted) return;

          // Reveal Splash Screen: Fade out dark cover overlay smoothly (220ms)
          Animated.timing(overlayOpacity, {
            toValue: 0,
            duration: 220,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }).start();

          // Spin purple mandala immediately in lockstep
          Animated.timing(rotation, {
            toValue: 1,
            duration: 4000,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }).start();

          // Expand white mandala reveal
          Animated.timing(waveSize, {
            toValue: FLOWER_SIZE,
            duration: 900,
            easing: Easing.out(Easing.ease),
            useNativeDriver: false,
            delay: 2300,
          }).start();

          // Reveal & pulse DK logo right at the center of the Rangoli
          Animated.parallel([
            Animated.timing(logoOpacity, {
              toValue: 1,
              duration: 480,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
              delay: 120,
            }),
            Animated.spring(logoScale, {
              toValue: 1,
              tension: 48,
              friction: 6,
              useNativeDriver: true,
              delay: 120,
            }),
          ]).start();

          // Subtle golden aura burst synced with the white mandala wave
          Animated.sequence([
            Animated.delay(2250),
            Animated.parallel([
              Animated.timing(haloScale, {
                toValue: 1.24,
                duration: 500,
                easing: Easing.out(Easing.ease),
                useNativeDriver: true,
              }),
              Animated.timing(haloOpacity, {
                toValue: 0.75,
                duration: 400,
                easing: Easing.out(Easing.ease),
                useNativeDriver: true,
              }),
            ]),
            Animated.parallel([
              Animated.spring(haloScale, {
                toValue: 1,
                tension: 50,
                friction: 7,
                useNativeDriver: true,
              }),
              Animated.timing(haloOpacity, {
                toValue: 0.4,
                duration: 500,
                easing: Easing.out(Easing.ease),
                useNativeDriver: true,
              }),
            ]),
          ]).start();

          if (!loop) {
            setTimeout(() => {
              if (!isMounted) return;
              const target = targetRouteRef.current;
              if (onFinish) {
                onFinish(target);
              } else if (navigation) {
                navigation.reset({
                  index: 0,
                  routes: [{ name: target }],
                });
              }
            }, 3700);
          }
        });
      });
    };

    checkAuthAndPrepare();
    return () => { isMounted = false; };
  }, [haloOpacity, haloScale, logoOpacity, logoScale, loop, navigation, onFinish, overlayOpacity, rotation, waveSize]);

  // Interpolate for a gentle quarter rotation (90 degrees), starting upside down (180deg)
  const spin = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['180deg', '270deg'],
  });

  const waveBorderRadius = waveSize.interpolate({
    inputRange: [0, FLOWER_SIZE],
    outputRange: [0, FLOWER_SIZE / 2],
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1A0C38" translucent={false} />

      {/* Fully Opaque Base Layer (Image + Text rendered at opacity: 1 beneath cover) */}
      <View style={styles.topRangoliWrapper} pointerEvents="none">
        
        {/* Base Purple Mandala (Clipped in a circle container to remove square edges) */}
        <View style={styles.mandalaCircleContainer}>
          <Animated.Image
            source={RangoliPurple}
            style={{
              width: FLOWER_SIZE,
              height: FLOWER_SIZE,
              opacity: 0.8,
              transform: [{ rotate: spin }],
            }}
            resizeMode="cover"
          />
        </View>

        {/* White Mandala Reveal Mask (expands from center) */}
        <Animated.View
          style={{
            position: 'absolute',
            width: waveSize,
            height: waveSize,
            borderRadius: waveBorderRadius,
            overflow: 'hidden',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 2,
          }}
        >
          {/* The White Image stays fixed size and aligns perfectly with the base image */}
          <Animated.Image
            source={RangoliWhite}
            style={{
              position: 'absolute',
              width: FLOWER_SIZE,
              height: FLOWER_SIZE,
              opacity: 0.8,
              transform: [{ rotate: spin }], // It must spin perfectly in sync with the base!
            }}
            resizeMode="cover"
          />
        </Animated.View>

        {/* DK Emblem anchored cleanly at the dead center of the spinning Rangoli */}
        <Animated.View
          style={[
            styles.rangoliCenterLogoWrap,
            {
              opacity: logoOpacity,
              transform: [{ scale: logoScale }],
            },
          ]}
        >
          <Animated.View
            style={[
              styles.rangoliCenterHalo,
              {
                opacity: haloOpacity,
                transform: [{ scale: haloScale }],
              },
            ]}
          />
          <View style={styles.rangoliCenterBadge}>
            <Svg width={50} height={50} viewBox="0 0 256 256" fill="none">
              <Defs>
                <SvgLinearGradient id="splashDkBg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor="#5B21B6" />
                  <Stop offset="55%" stopColor="#411E73" />
                  <Stop offset="100%" stopColor="#240F4A" />
                </SvgLinearGradient>
                <SvgLinearGradient id="splashDkGold" x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor="#FFE082" />
                  <Stop offset="50%" stopColor="#E5C158" />
                  <Stop offset="100%" stopColor="#D4AF37" />
                </SvgLinearGradient>
              </Defs>
              <Circle
                cx="128"
                cy="128"
                r="118"
                fill="url(#splashDkBg)"
                stroke="#E5C158"
                strokeWidth="6"
              />
              <Path
                d={DK_LOGO_PATH}
                fill="url(#splashDkGold)"
                fillRule="evenodd"
                transform="translate(128, 128) scale(1.06) translate(-128, -128)"
              />
            </Svg>
          </View>
        </Animated.View>
      </View>

      {/* ── Main Text Content Overlay ── */}
      <View style={styles.contentWrapper}>
        <View style={styles.brandHeader}>
          {/* Main Title */}
          <Text style={styles.brandTitleText}>ஸ்ரீ பெரியநாயகி அம்மன்</Text>

          <View style={styles.taglineRow}>
            <Svg width={36} height={1}>
              <Defs>
                <SvgLinearGradient id="lineGradLeft" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0%" stopColor="#e5c158" stopOpacity="0" />
                  <Stop offset="100%" stopColor="#e5c158" stopOpacity="0.8" />
                </SvgLinearGradient>
              </Defs>
              <SvgRect width="36" height="1" fill="url(#lineGradLeft)" />
            </Svg>

            <Text style={styles.taglineDot}>✦</Text>
            <Text style={styles.taglineText}>Chitfunds Since 1999</Text>
            <Text style={styles.taglineDot}>✦</Text>

            <Svg width={36} height={1}>
              <Defs>
                <SvgLinearGradient id="lineGradRight" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0%" stopColor="#e5c158" stopOpacity="0.8" />
                  <Stop offset="100%" stopColor="#e5c158" stopOpacity="0" />
                </SvgLinearGradient>
              </Defs>
              <SvgRect width="36" height="1" fill="url(#lineGradRight)" />
            </Svg>
          </View>
        </View>
      </View>

      {/* ── Bottom Brand Footer ── */}
      <View style={styles.bottomFooter}>
        <View style={styles.brandLogoRow}>
          <Text style={styles.brandLogoText}>ஸ்ரீ</Text>
          <Svg width={18} height={18} viewBox="0 0 100 100" style={styles.miniStar}>
            <Defs>
              <SvgLinearGradient id="miniStarGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#FFF176" />
                <Stop offset="100%" stopColor="#FFC107" />
              </SvgLinearGradient>
            </Defs>
            <Path d={STAR_PATH} fill="url(#miniStarGrad)" />
          </Svg>
        </View>
        <Text style={styles.brandLogoGold}>CHITFUNDS</Text>
      </View>

      {/* ── Top Cover Overlay (Fades out from opacity: 1 to 0 to reveal fully rendered layout) ── */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: '#1A0C38',
            opacity: overlayOpacity,
            zIndex: 999,
          },
        ]}
      />
    </View>
  );
};

export default SplashScreen;