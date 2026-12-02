import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Platform,
  Animated,
  Dimensions,
  Vibration,
  Easing,
  TextInput,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import AuctionWebSocketService from '../../../../../../../services/AuctionWebSocketService';
import { useLanguage } from '../../../../../../../utils/LanguageContext';

const { width } = Dimensions.get('window');

const dotStyles = {
  1: [{ top: '50%', left: '50%', marginLeft: -7, marginTop: -7 }],
  2: [
    { top: 16, left: 16 },
    { bottom: 16, right: 16 }
  ],
  3: [
    { top: 16, left: 16 },
    { top: '50%', left: '50%', marginLeft: -7, marginTop: -7 },
    { bottom: 16, right: 16 }
  ],
  4: [
    { top: 16, left: 16 }, { top: 16, right: 16 },
    { bottom: 16, left: 16 }, { bottom: 16, right: 16 }
  ],
  5: [
    { top: 16, left: 16 }, { top: 16, right: 16 },
    { top: '50%', left: '50%', marginLeft: -7, marginTop: -7 },
    { bottom: 16, left: 16 }, { bottom: 16, right: 16 }
  ],
  6: [
    { top: 16, left: 16 }, { top: '50%', left: 16, marginTop: -7 }, { bottom: 16, left: 16 },
    { top: 16, right: 16 }, { top: '50%', right: 16, marginTop: -7 }, { bottom: 16, right: 16 }
  ]
};

const Dots = ({ value }) => (
  <>
    {dotStyles[value]?.map((pos, i) => (
      <View key={i} style={[styles.dot, pos]} />
    ))}
  </>
);

