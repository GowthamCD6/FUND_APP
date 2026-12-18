import React, { useEffect, useRef } from 'react';
import {
  Text,
  TouchableOpacity,
  View,
  ScrollView,
  Image,
  StatusBar,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LottieView from 'lottie-react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import { getCloudinaryAsset } from '../../../utils/cloudinaryAssetHelper';
import styles from './Welcomesty.jsx';

const Welcome = () => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#411E73" translucent={true} />

      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingBottom: Math.max(insets.bottom, 20) },
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Top Royal Purple Brand Header */}
        <View style={[styles.headerBand, { paddingTop: insets.top + 28 }]}>
          <Image
            source={getCloudinaryAsset(
              'ZoomRangoli.png',
              require('../../../assets/UserHomePage/ZoomRangoli.png')
            )}
            style={styles.rangoliWatermark}
            resizeMode="cover"
            pointerEvents="none"
          />
          <View style={styles.headerGlowCircle} pointerEvents="none" />

          <View style={styles.logoFrame}>
            <Image
              source={require('../../../assets/logo.png')}
              style={styles.logo}
              resizeMode="contain"
            />
          </View>

          <Text style={styles.titleTamil}>ஸ்ரீ பெரியநாயகி அம்மன்</Text>
          <Text style={styles.titleBrand}>CHITFUNDS</Text>
        </View>

        {/* Curved White Content Sheet */}
        <Animated.View
          style={[
            styles.contentSheet,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <View style={styles.lottieWrap}>
            <LottieView
              source={require('../../../animation/Revenue.json')}
              autoPlay
              loop={false}
              style={styles.lottie}
              resizeMode="contain"
            />
          </View>

          <Text style={styles.mainText}>Hello!</Text>
          <Text style={styles.subtitle}>
            Welcome back. Sign in to manage your chit plans, auctions, and payments.
          </Text>

          <TouchableOpacity
            style={styles.btn}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('Login')}
          >
            <Text style={styles.btnText}>LOGIN</Text>
            <MaterialCommunityIcons name="arrow-right" size={19} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={styles.trustRow}>
            <MaterialCommunityIcons name="shield-check-outline" size={15} color="#411E73" />
            <Text style={styles.trustText}>Secure · Transparent · Registered</Text>
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
};

export default Welcome;
