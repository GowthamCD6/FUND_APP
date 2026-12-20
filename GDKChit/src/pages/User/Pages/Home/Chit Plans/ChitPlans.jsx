import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Image,
  StatusBar,
  Animated,
  Easing,
  InteractionManager,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Svg, { Path, Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import LottieView from 'lottie-react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getCloudinaryAsset } from '../../../../../utils/cloudinaryAssetHelper';
import { useLanguage } from '../../../../../utils/LanguageContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const PLANS = [
  {
    id: 1,
    shortLabel: '₹1L',
    name: '1 Lakh Chit',
    tag: 'Popular',
    amount: '₹1,00,000',
    monthly: '₹5,000',
    duration: '20 Months',
    months: '20',
    members: '20',
    estPayout: '₹95,000',
    commission: '₹5,000',
    payoutPct: 95,
    accent: '#D97706',
    gradient: ['#C2710A', '#9A5406'],
    lottie: require('../../../../../animation/UserHome/1LAkhLotte.json'),
    summary: 'Low-commitment entry tier for consistent monthly savings.',
    suitableFor: [
      { label: 'First-time subscribers', icon: 'account-check-outline' },
      { label: 'Small business cashflow', icon: 'storefront-outline' },
      { label: 'Emergency reserve', icon: 'shield-outline' },
      { label: 'Short-term milestones', icon: 'calendar-check-outline' },
    ],
    advantages: [
      {
        title: 'Accessible Monthly Due',
        desc: 'Manageable ₹5,000 base subscription designed for steady, uninterrupted participation.',
      },
      {
        title: 'Early Liquidity Access',
        desc: 'Bid in any monthly auction to raise lump-sum funds ahead of maturity when needed.',
      },
      {
        title: 'Dividend Savings',
        desc: 'Auction discounts are distributed equally, lowering your effective monthly outflow.',
      },
      {
        title: 'Digital Passbook Tracking',
        desc: 'Every payment, dividend credit, and auction outcome is recorded transparently.',
      },
    ],
  },
  {
    id: 2,
    shortLabel: '₹2L',
    name: '2 Lakh Chit',
    tag: 'Best Value',
    amount: '₹2,00,000',
    monthly: '₹10,000',
    duration: '20 Months',
    months: '20',
    members: '20',
    estPayout: '₹1,90,000',
    commission: '₹10,000',
    payoutPct: 95,
    accent: '#0F766E',
    gradient: ['#0F766E', '#115E59'],
    lottie: require('../../../../../animation/UserHome/2LakhLotte.json'),
    summary: 'Balanced tier suited for planned expenses and business growth.',
    suitableFor: [
      { label: 'Business expansion', icon: 'chart-line' },
      { label: 'Home improvement', icon: 'home-outline' },
      { label: 'Vehicle purchase', icon: 'car-outline' },
      { label: 'Education planning', icon: 'school-outline' },
    ],
    advantages: [
      {
        title: 'Balanced Contribution',
        desc: '₹10,000 monthly installment builds a meaningful ₹2,00,000 pool within 20 months.',
      },
      {
        title: 'Stronger Dividend Pool',
        desc: 'Higher chit value yields larger per-member dividend shares during active auctions.',
      },
      {
        title: 'Flexible Utilization',
        desc: 'No end-use restriction on prize payouts—deploy funds toward personal or business needs.',
      },
      {
        title: 'Structured 20-Month Tenure',
        desc: 'Predictable monthly cycle aligned with annual household and business budgeting.',
      },
    ],
  },
  {
    id: 3,
    shortLabel: '₹3L',
    name: '3 Lakh Chit',
    tag: 'Trending',
    amount: '₹3,00,000',
    monthly: '₹15,000',
    duration: '20 Months',
    months: '20',
    members: '20',
    estPayout: '₹2,85,000',
    commission: '₹15,000',
    payoutPct: 95,
    accent: '#6D28D9',
    gradient: ['#6D28D9', '#4C1D95'],
    lottie: require('../../../../../animation/UserHome/3LakhLotte.json'),
    summary: 'Substantial capital pool built for larger commitments.',
    suitableFor: [
      { label: 'Working capital', icon: 'briefcase-outline' },
      { label: 'Property deposits', icon: 'office-building-outline' },
      { label: 'Equipment upgrades', icon: 'wrench-outline' },
      { label: 'Family functions', icon: 'account-group-outline' },
    ],
    advantages: [
      {
        title: 'Meaningful Capital Access',
        desc: 'Mobilize up to ₹2,85,000 net payout without lengthy loan approval cycles.',
      },
      {
        title: 'Compounded Value via Dividends',
        desc: 'Non-prized subscribers capture monthly dividend reductions over the full 20-month run.',
      },
      {
        title: 'Verified Group Strength',
        desc: 'Strictly 20-member group structure ensures timely collections and consistent auctions.',
      },
      {
        title: 'Complete Statement History',
        desc: 'View month-wise dues, winning bids, and net payout calculations in real time.',
      },
    ],
  },
  {
    id: 4,
    shortLabel: '₹5L',
    name: '5 Lakh Chit',
    tag: 'Premium',
    amount: '₹5,00,000',
    monthly: '₹25,000',
    duration: '20 Months',
    months: '20',
    members: '20',
    estPayout: '₹4,75,000',
    commission: '₹25,000',
    payoutPct: 95,
    accent: '#BE185D',
    gradient: ['#BE185D', '#831843'],
    lottie: require('../../../../../animation/UserHome/5LakhLotte.json'),
    summary: 'High-value group for major capital planning and wealth accumulation.',
    suitableFor: [
      { label: 'Real estate downpayment', icon: 'home-city-outline' },
      { label: 'Commercial inventory', icon: 'warehouse' },
      { label: 'Large capital projects', icon: 'domain' },
      { label: 'Long-term wealth', icon: 'bank-outline' },
    ],
    advantages: [
      {
        title: 'Highest Prize Value',
        desc: 'Single-cycle access to ₹4,75,000 estimated net payout for high-priority outlays.',
      },
      {
        title: 'Lower Cost vs. Unsecured Loans',
        desc: 'Borrow from your own group pool with foreman commission capped at 5%.',
      },
      {
        title: 'Dedicated Documentation Support',
        desc: 'Streamlined verification and disbursement guidance for every prized member.',
      },
      {
        title: 'Full Auction Transparency',
        desc: 'Live bid history and settlement figures remain auditable throughout the tenure.',
      },
    ],
  },
];

