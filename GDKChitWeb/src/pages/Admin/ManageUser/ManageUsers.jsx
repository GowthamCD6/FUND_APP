import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeRequest, safeJson, resolveMediaUrl } from '../../../api/apiClient.js';
import { formatDate } from '../../../utils/formatters.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import {
  Search as RiSearchLine, User as RiUserLine, ShieldCheck as RiShieldUserLine,
  Pencil as RiEditLine, Trash2 as RiDeleteBinLine, X as RiCloseLine, Check as RiCheckLine,
  Phone as RiPhoneLine, Calendar as RiCalendarLine, Users as RiGroupLine,
  ChevronLeft, ChevronRight, Hash, AtSign, Loader2 as RiLoader4Line, AlertTriangle as RiAlertLine,
  Clock as RiTimeLine, ChevronRight as RiArrowRightSLine, RefreshCw as RiRefreshLine,
  Copy as RiCopyLine, Key as RiKeyLine, Ban as RiBanLine, UserCheck as RiUserCheckLine,
  MessageSquare as RiMessageLine, ExternalLink as RiExternalLinkLine, ShieldAlert,
  UserPlus, Lock as RiLockLine, Eye as RiEyeLine, EyeOff as RiEyeOffLine, MapPin as RiMapPinLine,
  ArrowUpDown, ArrowUp, ArrowDown
} from 'lucide-react';
import './ManageUsers.css';

const getInitials = (u) => {
  const raw = String(u?.name || u?.nickname || '?').trim();
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  return raw.slice(0, 2).toUpperCase() || '?';
};

