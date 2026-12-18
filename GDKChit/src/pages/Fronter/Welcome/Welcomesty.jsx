import { StyleSheet, Dimensions } from 'react-native';

const { width } = Dimensions.get('window');

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  container: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
  },

  // Top Royal Purple Brand Header (matches Login, Home & ChitPlans)
  headerBand: {
    backgroundColor: '#411E73',
    paddingHorizontal: 24,
    paddingBottom: 56,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  rangoliWatermark: {
    position: 'absolute',
    top: -(width * 0.34),
    right: -(width * 0.36),
    width: width * 0.9,
    height: width * 0.9,
    opacity: 0.08,
    tintColor: '#FFFFFF',
  },
  headerGlowCircle: {
    position: 'absolute',
    left: -50,
    bottom: -40,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  logoFrame: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.38)',
    marginBottom: 14,
  },
  logo: {
    width: 54,
    height: 54,
    borderRadius: 27,
  },
  titleTamil: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 4,
  },
  titleBrand: {
    color: '#FDE68A',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 3.2,
    textAlign: 'center',
  },

  // Curved White Content Sheet
  contentSheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginTop: -28,
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 24,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lottieWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  lottie: {
    width: 260,
    height: 240,
    backgroundColor: 'transparent',
  },
  mainText: {
    color: '#0F172A',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    color: '#64748B',
    fontSize: 14.5,
    fontWeight: '500',
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 300,
    marginBottom: 28,
  },
  btn: {
    width: '100%',
    maxWidth: 360,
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
  btnText: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: 1,
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 20,
  },
  trustText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
});

export default styles;