const CYCLE_STAGES = [
  {
    step: '1',
    period: 'Month 1',
    title: 'Group Launch',
    desc: 'All 20 subscribers pay the base due to initiate the group ledger.',
  },
  {
    step: '2',
    period: 'Months 2–19',
    title: 'Monthly Auctions',
    desc: 'Lowest net bid wins the prize; auction discount reduces next due for all.',
  },
  {
    step: '3',
    period: 'Month 20',
    title: 'Group Maturity',
    desc: 'Final subscriber receives the full pool less foreman commission and closes.',
  },
];

const GOVERNANCE_ITEMS = [
  {
    icon: 'file-document-check-outline',
    title: 'Regulatory Compliance',
    desc: 'Administered under Chit Funds Act guidelines with documented monthly minutes.',
  },
  {
    icon: 'scale-balance',
    title: 'Equitable Dividend Sharing',
    desc: 'Every auction discount is divided evenly across all 20 subscribers.',
  },
  {
    icon: 'lock-check-outline',
    title: 'Digital Recordkeeping',
    desc: 'Installment receipts, bid outcomes, and payout schedules stay accessible anytime.',
  },
];

const SWITCHER_MARGIN = 16;
const SWITCHER_PADDING = 4;
const SWITCHER_INNER_WIDTH = SCREEN_WIDTH - SWITCHER_MARGIN * 2 - SWITCHER_PADDING * 2;
const TAB_WIDTH = SWITCHER_INNER_WIDTH / PLANS.length;

