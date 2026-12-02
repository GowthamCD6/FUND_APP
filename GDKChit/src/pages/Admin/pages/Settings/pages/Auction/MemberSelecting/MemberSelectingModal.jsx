import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  FlatList,
  Dimensions,
  Platform,
  ActivityIndicator,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useLanguage } from '../../../../../../../utils/LanguageContext';

const { width, height } = Dimensions.get('window');

const MemberSelectingModal = ({
  visible,
  loading = false,
  selectedGroup,
  selectedMembers,
  selectedCycleMonth,
  completedAuctions = [],
  onSelectCycleMonth,
  onClose,
  onMemberToggle,
  onProceed,
  auctionType = 'betting',
  isOverridingCompletedMonth: externalOverride,
  setIsOverridingCompletedMonth: setExternalOverride,
  drawMode: externalDrawMode,
  setDrawMode: setExternalDrawMode,
  privilegedWinnerId: externalPrivilegedId,
  setPrivilegedWinnerId: setExternalPrivilegedId,
  isMemberIneligible = null,
  onDirectSave = null,
}) => {
  const { t } = useLanguage();
  const [localOverride, setLocalOverride] = useState(false);
  const [localDrawMode, setLocalDrawMode] = useState('random');
  const [localPrivilegedId, setLocalPrivilegedId] = useState(null);
  const [entryMode, setEntryMode] = useState('live'); // 'live' | 'direct'
  const [directMember, setDirectMember] = useState(null);
  const [directAmount, setDirectAmount] = useState('');
  const [savingDirect, setSavingDirect] = useState(false);

  const isOverridingCompletedMonth = externalOverride !== undefined ? externalOverride : localOverride;
  const setIsOverridingCompletedMonth = setExternalOverride || setLocalOverride;
  const drawMode = externalDrawMode !== undefined ? externalDrawMode : localDrawMode;
  const setDrawMode = setExternalDrawMode || setLocalDrawMode;
  const privilegedWinnerId = externalPrivilegedId !== undefined ? externalPrivilegedId : localPrivilegedId;
  const setPrivilegedWinnerId = setExternalPrivilegedId || setLocalPrivilegedId;

  React.useEffect(() => {
    if (visible) {
      setEntryMode('live');
      setDirectMember(null);
      setDirectAmount(selectedGroup?.groupAmount ? String(selectedGroup.groupAmount) : '');
    }
  }, [visible, selectedGroup?.id]);

  // Chronologically sorted completed auctions with cycle_month priority
  const sortedCompletedAuctions = (completedAuctions && completedAuctions.length > 0)
    ? [...completedAuctions].sort((a, b) => {
        const dateA = new Date(a.auction_date || a.collection_period || 0).getTime();
        const dateB = new Date(b.auction_date || b.collection_period || 0).getTime();
        return dateA - dateB;
      })
    : [];

  const getWinnerForCycle = (cycleNum) => {
    if (!sortedCompletedAuctions || sortedCompletedAuctions.length === 0) return null;

    const num = Number(cycleNum);
    if (!num || num < 1) return null;

    const byExplicitCycle = sortedCompletedAuctions.find(ca => Number(ca.cycle_month) === num);
    if (byExplicitCycle) return byExplicitCycle;

    if (num > sortedCompletedAuctions.length) return null;
    return sortedCompletedAuctions[num - 1] || null;
  };

  const activeCycleMonth = selectedCycleMonth || (selectedGroup?.completedCycles ? selectedGroup.completedCycles + 1 : 1);
  const currentCycleWinner = getWinnerForCycle(activeCycleMonth);

  const checkIneligible = (m) => (
    typeof isMemberIneligible === 'function' ? isMemberIneligible(m) : Boolean(m?.hasWonAuction)
  );

  const allMembers = selectedGroup?.members || [];
  const eligibleMembers = allMembers.filter(m => !checkIneligible(m));
  const ineligibleCount = allMembers.filter(m => checkIneligible(m)).length;
  const isLastSingleMember = eligibleMembers.length === 1;
  const canProceed = isLastSingleMember
    ? selectedMembers.length === 1
    : (selectedMembers.length >= 2 && !(auctionType === 'random' && drawMode === 'manual' && !privilegedWinnerId));
  const allEligibleSelected = eligibleMembers.length > 0 && eligibleMembers.every(em => selectedMembers.some(sm => sm.id === em.id));

  React.useEffect(() => {
    if (visible && isLastSingleMember && selectedMembers.length === 0 && eligibleMembers[0]) {
      onMemberToggle(eligibleMembers[0]);
    }
  }, [visible, isLastSingleMember, selectedMembers.length, eligibleMembers]);

  const handleSelectAllEligible = () => {
    if (allEligibleSelected) {
      eligibleMembers.forEach(em => {
        if (selectedMembers.some(sm => sm.id === em.id)) {
          onMemberToggle(em);
        }
      });
      setPrivilegedWinnerId(null);
    } else {
      eligibleMembers.forEach(em => {
        if (!selectedMembers.some(sm => sm.id === em.id)) {
          onMemberToggle(em);
        }
      });
    }
  };

  const handleSaveDirectEntry = async () => {
    if (!directMember) {
      Alert.alert(t('Selection Required'), t('Please select the winning member first.'));
      return;
    }
    const amt = parseFloat(directAmount);
    if (isNaN(amt) || amt <= 0) {
      Alert.alert(t('Invalid Amount'), t('Please enter a valid prize amount taken.'));
      return;
    }
    if (typeof onDirectSave === 'function') {
      try {
        setSavingDirect(true);
        await onDirectSave({
          winnerMember: directMember,
          winnerName: directMember.name,
          amountTaken: amt,
          datePicked: new Date().toISOString().split('T')[0],
        });
      } finally {
        setSavingDirect(false);
      }
    }
  };

  const renderMemberItem = ({ item }) => {
    const isSelected = entryMode === 'direct'
      ? directMember?.id === item.id
      : selectedMembers.some(m => m.id === item.id);
    const isIneligible = checkIneligible(item);
    const isPrivWinner = entryMode === 'live' && auctionType === 'random' && drawMode === 'manual' && String(privilegedWinnerId) === String(item.id);

    return (
      <TouchableOpacity
        style={[
          styles.memberCard,
          isSelected && styles.selectedMember,
          isPrivWinner && { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
          isIneligible && styles.ineligibleMemberCard
        ]}
        onPress={() => {
          if (isIneligible) {
            onMemberToggle(item);
            return;
          }
          if (entryMode === 'direct') {
            setDirectMember(item);
          } else {
            if (isSelected && String(privilegedWinnerId) === String(item.id)) {
              setPrivilegedWinnerId(null);
            }
            onMemberToggle(item);
          }
        }}
        activeOpacity={0.7}
      >
        <View style={[styles.memberAvatar, isIneligible && styles.ineligibleAvatar, isPrivWinner && { backgroundColor: '#FEF3C7' }]}>
          <Text style={[styles.avatarText, isIneligible && styles.ineligibleAvatarText, isPrivWinner && { color: '#B45309' }]}>
            {item.avatar}
          </Text>
        </View>
        <View style={styles.memberInfo}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <Text style={[styles.memberName, isIneligible && styles.ineligibleMemberName]} numberOfLines={1}>
              {item.name}
            </Text>
            {isIneligible && (
              <View style={styles.ineligibleBadge}>
                <Text style={styles.ineligibleBadgeText}>
                  {t('NOT ELIGIBLE')}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.memberPhone}>{item.phone}</Text>
          {isIneligible && (
            <Text style={styles.prizeTakenSubtext}>
              {t('Prize Taken')}: {item.amountTaken ? `₹${Number(item.amountTaken).toLocaleString('en-IN')}` : t('Claimed')}
            </Text>
          )}
        </View>
        {isIneligible ? (
          <View style={styles.ineligibleIconWrapper}>
            <MaterialCommunityIcons
              name="cancel"
              size={22}
              color="#EF4444"
            />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {entryMode === 'live' && auctionType === 'random' && drawMode === 'manual' && !isLastSingleMember && (
              <TouchableOpacity
                onPress={() => {
                  if (!isSelected) onMemberToggle(item);
                  setPrivilegedWinnerId(isPrivWinner ? null : item.id);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: isPrivWinner ? '#D97706' : '#CBD5E1',
                  backgroundColor: isPrivWinner ? '#F59E0B' : '#FFFFFF',
                }}
              >
                <MaterialCommunityIcons name="crown" size={12} color={isPrivWinner ? '#FFFFFF' : '#64748B'} />
                <Text style={{ fontSize: 10, fontWeight: '700', color: isPrivWinner ? '#FFFFFF' : '#475569' }}>
                  {isPrivWinner ? 'Winner' : 'Set'}
                </Text>
              </TouchableOpacity>
            )}
            {isSelected ? (
              <View style={styles.checkIcon}>
                <MaterialCommunityIcons
                  name="check-circle"
                  size={22}
                  color="#10B981"
                />
              </View>
            ) : (
              <View style={styles.uncheckedIcon}>
                <MaterialCommunityIcons
                  name="checkbox-blank-circle-outline"
                  size={20}
                  color="#D1D5DB"
                />
              </View>
            )}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.memberModalContainer}>
          <View style={styles.memberModalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.memberModalTitle} numberOfLines={1}>
                {t('Select Members')} - {selectedGroup?.name}
              </Text>
              <Text style={styles.memberModalSubtitle}>
                {t('Only eligible members who have not won can participate')}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.modalCloseButton}>
              <MaterialCommunityIcons name="close" size={24} color="#4B5563" />
            </TouchableOpacity>
          </View>

          {/* Month Cycle Selector (1, 2, 3...) */}
          <View style={styles.modalCycleContainer}>
            <View style={styles.modalCycleHeader}>
              <View style={styles.modalCycleBadge}>
                <MaterialCommunityIcons name="calendar-clock" size={15} color="#6B46C1" />
                <Text style={styles.modalCycleBadgeText}>
                  {t('AUCTION CYCLE')}: {t('MONTH')} {selectedCycleMonth || (selectedGroup?.completedCycles ? selectedGroup.completedCycles + 1 : 1)} {t('OF')} {selectedGroup?.duration || selectedGroup?.totalMembers || 20}
                </Text>
              </View>
              <Text style={styles.modalCycleHint}>
                {t('Select Month')}
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.modalMonthPillsScroll}
              style={{ marginBottom: 2 }}
            >
              {Array.from({ length: Number(selectedGroup?.duration || selectedGroup?.totalMembers || 20) }, (_, i) => i + 1).map((cycleNum) => {
                const activeMonth = selectedCycleMonth || (selectedGroup?.completedCycles ? selectedGroup.completedCycles + 1 : 1);
                const isSelected = activeMonth === cycleNum;
                const cycleWinner = getWinnerForCycle(cycleNum);
                const isDone = Boolean(cycleWinner);
                return (
                  <TouchableOpacity
                    key={cycleNum}
                    style={[
                      styles.modalMonthPill,
                      isDone && { borderColor: '#86EFAC', backgroundColor: '#F0FDF4' },
                      isSelected && styles.modalMonthPillActive
                    ]}
                    onPress={() => {
                      setIsOverridingCompletedMonth(false);
                      onSelectCycleMonth && onSelectCycleMonth(cycleNum);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Text style={[
                        styles.modalMonthPillText,
                        isDone && { color: '#15803D' },
                        isSelected && styles.modalMonthPillTextActive
                      ]}>
                        Month {cycleNum}
                      </Text>
                      {isDone && (
                        <MaterialCommunityIcons
                          name="check"
                          size={13}
                          color={isSelected ? '#FFFFFF' : '#16A34A'}
                        />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* ═══ VIEW 1: MONTH AUCTION COMPLETED ═══ */}
          {currentCycleWinner && !isOverridingCompletedMonth ? (
            <View style={{ flex: 1, padding: 16 }}>
              {/* Completed Banner */}
              <View style={{
                backgroundColor: '#F0FDF4',
                borderColor: '#BBF7D0',
                borderWidth: 1,
                borderRadius: 12,
                padding: 16,
                marginBottom: 16
              }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <View style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: '#DCFCE7',
                    borderColor: '#86EFAC',
                    borderWidth: 1,
                    borderRadius: 20,
                    paddingHorizontal: 10,
                    paddingVertical: 3
                  }}>
                    <MaterialCommunityIcons name="check-circle" size={13} color="#16A34A" />
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D' }}>
                      {t('AUCTION COMPLETED • MONTH')} {activeCycleMonth}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#166534' }}>
                    {t('Winner Registered')}
                  </Text>
                </View>

                {/* Winner Card */}
                <View style={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#D1FAE5',
                  borderWidth: 1,
                  borderRadius: 10,
                  padding: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  marginBottom: 12
                }}>
                  <View style={{
                    width: 46,
                    height: 46,
                    borderRadius: 23,
                    backgroundColor: '#10B981',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative'
                  }}>
                    <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 16 }}>
                      {(currentCycleWinner.winner_name || 'W').substring(0, 2).toUpperCase()}
                    </Text>
                    <View style={{
                      position: 'absolute',
                      bottom: -2,
                      right: -2,
                      backgroundColor: '#FEF08A',
                      borderColor: '#CA8A04',
                      borderWidth: 1,
                      borderRadius: 9,
                      width: 18,
                      height: 18,
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      <MaterialCommunityIcons name="crown" size={11} color="#A16207" />
                    </View>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: '#0F172A' }} numberOfLines={1}>
                      {currentCycleWinner.winner_name}
                    </Text>
                    <Text style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                      {currentCycleWinner.winner_member_phone || t('Registered Subscriber')}
                    </Text>
                  </View>
                </View>

                {/* Key Metrics */}
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                  <View style={{ flex: 1, backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', borderWidth: 1, borderRadius: 8, padding: 10 }}>
                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#64748B' }}>{t('PRIZE TAKEN')}</Text>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: '#059669', marginTop: 2 }}>
                      ₹{Number(currentCycleWinner.amount_taken || 0).toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <View style={{ flex: 1, backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', borderWidth: 1, borderRadius: 8, padding: 10 }}>
                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#64748B' }}>{t('AUCTION DATE')}</Text>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#1E293B', marginTop: 3 }}>
                      {currentCycleWinner.auction_date ? new Date(currentCycleWinner.auction_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : t('Completed')}
                    </Text>
                  </View>
                </View>

                <View style={{ backgroundColor: '#F8FAFC', borderColor: '#E2E8F0', borderWidth: 1, borderRadius: 8, padding: 10 }}>
                  <Text style={{ fontSize: 12, color: '#475569', lineHeight: 16 }}>
                    ℹ️ {t('The prize for Month')} {activeCycleMonth} {t('was awarded to')} {currentCycleWinner.winner_name}. {t('Member is ineligible for subsequent auctions.')}
                  </Text>
                </View>
              </View>

              <View style={{ marginTop: 'auto', gap: 10, paddingTop: 12 }}>
                <TouchableOpacity
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#FCA5A5',
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderRadius: 10,
                    paddingVertical: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 6
                  }}
                  onPress={() => setIsOverridingCompletedMonth(true)}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons name="refresh" size={16} color="#DC2626" />
                  <Text style={{ color: '#DC2626', fontWeight: '700', fontSize: 13 }}>
                    {t('Re-run / Overwrite Month')} {activeCycleMonth} {t('Auction')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.cancelModalButton}
                  onPress={onClose}
                  activeOpacity={0.7}
                >
                  <Text style={styles.cancelModalButtonText}>{t('Close')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            /* ═══ VIEW 2: ACTIVE MEMBER SELECTOR ═══ */
            <>
              {isOverridingCompletedMonth && currentCycleWinner && (
                <View style={{
                  backgroundColor: '#FEF2F2',
                  borderColor: '#FECACA',
                  borderWidth: 1,
                  borderRadius: 8,
                  marginHorizontal: 16,
                  marginTop: 8,
                  marginBottom: 4,
                  padding: 10,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <Text style={{ fontSize: 11, color: '#991B1B', flex: 1, fontWeight: '600' }}>
                    {t('Re-run Mode')}: {t('Overwriting Month')} {activeCycleMonth}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setIsOverridingCompletedMonth(false)}
                    style={{ backgroundColor: '#FFFFFF', borderColor: '#FCA5A5', borderWidth: 1, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 3 }}
                  >
                    <Text style={{ color: '#B91C1C', fontSize: 11, fontWeight: '700' }}>{t('Cancel')}</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={{ flexDirection: 'row', marginHorizontal: 16, marginTop: 8, marginBottom: 4, backgroundColor: '#F1F5F9', borderRadius: 10, padding: 3, gap: 4 }}>
                <TouchableOpacity
                  onPress={() => setEntryMode('live')}
                  style={{ flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center', backgroundColor: entryMode === 'live' ? '#FFFFFF' : 'transparent' }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: entryMode === 'live' ? '#1B3322' : '#64748B' }}>
                    {auctionType === 'betting' ? t('Live Betting') : t('Live Random Draw')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setEntryMode('direct')}
                  style={{ flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center', backgroundColor: entryMode === 'direct' ? '#FFFFFF' : 'transparent' }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: entryMode === 'direct' ? '#1B3322' : '#64748B' }}>
                    {t('Enter Winner Directly')}
                  </Text>
                </TouchableOpacity>
              </View>

              {entryMode === 'live' && auctionType === 'random' && !isLastSingleMember && (
                <View style={{ marginHorizontal: 16, marginTop: 4, marginBottom: 4, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 8 }}>
                  <View style={{ flexDirection: 'row', backgroundColor: '#E2E8F0', borderRadius: 8, padding: 2, gap: 4 }}>
                    <TouchableOpacity
                      onPress={() => { setDrawMode('random'); setPrivilegedWinnerId(null); }}
                      style={{ flex: 1, paddingVertical: 6, borderRadius: 6, alignItems: 'center', backgroundColor: drawMode === 'random' ? '#FFFFFF' : 'transparent' }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: drawMode === 'random' ? '#1B3322' : '#475569' }}>Pure Random</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setDrawMode('manual')}
                      style={{ flex: 1, paddingVertical: 6, borderRadius: 6, alignItems: 'center', backgroundColor: drawMode === 'manual' ? '#FFFBEB' : 'transparent' }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: drawMode === 'manual' ? '#92400E' : '#475569' }}>Admin Privilege (Secret)</Text>
                    </TouchableOpacity>
                  </View>
                  {drawMode === 'manual' && (
                    <Text style={{ fontSize: 10.5, color: '#92400E', marginTop: 6, lineHeight: 14 }}>
                      Tap "Set" next to your designated winner below. Users only see a normal draw and 30s dice roll.
                    </Text>
                  )}
                </View>
              )}

              {entryMode === 'direct' && (
                <View style={{ marginHorizontal: 16, marginTop: 4, marginBottom: 4, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 10, gap: 6 }}>
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#334155' }}>
                    {directMember ? `Winner: ${directMember.name}` : 'Tap an eligible member below to select as winner'}
                  </Text>
                  <TextInput
                    value={directAmount}
                    onChangeText={setDirectAmount}
                    keyboardType="numeric"
                    placeholder="Prize Amount Taken (₹)"
                    placeholderTextColor="#94A3B8"
                    style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, fontSize: 13, color: '#0F172A' }}
                  />
                </View>
              )}

              {entryMode === 'live' && (
                <View style={styles.statsAndSelectAllRow}>
                  <View style={styles.memberCountBadge}>
                    <Text style={styles.memberCountText}>
                      {isLastSingleMember ? (
                        `${t('Selected:')} ${selectedMembers.length}/1 ${t('Default Winner')}`
                      ) : (
                        `${t('Selected:')} ${selectedMembers.length}/${eligibleMembers.length} ${t('Eligible')}${ineligibleCount > 0 ? ` • ${ineligibleCount} ${t('Ineligible')}` : ''}`
                      )}
                    </Text>
                  </View>

                  {eligibleMembers.length > 0 && !loading && (
                    <TouchableOpacity 
                      style={styles.selectAllBtn} 
                      onPress={handleSelectAllEligible}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.selectAllBtnText}>
                        {allEligibleSelected ? t('Deselect All') : (isLastSingleMember ? t('Select Winner') : t('Select Eligible'))}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {isLastSingleMember && entryMode === 'live' && (
                <View style={styles.defaultWinnerBanner}>
                  <MaterialCommunityIcons name="crown" size={20} color="#D97706" />
                  <Text style={styles.defaultWinnerBannerText}>
                    {t('Final Month: Only 1 eligible member remaining')} ({eligibleMembers[0]?.name}). {t('This member is automatically awarded as the default winner.')}
                  </Text>
                </View>
              )}

              {loading ? (
                <View style={styles.modalLoadingContainer}>
                  <ActivityIndicator size="large" color="#6B46C1" />
                  <Text style={styles.modalLoadingText}>{t('Loading group members...')}</Text>
                </View>
              ) : (
                <FlatList
                  data={allMembers}
                  renderItem={renderMemberItem}
                  keyExtractor={item => item.id}
                  style={styles.membersList}
                  contentContainerStyle={styles.memberListContent}
                  showsVerticalScrollIndicator={false}
                />
              )}

              <View style={styles.memberModalFooter}>
                <TouchableOpacity
                  style={styles.cancelModalButton}
                  onPress={onClose}
                >
                  <Text style={styles.cancelModalButtonText}>{t('Cancel')}</Text>
                </TouchableOpacity>

                {entryMode === 'direct' ? (
                  <TouchableOpacity
                    style={[
                      styles.proceedModalButton,
                      (savingDirect || !directMember || !directAmount) && styles.disabledButton,
                    ]}
                    onPress={handleSaveDirectEntry}
                    disabled={savingDirect || !directMember || !directAmount}
                  >
                    {savingDirect ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.proceedModalButtonText}>
                        {t('Save Month')} {activeCycleMonth}
                      </Text>
                    )}
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[
                      styles.proceedModalButton,
                      isLastSingleMember && { backgroundColor: '#10B981' },
                      (loading || !canProceed) && styles.disabledButton,
                    ]}
                    onPress={onProceed}
                    disabled={loading || !canProceed}
                  >
                    <Text style={styles.proceedModalButtonText}>
                      {isLastSingleMember
                        ? t('Confirm Default Winner')
                        : isOverridingCompletedMonth
                          ? `Re-run (${selectedMembers.length})`
                          : `${t('Start Auction')} (${selectedMembers.length})`}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  // Modal Overlay
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Member Modal Container
  memberModalContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    width: '90%',
    maxHeight: height * 0.75,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 15,
    overflow: 'hidden',
  },
  memberModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  modalCloseButton: {
    padding: 8,
    marginLeft: 12,
  },
  memberModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937',
    fontFamily:
      Platform.OS === 'android' ? 'Gilroy-SemiBold' : 'Poppins-SemiBold',
  },
  memberModalSubtitle: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
    fontWeight: '500',
  },
  statsAndSelectAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  memberCountBadge: {
    flex: 1,
  },
  memberCountText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  selectAllBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EDE9FE',
  },
  selectAllBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B46C1',
  },

  // Modal Cycle Bar
  modalCycleContainer: {
    backgroundColor: '#FAF5FF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E9D5FF',
  },
  modalCycleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalCycleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  modalCycleBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#6B46C1',
    letterSpacing: 0.5,
  },
  modalCycleHint: {
    fontSize: 11,
    color: '#7C3AED',
    fontWeight: '600',
  },
  modalMonthPillsScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  modalMonthPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalMonthPillActive: {
    backgroundColor: '#6B46C1',
    borderColor: '#5B21B6',
  },
  modalMonthPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  modalMonthPillTextActive: {
    color: '#FFFFFF',
  },

  // Members List
  membersList: {
    maxHeight: height * 0.42,
    paddingHorizontal: 16,
    paddingVertical: 8,
    paddingBottom: 36,
  },
  memberListContent: {
    paddingBottom: 10,
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    elevation: 0,
    shadowOpacity: 0,
  },
  selectedMember: {
    borderColor: '#3B82F6',
    backgroundColor: '#F0F9FF',
    elevation: 1,
  },
  ineligibleMemberCard: {
    borderColor: '#FECDD3',
    backgroundColor: '#FFF1F2',
    opacity: 0.9,
  },
  memberAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DBEAFE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  ineligibleAvatar: {
    backgroundColor: '#FEE2E2',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#3B82F6',
    fontFamily: Platform.OS === 'android' ? 'Gilroy-Bold' : 'Poppins-Bold',
  },
  ineligibleAvatarText: {
    color: '#EF4444',
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 2,
    fontFamily:
      Platform.OS === 'android' ? 'Gilroy-SemiBold' : 'Poppins-SemiBold',
  },
  ineligibleMemberName: {
    color: '#991B1B',
  },
  memberPhone: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 0,
    fontFamily:
      Platform.OS === 'android' ? 'Gilroy-Regular' : 'Poppins-Regular',
  },
  ineligibleBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  ineligibleBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B91C1C',
    letterSpacing: 0.4,
  },
  prizeTakenSubtext: {
    fontSize: 11,
    fontWeight: '600',
    color: '#DC2626',
    marginTop: 2,
  },
  checkIcon: {
    marginLeft: 12,
  },
  uncheckedIcon: {
    marginLeft: 12,
  },
  ineligibleIconWrapper: {
    marginLeft: 12,
  },

  // Modal Footer
  memberModalFooter: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    gap: 12,
  },
  cancelModalButton: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  cancelModalButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#6B7280',
    fontFamily:
      Platform.OS === 'android' ? 'Gilroy-SemiBold' : 'Poppins-SemiBold',
  },
  proceedModalButton: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  proceedModalButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily:
      Platform.OS === 'android' ? 'Gilroy-SemiBold' : 'Poppins-SemiBold',
  },
  disabledButton: {
    opacity: 0.6,
  },
  modalLoadingContainer: {
    paddingVertical: 40,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalLoadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#6B46C1',
    fontWeight: '500',
  },
  defaultWinnerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginHorizontal: 20,
    marginBottom: 10,
    gap: 8,
  },
  defaultWinnerBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#92400E',
    fontFamily: Platform.OS === 'android' ? 'Gilroy-Medium' : 'Poppins-Medium',
  },
});

export default MemberSelectingModal;
