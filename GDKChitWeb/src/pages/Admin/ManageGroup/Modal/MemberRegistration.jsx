import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X as RiCloseLine,
  Search as RiSearchLine,
  Check as RiCheckLine,
  Users as RiGroupLine,
  UserPlus as RiUserAddLine,
  Trash2 as RiDeleteBinLine,
  Loader2 as RiLoader4Line,
  Phone as RiPhoneLine,
  AlertTriangle as RiAlertLine,
  Trophy as RiTrophyLine,
  CheckCircle2 as RiCheckCircleLine
} from 'lucide-react';
import { makeRequest, safeJson, resolveMediaUrl } from '../../../../api/apiClient.js';
import { formatCurrency } from '../../../../utils/formatters.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';

const getGroupMemberInitials = (name) => {
  const raw = String(name || '?').trim();
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  return raw.slice(0, 2).toUpperCase() || '?';
};

const GroupMemberAvatar = ({ member }) => {
  const [failedSrc, setFailedSrc] = useState('');
  const rawSrc = member?.profile_image || member?.avatar;
  const imgSrc = rawSrc ? resolveMediaUrl(rawSrc) : '';
  const imgFailed = Boolean(imgSrc) && failedSrc === imgSrc;
  const displayName = member?.name || member?.nickname || '?';

  return (
    <div className="mg2-mem-avatar">
      {imgSrc && !imgFailed ? (
        <img
          src={imgSrc}
          alt={displayName}
          className="mg2-mem-avatar-img"
          onError={() => setFailedSrc(imgSrc)}
        />
      ) : (
        <span>{getGroupMemberInitials(displayName)}</span>
      )}
    </div>
  );
};

const MAX_MEMBERS = 20;