const HeroOverlay = React.memo(() => (
  <Svg
    style={StyleSheet.absoluteFill}
    viewBox="0 0 360 220"
    preserveAspectRatio="none"
    pointerEvents="none"
  >
    <Defs>
      <SvgLinearGradient id="heroSheen" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.12" />
        <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0.02" />
        <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
      </SvgLinearGradient>
    </Defs>
    <Path d="M-20,0 L190,0 L90,220 L-20,220 Z" fill="url(#heroSheen)" />
    <Circle cx="335" cy="12" r="78" fill="#FFFFFF" fillOpacity="0.06" />
    <Circle cx="348" cy="200" r="44" fill="#FFFFFF" fillOpacity="0.04" />
  </Svg>
));

const PlanPage = React.memo(({
  plan,
  bottomPad,
  cardScale,
  cardOpacity,
  showLottie,
  onSelectPlan,
}) => (
  <ScrollView
    showsVerticalScrollIndicator={false}
    contentContainerStyle={[
      styles.scrollContent,
      { paddingBottom: bottomPad },
    ]}
  >
    {/* Hero Card */}
    <Animated.View
      style={{
        transform: [{ scale: cardScale }],
        opacity: cardOpacity,
      }}
    >
      <LinearGradient
        colors={plan.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <HeroOverlay />

        <View style={styles.heroHeaderRow}>
          <Text style={styles.heroName}>{plan.name}</Text>
          <View style={styles.heroTag}>
            <Text style={styles.heroTagText}>{plan.tag}</Text>
          </View>
        </View>

        <View style={styles.heroBodyRow}>
          <View style={styles.heroValueBlock}>
            <Text style={styles.heroCaption}>CHIT VALUE</Text>
            <Text style={styles.heroAmount}>{plan.amount}</Text>
            <Text style={styles.heroSummary} numberOfLines={2}>
              {plan.summary}
            </Text>
          </View>
          <View style={styles.heroAnimation}>
            {showLottie && (
              <LottieView
                source={plan.lottie}
                autoPlay
                loop
                cacheComposition={true}
                renderMode="HARDWARE"
                style={styles.lottie}
                resizeMode="contain"
              />
            )}
          </View>
        </View>

        <View style={styles.heroMetricsBar}>
          <View style={styles.heroMetric}>
            <Text style={styles.heroMetricValue}>{plan.monthly}</Text>
            <Text style={styles.heroMetricLabel}>Monthly Due</Text>
          </View>
          <View style={styles.heroMetricDivider} />
          <View style={styles.heroMetric}>
            <Text style={styles.heroMetricValue}>{plan.months} Months</Text>
            <Text style={styles.heroMetricLabel}>Tenure</Text>
          </View>
          <View style={styles.heroMetricDivider} />
          <View style={styles.heroMetric}>
            <Text style={styles.heroMetricValue}>{plan.members}</Text>
            <Text style={styles.heroMetricLabel}>Subscribers</Text>
          </View>
        </View>
      </LinearGradient>
    </Animated.View>

    {/* Key Payout Summary (Clean 2-Column Card, no side line) */}
    <View style={styles.summaryCard}>
      <View style={styles.summaryCol}>
        <Text style={styles.summaryLabel}>Est. Prize Payout</Text>
        <Text style={styles.summaryValue}>{plan.estPayout}</Text>
        <Text style={styles.summarySub}>Net after commission</Text>
      </View>
      <View style={styles.summaryDivider} />
      <View style={styles.summaryCol}>
        <Text style={styles.summaryLabel}>Max Foreman Fee</Text>
        <Text style={styles.summaryValue}>{plan.commission}</Text>
        <Text style={styles.summarySub}>5% statutory cap</Text>
      </View>
    </View>

    {/* Payment Breakdown */}
    <View style={styles.section}>
      <Text style={styles.sectionHeading}>Payment Breakdown</Text>
      <View style={styles.surfaceCard}>
        <View style={styles.ratioBlock}>
          <View style={styles.ratioHeader}>
            <Text style={styles.ratioTitle}>Value Distribution</Text>
            <Text style={styles.ratioMeta}>
              {plan.payoutPct}% Payout · {100 - plan.payoutPct}% Fee
            </Text>
          </View>
          <View style={styles.ratioTrack}>
            <View
              style={[
                styles.ratioFill,
                {
                  width: `${plan.payoutPct}%`,
                  backgroundColor: plan.accent,
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.kvRow}>
          <Text style={styles.kvKey}>Monthly Subscription</Text>
          <Text style={styles.kvValue}>{plan.monthly}</Text>
        </View>
        <View style={styles.divider} />

        <View style={styles.kvRow}>
          <Text style={styles.kvKey}>Installments</Text>
          <Text style={styles.kvValue}>{plan.months} Months</Text>
        </View>
        <View style={styles.divider} />

        <View style={styles.kvRow}>
          <Text style={styles.kvKey}>Group Strength</Text>
          <Text style={styles.kvValue}>{plan.members} Subscribers</Text>
        </View>
        <View style={styles.divider} />

        <View style={styles.kvRow}>
          <Text style={styles.kvKey}>Foreman Commission (Max)</Text>
          <Text style={styles.kvValue}>{plan.commission}</Text>
        </View>

        <View style={styles.totalFooter}>
          <View>
            <Text style={styles.totalLabel}>Total Chit Value</Text>
            <Text style={styles.totalHint}>
              {plan.monthly} × {plan.months} installments
            </Text>
          </View>
          <Text style={styles.totalAmount}>{plan.amount}</Text>
        </View>
      </View>
    </View>

    {/* Cycle Structure */}
    <View style={styles.section}>
      <Text style={styles.sectionHeading}>How the 20-Month Cycle Works</Text>
      <View style={styles.surfaceCard}>
        {CYCLE_STAGES.map((stage, sIdx) => (
          <View key={stage.step} style={styles.stageRow}>
            <View style={styles.stageRail}>
              <View style={styles.stageCircle}>
                <Text style={styles.stageCircleText}>{stage.step}</Text>
              </View>
              {sIdx < CYCLE_STAGES.length - 1 && (
                <View style={styles.stageConnector} />
              )}
            </View>
            <View
              style={[
                styles.stageContent,
                sIdx < CYCLE_STAGES.length - 1 && styles.stageContentSpacing,
              ]}
            >
              <View style={styles.stageTitleRow}>
                <Text style={styles.stageTitle}>{stage.title}</Text>
                <Text style={styles.stagePeriod}>{stage.period}</Text>
              </View>
              <Text style={styles.stageDesc}>{stage.desc}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>

    {/* Suitable For */}
    <View style={styles.section}>
      <Text style={styles.sectionHeading}>Suitable For</Text>
      <View style={styles.suitableGrid}>
        {plan.suitableFor.map((item, i) => (
          <View key={i} style={styles.suitableTile}>
            <View style={styles.suitableIconBox}>
              <MaterialCommunityIcons
                name={item.icon}
                size={19}
                color="#411E73"
              />
            </View>
            <Text style={styles.suitableLabel}>{item.label}</Text>
          </View>
        ))}
      </View>
    </View>

    {/* Key Advantages */}
    <View style={styles.section}>
      <Text style={styles.sectionHeading}>Key Advantages</Text>
      <View style={styles.listCard}>
        {plan.advantages.map((item, i) => (
          <View
            key={i}
            style={[
              styles.advRow,
              i < plan.advantages.length - 1 && styles.rowBorder,
            ]}
          >
            <Text style={styles.advTitle}>{item.title}</Text>
            <Text style={styles.advDesc}>{item.desc}</Text>
          </View>
        ))}
      </View>
    </View>

    {/* Compare Plans Table (no side line on active row) */}
    <View style={styles.section}>
      <View style={styles.sectionHeadingRow}>
        <Text style={styles.sectionHeadingInline}>Compare Plans</Text>
        <Text style={styles.sectionActionHint}>Select to switch</Text>
      </View>
      <View style={styles.listCard}>
        <View style={styles.tableHead}>
          <Text style={[styles.tableHeadCell, { flex: 1.15 }]}>Chit Value</Text>
          <Text style={[styles.tableHeadCell, styles.alignRight, { flex: 1 }]}>
            Monthly
          </Text>
          <Text style={[styles.tableHeadCell, styles.alignRight, { flex: 1.1 }]}>
            Est. Payout
          </Text>
        </View>
        {PLANS.map((p, pIdx) => {
          const isSelected = p.id === plan.id;
          return (
            <TouchableOpacity
              key={p.id}
              activeOpacity={0.7}
              onPress={() => onSelectPlan(pIdx)}
              style={[
                styles.tableRow,
                pIdx < PLANS.length - 1 && styles.rowBorder,
                isSelected && styles.tableRowActive,
              ]}
            >
              <View style={[styles.tablePlanCol, { flex: 1.15 }]}>
                <Text
                  style={[
                    styles.tablePlanText,
                    isSelected && styles.tableTextActive,
                  ]}
                >
                  {p.amount}
                </Text>
              </View>
              <Text
                style={[
                  styles.tableCell,
                  styles.alignRight,
                  { flex: 1 },
                  isSelected && styles.tableTextActive,
                ]}
              >
                {p.monthly}
              </Text>
              <Text
                style={[
                  styles.tableCell,
                  styles.tablePayoutCell,
                  styles.alignRight,
                  { flex: 1.1 },
                  isSelected && styles.tableTextActive,
                ]}
              >
                {p.estPayout}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>

    {/* Governance & Assurance */}
    <View style={styles.section}>
      <Text style={styles.sectionHeading}>Governance & Assurance</Text>
      <View style={styles.listCard}>
        {GOVERNANCE_ITEMS.map((item, i) => (
          <View
            key={i}
            style={[
              styles.govRow,
              i < GOVERNANCE_ITEMS.length - 1 && styles.rowBorder,
            ]}
          >
            <View style={styles.govIconBox}>
              <MaterialCommunityIcons
                name={item.icon}
                size={19}
                color="#411E73"
              />
            </View>
            <View style={styles.govBody}>
              <Text style={styles.govTitle}>{item.title}</Text>
              <Text style={styles.govDesc}>{item.desc}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>

    {/* Regulatory Disclosure */}
    <Text style={styles.disclosure}>
      Illustrative figures reflect a 5% maximum foreman commission. Effective
      monthly installments vary each month based on the winning auction discount
      and equal dividend distribution among subscribers.
    </Text>
  </ScrollView>
));

const ChitPlans = ({ onClose, initialPlanIndex = 0, navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();
  const resolvedInitial = route?.params?.initialPlanIndex ?? initialPlanIndex ?? 0;
  const safeInitial = Math.max(0, Math.min(resolvedInitial, PLANS.length - 1));
  const handleClose = onClose || (() => navigation?.goBack());
  const [currentPlan, setCurrentPlan] = useState(safeInitial);
  const [isReady, setIsReady] = useState(false);
  const scrollViewRef = useRef(null);
  const scrollX = useRef(new Animated.Value(safeInitial * SCREEN_WIDTH)).current;
  const goldenFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let pulseLoop;
    const interactionTask = InteractionManager.runAfterInteractions(() => {
      setIsReady(true);
      pulseLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(goldenFade, {
            toValue: 1,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(350),
          Animated.timing(goldenFade, {
            toValue: 0,
            duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(350),
        ])
      );
      pulseLoop.start();
    });

    return () => {
      interactionTask.cancel();
      if (pulseLoop) {
        pulseLoop.stop();
      }
    };
  }, [goldenFade]);

  const indicatorTranslateX = scrollX.interpolate({
    inputRange: PLANS.map((_, i) => i * SCREEN_WIDTH),
    outputRange: PLANS.map((_, i) => i * TAB_WIDTH),
    extrapolate: 'clamp',
  });

  const handleMomentumEnd = (event) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    if (index >= 0 && index < PLANS.length && index !== currentPlan) {
      setCurrentPlan(index);
    }
  };

  const scrollToPlan = (index) => {
    const clamped = Math.max(0, Math.min(index, PLANS.length - 1));
    setCurrentPlan(clamped);
    scrollViewRef.current?.scrollTo({
      x: clamped * SCREEN_WIDTH,
      animated: true,
    });
  };

  useEffect(() => {
    setCurrentPlan(safeInitial);
    scrollX.setValue(safeInitial * SCREEN_WIDTH);
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollTo({
        x: safeInitial * SCREEN_WIDTH,
        animated: false,
      });
    });
  }, [safeInitial, scrollX]);

  const activePlan = PLANS[currentPlan];

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#411E73" translucent={true} />

      {/* Brand Header */}
      <View style={[styles.headerBand, { paddingTop: insets.top }]}>
        <Image
          source={getCloudinaryAsset('ZoomRangoli.png', require('../../../../../assets/UserHomePage/ZoomRangoli.png'))}
          style={styles.rangoliWatermark}
          resizeMode="cover"
          pointerEvents="none"
        />
        <Animated.Image
          source={getCloudinaryAsset('ZoomGoldenRangoli.png', require('../../../../../assets/UserHomePage/ZoomGoldenRangoli.png'))}
          style={[
            styles.rangoliWatermark,
            {
              tintColor: '#FFD700',
              opacity: goldenFade.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 0.36],
              }),
            },
          ]}
          resizeMode="cover"
          pointerEvents="none"
        />

        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={handleClose}
            activeOpacity={0.7}
            style={styles.backBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <MaterialCommunityIcons name="arrow-left" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>{t('Chit Plans')}</Text>
          <Text style={styles.counterLabel}>
            {currentPlan + 1} of {PLANS.length}
          </Text>
        </View>

        {/* Animated Segmented Control */}
        <View style={styles.segmentedControl}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.segmentedThumb,
              {
                width: TAB_WIDTH,
                transform: [{ translateX: indicatorTranslateX }],
              },
            ]}
          />
          {PLANS.map((item, idx) => {
            const isActive = idx === currentPlan;
            return (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.85}
                onPress={() => scrollToPlan(idx)}
                style={styles.segmentedTab}
              >
                <Text
                  style={[
                    styles.segmentedTabText,
                    isActive && styles.segmentedTabTextActive,
                  ]}
                >
                  {item.shortLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Main Content Sheet */}
      <View style={styles.sheet}>
        <Animated.ScrollView
          ref={scrollViewRef}
          horizontal
          pagingEnabled
          contentOffset={{ x: safeInitial * SCREEN_WIDTH, y: 0 }}
          showsHorizontalScrollIndicator={false}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { x: scrollX } } }],
            { useNativeDriver: true }
          )}
          onMomentumScrollEnd={handleMomentumEnd}
          scrollEventThrottle={16}
          decelerationRate="fast"
          snapToInterval={SCREEN_WIDTH}
          snapToAlignment="center"
        >
          {PLANS.map((plan, idx) => {
            const inputRange = [
              (idx - 1) * SCREEN_WIDTH,
              idx * SCREEN_WIDTH,
              (idx + 1) * SCREEN_WIDTH,
            ];
            const cardScale = scrollX.interpolate({
              inputRange,
              outputRange: [0.95, 1, 0.95],
              extrapolate: 'clamp',
            });
            const cardOpacity = scrollX.interpolate({
              inputRange,
              outputRange: [0.85, 1, 0.85],
              extrapolate: 'clamp',
            });
            const shouldMountPage = isReady || idx === safeInitial;

            return (
              <View key={plan.id} style={styles.page}>
                {shouldMountPage && (
                  <PlanPage
                    plan={plan}
                    bottomPad={104 + Math.max(insets.bottom, 0)}
                    cardScale={cardScale}
                    cardOpacity={cardOpacity}
                    showLottie={isReady && idx === currentPlan}
                    onSelectPlan={scrollToPlan}
                  />
                )}
              </View>
            );
          })}
        </Animated.ScrollView>

        {/* Sticky Bottom Footer with SafeAreaView */}
        <SafeAreaView edges={['bottom']} style={styles.footerSafeArea}>
          <View style={styles.stickyFooter}>
            <View style={styles.footerInfo}>
              <View style={styles.footerMetaRow}>
                <Text style={styles.footerName}>{activePlan.name}</Text>
                <View style={styles.footerInlineDots}>
                  {PLANS.map((p, i) => (
                    <View
                      key={p.id}
                      style={[
                        styles.dot,
                        i === currentPlan && styles.dotActive,
                      ]}
                    />
                  ))}
                </View>
              </View>
              <View style={styles.footerFigureRow}>
                <Text style={styles.footerAmount}>{activePlan.amount}</Text>
                <Text style={styles.footerMonthly}>· {activePlan.monthly}/mo</Text>
              </View>
            </View>

            <View style={styles.footerActions}>
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={currentPlan === 0}
                onPress={() => scrollToPlan(currentPlan - 1)}
                style={[
                  styles.footerPrevBtn,
                  currentPlan === 0 && styles.footerPrevBtnDisabled,
                ]}
              >
                <MaterialCommunityIcons
                  name="chevron-left"
                  size={20}
                  color={currentPlan === 0 ? '#CBD5E1' : '#334155'}
                />
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  if (currentPlan < PLANS.length - 1) {
                    scrollToPlan(currentPlan + 1);
                  } else {
                    handleClose();
                  }
                }}
                style={styles.footerNextBtn}
              >
                <Text style={styles.footerNextText}>
                  {currentPlan < PLANS.length - 1 ? 'Next Plan' : 'Done'}
                </Text>
                <MaterialCommunityIcons
                  name={currentPlan < PLANS.length - 1 ? 'arrow-right' : 'check'}
                  size={16}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#411E73',
  },

  // Header
  headerBand: {
    backgroundColor: '#411E73',
    paddingBottom: 42,
    overflow: 'hidden',
    position: 'relative',
  },
  rangoliWatermark: {
    position: 'absolute',
    top: -(SCREEN_WIDTH * 0.42),
    left: -(SCREEN_WIDTH * 0.42),
    width: SCREEN_WIDTH * 0.95,
    height: SCREEN_WIDTH * 0.95,
    opacity: 0.07,
    tintColor: '#FFFFFF',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -6,
    marginRight: 8,
  },
  topBarTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  counterLabel: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },

  // Segmented Control
  segmentedControl: {
    flexDirection: 'row',
    marginHorizontal: SWITCHER_MARGIN,
    marginTop: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 12,
    padding: SWITCHER_PADDING,
    position: 'relative',
  },
  segmentedThumb: {
    position: 'absolute',
    top: SWITCHER_PADDING,
    bottom: SWITCHER_PADDING,
    left: SWITCHER_PADDING,
    backgroundColor: '#FFFFFF',
    borderRadius: 9,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  segmentedTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    zIndex: 1,
  },
  segmentedTabText: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  segmentedTabTextActive: {
    color: '#411E73',
    fontWeight: '800',
  },

  // Main Sheet
  sheet: {
    flex: 1,
    backgroundColor: '#F7F8FA',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginTop: -24,
    overflow: 'hidden',
  },
  page: {
    width: SCREEN_WIDTH,
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 18,
  },

  // Hero Card
  heroCard: {
    borderRadius: 20,
    padding: 20,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  heroName: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  heroTag: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  heroTagText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  heroBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  heroValueBlock: {
    flex: 1,
    paddingRight: 8,
  },
  heroCaption: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 3,
  },
  heroAmount: {
    color: '#FFFFFF',
    fontSize: 33,
    fontWeight: '800',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
    marginBottom: 5,
  },
  heroSummary: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 12.5,
    lineHeight: 17.5,
    fontWeight: '400',
  },
  heroAnimation: {
    width: 84,
    height: 84,
    marginRight: -4,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  lottie: {
    position: 'absolute',
    width: 124,
    height: 124,
  },
  heroMetricsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.13)',
    borderRadius: 12,
    paddingVertical: 11,
  },
  heroMetric: {
    flex: 1,
    alignItems: 'center',
  },
  heroMetricValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  heroMetricLabel: {
    color: 'rgba(255, 255, 255, 0.76)',
    fontSize: 10.5,
    fontWeight: '500',
    marginTop: 2,
  },
  heroMetricDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },

  // 2-Column Summary Card
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 15,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'flex-start',
  },
  summaryDivider: {
    width: 1,
    height: 44,
    backgroundColor: '#E5E7EB',
    marginHorizontal: 16,
  },
  summaryLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 3,
  },
  summaryValue: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  summarySub: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
    fontWeight: '500',
  },

  // Sections
  section: {
    marginBottom: 20,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.1,
    marginBottom: 10,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 10,
  },
  sectionHeadingInline: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    letterSpacing: -0.1,
  },
  sectionActionHint: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },

  // Cards
  surfaceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
  },
  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },

  // Breakdown Card
  ratioBlock: {
    marginBottom: 14,
  },
  ratioHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  ratioTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  ratioMeta: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    fontVariant: ['tabular-nums'],
  },
  ratioTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  ratioFill: {
    height: '100%',
    borderRadius: 999,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
  },
  kvKey: {
    fontSize: 13.5,
    color: '#475569',
    fontWeight: '400',
  },
  kvValue: {
    fontSize: 13.5,
    color: '#0F172A',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  totalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 14,
    marginHorizontal: -16,
    marginBottom: -16,
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  totalLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  totalHint: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  totalAmount: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },

  // Vertical Cycle Timeline
  stageRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  stageRail: {
    width: 28,
    alignItems: 'center',
    marginRight: 12,
  },
  stageCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F4F2F8',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stageCircleText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#411E73',
  },
  stageConnector: {
    flex: 1,
    width: 1.5,
    backgroundColor: '#E2E8F0',
    marginVertical: 4,
  },
  stageContent: {
    flex: 1,
    paddingTop: 1,
  },
  stageContentSpacing: {
    paddingBottom: 16,
  },
  stageTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  stageTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  stagePeriod: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  stageDesc: {
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
  },

  // Suitable For Grid
  suitableGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  suitableTile: {
    width: '48.3%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  suitableIconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#F4F2F8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  suitableLabel: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#1E293B',
    lineHeight: 16.5,
  },

  // Advantages List
  advRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  advTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 3,
  },
  advDesc: {
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
  },

  // Compare Table
  tableHead: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tableHeadCell: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
  },
  tableRowActive: {
    backgroundColor: '#F4F2F8',
  },
  tablePlanCol: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tablePlanText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1E293B',
    fontVariant: ['tabular-nums'],
  },
  tableCell: {
    fontSize: 13,
    fontWeight: '500',
    color: '#475569',
    fontVariant: ['tabular-nums'],
  },
  tablePayoutCell: {
    fontWeight: '600',
    color: '#0F172A',
  },
  tableTextActive: {
    color: '#411E73',
    fontWeight: '800',
  },
  alignRight: {
    textAlign: 'right',
  },

  // Governance List
  govRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  govIconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#F4F2F8',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 1,
  },
  govBody: {
    flex: 1,
  },
  govTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 2,
  },
  govDesc: {
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
  },

  // Disclosure
  disclosure: {
    fontSize: 11.5,
    color: '#94A3B8',
    lineHeight: 17,
    paddingHorizontal: 4,
    marginTop: 2,
    marginBottom: 8,
  },

  // Sticky Footer
  footerSafeArea: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 10,
  },
  stickyFooter: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerInfo: {
    flex: 1,
    paddingRight: 12,
  },
  footerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  footerName: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  footerInlineDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  footerFigureRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  footerAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  footerMonthly: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
    fontVariant: ['tabular-nums'],
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footerPrevBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerPrevBtnDisabled: {
    backgroundColor: '#F8FAFC',
    borderColor: '#F1F5F9',
  },
  footerNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#411E73',
  },
  footerNextText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#CBD5E1',
  },
  dotActive: {
    width: 12,
    backgroundColor: '#411E73',
  },
});

export default ChitPlans;
