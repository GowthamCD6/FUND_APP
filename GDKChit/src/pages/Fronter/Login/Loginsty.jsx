import { StyleSheet, Dimensions } from 'react-native';

const { width } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardAvoidingView: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContainer: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
  },

  // Top Royal Purple Brand Header (matches Home & ChitPlans)
  headerBand: {
    backgroundColor: '#411E73',
    paddingHorizontal: 24,
    paddingBottom: 46,
    overflow: 'hidden',
    position: 'relative',
  },
  rangoliWatermark: {
    position: 'absolute',
    top: -(width * 0.36),
    right: -(width * 0.38),
    width: width * 0.9,
    height: width * 0.9,
    opacity: 0.08,
    tintColor: '#FFFFFF',
  },
  headerGlowCircle: {
    position: 'absolute',
    left: -50,
    bottom: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
  },
  logoFrame: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  brandLogo: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  brandName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  heroSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    lineHeight: 20,
    fontWeight: '400',
    maxWidth: '92%',
  },

  // Curved White Content Sheet
  formSheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginTop: -26,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 24,
  },
  illustrationWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },

  // Inputs
  inputGroup: {
    gap: 14,
  },
  inputWrapper: {
    position: 'relative',
  },
  inputIconWrap: {
    position: 'absolute',
    left: 14,
    top: 24,
    zIndex: 10,
    backgroundColor: 'transparent',
  },
  input: {
    backgroundColor: '#FFFFFF',
    paddingLeft: 38,
    fontSize: 15,
    height: 54,
  },
  inputPassword: {
    backgroundColor: '#FFFFFF',
    paddingLeft: 38,
    paddingRight: 44,
    fontSize: 15,
    height: 54,
  },
  eyeButton: {
    position: 'absolute',
    right: 10,
    top: 16,
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
    backgroundColor: '#F4F2F8',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    marginTop: -9,
    marginLeft: 4,
    fontWeight: '500',
  },

  // Privacy Policy Consent
  policySection: {
    marginTop: 18,
    marginBottom: 22,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginRight: 11,
  },
  checkboxChecked: {
    backgroundColor: '#411E73',
    borderColor: '#411E73',
  },
  checkboxError: {
    borderColor: '#DC2626',
  },
  checkboxText: {
    fontSize: 13.5,
    fontWeight: '500',
    color: '#475569',
    flex: 1,
    lineHeight: 20,
  },
  linkText: {
    color: '#411E73',
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  policyErrorText: {
    color: '#DC2626',
    fontSize: 12,
    marginTop: 6,
    marginLeft: 33,
    fontWeight: '500',
  },

  // Primary Login Button
  loginBtn: {
    width: '100%',
    height: 54,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#411E73',
    borderRadius: 14,
    shadowColor: '#411E73',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 5,
  },
  loginBtnDisabled: {
    opacity: 0.72,
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: 1,
  },

  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
  },
  securityNoteText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },

  // Modal Dialog Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalContent: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 10,
  },
  errorIconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  warningIconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  modalButton: {
    width: '100%',
    height: 48,
    backgroundColor: '#411E73',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  warningModalButton: {
    backgroundColor: '#D97706',
  },
  modalButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});

export default styles;