const MemberRegistration = ({ isOpen, onClose, group, onMembersUpdate, inline = false }) => {
  const { t } = useLanguage();
  const [allUsers, setAllUsers] = useState([]);
  const [allUsersLoading, setAllUsersLoading] = useState(true);
  const [allUsersError, setAllUsersError] = useState('');
  const [groupMembers, setGroupMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [membersError, setMembersError] = useState('');
  const [isAddingMembers, setIsAddingMembers] = useState(false);
  const [updatingPrizeUserId, setUpdatingPrizeUserId] = useState(null);
  
  // Member picker modal states
  const [showMemberPicker, setShowMemberPicker] = useState(false);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [searchMembers, setSearchMembers] = useState('');
  
  // Notification notice
  const [notice, setNotice] = useState(null); // { text, success }

  const memberLimit = Math.max(1, Number(group?.totalMembers) || MAX_MEMBERS);

  const fetchAvailableUsers = useCallback(async () => {
    const res = await makeRequest('/admin/users/getAllUsers');
    const data = await safeJson(res);
    if (!res.ok || !data?.success) throw new Error(data?.message || t('Unable to load available users.'));
    return Array.isArray(data.data) ? data.data : [];
  }, [t]);

  useEffect(() => {
    let isCurrent = true;
    fetchAvailableUsers()
      .then(users => {
        if (isCurrent) {
          setAllUsers(users);
          setAllUsersError('');
        }
      })
      .catch(err => {
        console.error('Failed to load users', err);
        if (isCurrent) setAllUsersError(err.message || t('Unable to load available users.'));
      })
      .finally(() => {
        if (isCurrent) setAllUsersLoading(false);
      });
    return () => { isCurrent = false; };
  }, [fetchAvailableUsers, t]);

  const retryAvailableUsers = async () => {
    setAllUsersLoading(true);
    setAllUsersError('');
    try {
      setAllUsers(await fetchAvailableUsers());
    } catch (err) {
      console.error('Failed to load users', err);
      setAllUsersError(err.message || t('Unable to load available users.'));
    } finally {
      setAllUsersLoading(false);
    }
  };

  // Load group members when modal opens or group changes
  const groupId = group?.id;
  const fetchGroupMembers = useCallback(async () => {
    if (!groupId) return [];
    const res = await makeRequest(`/admin/groups/getMembers?groupId=${groupId}`);
    const data = await safeJson(res);
    if (!res.ok || !data?.success) throw new Error(data?.message || t("Unable to load this group's members."));
    const records = data.members || data.data || [];
    return records.map(member => ({
      ...member,
      name: member.name || member.nickname || member.nick_name || member.user_name || '',
      hasWonAuction: Boolean(member.hasWonAuction || member.has_taken_auction_amount),
      amountTaken: member.amountTaken ?? member.amount_taken ?? member.auction_amount_taken ?? null,
    }));
  }, [groupId, t]);

  const applyLoadedMembers = useCallback((members) => {
    setGroupMembers(members);
    setMembersError('');
    if (typeof onMembersUpdate === 'function') {
      onMembersUpdate(groupId, members.length, members);
    }
  }, [groupId, onMembersUpdate]);

  useEffect(() => {
    if (!isOpen || !groupId) return undefined;
    let isCurrent = true;
    fetchGroupMembers()
      .then(members => {
        if (isCurrent) applyLoadedMembers(members);
      })
      .catch(err => {
        console.error('Failed to load group members', err);
        if (isCurrent) {
          setGroupMembers([]);
          setMembersError(err.message || t("Unable to load this group's members."));
        }
      })
      .finally(() => {
        if (isCurrent) setMembersLoading(false);
      });
    return () => { isCurrent = false; };
  }, [isOpen, groupId, fetchGroupMembers, applyLoadedMembers, t]);

  const retryGroupMembers = async () => {
    setMembersLoading(true);
    setMembersError('');
    try {
      applyLoadedMembers(await fetchGroupMembers());
    } catch (err) {
      console.error('Failed to load group members', err);
      setMembersError(err.message || t("Unable to load this group's members."));
    } finally {
      setMembersLoading(false);
    }
  };

  // Handle member addition
  const confirmAddMembers = async () => {
    if (isAddingMembers) return;
    if (selectedMembers.length === 0) {
      alert(t('Please select at least one member to add.'));
      return;
    }
    setIsAddingMembers(true);
    try {
      setNotice(null);
      const res = await makeRequest('/admin/groups/addMembers', {
        method: 'POST',
        body: JSON.stringify({ groupId: group.id, members: selectedMembers.map(m => m.id) }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || t('Failed to add members'));

      const newMembers = selectedMembers.map(u => ({
        userId: u.id,
        name: u.name || u.nickname || '',
        phone: u.phone || '--',
        nickname: u.nickname,
      }));

      const updatedMembers = [...groupMembers, ...newMembers];
      setGroupMembers(updatedMembers);
      
      if (typeof onMembersUpdate === 'function') {
        onMembersUpdate(group.id, updatedMembers.length, updatedMembers);
      }

      setShowMemberPicker(false);
      setSelectedMembers([]);
      setNotice({ text: t('Members added successfully'), success: true });
    } catch (err) {
      setNotice({ text: err?.message || t('Failed to add members'), success: false });
    } finally {
      setIsAddingMembers(false);
    }
  };

  // Handle member removal
  const removeMember = async (member) => {
    const memberLabel = member.name || member.nickname || t('Unnamed');
    if (!window.confirm(t('Remove {name} from this group?', { name: memberLabel }))) return;
    try {
      setNotice(null);
      const res = await makeRequest('/admin/groups/removeMembers', {
        method: 'POST',
        body: JSON.stringify({ groupId: group.id, members: [member.userId || member.id] }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || t('Failed to remove'));
      
      const memberId = String(member.userId || member.id);
      const updatedMembers = groupMembers.filter(m => String(m.userId || m.id) !== memberId);
      setGroupMembers(updatedMembers);
      
      if (typeof onMembersUpdate === 'function') {
        onMembersUpdate(group.id, updatedMembers.length, updatedMembers);
      }

      setNotice({ text: t('{name} removed from group', { name: memberLabel }), success: true });
    } catch (err) {
      setNotice({ text: err?.message || t('Failed to remove'), success: false });
    }
  };

  // Handle toggling whether this member received the auction amount
  const handleToggleAuctionPrize = async (member) => {
    const isCurrentlyWon = Boolean(member.hasWonAuction);
    const targetState = !isCurrentlyWon;
    let prizeAmount = member.amountTaken || group?.groupAmount || 100000;
    const memberLabel = member.name || t('this member');

    if (targetState) {
      const promptVal = window.prompt(
        t('Enter the auction amount received by {name} (₹):', { name: memberLabel }),
        String(prizeAmount)
      );
      if (promptVal === null) return; // Cancelled
      prizeAmount = Number(promptVal) || prizeAmount;
    } else {
      if (!window.confirm(t('Are you sure you want to remove the Auction Prize Taken flag for {name}?', { name: memberLabel }))) {
        return;
      }
    }

    setUpdatingPrizeUserId(member.userId || member.id);
    setNotice(null);
    try {
      const res = await makeRequest('/admin/groups/toggleMemberAuctionPrize', {
        method: 'POST',
        body: JSON.stringify({
          groupId: group.id,
          userId: member.userId || member.id,
          hasWon: targetState,
          amountTaken: prizeAmount,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || t('Failed to update auction prize status'));
      }

      const updated = groupMembers.map(m => {
        if (String(m.userId || m.id) === String(member.userId || member.id)) {
          return {
            ...m,
            hasWonAuction: targetState,
            amountTaken: targetState ? prizeAmount : null,
          };
        }
        return m;
      });
      setGroupMembers(updated);
      if (typeof onMembersUpdate === 'function') {
        onMembersUpdate(group.id, updated.length, updated);
      }

      setNotice({ text: data.message || t('Auction prize status updated successfully'), success: true });
    } catch (err) {
      setNotice({ text: err.message || t('Error updating auction prize status'), success: false });
    } finally {
      setUpdatingPrizeUserId(null);
    }
  };

  // Memoized lists of available users
  const usersNotInGroup = useMemo(() => {
    const existing = new Set(groupMembers.map(m => String(m.userId || m.id)));
    return allUsers.filter(u => !existing.has(String(u.id)));
  }, [allUsers, groupMembers]);

  const filteredAvailableUsers = useMemo(() => {
    if (!searchMembers.trim()) return usersNotInGroup;
    const q = searchMembers.trim().toLowerCase();
    return usersNotInGroup.filter(u =>
      String(u.name || u.nickname || '').toLowerCase().includes(q) ||
      String(u.phone || '').includes(q)
    );
  }, [usersNotInGroup, searchMembers]);

  if (!inline && !isOpen) return null;

  const innerContent = (
    <>
      {/* Notice alert */}
      {notice && (
        <div style={{ background: notice.success ? '#d1fae5' : '#fee2e2', color: notice.success ? '#065f46' : '#991b1b', padding: '10px 12px', borderRadius: '6px', fontSize: 13, fontWeight: 600, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          {notice.success ? <RiCheckLine size={15} /> : <RiAlertLine size={15} />}
          {notice.text}
        </div>
      )}

      {/* Stats view */}
      <div className="mg2-stats-container">
        <div className="mg2-stat-card total-members">
          <div className="mg2-stat-content">
            <RiGroupLine size={17} color="#15803d" />
            <span className="mg2-stat-count">{groupMembers.length}</span>
          </div>
          <span className="mg2-stat-label">{t('Total Members')}</span>
        </div>
        <div className="mg2-stat-card available-slots">
          <div className="mg2-stat-content">
            <RiUserAddLine size={17} color="#1B3322" />
            <span className="mg2-stat-count">{Math.max(0, memberLimit - groupMembers.length)}</span>
          </div>
          <span className="mg2-stat-label">{t('Available Slots')}</span>
        </div>
      </div>

      {/* Members list */}
      <div className="mg2-members-list-card">
        {membersLoading ? (
          <div style={{ textAlign: 'center', padding: '32px 0', color: '#64748b' }}>
            <RiLoader4Line size={28} className="spin-anim" />
          </div>
        ) : groupMembers.length === 0 ? (
          membersError ? (
            <div className="mg2-inline-error" role="alert">
              <RiAlertLine size={18} />
              <span>{membersError}</span>
              <button type="button" onClick={retryGroupMembers}>{t('Retry')}</button>
            </div>
          ) : (
          <div style={{ textAlign: 'center', padding: '32px 0', color: '#64748b' }}>
            <RiGroupLine size={40} color="#cbd5e1" style={{ marginBottom: 12 }} />
            <p style={{ margin: 0, fontSize: 14 }}>{t('No members registered in this group yet.')}</p>
          </div>
          )
        ) : (
          groupMembers.map(m => (
            <div key={m.userId || m.id} className="mg2-mem-row" style={{ alignItems: 'flex-start', padding: '12px 14px' }}>
              <GroupMemberAvatar member={m} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <p className="mg2-mem-name" style={{ margin: 0 }}>{m.name || m.nickname || t('Unnamed')}</p>
                  {m.hasWonAuction ? (
                    <span className="mg2-prize-badge claimed">
                      <RiTrophyLine size={11} /> {t('Prize Received: {amount}', { amount: formatCurrency(m.amountTaken || group?.groupAmount || 0) })}
                    </span>
                  ) : (
                    <span className="mg2-prize-badge eligible">
                      {t('Eligible for Auction')}
                    </span>
                  )}
                </div>
                <p className="mg2-mem-phone" style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, marginBottom: 0 }}>
                  <RiPhoneLine size={11} /> {m.phone || '--'}
                </p>
                {Array.isArray(m.wonCycleNumbers) && m.wonCycleNumbers.length > 0 && (
                  <p className="mg2-mem-cycle-meta">
                    {m.wonCycleNumbers.length === 1
                      ? t('Auction prize recorded in cycle: {cycles}', { cycles: m.wonCycleNumbers.join(', ') })
                      : t('Auction prize recorded in cycles: {cycles}', { cycles: m.wonCycleNumbers.join(', ') })}
                  </p>
                )}
              </div>
              
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => handleToggleAuctionPrize(m)}
                  disabled={updatingPrizeUserId === (m.userId || m.id)}
                  className={`mg2-prize-toggle-btn ${m.hasWonAuction ? 'claimed' : ''}`}
                  title={m.hasWonAuction ? t('Click to revoke prize flag') : t('Mark that this user received auction prize')}
                >
                  {updatingPrizeUserId === (m.userId || m.id) ? (
                    <RiLoader4Line size={12} className="spin-anim" />
                  ) : m.hasWonAuction ? (
                    <>
                      <RiCheckCircleLine size={12} color="#15803d" />
                      <span>{t('Prize Claimed')}</span>
                    </>
                  ) : (
                    <>
                      <RiTrophyLine size={12} color="#475569" />
                      <span>{t('Set Prize Taken')}</span>
                    </>
                  )}
                </button>
                <button className="mg2-rem-btn" onClick={() => removeMember(m)} title={t('Remove Member')}>
                  <RiDeleteBinLine size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Bottom actions */}
      <div style={{ paddingTop: 12, borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button
          className="mg2-dashed-add-btn"
          disabled={groupMembers.length >= memberLimit}
          onClick={() => {
            setSearchMembers('');
            setSelectedMembers([]);
            setShowMemberPicker(true);
          }}
        >
          <RiUserAddLine size={16} />
          <span>{t('Add Members')}</span>
        </button>
        
        {groupMembers.length >= memberLimit && (
          <p className="mg2-limit-reached-txt">
            {t('This group has reached its capacity of {limit} members.', { limit: memberLimit })}
          </p>
        )}

        {!inline && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
            <button type="button" className="mg2-modal-cancel-btn" onClick={onClose} style={{ maxWidth: 100 }}>{t('Close')}</button>
          </div>
        )}
      </div>

      {/* Multi-Select Member Picker Popup Overlay */}
      {showMemberPicker && (
        <div className="rn-modal-backdrop" onClick={() => setShowMemberPicker(false)} style={{ zIndex: 20000 }}>
          <div className="rn-modal mg2-picker-modal" onClick={e => e.stopPropagation()}>
            <div className="mg2-picker-head">
              <div className="mg2-picker-title-row">
                <h3 className="mg2-picker-title">{t('Select Members')}</h3>
                {selectedMembers.length > 0 && (
                  <span className="mg2-picker-badge">{selectedMembers.length}</span>
                )}
              </div>
              <div className="mg2-picker-actions-right">
                {selectedMembers.length > 0 && (
                  <button className="mg2-picker-clear-btn" onClick={() => setSelectedMembers([])}>
                    {t('Clear')}
                  </button>
                )}
                <button className="mg2-picker-close-btn" onClick={() => setShowMemberPicker(false)} title={t('Close')}>
                  <RiCloseLine size={20} />
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="mg2-picker-search-container">
              <RiSearchLine size={16} className="mg2-picker-search-icon" />
              <input
                type="text"
                className="mg2-picker-search-input"
                placeholder={t('Search by name or phone...')}
                value={searchMembers}
                onChange={e => setSearchMembers(e.target.value)}
                autoFocus
              />
              {searchMembers && (
                <button className="mg2-picker-search-clear" onClick={() => setSearchMembers('')} title={t('Clear search')}>
                  <RiCloseLine size={14} />
                </button>
              )}
            </div>

            {/* Select All Button */}
            {filteredAvailableUsers.length > 0 && (
              <div className="mg2-picker-select-all-row">
                <button
                  className="mg2-picker-select-all-btn"
                  onClick={() => {
                    const currentCount = groupMembers.length;
                    const slots = memberLimit - currentCount;
                    if (filteredAvailableUsers.length > slots) {
                      alert(t('Limit Reached: You can only add {slots} more member(s). Only the first {slots} members will be selected.', { slots }));
                      setSelectedMembers(filteredAvailableUsers.slice(0, slots));
                    } else {
                      setSelectedMembers(filteredAvailableUsers);
                    }
                  }}
                >
                  <RiCheckLine size={14} style={{ marginRight: 4 }} /> {t('Select All')}
                </button>
              </div>
            )}

            {/* Scrollable list of available users */}
            <div className="mg2-picker-list">
              {allUsersLoading ? (
                <div className="mg2-picker-empty"><RiLoader4Line size={24} className="spin-anim" /><p>{t('Loading available users...')}</p></div>
              ) : allUsersError ? (
                <div className="mg2-picker-empty mg2-picker-error" role="alert">
                  <RiAlertLine size={24} />
                  <p>{allUsersError}</p>
                  <button type="button" onClick={retryAvailableUsers}>{t('Retry loading users')}</button>
                </div>
              ) : filteredAvailableUsers.length === 0 ? (
                <div className="mg2-picker-empty">
                  <RiGroupLine size={32} color="#cbd5e1" style={{ marginBottom: 8 }} />
                  <p style={{ margin: 0 }}>{searchMembers ? t('No members match search') : t('No available members to add')}</p>
                </div>
              ) : (
                filteredAvailableUsers.map(u => {
                  const isSelected = selectedMembers.some(m => String(m.id) === String(u.id));
                  return (
                    <div
                      key={u.id}
                      className={`mg2-picker-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => {
                        if (isSelected) {
                          setSelectedMembers(prev => prev.filter(m => String(m.id) !== String(u.id)));
                        } else {
                          const currentCount = groupMembers.length;
                          const totalAfterAdd = currentCount + selectedMembers.length + 1;
                          if (totalAfterAdd > memberLimit) {
                            alert(t('Limit Reached: You can only add {slots} more member(s).', { slots: memberLimit - currentCount }));
                            return;
                          }
                          setSelectedMembers(prev => [...prev, u]);
                        }
                      }}
                    >
                      <div className="mg2-picker-checkbox">
                        {isSelected && <RiCheckLine size={14} color="#ffffff" />}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p className="mg2-mem-name">{u.name || u.nickname || t('Unnamed')}</p>
                        <p className="mg2-mem-phone" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <RiPhoneLine size={11} /> {u.phone || '--'}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer with Add Button */}
            <div className="mg2-picker-footer">
              <button
                className="mg2-picker-add-btn"
                disabled={selectedMembers.length === 0 || isAddingMembers}
                onClick={confirmAddMembers}
              >
                {isAddingMembers
                  ? t('Adding members…')
                  : selectedMembers.length === 0
                    ? t('Add Member')
                    : selectedMembers.length === 1
                      ? t('Add {count} Member', { count: 1 })
                      : t('Add {count} Members', { count: selectedMembers.length })}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (inline) {
    return (
      <div className="mg2-inline-members-wrap">
        {innerContent}
      </div>
    );
  }

  return (
    <div className="rn-modal-backdrop" onClick={onClose}>
      <div className="rn-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 500, display: 'flex', flexDirection: 'column', maxHeight: '85vh' }}>
        {/* Modal Header */}
        <div className="mg2-modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, borderBottom: '1px solid #e2e8f0', paddingBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>{t('Group Members')}</h3>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: '#64748b' }}>{group?.groupName || group?.name || t('Group Name')}</p>
          </div>
          <button className="rp-close" onClick={onClose} aria-label={t('Close')} style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}>
            <RiCloseLine size={18} />
          </button>
        </div>

        {innerContent}
      </div>
    </div>
  );
};

export default MemberRegistration;
