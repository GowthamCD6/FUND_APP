import {
    Text,
    View,
    Keyboard,
    Pressable,
    TouchableWithoutFeedback,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    KeyboardAvoidingView,
    Animated,
    Platform,
    BackHandler,
    Modal,
    Image,
    Linking,
    StatusBar,
} from 'react-native';
import styles from './Loginsty.jsx';
import { TextInput } from 'react-native-paper';
import React, { useRef, useState, useEffect, useCallback } from 'react';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../../utils/AuthContext.js';
import { PRIVACY_POLICY_URL } from '../../../utils/env.js';
import { getCloudinaryAsset } from '../../../utils/cloudinaryAssetHelper';
import Loginimg from '../../../assets/login/loginimg.svg';

const BRAND_PURPLE = '#411E73';
const BRAND_ACCENT = '#6B46C1';

const Login = () => {
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const { login } = useAuth();

    const [phoneNumber, setPhoneNumber] = useState('');
    const [password, setPassword] = useState('');
    const [checked, setChecked] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setLoading] = useState(false);
    const [phoneError, setPhoneError] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [policyError, setPolicyError] = useState('');

    // Modal states
    const [errorModalVisible, setErrorModalVisible] = useState(false);
    const [modalVariant, setModalVariant] = useState('error'); // 'warning' | 'error'
    const [errorTitle, setErrorTitle] = useState('');
    const [errorMessage, setErrorMessage] = useState('');

    const passwordRef = useRef(null);

    // Subtle entrance animation
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(20)).current;

    useEffect(() => {
        const backAction = () => {
            if (errorModalVisible) {
                setErrorModalVisible(false);
                return true;
            }
            if (navigation.canGoBack()) {
                navigation.goBack();
            } else {
                navigation.navigate('Welcome');
            }
            return true;
        };

        const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
        return () => backHandler.remove();
    }, [errorModalVisible, navigation]);

    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 420,
                useNativeDriver: true,
            }),
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: 380,
                useNativeDriver: true,
            }),
        ]).start();
    }, [fadeAnim, slideAnim]);

    const showErrorModal = useCallback((title, message, variant = 'error') => {
        setModalVariant(variant);
        setErrorTitle(title);
        setErrorMessage(message);
        setErrorModalVisible(true);
    }, []);

    const handleOpenPrivacyPolicy = useCallback(async () => {
        try {
            await Linking.openURL(PRIVACY_POLICY_URL);
        } catch {
            showErrorModal(
                'Unable to Open Link',
                `Please visit ${PRIVACY_POLICY_URL} in your browser to view our Privacy Policy.`,
                'warning'
            );
        }
    }, [showErrorModal]);

    const handleLoginFailure = (code, rawMessage) => {
        const msg = String(rawMessage || '');
        const isDeviceBoundMismatch =
            code === 'DEVICE_BOUND_MISMATCH' ||
            /already logged in on another device|already registered on another device/i.test(msg);
        const isDeviceInUseByOther =
            code === 'DEVICE_ALREADY_BOUND_TO_OTHER_USER' ||
            /already registered to another user account|already linked to another user/i.test(msg);
        const isDeviceRequired = code === 'DEVICE_ID_REQUIRED';

        if (isDeviceBoundMismatch) {
            showErrorModal(
                'Logged In on Another Device',
                msg || 'You have already logged in on another device, so you cannot log in on this device. Please contact your Admin to revoke access first.',
                'warning'
            );
        } else if (isDeviceInUseByOther) {
            showErrorModal(
                'Device Linked to Another User',
                msg || 'This device is already registered to another user account, so you cannot log in to a different account on this device.',
                'warning'
            );
        } else if (isDeviceRequired) {
            showErrorModal(
                'Device Verification Required',
                msg || 'Could not verify your device identifier. Please restart the app and try again.',
                'warning'
            );
        } else if (/blocked by an administrator/i.test(msg)) {
            showErrorModal('Account Blocked', msg, 'warning');
        } else if (/network|fetch|timeout|timed out|unable to connect|internet/i.test(msg)) {
            showErrorModal('Connection Warning', msg, 'warning');
        } else {
            showErrorModal(
                'Invalid Credentials',
                msg || 'The mobile number or password you entered is incorrect. Please check your details and try again.',
                'error'
            );
        }
    };

    const validatePhone = (text) => {
        const digitsOnly = text.replace(/\D/g, '').slice(0, 10);
        setPhoneNumber(digitsOnly);
        if (digitsOnly && digitsOnly.length < 10) {
            setPhoneError('Enter a valid 10-digit mobile number');
        } else {
            setPhoneError('');
        }
    };

    const validatePassword = (text) => {
        setPassword(text);
        if (text && text.length < 4) {
            setPasswordError('Password must be at least 4 characters');
        } else {
            setPasswordError('');
        }
    };

    const togglePolicyCheck = () => {
        setChecked((prev) => {
            const next = !prev;
            if (next) setPolicyError('');
            return next;
        });
    };

    const handleLogin = async () => {
        if (isLoading) return;
        Keyboard.dismiss();

        const cleanPhone = phoneNumber.trim();
        const cleanPassword = password.trim();

        if (!cleanPhone || !cleanPassword) {
            showErrorModal(
                'Missing Information',
                'Please enter both your registered mobile number and password to log in.',
                'warning'
            );
            return;
        }

        if (cleanPhone.length < 10) {
            setPhoneError('Enter a valid 10-digit mobile number');
            showErrorModal(
                'Invalid Mobile Number',
                'Mobile number must be 10 digits. Please check your mobile number and try again.',
                'warning'
            );
            return;
        }

        if (!checked) {
            setPolicyError('Please agree to the Privacy Policy to continue');
            showErrorModal(
                'Privacy Policy Required',
                'Please read and agree to our Privacy Policy before logging in to your account.',
                'warning'
            );
            return;
        }

        setLoading(true);

        try {
            const response = await login(cleanPhone, cleanPassword);

            if (response.success) {
                const user = response.data.user;

                await AsyncStorage.setItem('isLoggedIn', 'true');
                await AsyncStorage.setItem('userPhone', String(user.phone));
                await AsyncStorage.setItem('userName', String(user.username));
                await AsyncStorage.setItem('userRole', String(user.role));
                await AsyncStorage.setItem('userId', String(user.id));

                const isPlatformAdmin = String(user.role || '').toLowerCase() === 'admin';
                navigation.reset({
                    index: 0,
                    routes: [{ name: isPlatformAdmin ? 'AdminTabs' : 'TabRouter', params: { role: user.role } }],
                });
            } else {
                handleLoginFailure(response?.code, response?.message);
            }
        } catch (error) {
            console.log('Login request failed:', error?.message);
            handleLoginFailure(error?.code, error?.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            <View style={styles.container}>
                <StatusBar barStyle="light-content" backgroundColor={BRAND_PURPLE} translucent={true} />

                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={styles.keyboardAvoidingView}
                >
                    <ScrollView
                        contentContainerStyle={[
                            styles.scrollContainer,
                            { paddingBottom: Math.max(insets.bottom, 20) },
                        ]}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        bounces={false}
                    >
                        {/* Top Royal Purple Brand Header */}
                        <View style={[styles.headerBand, { paddingTop: insets.top + 18 }]}>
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

                            <View style={styles.brandRow}>
                                <View style={styles.logoFrame}>
                                    <Image
                                        source={require('../../../assets/logo.png')}
                                        style={styles.brandLogo}
                                        resizeMode="contain"
                                    />
                                </View>
                                <Text style={styles.brandName}>DK Chit Funds</Text>
                            </View>

                            <Text style={styles.heroTitle}>Welcome Back</Text>
                            <Text style={styles.heroSubtitle}>
                                Sign in with your registered mobile number to continue
                            </Text>
                        </View>

                        {/* Curved White Login Sheet */}
                        <Animated.View
                            style={[
                                styles.formSheet,
                                {
                                    opacity: fadeAnim,
                                    transform: [{ translateY: slideAnim }],
                                },
                            ]}
                        >
                            <View style={styles.illustrationWrap}>
                                <Loginimg height={160} width={280} />
                            </View>

                            <View style={styles.inputGroup}>
                                <View style={styles.inputWrapper}>
                                    <View style={styles.inputIconWrap}>
                                        <MaterialCommunityIcons
                                            name="phone-outline"
                                            size={20}
                                            color={phoneError ? '#DC2626' : BRAND_PURPLE}
                                        />
                                    </View>
                                    <TextInput
                                        style={styles.input}
                                        label="Mobile Number"
                                        value={phoneNumber}
                                        onChangeText={validatePhone}
                                        mode="outlined"
                                        activeOutlineColor={BRAND_ACCENT}
                                        outlineColor="#E5E7EB"
                                        keyboardType="phone-pad"
                                        maxLength={10}
                                        returnKeyType="next"
                                        onSubmitEditing={() => passwordRef.current?.focus()}
                                        blurOnSubmit={false}
                                        error={!!phoneError}
                                        theme={{
                                            colors: {
                                                primary: BRAND_ACCENT,
                                                error: '#DC2626',
                                                onSurfaceVariant: '#64748B',
                                            },
                                            roundness: 12,
                                        }}
                                    />
                                </View>
                                {phoneError ? <Text style={styles.errorText}>{phoneError}</Text> : null}

                                <View style={styles.inputWrapper}>
                                    <View style={styles.inputIconWrap}>
                                        <MaterialCommunityIcons
                                            name="lock-outline"
                                            size={20}
                                            color={passwordError ? '#DC2626' : BRAND_PURPLE}
                                        />
                                    </View>
                                    <TextInput
                                        ref={passwordRef}
                                        style={styles.inputPassword}
                                        label="Password"
                                        value={password}
                                        onChangeText={validatePassword}
                                        mode="outlined"
                                        activeOutlineColor={BRAND_ACCENT}
                                        outlineColor="#E5E7EB"
                                        secureTextEntry={!showPassword}
                                        returnKeyType="done"
                                        onSubmitEditing={handleLogin}
                                        error={!!passwordError}
                                        theme={{
                                            colors: {
                                                primary: BRAND_ACCENT,
                                                error: '#DC2626',
                                                onSurfaceVariant: '#64748B',
                                            },
                                            roundness: 12,
                                        }}
                                    />
                                    <Pressable
                                        onPress={() => setShowPassword((prev) => !prev)}
                                        style={styles.eyeButton}
                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                    >
                                        <MaterialCommunityIcons
                                            name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                                            size={20}
                                            color={BRAND_PURPLE}
                                        />
                                    </Pressable>
                                </View>
                                {passwordError ? <Text style={styles.errorText}>{passwordError}</Text> : null}
                            </View>

                            {/* Privacy Policy Consent */}
                            <View style={styles.policySection}>
                                <Pressable
                                    style={styles.checkboxRow}
                                    onPress={togglePolicyCheck}
                                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                >
                                    <View
                                        style={[
                                            styles.checkbox,
                                            checked && styles.checkboxChecked,
                                            policyError && !checked && styles.checkboxError,
                                        ]}
                                    >
                                        {checked && (
                                            <MaterialCommunityIcons name="check" size={15} color="#FFFFFF" />
                                        )}
                                    </View>
                                    <Text style={styles.checkboxText}>
                                        I agree to the{' '}
                                        <Text
                                            style={styles.linkText}
                                            onPress={handleOpenPrivacyPolicy}
                                        >
                                            Privacy Policy
                                        </Text>
                                    </Text>
                                </Pressable>
                                {policyError ? <Text style={styles.policyErrorText}>{policyError}</Text> : null}
                            </View>

                            {/* Primary Action Button */}
                            <TouchableOpacity
                                style={[styles.loginBtn, isLoading && styles.loginBtnDisabled]}
                                onPress={handleLogin}
                                disabled={isLoading}
                                activeOpacity={0.85}
                            >
                                {isLoading ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <>
                                        <Text style={styles.loginBtnText}>LOGIN</Text>
                                        <MaterialCommunityIcons
                                            name="arrow-right"
                                            size={19}
                                            color="#FFFFFF"
                                        />
                                    </>
                                )}
                            </TouchableOpacity>

                            <View style={styles.securityNote}>
                                <MaterialCommunityIcons
                                    name="shield-lock-outline"
                                    size={14}
                                    color="#64748B"
                                />
                                <Text style={styles.securityNoteText}>
                                    Protected with device-verified authentication
                                </Text>
                            </View>
                        </Animated.View>
                    </ScrollView>
                </KeyboardAvoidingView>

                {/* Warning / Error Dialog Modal */}
                <Modal
                    visible={errorModalVisible}
                    transparent={true}
                    animationType="fade"
                    onRequestClose={() => setErrorModalVisible(false)}
                >
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalContent}>
                            <View
                                style={
                                    modalVariant === 'warning'
                                        ? styles.warningIconCircle
                                        : styles.errorIconCircle
                                }
                            >
                                <MaterialCommunityIcons
                                    name={
                                        modalVariant === 'warning'
                                            ? 'shield-alert-outline'
                                            : 'alert-circle-outline'
                                    }
                                    size={34}
                                    color={modalVariant === 'warning' ? '#D97706' : '#DC2626'}
                                />
                            </View>
                            <Text style={styles.modalTitle}>{errorTitle}</Text>
                            <Text style={styles.modalMessage}>{errorMessage}</Text>
                            <TouchableOpacity
                                style={[
                                    styles.modalButton,
                                    modalVariant === 'warning' && styles.warningModalButton,
                                ]}
                                onPress={() => setErrorModalVisible(false)}
                                activeOpacity={0.85}
                            >
                                <Text style={styles.modalButtonText}>
                                    {modalVariant === 'warning' ? 'Okay, Got It' : 'Try Again'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>
            </View>
        </TouchableWithoutFeedback>
    );
};

export default Login;