const RandomAuction = ({
  participants = [],
  selectedGroup,
  onAuctionComplete,
  initialDrawMode = 'random',
  initialWinnerId = null,
  isMemberIneligible = null,
}) => {
  const { t } = useLanguage();
  const [poolAmount, setPoolAmount] = useState(selectedGroup?.groupAmount?.toString() || '');
  const [diceValue, setDiceValue] = useState(1);
  const [isDiceRolling, setIsDiceRolling] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [joinedParticipants, setJoinedParticipants] = useState(new Set());
  const [drawMode, setDrawMode] = useState(initialDrawMode || 'random'); // 'random' | 'manual'
  const [selectedWinnerId, setSelectedWinnerId] = useState(initialWinnerId || null);

  useEffect(() => {
    setDrawMode(initialDrawMode || 'random');
  }, [initialDrawMode]);

  useEffect(() => {
    setSelectedWinnerId(initialWinnerId || null);
  }, [initialWinnerId]);

  const animX = useRef(new Animated.Value(0)).current;
  const animY = useRef(new Animated.Value(0)).current;
  const animTranslateY = useRef(new Animated.Value(0)).current;
  
  const currentX = useRef(0);
  const currentY = useRef(0);
  const timersRef = useRef([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach(id => clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    const handleUserJoined = (data) => {
      if (String(data?.groupId) === String(selectedGroup?.id)) {
        setJoinedParticipants(prev => {
          const newSet = new Set(prev);
          newSet.add(String(data.userId));
          return newSet;
        });
      }
    };
    const handleParticipantsSync = (data) => {
      if (String(data?.groupId) === String(selectedGroup?.id) && Array.isArray(data.joinedIds)) {
        setJoinedParticipants(new Set(data.joinedIds.map(String)));
      }
    };
    const unsubJoin = AuctionWebSocketService.on('user_joined_auction', handleUserJoined);
    const unsubSync = AuctionWebSocketService.on('auction_participants_sync', handleParticipantsSync);
    return () => {
      unsubJoin?.();
      unsubSync?.();
    };
  }, [selectedGroup]);

  useEffect(() => {
    const idX = animX.addListener(({ value }) => { currentX.current = value; });
    const idY = animY.addListener(({ value }) => { currentY.current = value; });
    return () => {
      animX.removeListener(idX);
      animY.removeListener(idY);
    };
  }, [animX, animY]);

  const allJoined = participants.length > 0 && participants.every(p => joinedParticipants.has(p.id.toString()));
  const maxParticipants = Math.min(Math.max(participants.length, 1), 6);

  const rollDice = () => {
    if (isDiceRolling) return;
    if (participants.length === 0) {
      Alert.alert("Error", t("No participants available for the random draw."));
      return;
    }
    if (!allJoined) {
      Alert.alert("Waiting", t("Please wait for all selected participants to join the auction."));
      return;
    }

    const parsedAmount = parseFloat(poolAmount);
    if (!poolAmount || isNaN(parsedAmount) || parsedAmount <= 0) {
      Alert.alert("Error", t("Please enter a valid pool amount."));
      return;
    }

    let winner = null;
    let finalValue = 1;

    const checkIneligible = (m) => (typeof isMemberIneligible === 'function' ? isMemberIneligible(m) : Boolean(m?.hasWonAuction));

    if (drawMode === 'manual') {
      if (!selectedWinnerId) {
        Alert.alert(t("Selection Required"), t("Please select a participant from the list below before starting the draw."));
        return;
      }
      const winnerIdx = participants.findIndex(p => (p.id || p.userId)?.toString() === selectedWinnerId?.toString());
      if (winnerIdx === -1) {
        Alert.alert(t("Error"), t("The selected winner was not found in participants."));
        return;
      }
      winner = participants[winnerIdx];
      if (winner && checkIneligible(winner)) {
        Alert.alert(t("Ineligible Winner"), t("This participant has already taken an auction prize for this group and is not eligible to win again."));
        return;
      }
      finalValue = (winnerIdx % maxParticipants) + 1;
    } else {
      // For random draw, filter eligible participants
      const eligible = participants.filter(p => !checkIneligible(p));
      if (eligible.length > 0) {
        finalValue = Math.floor(Math.random() * Math.min(eligible.length, maxParticipants)) + 1;
        winner = eligible[finalValue - 1] || eligible[0];
      } else {
        finalValue = Math.floor(Math.random() * maxParticipants) + 1;
        winner = participants[finalValue - 1] || participants[0];
      }
    }

    if (selectedGroup?.id) {
      AuctionWebSocketService.rollDice(
        selectedGroup.id,
        30000, 
        finalValue,
        winner,
        parseFloat(poolAmount)
      );
    }
    
    setIsDiceRolling(true);
    setShowResult(false);
    
    if (Platform.OS === 'ios') {
      Vibration.vibrate([0, 50, 30, 50]);
    } else {
      Vibration.vibrate([0, 40, 25, 40]);
    }

    const getTargetRotation = (val) => {
      switch(val) {
        case 1: return { x: 0, y: 0 };
        case 2: return { x: 90, y: 0 };
        case 3: return { x: 0, y: -90 };
        case 4: return { x: 0, y: 90 };
        case 5: return { x: -90, y: 0 };
        case 6: return { x: 0, y: 180 };
        default: return { x: 0, y: 0 };
      }
    };

    const target = getTargetRotation(finalValue);
    
    const extraSpinsX = 50 + Math.floor(Math.random() * 20);
    const extraSpinsY = 50 + Math.floor(Math.random() * 20);

    const getNextTarget = (current, targetAngle, extraSpins) => {
      const currentBase = Math.floor(current / 360) * 360;
      return currentBase + (360 * extraSpins) + targetAngle;
    };

    const finalX = getNextTarget(currentX.current, target.x, extraSpinsX);
    const finalY = getNextTarget(currentY.current, target.y, extraSpinsY);

    Animated.parallel([
      Animated.timing(animX, {
        toValue: finalX,
        duration: 30000,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.timing(animY, {
        toValue: finalY,
        duration: 30000,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }),
      Animated.sequence([
        Animated.timing(animTranslateY, {
          toValue: -100,
          duration: 10000,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true
        }),
        Animated.timing(animTranslateY, {
          toValue: 0,
          duration: 20000,
          easing: Easing.bounce,
          useNativeDriver: true
        })
      ])
    ]).start();

    // Use strict setTimeout to ensure modal only shows after exact duration
    const t1 = setTimeout(() => {
      setDiceValue(finalValue);
      setShowResult(true);
      
      if (Platform.OS === 'ios') {
        Vibration.vibrate([0, 70, 40, 70]);
      } else {
        Vibration.vibrate([0, 60, 30, 60]);
      }
      
      const t2 = setTimeout(() => {
        setIsDiceRolling(false);
        if (onAuctionComplete && winner) {
          onAuctionComplete({
            type: 'random',
            winner: winner,
            diceValue: finalValue,
            participantPosition: finalValue,
            amount: parseFloat(poolAmount)
          });
        }
      }, 500); 
      timersRef.current.push(t2);
    }, 31000); 
    timersRef.current.push(t1);
  };

  const rotateXInterpolate = animX.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '360deg']
  });
  const rotateYInterpolate = animY.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '360deg']
  });

  const getFaceTransform = (rotateY, rotateX) => {
    const transforms = [
      { perspective: 800 },
      { rotateX: rotateXInterpolate },
      { rotateY: rotateYInterpolate }
    ];
    if (rotateY) transforms.push({ rotateY });
    if (rotateX) transforms.push({ rotateX });
    
    // React Native doesn't natively support translateZ in style transforms.
    // We simulate translateZ(50) by rotating 90deg, moving along X, then rotating back.
    transforms.push({ rotateY: '90deg' });
    transforms.push({ translateX: 50 });
    transforms.push({ rotateY: '-90deg' });
    
    return transforms;
  };

  const renderParticipantsTable = () => (
    <View style={styles.participantsCard}>
      <View style={styles.participantsHeaderRow}>
        <Text style={styles.cardTitle}>{t('Participants')}</Text>
        {drawMode === 'manual' && (
          <View style={styles.manualSelectionBadge}>
            <MaterialCommunityIcons name="gesture-tap" size={14} color="#6B46C1" />
            <Text style={styles.manualSelectionBadgeText}>{t('Tap member to choose winner')}</Text>
          </View>
        )}
      </View>

      <View style={styles.tableContainer}>
        <View style={styles.tableHeader}>
          <Text style={[styles.tableHeaderText, { flex: 0.18 }]}>No.</Text>
          <Text style={[styles.tableHeaderText, { flex: 0.52 }]}>{t('Participant')}</Text>
          <Text style={[styles.tableHeaderText, { flex: 0.3, textAlign: 'right' }]}>{t('Status')}</Text>
        </View>
        {participants.map((participant, index) => {
          const participantId = (participant.id || participant.userId)?.toString();
          const isJoined = joinedParticipants.has(participant.id.toString());
          const isSelected = drawMode === 'manual' && selectedWinnerId === participantId;

          const isIneligible = Boolean(participant.hasWonAuction);

          return (
            <TouchableOpacity 
              key={participant.id || index} 
              style={[
                styles.tableRow,
                isSelected && styles.tableRowSelected,
                isIneligible && { backgroundColor: '#FFF5F5', opacity: 0.85 }
              ]}
              onPress={() => {
                if (isDiceRolling) return;
                if (drawMode === 'manual') {
                  if (isIneligible) {
                    Alert.alert(
                      t('Not Eligible'),
                      `${participant.name} has already received an auction prize and cannot be selected as the winner.`
                    );
                    return;
                  }
                  setSelectedWinnerId(participantId);
                }
              }}
              disabled={isDiceRolling || drawMode !== 'manual'}
              activeOpacity={drawMode === 'manual' ? 0.7 : 1}
            >
              <View style={{ flex: 0.18, justifyContent: 'center' }}>
                <View style={[styles.numberBadge, isSelected && styles.numberBadgeSelected, isIneligible && { borderColor: '#FECDD3', backgroundColor: '#FEE2E2' }]}>
                  <Text style={[styles.numberBadgeText, isSelected && styles.numberBadgeTextSelected, isIneligible && { color: '#EF4444' }]}>
                    {index + 1}
                  </Text>
                </View>
              </View>
              <View style={styles.tableCellUser}>
                <View style={[styles.smallAvatar, isSelected && styles.smallAvatarSelected, isIneligible && { backgroundColor: '#FEE2E2' }]}>
                  <Text style={[styles.smallAvatarText, isIneligible && { color: '#EF4444' }]}>{participant.avatar}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.tableUserName, isSelected && styles.tableUserNameSelected, isIneligible && { color: '#991B1B' }]} numberOfLines={1}>
                    {participant.name}
                  </Text>
                  {isIneligible ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: '#DC2626' }}>
                        ⛔ {t('NOT ELIGIBLE')}
                      </Text>
                    </View>
                  ) : isSelected ? (
                    <View style={styles.designatedBadge}>
                      <MaterialCommunityIcons name="crown" size={12} color="#047857" />
                      <Text style={styles.designatedBadgeText}>{t('Pre-Selected Winner')}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <View style={{ flex: 0.3, alignItems: 'flex-end', justifyContent: 'center' }}>
                <View style={[styles.statusBadgeInline, isJoined ? {backgroundColor: '#D1FAE5'} : {backgroundColor: '#FEF3C7'}]}>
                  <Text style={[styles.statusBadgeTextInline, isJoined ? {color: '#065F46'} : {color: '#92400E'}]}>
                    {isJoined ? t('Joined') : t('Pending')}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  const selectedWinnerObj = participants.find(
    p => (p.id || p.userId)?.toString() === selectedWinnerId?.toString()
  );

  return (
    <View style={styles.tabContent}>
      <View style={styles.diceCard}>
        <View style={styles.diceTitleContainer}>
          <Text style={styles.diceTitle}>{t('Lucky Draw')}</Text>
          <View style={styles.participantCountBadge}>
            <MaterialCommunityIcons name="account-multiple" size={14} color="#FFFFFF" />
            <Text style={styles.participantCountText}>{participants.length} {participants.length === 1 ? t('Participant') : t('Participants')}</Text>
          </View>
        </View>

        {/* Mode Selector: Random Draw vs Pre-Select Winner */}
        {!isDiceRolling && !showResult && (
          <View style={styles.modeSelectorContainer}>
            <TouchableOpacity
              style={[styles.modeButton, drawMode === 'random' && styles.modeButtonActive]}
              onPress={() => setDrawMode('random')}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons 
                name="dice-multiple" 
                size={16} 
                color={drawMode === 'random' ? '#FFFFFF' : '#6B7280'} 
              />
              <Text style={[styles.modeButtonText, drawMode === 'random' && styles.modeButtonTextActive]}>
                {t('Random Winner')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeButton, drawMode === 'manual' && styles.modeButtonActive]}
              onPress={() => setDrawMode('manual')}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons 
                name="account-star" 
                size={16} 
                color={drawMode === 'manual' ? '#FFFFFF' : '#6B7280'} 
              />
              <Text style={[styles.modeButtonText, drawMode === 'manual' && styles.modeButtonTextActive]}>
                {t('Pre-Select Winner')}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Mode Info & Designated Winner Banner */}
        {!isDiceRolling && !showResult && drawMode === 'manual' && (
          <View style={selectedWinnerObj ? styles.designatedWinnerBanner : styles.modeDescriptionBox}>
            <MaterialCommunityIcons 
              name={selectedWinnerObj ? "crown" : "cursor-pointer"} 
              size={18} 
              color={selectedWinnerObj ? "#047857" : "#6B46C1"} 
            />
            <Text style={selectedWinnerObj ? styles.designatedWinnerText : styles.modeDescriptionText}>
              {selectedWinnerObj 
                ? `${t('Designated Winner')}: ${selectedWinnerObj.name} (${t('Wins after 30s roll')})`
                : t('Select a participant from the table below as the designated winner.')}
            </Text>
          </View>
        )}

        {!isDiceRolling && !showResult && drawMode === 'random' && (
          <View style={styles.modeDescriptionBox}>
            <MaterialCommunityIcons name="information-outline" size={16} color="#6B7280" />
            <Text style={styles.modeDescriptionText}>
              {t('Winner is chosen purely randomly by the system after the 30-second roll.')}
            </Text>
          </View>
        )}
        
        {!isDiceRolling && !showResult && (
          <View style={styles.poolAmountCard}>
            <Text style={styles.poolAmountLabel}>{t('Lucky Draw Pool Amount')}</Text>
            <View style={styles.inputContainer}>
              <Text style={styles.currencySymbol}>₹</Text>
              <TextInput
                style={styles.amountInput}
                value={poolAmount}
                onChangeText={setPoolAmount}
                placeholder="90000"
                keyboardType="numeric"
                placeholderTextColor="#9CA3AF"
              />
            </View>
          </View>
        )}
        
        <View style={styles.diceWrapper}>
          <Animated.View style={[styles.diceContainer, { transform: [{ translateY: animTranslateY }] }]}>
            <Animated.View style={[styles.face, { transform: getFaceTransform('0deg', null), backgroundColor: 1 <= maxParticipants ? '#6B46C1' : '#E5E7EB', borderColor: 1 <= maxParticipants ? '#4C1D95' : '#D1D5DB' }]}>
              {1 <= maxParticipants && <Dots value={1} />}
            </Animated.View>
            <Animated.View style={[styles.face, { transform: getFaceTransform(null, '-90deg'), backgroundColor: 2 <= maxParticipants ? '#7C3AED' : '#E5E7EB', borderColor: 2 <= maxParticipants ? '#5B21B6' : '#D1D5DB' }]}>
              {2 <= maxParticipants && <Dots value={2} />}
            </Animated.View>
            <Animated.View style={[styles.face, { transform: getFaceTransform('90deg', null), backgroundColor: 3 <= maxParticipants ? '#8B5CF6' : '#E5E7EB', borderColor: 3 <= maxParticipants ? '#6D28D9' : '#D1D5DB' }]}>
              {3 <= maxParticipants && <Dots value={3} />}
            </Animated.View>
            <Animated.View style={[styles.face, { transform: getFaceTransform('-90deg', null), backgroundColor: 4 <= maxParticipants ? '#A855F7' : '#E5E7EB', borderColor: 4 <= maxParticipants ? '#7E22CE' : '#D1D5DB' }]}>
              {4 <= maxParticipants && <Dots value={4} />}
            </Animated.View>
            <Animated.View style={[styles.face, { transform: getFaceTransform(null, '90deg'), backgroundColor: 5 <= maxParticipants ? '#9333EA' : '#E5E7EB', borderColor: 5 <= maxParticipants ? '#6B21A8' : '#D1D5DB' }]}>
              {5 <= maxParticipants && <Dots value={5} />}
            </Animated.View>
            <Animated.View style={[styles.face, { transform: getFaceTransform('180deg', null), backgroundColor: 6 <= maxParticipants ? '#C084FC' : '#E5E7EB', borderColor: 6 <= maxParticipants ? '#9333EA' : '#D1D5DB' }]}>
              {6 <= maxParticipants && <Dots value={6} />}
            </Animated.View>
          </Animated.View>
        </View>
        
        {showResult && (
          <View style={styles.resultContainer}>
            <Text style={styles.resultLabel}>{t('Rolled:')}</Text>
            <View style={styles.resultValue}>
              <Text style={styles.resultNumber}>{diceValue}</Text>
            </View>
          </View>
        )}

        {isDiceRolling && (
          <View style={styles.rollingBadge}>
            <MaterialCommunityIcons name="timer-sand" size={18} color="#92400E" />
            <Text style={styles.rollingText}>{t('Rolling 30s...')}</Text>
          </View>
        )}
        
        {!isDiceRolling && !showResult && (
          <TouchableOpacity 
            style={[
              styles.rollButton, 
              (!allJoined || (drawMode === 'manual' && !selectedWinnerId)) && styles.disabledButton
            ]}
            onPress={rollDice}
            disabled={!allJoined}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons 
              name={drawMode === 'manual' ? "account-star" : "dice-multiple"} 
              size={20} 
              color="#FFFFFF" 
            />
            <Text style={styles.rollButtonText}>
              {!allJoined 
                ? t('Waiting for Participants...') 
                : drawMode === 'manual'
                  ? (selectedWinnerId ? t('Start 30s Draw (Selected Winner)') : t('Select a Winner Below'))
                  : t('Roll Dice (Random Draw)')}
            </Text>
          </TouchableOpacity>
        )}
      </View>
      {renderParticipantsTable()}
    </View>
  );
};

const styles = StyleSheet.create({
  tabContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  diceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
  },
  diceTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 6,
  },
  diceTitleContainer: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  participantCountBadge: {
    backgroundColor: '#6B46C1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  participantCountText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  diceWrapper: {
    width: 140,
    height: 140,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  diceContainer: {
    width: 100,
    height: 100,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  face: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 12,
    borderWidth: 2,
    backfaceVisibility: 'hidden',
  },
  dot: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
  },
  poolAmountCard: {
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    padding: 14,
    width: '100%',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  poolAmountLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 10,
    letterSpacing: 0.2,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
  },
  currencySymbol: {
    fontSize: 16,
    fontWeight: '700',
    color: '#6B46C1',
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111827',
    fontWeight: '600',
  },
  rollButton: {
    backgroundColor: '#6B46C1',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 30,
    gap: 10,
    elevation: 5,
    shadowColor: '#6B46C1',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
  },
  disabledButton: {
    opacity: 0.7,
    backgroundColor: '#9CA3AF',
  },
  rollButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  resultContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#86EFAC',
  },
  resultLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#15803D',
  },
  resultValue: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#22C55E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  resultNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  rollingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    marginTop: 10,
  },
  rollingText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#92400E',
  },
  participantsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 16,
  },
  tableContainer: {
    marginTop: 4,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    marginBottom: 4,
  },
  tableHeaderText: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  numberBadge: {
    backgroundColor: '#F3F4F6',
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  numberBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
  },
  tableCellUser: {
    flex: 0.5,
    flexDirection: 'row',
    alignItems: 'center',
  },
  smallAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#6B46C1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  smallAvatarText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  tableUserName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    flexShrink: 1,
  },
  participantsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  manualSelectionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3E8FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  manualSelectionBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B46C1',
  },
  modeSelectorContainer: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
    width: '100%',
  },
  modeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 6,
  },
  modeButtonActive: {
    backgroundColor: '#6B46C1',
    shadowColor: '#6B46C1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  modeButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
  },
  modeButtonTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  modeDescriptionBox: {
    width: '100%',
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    padding: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modeDescriptionText: {
    fontSize: 12,
    color: '#4B5563',
    flex: 1,
    lineHeight: 16,
  },
  designatedWinnerBanner: {
    width: '100%',
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  designatedWinnerText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#065F46',
    flex: 1,
  },
  tableRowSelected: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 8,
    marginVertical: 2,
  },
  numberBadgeSelected: {
    backgroundColor: '#10B981',
    borderColor: '#059669',
  },
  numberBadgeTextSelected: {
    color: '#FFFFFF',
  },
  smallAvatarSelected: {
    backgroundColor: '#059669',
  },
  tableUserNameSelected: {
    color: '#065F46',
    fontWeight: '700',
  },
  designatedBadge: {
    backgroundColor: '#D1FAE5',
    borderColor: '#10B981',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 3,
  },
  designatedBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#065F46',
  },
  statusBadgeInline: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeTextInline: {
    fontSize: 11,
    fontWeight: '700',
  },
});

export default RandomAuction;