const MemberAvatar = ({ user, size = 36, showStatusDot = false }) => {
  const { t } = useLanguage();
  const [failedSrc, setFailedSrc] = useState('');
  const rawSrc = user?.profile_image || user?.avatar;
  const imgSrc = rawSrc ? resolveMediaUrl(rawSrc) : '';
  const imgFailed = Boolean(imgSrc) && failedSrc === imgSrc;

  const isAdmin = String(user?.type || '').toLowerCase() === 'admin';
  const isBlocked = Number(user?.isActive) === 0;
  const variant = isBlocked ? 'blocked' : isAdmin ? 'admin' : 'user';

  return (
    <div
      className={`mu-avatar-shell ${variant}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.34)),
      }}
    >
      {imgSrc && !imgFailed ? (
        <img
          src={imgSrc}
          alt={user?.name || t('Member')}
          className="mu-avatar-img"
          onError={() => setFailedSrc(imgSrc)}
        />
      ) : (
        <span className="mu-avatar-initials">{getInitials(user)}</span>
      )}
      {showStatusDot && (
        <span
          className={`mu-avatar-status-dot ${isBlocked ? 'blocked' : 'active'}`}
          title={isBlocked ? t('Account Blocked') : t('Active Account')}
        />
      )}
    </div>
  );
};

// Safe date of birth formatter without UTC day-shift
const formatDOB = (dobStr, language = 'en') => {
  if (!dobStr || dobStr === 'N/A' || dobStr === 'null' || dobStr === 'undefined') return '--';
  const str = String(dobStr).trim();
  if (!str) return '--';

  const months = language === 'ta'
    ? ['ஜன', 'பிப்', 'மார்', 'ஏப்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆக', 'செப்', 'அக்', 'நவ', 'டிச']
    : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // If ISO string with timestamp (e.g. 2007-01-31T18:30:00.000Z), convert via Date object so local timezone (+05:30) is preserved
  if (str.includes('T')) {
    const d = new Date(str);
    if (!Number.isNaN(d.getTime())) {
      const year = d.getFullYear();
      const day = String(d.getDate()).padStart(2, '0');
      return `${day} ${months[d.getMonth()]} ${year}`;
    }
  }

  const clean = str.split('T')[0];

  // Match YYYY-MM-DD
  const ymdMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdMatch) {
    const [, y, m, d] = ymdMatch;
    const monthIndex = parseInt(m, 10) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      return `${d} ${months[monthIndex]} ${y}`;
    }
  }

  // Match DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = clean.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    const monthIndex = parseInt(m, 10) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      return `${d} ${months[monthIndex]} ${y}`;
    }
  }

  return clean;
};

const UserTableSkeleton = () => {
  const { t } = useLanguage();
  return (
  <div className="mu-table-container skeleton-pulse">
    <div className="mu-table-topbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 150, height: 16, background: '#e2e8f0', borderRadius: 4 }} />
        <div style={{ width: 70, height: 20, background: '#f1f5f9', borderRadius: 999 }} />
      </div>
      <div style={{ width: 92, height: 32, background: '#f1f5f9', borderRadius: 8 }} />
    </div>
    <div className="mu-table-wrapper">
      <table className="mu-table">
        <thead>
          <tr>
            <th style={{ width: 48 }}>#</th>
            <th>{t('Member')}</th>
            <th>{t('Contact')}</th>
            <th>{t('Role')}</th>
            <th>{t('Status')}</th>
            <th>{t('Date of Birth')}</th>
            <th>{t('Joined')}</th>
            <th style={{ width: 132, textAlign: 'right' }}>{t('Actions')}</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 6 }).map((_, i) => (
            <tr key={i} style={{ pointerEvents: 'none' }}>
              <td><div style={{ width: 18, height: 12, background: '#e2e8f0', borderRadius: 4 }} /></td>
              <td>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <div style={{ width: 36, height: 36, background: '#e2e8f0', borderRadius: '50%' }} />
                  <div>
                    <div style={{ width: 128, height: 14, background: '#e2e8f0', borderRadius: 4, marginBottom: 6 }} />
                    <div style={{ width: 76, height: 10, background: '#f1f5f9', borderRadius: 4 }} />
                  </div>
                </div>
              </td>
              <td><div style={{ width: 102, height: 12, background: '#e2e8f0', borderRadius: 4 }} /></td>
              <td><div style={{ width: 68, height: 22, background: '#e2e8f0', borderRadius: 999 }} /></td>
              <td><div style={{ width: 72, height: 22, background: '#e2e8f0', borderRadius: 999 }} /></td>
              <td><div style={{ width: 84, height: 12, background: '#e2e8f0', borderRadius: 4 }} /></td>
              <td><div style={{ width: 84, height: 12, background: '#e2e8f0', borderRadius: 4 }} /></td>
              <td>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                  <div style={{ width: 30, height: 30, background: '#e2e8f0', borderRadius: 6 }} />
                  <div style={{ width: 30, height: 30, background: '#e2e8f0', borderRadius: 6 }} />
                  <div style={{ width: 58, height: 30, background: '#e2e8f0', borderRadius: 6 }} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
  );
};

const ManageUsers = () => {
  const navigate = useNavigate();
  const { t, language } = useLanguage();

  // State
  const [users, setUsers] = useState([]);
  const [status, setStatus] = useState('loading');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [selectedUser, setSelectedUser] = useState(null);
  const [viewMode, setViewMode] = useState(null); // 'view'|'edit'|'password'|'delete'

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState('user');
  const [editNickname, setEditNickname] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editYear, setEditYear] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [notice, setNotice] = useState(null); // {text, success}

  // Add Member Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({ name: '', phone: '', nickname: '', dob: '', yob: '', role: 'user' });
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState('');

  // Password Management inside drawer
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswordText, setShowPasswordText] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Groups for user
  const [userGroups, setUserGroups] = useState([]);
  const [allGroupsList, setAllGroupsList] = useState([]);
  const [assignGroupId, setAssignGroupId] = useState('');
  const [assigningGroup, setAssigningGroup] = useState(false);
  const [groupsLoading, setGroupsLoading] = useState(false);

  // Pagination & Sorting (10 rows is standard and clean for tabular display)
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [copiedPhoneId, setCopiedPhoneId] = useState(null);
  const [inlineConfirm, setInlineConfirm] = useState(null); // 'block' | 'unblock' | 'resetPassword' | null
  const [blockReasonInput, setBlockReasonInput] = useState(() => t('Administrative block'));
  const [confirmRemoveGroupId, setConfirmRemoveGroupId] = useState(null);
  const itemsPerPage = 10;

  // ── Load users from API ──────────────────────────────────
  const loadUsers = useCallback(async () => {
    try {
      setStatus('loading');
      const res = await makeRequest('/admin/users/getAllUsers');
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || t('Failed to load users'));
      setUsers(data.data || []);
      setStatus('ready');
    } catch (err) {
      setStatus('error');
    }
  }, [t]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  // Parse actual user's enrolled groups from API contributedGroups
  const getUserGroupsList = useCallback((contributedGroupsStr) => {
    if (!contributedGroupsStr || contributedGroupsStr === 'None') return [];
    return contributedGroupsStr
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }, []);

  const getRealGroupCount = useCallback((user) => {
    const list = getUserGroupsList(user?.contributedGroups);
    return list.length;
  }, [getUserGroupsList]);

  const syncFormFromUser = useCallback((user) => {
    if (!user) return;
    setEditName(user.name || user.nickname || '');
    setEditPhone(user.phone || '');
    setEditEmail(user.email || user.mail || '');
    setEditRole(String(user.type || 'user').toLowerCase());
    setEditNickname(user.nickname || '');
    const rawDob = user.dateOfBirth && user.dateOfBirth !== 'N/A' ? String(user.dateOfBirth).split('T')[0] : '';
    const rawYob = user.yearOfBirth && user.yearOfBirth !== 'N/A'
      ? String(user.yearOfBirth)
      : (rawDob.length >= 4 ? rawDob.substring(0, 4) : '');
    setEditDob(rawDob);
    setEditYear(rawYob);
  }, []);

  // Open user panel with their real enrolled groups
  const openUser = useCallback((user, mode = 'view') => {
    setSelectedUser(user);
    setViewMode(mode);
    setNotice(null);
    setNewPassword('');
    setConfirmPassword('');
    setInlineConfirm(null);
    setBlockReasonInput(t('Administrative block'));
    setConfirmRemoveGroupId(null);
    if (mode === 'edit' || mode === 'view' || mode === 'password') {
      syncFormFromUser(user);
    }
    if (mode === 'view') {
      setAssignGroupId('');
      loadUserGroups(user);
    }
  }, [syncFormFromUser, t]);

  const loadUserGroups = async (user) => {
    setGroupsLoading(true);
    setUserGroups([]);
    try {
      const res = await makeRequest('/admin/groups/getGroups');
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        const allGroups = data.data || [];
        setAllGroupsList(allGroups);
        const enrolledNames = getUserGroupsList(user?.contributedGroups);
        
        // Match groups where user is a participant
        const matched = allGroups.filter(g => {
          const gName = (g.name || g.group_name || '').trim().toLowerCase();
          return enrolledNames.some(en => en.toLowerCase() === gName);
        });
        
        setUserGroups(matched);
      }
    } catch (err) {
      console.warn('Error loading user groups:', err);
    } finally {
      setGroupsLoading(false);
    }
  };

  const handleAssignUserToGroup = async () => {
    if (!selectedUser || !assignGroupId) return;
    setAssigningGroup(true);
    setNotice(null);
    try {
      const res = await makeRequest('/admin/groups/addMembers', {
        method: 'POST',
        body: JSON.stringify({ groupId: Number(assignGroupId), members: [selectedUser.id] }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        const targetGroup = allGroupsList.find(g => String(g.id) === String(assignGroupId));
        const gName = targetGroup?.name || targetGroup?.group_name || '';
        const nextList = Array.from(new Set([...getUserGroupsList(selectedUser.contributedGroups), gName])).filter(Boolean);
        const nextStr = nextList.length ? nextList.join(', ') : 'None';
        const updatedUser = { ...selectedUser, contributedGroups: nextStr };
        setSelectedUser(updatedUser);
        setUsers(prev => prev.map(u => (u.id === selectedUser.id ? updatedUser : u)));
        if (targetGroup) setUserGroups(prev => [...prev, targetGroup]);
        setAssignGroupId('');
        setNotice({ text: t('Assigned {name} to {group}!', { name: selectedUser.name, group: gName }), success: true });
      } else {
        setNotice({ text: data?.message || t('Failed to assign user to group'), success: false });
      }
    } catch (err) {
      setNotice({ text: t('Network error assigning user to group'), success: false });
    } finally {
      setAssigningGroup(false);
    }
  };

  const handleRemoveUserFromGroup = async (group) => {
    if (!selectedUser || !group?.id) return;
    const gName = group.name || group.group_name || t('this group');
    setAssigningGroup(true);
    setNotice(null);
    try {
      const res = await makeRequest('/admin/groups/removeMembers', {
        method: 'POST',
        body: JSON.stringify({ groupId: Number(group.id), members: [selectedUser.id] }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        const nextList = getUserGroupsList(selectedUser.contributedGroups).filter(n => n.toLowerCase() !== gName.toLowerCase());
        const nextStr = nextList.length ? nextList.join(', ') : 'None';
        const updatedUser = { ...selectedUser, contributedGroups: nextStr };
        setSelectedUser(updatedUser);
        setUsers(prev => prev.map(u => (u.id === selectedUser.id ? updatedUser : u)));
        setUserGroups(prev => prev.filter(g => String(g.id) !== String(group.id)));
        setConfirmRemoveGroupId(null);
        setNotice({ text: t('Removed from {group}', { group: gName }), success: true });
      } else {
        setNotice({ text: data?.message || t('Failed to remove user from group'), success: false });
      }
    } catch (err) {
      setNotice({ text: t('Network error removing user from group'), success: false });
    } finally {
      setAssigningGroup(false);
    }
  };

  const closePanel = useCallback(() => {
    setSelectedUser(null);
    setViewMode(null);
    setNotice(null);
    setInlineConfirm(null);
    setConfirmRemoveGroupId(null);
  }, []);

  useEffect(() => {
    if (!selectedUser || !viewMode) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closePanel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedUser, viewMode, closePanel]);

  const switchDrawerTab = (nextMode) => {
    setNotice(null);
    setInlineConfirm(null);
    setConfirmRemoveGroupId(null);
    if (nextMode === 'edit' && selectedUser) {
      syncFormFromUser(selectedUser);
    }
    setViewMode(nextMode);
  };

  // ── Save edit with Real API ──────────────────────────────
  const saveEdit = async () => {
    if (!editName.trim()) {
      setNotice({ text: t('Please enter a valid user name'), success: false });
      return;
    }
    const cleanPhone = editPhone.replace(/\s+/g, '').trim();
    if (cleanPhone && !/^[0-9]{10}$/.test(cleanPhone)) {
      setNotice({ text: t('Phone number must be a valid 10-digit mobile number'), success: false });
      return;
    }
    const cleanEmail = editEmail.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setNotice({ text: t('Please enter a valid email address'), success: false });
      return;
    }
    const finalYob = editYear ? editYear.trim() : (editDob ? editDob.substring(0, 4) : '');
    if (finalYob && !/^(19|20)\d{2}$/.test(finalYob)) {
      setNotice({ text: t('Year of Birth must be a valid 4-digit year'), success: false });
      return;
    }

    setEditLoading(true);
    setNotice(null);
    try {
      const finalDob = editDob || (finalYob ? `${finalYob}-01-01` : null);

      const res = await makeRequest('/admin/users/updateUser', {
        method: 'POST',
        body: JSON.stringify({
          userId: selectedUser.id,
          name: editName.trim(),
          phone: cleanPhone,
          email: cleanEmail,
          type: editRole,
          nickname: editNickname.trim(),
          yearOfBirth: finalYob,
          dateOfBirth: finalDob,
        }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        const updatedFields = {
          name: editName.trim(),
          phone: cleanPhone,
          email: cleanEmail,
          type: editRole,
          nickname: editNickname.trim(),
          yearOfBirth: finalYob,
          dateOfBirth: finalDob,
        };
        const updatedUser = { ...selectedUser, ...updatedFields };
        setUsers(prev => prev.map(u => (u.id === selectedUser.id ? { ...u, ...updatedFields } : u)));
        setSelectedUser(updatedUser);
        setNotice({ text: t('Member details updated successfully.'), success: true });
        setViewMode('view');
        loadUserGroups(updatedUser);
      } else {
        setNotice({ text: data?.message || t('Failed to update user'), success: false });
      }
    } catch (err) {
      setNotice({ text: t('Network error: Failed to update user'), success: false });
    } finally {
      setEditLoading(false);
    }
  };

  // ── Add New Member with Real API ─────────────────────────
  const handleAddMember = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!addForm.name.trim()) {
      setAddError(t('Full name is required'));
      return;
    }
    const phoneClean = addForm.phone.replace(/\s+/g, '');
    if (!phoneClean || !/^[0-9]{10}$/.test(phoneClean)) {
      setAddError(t('Please enter a valid 10-digit phone number'));
      return;
    }
    const finalYob = addForm.yob ? addForm.yob.trim() : (addForm.dob ? addForm.dob.substring(0, 4) : '');
    if (!finalYob || finalYob.length !== 4) {
      setAddError(t('Please enter a valid 4-digit Year of Birth'));
      return;
    }

    setAddLoading(true);
    setAddError('');
    try {
      const res = await makeRequest('/admin/users/addUser', {
        method: 'POST',
        body: JSON.stringify({
          name: addForm.name.trim(),
          phoneNumber: phoneClean,
          role: addForm.role,
          yearOfBirth: finalYob,
          dateOfBirth: addForm.dob || `${finalYob}-01-01`,
          nickname: addForm.nickname.trim(),
        }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setShowAddModal(false);
        setAddForm({ name: '', phone: '', nickname: '', dob: '', yob: '', role: 'user' });
        loadUsers();
      } else {
        setAddError(data?.message || t('Failed to add member'));
      }
    } catch (err) {
      setAddError(t('Network error: Failed to add member'));
    } finally {
      setAddLoading(false);
    }
  };

  // ── Custom Password Update with Real API ─────────────────
  const handleChangePassword = async () => {
    if (!selectedUser) return;
    if (!newPassword || newPassword.length < 4) {
      setNotice({ text: t('Password must be at least 4 characters long'), success: false });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice({ text: t('Passwords do not match'), success: false });
      return;
    }
    setPasswordLoading(true);
    setNotice(null);
    try {
      const res = await makeRequest('/admin/users/updatePassword', {
        method: 'POST',
        body: JSON.stringify({
          userId: selectedUser.id,
          newPassword: newPassword.trim(),
        }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setNotice({ text: t('Password for {name} updated successfully!', { name: selectedUser.name || t('user') }), success: true });
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setNotice({ text: data?.message || t('Failed to update password'), success: false });
      }
    } catch (err) {
      setNotice({ text: t('Network error: Could not update password'), success: false });
    } finally {
      setPasswordLoading(false);
    }
  };

  // ── Delete with Real API ─────────────────────────────────
  const [deleteLoading, setDeleteLoading] = useState(false);
  const deleteUser = async () => {
    setDeleteLoading(true);
    setNotice(null);
    try {
      const res = await makeRequest('/admin/users/deleteUser', {
        method: 'POST',
        body: JSON.stringify({ userId: selectedUser.id }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setUsers(prev => prev.filter(u => u.id !== selectedUser.id));
        closePanel();
      } else {
        setNotice({ text: data?.message || t('Failed to delete user'), success: false });
      }
    } catch (err) {
      setNotice({ text: t('Network error: Failed to delete user'), success: false });
    } finally {
      setDeleteLoading(false);
    }
  };

  // ── Block / Unblock Shortcut ─────────────────────────────
  const [blockLoading, setBlockLoading] = useState(false);
  const executeToggleBlock = async () => {
    if (!selectedUser) return;
    const isCurrentlyBlocked = Number(selectedUser.isActive) === 0;

    if (isCurrentlyBlocked) {
      setBlockLoading(true);
      try {
        const res = await makeRequest('/admin/users/unblock', {
          method: 'POST',
          body: JSON.stringify({ userId: selectedUser.id }),
        });
        const data = await safeJson(res);
        if (res.ok && data?.success) {
          setUsers(prev => prev.map(u => (u.id === selectedUser.id ? { ...u, isActive: 1, blockReason: null } : u)));
          setSelectedUser(prev => ({ ...prev, isActive: 1, blockReason: null }));
          setInlineConfirm(null);
          setNotice({ text: t('Member account unblocked and access restored.'), success: true });
        } else {
          setNotice({ text: data?.message || t('Failed to unblock user'), success: false });
        }
      } catch (err) {
        setNotice({ text: t('Network error: Could not unblock'), success: false });
      } finally {
        setBlockLoading(false);
      }
    } else {
      const reason = blockReasonInput.trim();
      if (!reason) {
        setNotice({ text: t('Please enter a reason for blocking this account.'), success: false });
        return;
      }
      setBlockLoading(true);
      try {
        const res = await makeRequest('/admin/users/block', {
          method: 'POST',
          body: JSON.stringify({ userId: selectedUser.id, reason }),
        });
        const data = await safeJson(res);
        if (res.ok && data?.success) {
          setUsers(prev => prev.map(u => (u.id === selectedUser.id ? { ...u, isActive: 0, blockReason: reason } : u)));
          setSelectedUser(prev => ({ ...prev, isActive: 0, blockReason: reason }));
          setInlineConfirm(null);
          setNotice({ text: t('Member account has been blocked.'), success: true });
        } else {
          setNotice({ text: data?.message || t('Failed to block user'), success: false });
        }
      } catch (err) {
        setNotice({ text: t('Network error: Could not block user'), success: false });
      } finally {
        setBlockLoading(false);
      }
    }
  };

  // ── Reset Password Shortcut ──────────────────────────────
  const [resetLoading, setResetLoading] = useState(false);
  const executeResetPassword = async () => {
    if (!selectedUser) return;
    setResetLoading(true);
    try {
      const res = await makeRequest('/admin/users/resetPassword', {
        method: 'POST',
        body: JSON.stringify({ userId: selectedUser.id }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setInlineConfirm(null);
        setNotice({
          text: t('Password reset to default birth year: {password}', { password: data.defaultPassword || selectedUser.yearOfBirth || t('YOB') }),
          success: true,
        });
      } else {
        setNotice({ text: data?.message || t('Failed to reset password'), success: false });
      }
    } catch (err) {
      setNotice({ text: t('Network error: Could not reset password'), success: false });
    } finally {
      setResetLoading(false);
    }
  };

  // ── Copy to Clipboard ───────────────────────────────────
  const [copyNotice, setCopyNotice] = useState('');
  const copyToClipboard = (text, label) => {
    if (!text || text === '--') return;
    navigator.clipboard?.writeText(String(text));
    setCopyNotice(label);
    setTimeout(() => setCopyNotice(''), 2200);
  };

  // ── Filtered lists ───────────────────────────────────────
  const counts = useMemo(() => ({
    all: users.length,
    admin: users.filter(u => String(u.type || '').toLowerCase() === 'admin').length,
    user: users.filter(u => String(u.type || '').toLowerCase() !== 'admin').length,
    blocked: users.filter(u => Number(u.isActive) === 0).length,
  }), [users]);

  const filteredUsers = useMemo(() => {
    let list = users;
    if (activeFilter !== 'all') {
      if (activeFilter === 'admin') {
        list = list.filter(u => String(u.type || '').toLowerCase() === 'admin');
      } else if (activeFilter === 'blocked') {
        list = list.filter(u => Number(u.isActive) === 0);
      } else {
        list = list.filter(u => String(u.type || '').toLowerCase() !== 'admin');
      }
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(u =>
        String(u.name || u.nickname || '').toLowerCase().includes(q) ||
        String(u.phone || '').includes(q) ||
        String(u.nickname || '').toLowerCase().includes(q) ||
        String(u.contributedGroups || '').toLowerCase().includes(q)
      );
    }

    if (!sortConfig.key) return list;

    const dir = sortConfig.direction === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortConfig.key) {
        case 'name': {
          const av = String(a.name || a.nickname || '').toLowerCase();
          const bv = String(b.name || b.nickname || '').toLowerCase();
          return av.localeCompare(bv) * dir;
        }
        case 'role': {
          const av = String(a.type || 'user').toLowerCase();
          const bv = String(b.type || 'user').toLowerCase();
          return av.localeCompare(bv) * dir;
        }
        case 'status': {
          const av = Number(a.isActive) === 0 ? 1 : 0;
          const bv = Number(b.isActive) === 0 ? 1 : 0;
          return (av - bv) * dir;
        }
        case 'joined': {
          const at = a.created_at ? new Date(a.created_at).getTime() : 0;
          const bt = b.created_at ? new Date(b.created_at).getTime() : 0;
          return (at - bt) * dir;
        }
        default:
          return 0;
      }
    });
  }, [users, searchQuery, activeFilter, sortConfig]);

  // Pagination logic
  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const currentUsers = filteredUsers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleSort = (key) => {
    setCurrentPage(1);
    setSortConfig(prev => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      return { key: null, direction: 'asc' };
    });
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) return <ArrowUpDown size={12} className="mu-sort-icon muted" />;
    return sortConfig.direction === 'asc'
      ? <ArrowUp size={12} className="mu-sort-icon active" />
      : <ArrowDown size={12} className="mu-sort-icon active" />;
  };

  const handleCopyPhone = (e, user) => {
    e.stopPropagation();
    if (!user?.phone) return;
    copyToClipboard(user.phone, t('phone number'));
    setCopiedPhoneId(user.id);
    setTimeout(() => {
      setCopiedPhoneId(prev => (prev === user.id ? null : prev));
    }, 1800);
  };

  return (
    <div className="rn-page">
      
      {/* ── Single-Line Header & Filters Toolbar ── */}
      <div className="reports-header-container">
        <div className="mu-unified-toolbar">
          {/* Search Box */}
          <div className="mu-unified-search">
            <RiSearchLine className="mu-unified-search-icon" size={16} />
            <input
              type="text"
              className="mu-unified-search-input"
              placeholder={t('Search by name, phone or username...')}
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
            />
            {searchQuery && (
              <button
                className="reports-search-clear"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                title={t('Clear search')}
              >
                <RiCloseLine size={14} />
              </button>
            )}
          </div>

          {/* Single-line role filter pills with icons and counts */}
          <div className="mu-role-filters">
            <button
              className={`mu-role-pill-btn ${activeFilter === 'all' ? 'active' : ''}`}
              onClick={() => {
                setActiveFilter('all');
                setCurrentPage(1);
              }}
            >
              <RiGroupLine size={15} />
              <span>{t('Total Members')}</span>
              <span className="mu-role-pill-count">{counts.all}</span>
            </button>
            <button
              className={`mu-role-pill-btn ${activeFilter === 'user' ? 'active' : ''}`}
              onClick={() => {
                setActiveFilter('user');
                setCurrentPage(1);
              }}
            >
              <RiUserLine size={15} />
              <span>{t('Regular Users')}</span>
              <span className="mu-role-pill-count">{counts.user}</span>
            </button>
            <button
              className={`mu-role-pill-btn ${activeFilter === 'admin' ? 'active' : ''}`}
              onClick={() => {
                setActiveFilter('admin');
                setCurrentPage(1);
              }}
            >
              <RiShieldUserLine size={15} />
              <span>{t('Admins')}</span>
              <span className="mu-role-pill-count">{counts.admin}</span>
            </button>
            <button
              className={`mu-role-pill-btn ${activeFilter === 'blocked' ? 'active' : ''}`}
              onClick={() => {
                setActiveFilter('blocked');
                setCurrentPage(1);
              }}
              style={counts.blocked > 0 ? { color: activeFilter === 'blocked' ? undefined : '#dc2626' } : undefined}
            >
              <RiBanLine size={15} />
              <span>{t('Blocked')}</span>
              <span className="mu-role-pill-count" style={counts.blocked > 0 ? { background: '#fee2e2', color: '#b91c1c' } : undefined}>
                {counts.blocked}
              </span>
            </button>
          </div>

          {/* Add Member Shortcut Action */}
          <button 
            className="mu-add-user-btn"
            onClick={() => navigate('/admin/admintool/add-user')}
            title={t('Go to Add Member Page')}
          >
            <UserPlus size={16} />
            <span>{t('Add Member')}</span>
          </button>
        </div>
      </div>

      {/* List / Table Section */}
      {status === 'loading' ? (
        <UserTableSkeleton />
      ) : status === 'error' ? (
        <div className="rn-empty">
          <RiAlertLine size={48} color="var(--danger)" style={{ marginBottom: 14 }} />
          <h3>{t('Failed to Load')}</h3>
          <p>{t('Could not fetch members from the server.')}</p>
          <button className="reports-refresh-btn" style={{ marginTop: 14, display: 'inline-flex', margin: '14px auto 0' }} onClick={loadUsers}>
            <RiRefreshLine size={15} /> {t('Retry')}
          </button>
        </div>
      ) : currentUsers.length === 0 ? (
        <div className="rn-empty" style={{ minHeight: 'calc(100vh - 380px)' }}>
          <RiUserLine size={48} color="var(--subtle)" style={{ marginBottom: 12 }} />
          <h3>{t('No members found')}</h3>
          <p>{searchQuery ? t('No results match "{query}"', { query: searchQuery }) : t('No members registered yet.')}</p>
        </div>
      ) : (
        <>
          <div className="mu-table-container">
            <div className="mu-table-topbar">
              <div className="mu-table-topbar-left">
                <h3 className="mu-table-title">{t('Subscriber Directory')}</h3>
                <span className="mu-table-count-pill">
                  {filteredUsers.length === 1 ? t('{count} Member', { count: filteredUsers.length }) : t('{count} Members', { count: filteredUsers.length })}
                </span>
                {sortConfig.key && (
                  <button
                    type="button"
                    className="mu-sort-reset-btn"
                    onClick={() => setSortConfig({ key: null, direction: 'asc' })}
                    title={t('Clear table sorting')}
                  >
                    {t('Sorted by {key} ({direction})', { key: t(sortConfig.key), direction: t(sortConfig.direction) })} <RiCloseLine size={12} />
                  </button>
                )}
              </div>
              <div className="mu-table-topbar-right">
                {copyNotice && !selectedUser && (
                  <span className="mu-inline-copy-pill">
                    <RiCheckLine size={12} /> {t('Copied {label}', { label: copyNotice })}
                  </span>
                )}
                <button
                  type="button"
                  className="mu-table-refresh-btn"
                  onClick={loadUsers}
                  title={t('Refresh subscriber directory')}
                >
                  <RiRefreshLine size={14} />
                  <span>{t('Refresh')}</span>
                </button>
              </div>
            </div>

            <div className="mu-table-wrapper">
              <table className="mu-table">
                <thead>
                  <tr>
                    <th className="mu-col-index">#</th>
                    <th>
                      <button type="button" className="mu-th-sort-btn" onClick={() => handleSort('name')}>
                        <span>{t('Member')}</span>
                        {renderSortIcon('name')}
                      </button>
                    </th>
                    <th>{t('Contact')}</th>
                    <th>
                      <button type="button" className="mu-th-sort-btn" onClick={() => handleSort('role')}>
                        <span>{t('Role')}</span>
                        {renderSortIcon('role')}
                      </button>
                    </th>
                    <th>
                      <button type="button" className="mu-th-sort-btn" onClick={() => handleSort('status')}>
                        <span>{t('Status')}</span>
                        {renderSortIcon('status')}
                      </button>
                    </th>
                    <th>{t('Date of Birth')}</th>
                    <th>
                      <button type="button" className="mu-th-sort-btn" onClick={() => handleSort('joined')}>
                        <span>{t('Joined')}</span>
                        {renderSortIcon('joined')}
                      </button>
                    </th>
                    <th className="mu-col-actions">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {currentUsers.map((user, idx) => {
                    const isAdmin = String(user.type || '').toLowerCase() === 'admin';
                    const isBlocked = Number(user.isActive) === 0;
                    const rowIndex = (currentPage - 1) * itemsPerPage + idx + 1;
                    const isPhoneCopied = copiedPhoneId === user.id;

                    return (
                      <tr
                        key={user.id}
                        className={`mu-table-row ${isBlocked ? 'is-blocked' : ''}`}
                        onClick={() => openUser(user, 'view')}
                      >
                        <td className="mu-cell-index">
                          {String(rowIndex).padStart(2, '0')}
                        </td>
                        <td>
                          <div className="mu-cell-member">
                            <MemberAvatar user={user} size={36} />
                            <div className="mu-cell-name-info">
                              <span className={`mu-cell-name ${isBlocked ? 'blocked' : ''}`}>
                                {user.name || t('Unnamed Member')}
                              </span>
                              <span className="mu-cell-sub">
                                {t('ID #{id}', { id: user.id })}{user.nickname ? ` · @${user.nickname}` : ''}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="mu-cell-contact-wrap">
                            <span className="mu-cell-phone">
                              <RiPhoneLine size={13} className="mu-cell-phone-icon" />
                              <span>{user.phone || '--'}</span>
                            </span>
                            {user.phone && (
                              <button
                                type="button"
                                className={`mu-inline-copy-btn ${isPhoneCopied ? 'copied' : ''}`}
                                onClick={(e) => handleCopyPhone(e, user)}
                                title={isPhoneCopied ? t('Copied!') : t('Copy phone number')}
                              >
                                {isPhoneCopied ? <RiCheckLine size={12} /> : <RiCopyLine size={12} />}
                              </button>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className={`mu-role-badge ${isAdmin ? 'admin' : 'user'}`}>
                            {isAdmin ? <RiShieldUserLine size={11} /> : <RiUserLine size={11} />}
                            {isAdmin ? t('Admin') : t('Member')}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`mu-table-status ${isBlocked ? 'blocked' : 'active'}`}
                            title={isBlocked && user.blockReason ? t('Blocked: {reason}', { reason: user.blockReason }) : (isBlocked ? t('Blocked') : t('Active account'))}
                          >
                            <span className="mu-status-dot" />
                            {isBlocked ? t('Blocked') : t('Active')}
                          </span>
                        </td>
                        <td className="mu-cell-date">
                          {formatDOB(user.dateOfBirth, language)}
                        </td>
                        <td className="mu-cell-date muted">
                          {user.created_at ? formatDate(user.created_at) : (user.joinedDate || '--')}
                        </td>
                        <td className="mu-cell-actions" onClick={(e) => e.stopPropagation()}>
                          <div className="mu-row-actions">
                            <button
                              type="button"
                              className="mu-row-icon-btn"
                              onClick={() => openUser(user, 'edit')}
                              title={t('Edit Member')}
                            >
                              <RiEditLine size={14} />
                            </button>
                            <button
                              type="button"
                              className="mu-row-icon-btn"
                              onClick={() => openUser(user, 'password')}
                              title={t('Manage Password')}
                            >
                              <RiKeyLine size={14} />
                            </button>
                            <button
                              type="button"
                              className="mu-row-view-btn"
                              onClick={() => openUser(user, 'view')}
                              title={t('View Full Profile')}
                            >
                              <span>{t('Manage')}</span>
                              <RiArrowRightSLine size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Integrated Table Footer / Pagination */}
            <div className="mu-table-footer">
              <span className="mu-pag-text">
                {t('Showing')} <strong>{(currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, filteredUsers.length)}</strong> {t('of')} <strong>{filteredUsers.length}</strong> {filteredUsers.length === 1 ? t('member') : t('members')}
              </span>

              {totalPages > 1 && (
                <div className="mu-pag-controls">
                  <button
                    type="button"
                    className="mu-pag-btn"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(p => p - 1)}
                    title={t('Previous page')}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                    <button
                      type="button"
                      key={page}
                      className={`mu-pag-btn ${currentPage === page ? 'active' : ''}`}
                      onClick={() => setCurrentPage(page)}
                    >
                      {page}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="mu-pag-btn"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage(p => p + 1)}
                    title={t('Next page')}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ── Detail Drawer Overlay ── */}
      {selectedUser && viewMode && (() => {
        const isSelectedAdmin = String(selectedUser.type || '').toLowerCase() === 'admin';
        const isSelectedBlocked = Number(selectedUser.isActive) === 0;
        const resolvedYob = selectedUser.yearOfBirth && selectedUser.yearOfBirth !== 'N/A'
          ? selectedUser.yearOfBirth
          : (selectedUser.dateOfBirth && selectedUser.dateOfBirth !== 'N/A' ? String(selectedUser.dateOfBirth).substring(0, 4) : '--');
        const unassignedGroups = allGroupsList.filter(
          ag => !userGroups.some(ug => String(ug.id) === String(ag.id))
        );

        return (
          <div className="mu-panel-overlay" onClick={closePanel}>
            <div className="mu-panel" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t('Member Profile Drawer')}>

              {/* Executive Drawer Header */}
              <div className="mu-drawer-head">
                <div className="mu-drawer-identity">
                  <MemberAvatar user={selectedUser} size={48} showStatusDot />
                  <div className="mu-drawer-identity-meta">
                    <div className="mu-drawer-name-row">
                      <h3 className="mu-drawer-name">
                        {selectedUser.name || selectedUser.nickname || t('Unnamed Member')}
                      </h3>
                      <span className="mu-drawer-id-chip">
                        #U-{String(selectedUser.id).padStart(4, '0')}
                      </span>
                    </div>
                    <div className="mu-drawer-sub-row">
                      <button
                        type="button"
                        className="mu-drawer-phone-copy"
                        onClick={() => copyToClipboard(selectedUser.phone, t('phone number'))}
                        title={t('Click to copy phone number')}
                      >
                        <RiPhoneLine size={12} />
                        <span>{selectedUser.phone || '--'}</span>
                        {selectedUser.phone && <RiCopyLine size={11} className="mu-drawer-sub-copy-icon" />}
                      </button>
                      <span className="mu-drawer-sep">•</span>
                      <span className={`mu-drawer-role-pill ${isSelectedAdmin ? 'admin' : 'user'}`}>
                        {isSelectedAdmin ? <RiShieldUserLine size={11} /> : <RiUserLine size={11} />}
                        {isSelectedAdmin ? t('Admin') : t('Member')}
                      </span>
                      <span className={`mu-table-status compact ${isSelectedBlocked ? 'blocked' : 'active'}`}>
                        <span className="mu-status-dot" />
                        {isSelectedBlocked ? t('Blocked') : t('Active')}
                      </span>
                    </div>
                  </div>
                </div>
                <button type="button" className="mu-drawer-close" onClick={closePanel} title={t('Close drawer (Esc)')}>
                  <RiCloseLine size={17} />
                </button>
              </div>

              {/* Segmented Drawer Tabs */}
              <div className="mu-drawer-tabs">
                <button
                  type="button"
                  className={`mu-drawer-tab ${viewMode === 'view' ? 'active' : ''}`}
                  onClick={() => switchDrawerTab('view')}
                >
                  <RiUserLine size={14} /> {t('Profile')}
                </button>
                <button
                  type="button"
                  className={`mu-drawer-tab ${viewMode === 'edit' ? 'active' : ''}`}
                  onClick={() => switchDrawerTab('edit')}
                >
                  <RiEditLine size={14} /> {t('Edit')}
                </button>
                <button
                  type="button"
                  className={`mu-drawer-tab ${viewMode === 'password' ? 'active' : ''}`}
                  onClick={() => switchDrawerTab('password')}
                >
                  <RiKeyLine size={14} /> {t('Password')}
                </button>
                <button
                  type="button"
                  className={`mu-drawer-tab danger ${viewMode === 'delete' ? 'active' : ''}`}
                  onClick={() => switchDrawerTab('delete')}
                >
                  <RiDeleteBinLine size={14} /> {t('Delete')}
                </button>
              </div>

              {/* Feedback / Copy Banners */}
              {(notice || copyNotice) && (
                <div className="mu-drawer-feedback-stack">
                  {notice && (
                    <div className={`mu-drawer-alert ${notice.success ? 'success' : 'error'}`}>
                      {notice.success ? <RiCheckLine size={15} /> : <RiAlertLine size={15} />}
                      <span className="mu-drawer-alert-text">{notice.text}</span>
                      <button
                        type="button"
                        className="mu-drawer-alert-close"
                        onClick={() => setNotice(null)}
                        aria-label={t('Dismiss message')}
                      >
                        <RiCloseLine size={13} />
                      </button>
                    </div>
                  )}
                  {copyNotice && (
                    <div className="mu-copy-toast">
                      <RiCheckLine size={14} /> {t('Copied {label} to clipboard', { label: copyNotice })}
                    </div>
                  )}
                </div>
              )}

              {/* Scrollable Drawer Body */}
              <div className="mu-drawer-body">

                {viewMode === 'view' && (
                  <>
                    {/* Blocked Status Banner */}
                    {isSelectedBlocked && (
                      <div className="mu-blocked-banner">
                        <div className="mu-blocked-banner-left">
                          <ShieldAlert size={16} />
                          <div>
                            <div className="mu-blocked-banner-title">{t('Account Access Suspended')}</div>
                            <div className="mu-blocked-banner-reason">
                              {selectedUser.blockReason || t('Administrative block applied')}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="mu-blocked-restore-btn"
                          onClick={() => setInlineConfirm('unblock')}
                        >
                          {t('Unblock')}
                        </button>
                      </div>
                    )}

                    {/* Quick Actions Section (Restrained Neutral Styling) */}
                    <div className="mu-drawer-card">
                      <div className="mu-drawer-card-head">
                        <span>{t('Quick Actions')}</span>
                      </div>
                      <div className="mu-action-grid">
                        <button
                          type="button"
                          className="mu-action-tile"
                          onClick={() => switchDrawerTab('edit')}
                        >
                          <div className="mu-action-tile-icon">
                            <RiEditLine size={15} />
                          </div>
                          <div className="mu-action-tile-text">
                            <span className="mu-action-tile-title">{t('Edit Profile')}</span>
                            <span className="mu-action-tile-sub">{t('Name, phone, DOB')}</span>
                          </div>
                        </button>

                        <button
                          type="button"
                          className="mu-action-tile"
                          onClick={() => switchDrawerTab('password')}
                        >
                          <div className="mu-action-tile-icon">
                            <RiLockLine size={15} />
                          </div>
                          <div className="mu-action-tile-text">
                            <span className="mu-action-tile-title">{t('Security')}</span>
                            <span className="mu-action-tile-sub">{t('Change password')}</span>
                          </div>
                        </button>

                        <button
                          type="button"
                          className={`mu-action-tile ${inlineConfirm === 'resetPassword' ? 'selected' : ''}`}
                          onClick={() => {
                            setNotice(null);
                            setInlineConfirm(prev => (prev === 'resetPassword' ? null : 'resetPassword'));
                          }}
                        >
                          <div className="mu-action-tile-icon">
                            <RiKeyLine size={15} />
                          </div>
                          <div className="mu-action-tile-text">
                            <span className="mu-action-tile-title">{t('Reset to YOB')}</span>
                            <span className="mu-action-tile-sub">{t('Default: {yob}', { yob: resolvedYob })}</span>
                          </div>
                        </button>

                        <button
                          type="button"
                          className={`mu-action-tile ${isSelectedBlocked ? '' : 'danger-hover'} ${inlineConfirm === 'block' || inlineConfirm === 'unblock' ? 'selected' : ''}`}
                          onClick={() => {
                            setNotice(null);
                            const nextState = isSelectedBlocked ? 'unblock' : 'block';
                            setBlockReasonInput(selectedUser.blockReason || t('Administrative block'));
                            setInlineConfirm(prev => (prev === nextState ? null : nextState));
                          }}
                        >
                          <div className={`mu-action-tile-icon ${isSelectedBlocked ? '' : 'danger'}`}>
                            {isSelectedBlocked ? <RiUserCheckLine size={15} /> : <RiBanLine size={15} />}
                          </div>
                          <div className="mu-action-tile-text">
                            <span className="mu-action-tile-title">
                              {isSelectedBlocked ? t('Restore Access') : t('Block Member')}
                            </span>
                            <span className="mu-action-tile-sub">
                              {isSelectedBlocked ? t('Unblock login access') : t('Suspend system access')}
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          className="mu-action-tile"
                          onClick={() => {
                            closePanel();
                            navigate('/admin/user-locations', {
                              state: { parentPage: { path: '/admin/manage-users', title: 'Manage Members' } },
                            });
                          }}
                        >
                          <div className="mu-action-tile-icon">
                            <RiMapPinLine size={15} />
                          </div>
                          <div className="mu-action-tile-text">
                            <span className="mu-action-tile-title">{t('Track Location')}</span>
                            <span className="mu-action-tile-sub">{t('GPS check-in status')}</span>
                          </div>
                        </button>

                        <button
                          type="button"
                          className="mu-action-tile"
                          onClick={() => {
                            closePanel();
                            navigate('/admin/chat');
                          }}
                        >
                          <div className="mu-action-tile-icon">
                            <RiMessageLine size={15} />
                          </div>
                          <div className="mu-action-tile-text">
                            <span className="mu-action-tile-title">{t('Direct Chat')}</span>
                            <span className="mu-action-tile-sub">{t('Send message or notice')}</span>
                          </div>
                        </button>
                      </div>

                      {/* Inline Action Confirmation Panel (Replaces window.confirm / window.prompt) */}
                      {inlineConfirm === 'resetPassword' && (
                        <div className="mu-inline-confirm">
                          <div className="mu-inline-confirm-text">
                            <strong>{t('Reset password to birth year ({yob})?', { yob: resolvedYob })}</strong>
                            <span>{t('The member will immediately use {yob} to sign in.', { yob: resolvedYob })}</span>
                          </div>
                          <div className="mu-inline-confirm-actions">
                            <button
                              type="button"
                              className="mu-inline-btn secondary"
                              onClick={() => setInlineConfirm(null)}
                              disabled={resetLoading}
                            >
                              {t('Cancel')}
                            </button>
                            <button
                              type="button"
                              className="mu-inline-btn primary"
                              onClick={executeResetPassword}
                              disabled={resetLoading}
                            >
                              {resetLoading ? <><RiLoader4Line size={13} className="spin-anim" /> {t('Resetting...')}</> : t('Confirm Reset')}
                            </button>
                          </div>
                        </div>
                      )}

                      {inlineConfirm === 'unblock' && (
                        <div className="mu-inline-confirm">
                          <div className="mu-inline-confirm-text">
                            <strong>{t('Restore login access for {name}?', { name: selectedUser.name || t('this member') })}</strong>
                            <span>{t('They will immediately be able to log into mobile & web portals.')}</span>
                          </div>
                          <div className="mu-inline-confirm-actions">
                            <button
                              type="button"
                              className="mu-inline-btn secondary"
                              onClick={() => setInlineConfirm(null)}
                              disabled={blockLoading}
                            >
                              {t('Cancel')}
                            </button>
                            <button
                              type="button"
                              className="mu-inline-btn primary"
                              onClick={executeToggleBlock}
                              disabled={blockLoading}
                            >
                              {blockLoading ? <><RiLoader4Line size={13} className="spin-anim" /> {t('Restoring...')}</> : t('Restore Access')}
                            </button>
                          </div>
                        </div>
                      )}

                      {inlineConfirm === 'block' && (
                        <div className="mu-inline-confirm danger">
                          <div className="mu-inline-confirm-text">
                            <strong>{t('Suspend access for {name}', { name: selectedUser.name || t('this member') })}</strong>
                            <span>{t('Provide a brief administrative reason visible in audit logs:')}</span>
                          </div>
                          <input
                            type="text"
                            className="mu-form-input"
                            style={{ marginTop: 8, marginBottom: 10, padding: '8px 10px', fontSize: 13 }}
                            value={blockReasonInput}
                            onChange={e => setBlockReasonInput(e.target.value)}
                            placeholder={t('Reason for blocking account...')}
                            disabled={blockLoading}
                          />
                          <div className="mu-inline-confirm-actions">
                            <button
                              type="button"
                              className="mu-inline-btn secondary"
                              onClick={() => setInlineConfirm(null)}
                              disabled={blockLoading}
                            >
                              {t('Cancel')}
                            </button>
                            <button
                              type="button"
                              className="mu-inline-btn danger"
                              onClick={executeToggleBlock}
                              disabled={blockLoading}
                            >
                              {blockLoading ? <><RiLoader4Line size={13} className="spin-anim" /> {t('Blocking...')}</> : t('Confirm Block')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Structured Member Details Card */}
                    <div className="mu-drawer-card">
                      <div className="mu-drawer-card-head">
                        <span>{t('Member Details')}</span>
                        <span className="mu-drawer-card-tag">{t('KYC & Profile')}</span>
                      </div>

                      <div className="mu-detail-grid">
                        <div className="mu-detail-cell">
                          <span className="mu-detail-lbl">{t('Full Name')}</span>
                          <div className="mu-detail-val-row">
                            <strong className="mu-detail-val">{selectedUser.name || '--'}</strong>
                            {selectedUser.name && (
                              <button
                                type="button"
                                className="mu-copy-btn"
                                onClick={() => copyToClipboard(selectedUser.name, t('Full Name'))}
                                title={t('Copy full name')}
                              >
                                <RiCopyLine size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mu-detail-cell">
                          <span className="mu-detail-lbl">{t('Phone Number')}</span>
                          <div className="mu-detail-val-row">
                            <strong className="mu-detail-val tabular">{selectedUser.phone || '--'}</strong>
                            {selectedUser.phone && (
                              <button
                                type="button"
                                className="mu-copy-btn"
                                onClick={() => copyToClipboard(selectedUser.phone, t('Phone number'))}
                                title={t('Copy phone')}
                              >
                                <RiCopyLine size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mu-detail-cell">
                          <span className="mu-detail-lbl">{t('Email Address')}</span>
                          <div className="mu-detail-val-row">
                            <strong className="mu-detail-val">{selectedUser.email || selectedUser.mail || '--'}</strong>
                            {(selectedUser.email || selectedUser.mail) && (
                              <button
                                type="button"
                                className="mu-copy-btn"
                                onClick={() => copyToClipboard(selectedUser.email || selectedUser.mail, t('Email address'))}
                                title={t('Copy email')}
                              >
                                <RiCopyLine size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mu-detail-cell">
                          <span className="mu-detail-lbl">{t('Handle / Nickname')}</span>
                          <div className="mu-detail-val-row">
                            <strong className="mu-detail-val">
                              {selectedUser.nickname ? `@${selectedUser.nickname}` : '--'}
                            </strong>
                            {selectedUser.nickname && (
                              <button
                                type="button"
                                className="mu-copy-btn"
                                onClick={() => copyToClipboard(selectedUser.nickname, t('Nickname'))}
                                title={t('Copy nickname')}
                              >
                                <RiCopyLine size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mu-detail-cell">
                          <span className="mu-detail-lbl">{t('Date of Birth')}</span>
                          <strong className="mu-detail-val tabular">{formatDOB(selectedUser.dateOfBirth, language)}</strong>
                        </div>

                        <div className="mu-detail-cell">
                          <span className="mu-detail-lbl">{t('Birth Year (Default PIN)')}</span>
                          <strong className="mu-detail-val tabular">{resolvedYob}</strong>
                        </div>

                        <div className="mu-detail-cell">
                          <span className="mu-detail-lbl">{t('System ID')}</span>
                          <div className="mu-detail-val-row">
                            <strong className="mu-detail-val tabular">#U-{String(selectedUser.id).padStart(4, '0')}</strong>
                            <button
                              type="button"
                              className="mu-copy-btn"
                              onClick={() => copyToClipboard(String(selectedUser.id), t('User ID'))}
                              title={t('Copy ID')}
                            >
                              <RiCopyLine size={12} />
                            </button>
                          </div>
                        </div>

                        <div className="mu-detail-cell">
                          <span className="mu-detail-lbl">{t('Joined Date')}</span>
                          <strong className="mu-detail-val tabular">
                            {selectedUser.created_at ? formatDate(selectedUser.created_at) : (selectedUser.joinedDate || '--')}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Enrolled Chit Groups Section */}
                    <div className="mu-drawer-card">
                      <div className="mu-drawer-card-head">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <RiGroupLine size={13} /> {t('Enrolled Groups ({count})', { count: getRealGroupCount(selectedUser) })}
                        </span>
                        {getRealGroupCount(selectedUser) > 0 && (
                          <button
                            type="button"
                            className="mu-groups-nav-link"
                            onClick={() => {
                              closePanel();
                              navigate('/admin/reports');
                            }}
                          >
                            {t('Reports & Ledgers')} <RiExternalLinkLine size={12} />
                          </button>
                        )}
                      </div>

                      {groupsLoading ? (
                        <p className="mu-groups-loading">
                          <RiLoader4Line className="spin-anim" size={14} /> {t('Loading enrolled groups...')}
                        </p>
                      ) : (
                        <>
                          {allGroupsList.length > 0 && (
                            <div className="mu-assign-bar">
                              <select
                                className="mu-form-select mu-assign-select"
                                value={assignGroupId}
                                onChange={e => setAssignGroupId(e.target.value)}
                                disabled={assigningGroup || unassignedGroups.length === 0}
                              >
                                <option value="">
                                  {unassignedGroups.length === 0
                                    ? t('Enrolled in all available groups')
                                    : t('Select chit group to enroll...')}
                                </option>
                                {unassignedGroups.map(ag => (
                                  <option key={ag.id} value={ag.id}>
                                    {ag.name || ag.group_name} ({t('{count} mo', { count: ag.duration || ag.totalMembers || 20 })})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={!assignGroupId || assigningGroup}
                                onClick={handleAssignUserToGroup}
                                className="mu-assign-btn"
                              >
                                {assigningGroup ? t('Assigning...') : t('+ Assign')}
                              </button>
                            </div>
                          )}

                          {getRealGroupCount(selectedUser) === 0 ? (
                            <div className="mu-groups-empty">
                              {t('Not enrolled in any chit groups yet. Use the selector above to assign a scheme.')}
                            </div>
                          ) : (
                            <div className="mu-groups-list">
                              {userGroups.length > 0 ? (
                                userGroups.map((g, idx) => {
                                  const isConfirmingRemove = confirmRemoveGroupId === g.id;
                                  return (
                                    <div
                                      key={g.id || idx}
                                      className="mu-group-card clickable"
                                      onClick={() => {
                                        if (isConfirmingRemove) return;
                                        closePanel();
                                        navigate('/admin/reports', { state: { groupId: g.id, groupName: g.name || g.group_name } });
                                      }}
                                        title={t('Open group reports & collections')}
                                      >
                                        <div className="mu-group-card-row">
                                          <div className="mu-group-card-info">
                                            <div className="mu-group-card-title-row">
                                              <h5>{g.name || g.group_name || t('Chit Plan')}</h5>
                                              <span
                                                className={`mu-group-status ${String(g.status || '').toLowerCase().includes('comp') ? 'mu-status-pending' : 'mu-status-active'}`}
                                              >
                                                {t(String(g.status || 'Active').toUpperCase())}
                                              </span>
                                            </div>
                                            <p className="mu-group-meta">
                                              {t('₹{amount} pool · {months} months', { amount: Number(g.groupAmount || g.group_amount || 0).toLocaleString(language === 'ta' ? 'ta-IN' : 'en-IN'), months: g.duration || g.totalMembers || 20 })}
                                            </p>
                                          </div>

                                          <div className="mu-group-card-actions" onClick={e => e.stopPropagation()}>
                                            {isConfirmingRemove ? (
                                              <div className="mu-group-confirm-strip">
                                                <button
                                                  type="button"
                                                  className="mu-inline-btn secondary compact"
                                                  onClick={() => setConfirmRemoveGroupId(null)}
                                                  disabled={assigningGroup}
                                                >
                                                  {t('Keep')}
                                                </button>
                                                <button
                                                  type="button"
                                                  className="mu-inline-btn danger compact"
                                                  onClick={() => handleRemoveUserFromGroup(g)}
                                                  disabled={assigningGroup}
                                                >
                                                  {assigningGroup ? '...' : t('Remove')}
                                                </button>
                                              </div>
                                            ) : (
                                              <>
                                                <button
                                                  type="button"
                                                  className="mu-group-remove-btn"
                                                  onClick={() => setConfirmRemoveGroupId(g.id)}
                                                  disabled={assigningGroup}
                                                  title={t('Remove member from group')}
                                                >
                                                  <RiDeleteBinLine size={13} />
                                                </button>
                                                <button
                                                  type="button"
                                                  className="mu-group-arrow-btn"
                                                  onClick={() => {
                                                    closePanel();
                                                    navigate('/admin/reports', { state: { groupId: g.id, groupName: g.name || g.group_name } });
                                                  }}
                                                  title={t('Go to group reports & collections')}
                                                >
                                                  <RiArrowRightSLine size={16} />
                                                </button>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })
                                ) : (
                                  getUserGroupsList(selectedUser.contributedGroups).map((gName, idx) => (
                                    <div
                                      key={idx}
                                      className="mu-group-card clickable"
                                      onClick={() => {
                                        closePanel();
                                        navigate('/admin/reports', { state: { groupName: gName } });
                                      }}
                                      title={t('Open group reports & collections')}
                                    >
                                      <div className="mu-group-card-row">
                                        <div className="mu-group-card-info">
                                          <div className="mu-group-card-title-row">
                                            <h5>{gName}</h5>
                                            <span className="mu-group-status mu-status-active">{t('ACTIVE')}</span>
                                          </div>
                                        </div>
                                        <button
                                          type="button"
                                          className="mu-group-arrow-btn"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            closePanel();
                                            navigate('/admin/reports', { state: { groupName: gName } });
                                          }}
                                          title={t('Go to group reports & collections')}
                                        >
                                          <RiArrowRightSLine size={16} />
                                        </button>
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </>
                  )}

                  {viewMode === 'edit' && (
                    <div className="mu-drawer-card">
                      <div className="mu-drawer-card-head">
                        <span>{t('Edit Member Profile')}</span>
                        <span className="mu-drawer-card-tag">{t('ID #U-{id}', { id: String(selectedUser.id).padStart(4, '0') })}</span>
                      </div>

                      <div className="mu-form-group">
                        <label className="mu-form-label">{t('Full Name *')}</label>
                        <input
                          className="mu-form-input"
                          value={editName}
                          onChange={e => setEditName(e.target.value)}
                          placeholder={t('Enter full legal name')}
                        />
                      </div>

                      <div className="mu-form-row-2">
                        <div className="mu-form-group">
                          <label className="mu-form-label">{t('Phone Number')}</label>
                          <input
                            className="mu-form-input"
                            value={editPhone}
                            onChange={e => setEditPhone(e.target.value)}
                            placeholder={t('10-digit mobile')}
                            maxLength={10}
                          />
                        </div>
                        <div className="mu-form-group">
                          <label className="mu-form-label">{t('Email Address')}</label>
                          <input
                            type="email"
                            className="mu-form-input"
                            value={editEmail}
                            onChange={e => setEditEmail(e.target.value)}
                            placeholder={t('member@example.com')}
                          />
                        </div>
                      </div>

                      <div className="mu-form-row-2">
                        <div className="mu-form-group">
                          <label className="mu-form-label">{t('Nickname / Handle')}</label>
                          <input
                            className="mu-form-input"
                            value={editNickname}
                            onChange={e => setEditNickname(e.target.value)}
                            placeholder={t('Optional handle')}
                          />
                        </div>
                        <div className="mu-form-group">
                          <label className="mu-form-label">{t('Account Role')}</label>
                          <select
                            className="mu-form-select"
                            value={editRole}
                            onChange={e => setEditRole(e.target.value)}
                          >
                            <option value="user">{t('Member (User)')}</option>
                            <option value="admin">{t('System Admin')}</option>
                          </select>
                        </div>
                      </div>

                      <div className="mu-form-row-2">
                        <div className="mu-form-group">
                          <label className="mu-form-label">{t('Date of Birth')}</label>
                          <input
                            type="date"
                            className="mu-form-input"
                            value={editDob}
                            onChange={e => {
                              const val = e.target.value;
                              setEditDob(val);
                              if (val && val.length >= 4) {
                                setEditYear(val.substring(0, 4));
                              }
                            }}
                          />
                        </div>
                        <div className="mu-form-group">
                          <label className="mu-form-label">{t('Year of Birth (Default PIN)')}</label>
                          <input
                            className="mu-form-input"
                            value={editYear}
                            onChange={e => setEditYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            placeholder={t('YYYY')}
                            maxLength={4}
                          />
                        </div>
                      </div>

                      <div className="mu-drawer-form-footer">
                        <button
                          type="button"
                          className="mu-btn-cancel"
                          onClick={() => switchDrawerTab('view')}
                          disabled={editLoading}
                        >
                          {t('Cancel')}
                        </button>
                        <button
                          type="button"
                          className="mu-btn-primary-dark"
                          onClick={saveEdit}
                          disabled={editLoading}
                        >
                          {editLoading ? (
                            <><RiLoader4Line size={15} className="spin-anim" /> {t('Saving Changes...')}</>
                          ) : (
                            <><RiCheckLine size={15} /> {t('Save Changes')}</>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {viewMode === 'password' && (
                    <>
                      {/* Reset to Year of Birth Card */}
                      <div className="mu-drawer-card">
                        <div className="mu-drawer-card-head">
                          <span>{t('Quick Reset to Birth Year')}</span>
                          <span className="mu-drawer-card-tag tabular">{t('YOB: {yob}', { yob: resolvedYob })}</span>
                        </div>
                        <p className="mu-drawer-helper-text">
                          {t("Reverts this member's login password to their 4-digit birth year ({yob}).", { yob: resolvedYob })}
                        </p>

                        {inlineConfirm === 'resetPassword' ? (
                          <div className="mu-inline-confirm" style={{ marginTop: 10 }}>
                            <div className="mu-inline-confirm-text">
                              <strong>{t('Confirm password reset to {yob}?', { yob: resolvedYob })}</strong>
                            </div>
                            <div className="mu-inline-confirm-actions">
                              <button
                                type="button"
                                className="mu-inline-btn secondary"
                                onClick={() => setInlineConfirm(null)}
                                disabled={resetLoading}
                              >
                                {t('Cancel')}
                              </button>
                              <button
                                type="button"
                                className="mu-inline-btn primary"
                                onClick={executeResetPassword}
                                disabled={resetLoading}
                              >
                                {resetLoading ? <><RiLoader4Line size={13} className="spin-anim" /> {t('Resetting...')}</> : t('Confirm Reset')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="mu-btn-outline-dark"
                            onClick={() => setInlineConfirm('resetPassword')}
                            disabled={resetLoading}
                          >
                            <RiKeyLine size={14} />
                            <span>{t('Reset Password to {yob}', { yob: resolvedYob })}</span>
                          </button>
                        )}
                      </div>

                      {/* Custom Password Form */}
                      <div className="mu-drawer-card">
                        <div className="mu-drawer-card-head">
                          <span>{t('Set Custom Password')}</span>
                          <span className="mu-drawer-card-tag">{t('Min 4 chars')}</span>
                        </div>

                        <div className="mu-form-group" style={{ marginBottom: 12 }}>
                          <label className="mu-form-label">{t('New Password')}</label>
                          <div style={{ position: 'relative' }}>
                            <input
                              type={showPasswordText ? 'text' : 'password'}
                              className="mu-form-input"
                              value={newPassword}
                              onChange={e => setNewPassword(e.target.value)}
                              placeholder={t('Enter at least 4 characters')}
                              style={{ paddingRight: 38 }}
                            />
                            <button
                              type="button"
                              className="mu-pw-eye-btn"
                              onClick={() => setShowPasswordText(!showPasswordText)}
                              title={showPasswordText ? t('Hide password') : t('Show password')}
                            >
                              {showPasswordText ? <RiEyeOffLine size={15} /> : <RiEyeLine size={15} />}
                            </button>
                          </div>
                        </div>

                        <div className="mu-form-group" style={{ marginBottom: 14 }}>
                          <label className="mu-form-label">{t('Confirm New Password')}</label>
                          <input
                            type={showPasswordText ? 'text' : 'password'}
                            className="mu-form-input"
                            value={confirmPassword}
                            onChange={e => setConfirmPassword(e.target.value)}
                            placeholder={t('Re-enter new password')}
                          />
                          {confirmPassword && (
                            <span className={`mu-pw-match-hint ${newPassword === confirmPassword ? 'match' : 'mismatch'}`}>
                              {newPassword === confirmPassword ? t('Passwords match') : t('Passwords do not match')}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          className="mu-btn-primary-dark"
                          onClick={handleChangePassword}
                          disabled={passwordLoading || newPassword.length < 4 || newPassword !== confirmPassword}
                          style={{ width: '100%' }}
                        >
                          {passwordLoading ? (
                            <><RiLoader4Line size={15} className="spin-anim" /> {t('Updating Password...')}</>
                          ) : (
                            <><RiCheckLine size={15} /> {t('Update Password')}</>
                          )}
                        </button>
                      </div>
                    </>
                  )}

                  {viewMode === 'delete' && (
                    <div className="mu-delete-card">
                      <div className="mu-delete-icon-wrap">
                        <RiAlertLine size={22} />
                      </div>
                      <h3 className="mu-delete-title">{t('Delete Member Account?')}</h3>
                      <p className="mu-delete-desc">
                        {t('You are about to remove {name} (#U-{id}) from active member records. This action cannot be undone from the admin panel.', { name: selectedUser.name || selectedUser.nickname || t('this user'), id: String(selectedUser.id).padStart(4, '0') })}
                      </p>
                      <div className="mu-delete-summary">
                        <div><span>{t('Phone')}</span><strong>{selectedUser.phone || '--'}</strong></div>
                        <div><span>{t('Enrolled Groups')}</span><strong>{getRealGroupCount(selectedUser)}</strong></div>
                      </div>
                      <div className="mu-drawer-form-footer" style={{ marginTop: 18 }}>
                        <button
                          type="button"
                          className="mu-btn-cancel"
                          onClick={() => switchDrawerTab('view')}
                          disabled={deleteLoading}
                        >
                          {t('Cancel')}
                        </button>
                        <button
                          type="button"
                          className="mu-btn-delete"
                          style={{ flex: 1 }}
                          onClick={deleteUser}
                          disabled={deleteLoading}
                        >
                          {deleteLoading ? (
                            <><RiLoader4Line size={15} className="spin-anim" /> {t('Deleting...')}</>
                          ) : (
                            <><RiDeleteBinLine size={15} /> {t('Confirm Delete')}</>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                </div>
              </div>
            </div>
          );
        })()}

        {/* ── Add Member Modal ── */}
        {showAddModal && (
          <div className="mu-modal-backdrop" onClick={() => setShowAddModal(false)}>
            <div className="mu-modal-box" onClick={e => e.stopPropagation()}>
              <div className="mu-modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: 'var(--primary-light, #eff6ff)',
                    color: 'var(--primary, #2563eb)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <UserPlus size={18} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{t('Add New Member')}</h3>
                    <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>{t('Create member account & set birth details')}</p>
                  </div>
                </div>
                <button 
                  className="rp-close" 
                  onClick={() => setShowAddModal(false)}
                  type="button"
                >
                  <RiCloseLine size={16} />
                </button>
              </div>

              <form onSubmit={handleAddMember}>
                <div className="mu-modal-body">
                  {addError && (
                    <div style={{
                      background: '#fee2e2',
                      border: '1px solid #fca5a5',
                      color: '#991b1b',
                      borderRadius: 8,
                      padding: '8px 12px',
                      fontSize: 13,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 14
                    }}>
                      <RiAlertLine size={15} />
                      <span>{addError}</span>
                    </div>
                  )}

                  <div className="mu-form-group" style={{ marginBottom: 12 }}>
                    <label className="mu-form-label">{t('Full Name *')}</label>
                    <input
                      type="text"
                      className="mu-form-input"
                      value={addForm.name}
                      onChange={e => setAddForm(prev => ({ ...prev, name: e.target.value }))}
                      placeholder={t("Enter member's full legal name")}
                      required
                    />
                  </div>

                  <div className="mu-form-group" style={{ marginBottom: 12 }}>
                    <label className="mu-form-label">{t('Phone Number *')}</label>
                    <input
                      type="tel"
                      className="mu-form-input"
                      value={addForm.phone}
                      onChange={e => setAddForm(prev => ({ ...prev, phone: e.target.value }))}
                      placeholder={t('10-digit mobile number')}
                      maxLength={10}
                      required
                    />
                  </div>

                  <div className="mu-form-group" style={{ marginBottom: 12 }}>
                    <label className="mu-form-label">{t('Nickname / Handle (Optional)')}</label>
                    <input
                      type="text"
                      className="mu-form-input"
                      value={addForm.nickname}
                      onChange={e => setAddForm(prev => ({ ...prev, nickname: e.target.value }))}
                      placeholder={t('e.g. john_doe')}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                    <div className="mu-form-group">
                      <label className="mu-form-label">{t('Date of Birth *')}</label>
                      <input
                        type="date"
                        className="mu-form-input"
                        value={addForm.dob}
                        onChange={e => {
                          const val = e.target.value;
                          setAddForm(prev => ({
                            ...prev,
                            dob: val,
                            yob: val && val.length >= 4 ? val.substring(0, 4) : prev.yob
                          }));
                        }}
                        required
                      />
                    </div>
                    <div className="mu-form-group">
                      <label className="mu-form-label">{t('Year of Birth (YOB) *')}</label>
                      <input
                        type="text"
                        className="mu-form-input"
                        value={addForm.yob}
                        onChange={e => setAddForm(prev => ({ ...prev, yob: e.target.value }))}
                        placeholder={t('e.g. 1995')}
                        maxLength={4}
                        required
                      />
                    </div>
                  </div>

                  <div className="mu-form-group" style={{ marginBottom: 12 }}>
                    <label className="mu-form-label">{t('Role')}</label>
                    <select
                      className="mu-form-select"
                      value={addForm.role}
                      onChange={e => setAddForm(prev => ({ ...prev, role: e.target.value }))}
                    >
                      <option value="user">{t('Regular User (Member)')}</option>
                      <option value="admin">{t('System Admin')}</option>
                    </select>
                  </div>

                  <div style={{
                    background: '#f1f5f9',
                    borderRadius: 8,
                    padding: '8px 12px',
                    fontSize: 12,
                    color: '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6
                  }}>
                    <RiKeyLine size={14} color="#64748b" />
                    <span>{t("The user's initial login password will default to their Year of Birth.")}</span>
                  </div>
                </div>

                <div className="mu-modal-footer">
                  <button
                    type="button"
                    className="mu-btn-cancel"
                    onClick={() => setShowAddModal(false)}
                    disabled={addLoading}
                  >
                    {t('Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="mu-btn-edit"
                    disabled={addLoading}
                  >
                    {addLoading ? (
                      <><RiLoader4Line size={15} className="spin-anim" /> {t('Adding...')}</>
                    ) : (
                      <><RiCheckLine size={15} /> {t('Create Member')}</>
                    )}
                  </button>
                </div>
              </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default ManageUsers;
