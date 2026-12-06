import { StyleSheet, Dimensions, Platform } from 'react-native';

const { width } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1A0C38',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },

  /* ── Mandala Canvas Wrapper ─────────────────────────────────────────── */
  topRangoliWrapper: {
    position: 'absolute',
    top: -(width * 0.45),
    left: -(width * 0.40),
    width: width * 1.8,
    height: width * 1.6,
    alignItems: 'center',
    justifyContent: 'center',
  },

  mandalaCircleContainer: {
    width: width * 1.8,
    height: width * 1.8,
    borderRadius: (width * 1.8) / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },

  rangoliCenterLogoWrap: {
    position: 'absolute',
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
  },

  rangoliCenterHalo: {
    position: 'absolute',
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1.5,
    borderColor: 'rgba(229, 193, 88, 0.78)',
    backgroundColor: 'rgba(124, 58, 237, 0.24)',
  },

  rangoliCenterBadge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1A0C38',
    shadowColor: '#E5C158',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.48,
    shadowRadius: 12,
    elevation: 10,
  },

  /* ── Content Overlay Area ────────────────────────────────────────────── */
  contentWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    width: '100%',
    zIndex: 10,
    marginTop: width * 0.48,
  },

  brandHeader: {
    alignItems: 'center',
  },

  brandTitleText: {
    fontSize: 32,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.5,
    lineHeight: 42,
    fontFamily: Platform.OS === 'android' ? 'Roboto-Black' : 'System',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 12,
  },

  taglineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 24,
    gap: 8,
  },

  taglineText: {
    fontSize: 14,
    color: '#FFD54F',
    fontWeight: '700',
    letterSpacing: 0.8,
    fontStyle: 'normal',
  },

  taglineDot: {
    fontSize: 12,
    color: '#FFD54F',
    opacity: 0.8,
  },

  /* ── Bottom Brand Footer ───────────────────────────────────────────── */
  bottomFooter: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 52 : 38,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },

  brandLogoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  brandLogoText: {
    fontSize: 36,
    fontWeight: '400',
    color: '#FFFFFF',
    letterSpacing: -1.5,
    fontFamily: Platform.OS === 'android' ? 'sans-serif-light' : 'System',
  },

  miniStar: {
    marginLeft: -2,
    marginTop: -16,
  },

  brandLogoGold: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFD54F',
    letterSpacing: 3,
    marginTop: -4,
    textAlign: 'center',
  },
});

export default styles;