import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { formatDate } from '../../../utils/formatters.js';
import {
  Search as RiSearchLine, User as RiUserLine, ShieldCheck as RiShieldUserLine,
  Pencil as RiEditLine, Trash2 as RiDeleteBinLine, X as RiCloseLine, Check as RiCheckLine,
  Phone as RiPhoneLine, Calendar as RiCalendarLine, Users as RiGroupLine,
  ChevronLeft, ChevronRight, Hash, AtSign, Loader2 as RiLoader4Line, AlertTriangle as RiAlertLine,
  Clock as RiTimeLine, ChevronRight as RiArrowRightSLine, RefreshCw as RiRefreshLine,
  Copy as RiCopyLine, Key as RiKeyLine, Ban as RiBanLine, UserCheck as RiUserCheckLine,
  MessageSquare as RiMessageLine, ExternalLink as RiExternalLinkLine, ShieldAlert,
  UserPlus, Lock as RiLockLine, Eye as RiEyeLine, EyeOff as RiEyeOffLine, MapPin as RiMapPinLine
} from 'lucide-react';
import './ManageUsers.css';

// Safe date of birth formatter without UTC day-shift
const formatDOB = (dobStr) => {
  if (!dobStr || dobStr === 'N/A' || dobStr === 'null' || dobStr === 'undefined') return '--';
  const str = String(dobStr).trim();
  if (!str) return '--';

  // If ISO string with timestamp (e.g. 2007-01-31T18:30:00.000Z), convert via Date object so local timezone (+05:30) is preserved
  if (str.includes('T')) {
    const d = new Date(str);
    if (!Number.isNaN(d.getTime())) {
      const year = d.getFullYear();
      const day = String(d.getDate()).padStart(2, '0');
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${day} ${months[d.getMonth()]} ${year}`;
    }
  }

  const clean = str.split('T')[0];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

const UserTableSkeleton = () => (
  <div className="mu-table-container skeleton-pulse">
    <div className="mu-table-wrapper">
      <table className="mu-table">
        <thead>
          <tr>
            <th>Member</th>
            <th>Phone</th>
            <th>Role & Status</th>
            <th>Date of Birth</th>
            <th>Joined Date</th>
            <th>Groups</th>
            <th style={{ width: 60 }}></th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 5 }).map((_, i) => (
            <tr key={i} style={{ pointerEvents: 'none' }}>
              <td>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <div style={{ width: 34, height: 34, background: '#e2e8f0', borderRadius: '50%' }} />
                  <div>
                    <div style={{ width: 120, height: 14, background: '#e2e8f0', borderRadius: 4, marginBottom: 6 }} />
                    <div style={{ width: 60, height: 10, background: '#e2e8f0', borderRadius: 4 }} />
                  </div>
                </div>
              </td>
              <td><div style={{ width: 100, height: 12, background: '#e2e8f0', borderRadius: 4 }} /></td>
              <td><div style={{ width: 60, height: 16, background: '#e2e8f0', borderRadius: 100 }} /></td>
              <td><div style={{ width: 80, height: 12, background: '#e2e8f0', borderRadius: 4 }} /></td>
              <td><div style={{ width: 90, height: 12, background: '#e2e8f0', borderRadius: 4 }} /></td>
              <td><div style={{ width: 50, height: 12, background: '#e2e8f0', borderRadius: 4 }} /></td>
              <td><div style={{ width: 32, height: 32, background: '#e2e8f0', borderRadius: 6 }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const ManageUsers = () => {
  const navigate = useNavigate();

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

  // Pagination (10 rows is standard and clean for tabular display)
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // ── Load users from API ──────────────────────────────────
  const loadUsers = useCallback(async () => {
    try {
      setStatus('loading');
      const res = await makeRequest('/admin/users/getAllUsers');
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || 'Failed to load users');
      setUsers(data.data || []);
      setStatus('ready');
    } catch (err) {
      setStatus('error');
    }
  }, []);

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

  // Open user panel with their real enrolled groups
  const openUser = useCallback((user, mode = 'view') => {
    setSelectedUser(user);
    setViewMode(mode);
    setNotice(null);
    setNewPassword('');
    setConfirmPassword('');
    if (mode === 'edit' || mode === 'view' || mode === 'password') {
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
    }
    if (mode === 'view') {
      setAssignGroupId('');
      loadUserGroups(user);
    }
  }, []);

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
        setNotice({ text: `Assigned ${selectedUser.name} to ${gName}!`, success: true });
      } else {
        setNotice({ text: data?.message || 'Failed to assign user to group', success: false });
      }
    } catch (err) {
      setNotice({ text: 'Network error assigning user to group', success: false });
    } finally {
      setAssigningGroup(false);
    }
  };

  const handleRemoveUserFromGroup = async (group) => {
    if (!selectedUser || !group?.id) return;
    const gName = group.name || group.group_name || 'this group';
    if (!window.confirm(`Remove ${selectedUser.name || 'this user'} from ${gName}?`)) return;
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
        setNotice({ text: `Removed from ${gName}`, success: true });
      } else {
        setNotice({ text: data?.message || 'Failed to remove user from group', success: false });
      }
    } catch (err) {
      setNotice({ text: 'Network error removing user from group', success: false });
    } finally {
      setAssigningGroup(false);
    }
  };

  const closePanel = () => { setSelectedUser(null); setViewMode(null); setNotice(null); };

  // ── Save edit with Real API ──────────────────────────────
  const saveEdit = async () => {
    if (!editName.trim()) {
      setNotice({ text: 'Please enter a valid user name', success: false });
      return;
    }
    setEditLoading(true);
    setNotice(null);
    try {
      const finalYob = editYear ? editYear.trim() : (editDob ? editDob.substring(0, 4) : '');
      const finalDob = editDob || (finalYob ? `${finalYob}-01-01` : null);

      const res = await makeRequest('/admin/users/updateUser', {
        method: 'POST',
        body: JSON.stringify({
          userId: selectedUser.id,
          name: editName.trim(),
          phone: editPhone.trim(),
          email: editEmail.trim(),
          type: editRole,
          nickname: editNickname.trim(),
          yearOfBirth: finalYob,
          dateOfBirth: finalDob,
        }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setUsers(prev => prev.map(u =>
          u.id === selectedUser.id
            ? { 
                ...u, 
                name: editName.trim(), 
                phone: editPhone.trim(),
                email: editEmail.trim(),
                type: editRole, 
                nickname: editNickname.trim(), 
                yearOfBirth: finalYob,
                dateOfBirth: finalDob
              }
            : u
        ));
        setSelectedUser(prev => ({ 
          ...prev, 
          name: editName.trim(), 
          phone: editPhone.trim(),
          email: editEmail.trim(),
          type: editRole, 
          nickname: editNickname.trim(), 
          yearOfBirth: finalYob,
          dateOfBirth: finalDob
        }));
        setNotice({ text: 'User details updated successfully!', success: true });
        setTimeout(() => { 
          setViewMode('view');
          if (selectedUser) loadUserGroups(selectedUser);
        }, 1000);
      } else {
        setNotice({ text: data?.message || 'Failed to update user', success: false });
      }
    } catch (err) {
      setNotice({ text: 'Network error: Failed to update user', success: false });
    } finally {
      setEditLoading(false);
    }
  };

  // ── Add New Member with Real API ─────────────────────────
  const handleAddMember = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!addForm.name.trim()) {
      setAddError('Full name is required');
      return;
    }
    const phoneClean = addForm.phone.replace(/\s+/g, '');
    if (!phoneClean || !/^[0-9]{10}$/.test(phoneClean)) {
      setAddError('Please enter a valid 10-digit phone number');
      return;
    }
    const finalYob = addForm.yob ? addForm.yob.trim() : (addForm.dob ? addForm.dob.substring(0, 4) : '');
    if (!finalYob || finalYob.length !== 4) {
      setAddError('Please enter a valid 4-digit Year of Birth');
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
        setAddError(data?.message || 'Failed to add member');
      }
    } catch (err) {
      setAddError('Network error: Failed to add member');
    } finally {
      setAddLoading(false);
    }
  };

  // ── Custom Password Update with Real API ─────────────────
  const handleChangePassword = async () => {
    if (!selectedUser) return;
    if (!newPassword || newPassword.length < 4) {
      setNotice({ text: 'Password must be at least 4 characters long', success: false });
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice({ text: 'Passwords do not match', success: false });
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
        setNotice({ text: `Password for ${selectedUser.name || 'user'} updated successfully!`, success: true });
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setNotice({ text: data?.message || 'Failed to update password', success: false });
      }
    } catch (err) {
      setNotice({ text: 'Network error: Could not update password', success: false });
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
        setNotice({ text: data?.message || 'Failed to delete user', success: false });
      }
    } catch (err) {
      setNotice({ text: 'Network error: Failed to delete user', success: false });
    } finally {
      setDeleteLoading(false);
    }
  };

  // ── Block / Unblock Shortcut ─────────────────────────────
  const [blockLoading, setBlockLoading] = useState(false);
  const handleToggleBlock = async () => {
    if (!selectedUser) return;
    const isCurrentlyBlocked = Number(selectedUser.isActive) === 0;
    
    if (isCurrentlyBlocked) {
      if (!window.confirm(`Unblock ${selectedUser.name || 'this user'}?`)) return;
      setBlockLoading(true);
      try {
        const res = await makeRequest('/admin/users/unblock', {
          method: 'POST',
          body: JSON.stringify({ userId: selectedUser.id }),
        });
        const data = await safeJson(res);
        if (res.ok && data?.success) {
          setUsers(prev => prev.map(u => u.id === selectedUser.id ? { ...u, isActive: 1, blockReason: null } : u));
          setSelectedUser(prev => ({ ...prev, isActive: 1, blockReason: null }));
          setNotice({ text: 'User unblocked successfully!', success: true });
        } else {
          setNotice({ text: data?.message || 'Failed to unblock user', success: false });
        }
      } catch (err) {
        setNotice({ text: 'Network error: Could not unblock', success: false });
      } finally {
        setBlockLoading(false);
      }
    } else {
      const reason = window.prompt(`Enter reason for blocking ${selectedUser.name || 'this user'}:`, 'Administrative block');
      if (!reason || !reason.trim()) return;
      setBlockLoading(true);
      try {
        const res = await makeRequest('/admin/users/block', {
          method: 'POST',
          body: JSON.stringify({ userId: selectedUser.id, reason: reason.trim() }),
        });
        const data = await safeJson(res);
        if (res.ok && data?.success) {
          setUsers(prev => prev.map(u => u.id === selectedUser.id ? { ...u, isActive: 0, blockReason: reason } : u));
          setSelectedUser(prev => ({ ...prev, isActive: 0, blockReason: reason }));
          setNotice({ text: 'User has been blocked.', success: true });
        } else {
          setNotice({ text: data?.message || 'Failed to block user', success: false });
        }
      } catch (err) {
        setNotice({ text: 'Network error: Could not block user', success: false });
      } finally {
        setBlockLoading(false);
      }
    }
  };

  // ── Reset Password Shortcut ──────────────────────────────
  const [resetLoading, setResetLoading] = useState(false);
  const handleResetPassword = async () => {
    if (!selectedUser) return;
    if (!window.confirm(`Reset password for ${selectedUser.name || 'this user'} to default (Year of Birth)?`)) return;
    setResetLoading(true);
    try {
      const res = await makeRequest('/admin/users/resetPassword', {
        method: 'POST',
        body: JSON.stringify({ userId: selectedUser.id }),
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setNotice({ 
          text: `Password reset successfully! Default password: ${data.defaultPassword || selectedUser.yearOfBirth || 'YOB'}`, 
          success: true 
        });
      } else {
        setNotice({ text: data?.message || 'Failed to reset password', success: false });
      }
    } catch (err) {
      setNotice({ text: 'Network error: Could not reset password', success: false });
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
    if (!q) return list;
    return list.filter(u => 
      String(u.name || u.nickname || '').toLowerCase().includes(q) || 
      String(u.phone || '').includes(q)
    );
  }, [users, searchQuery, activeFilter]);

  // Pagination logic
  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const currentUsers = filteredUsers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const initials = (u) => String(u?.name || u?.nickname || '?').charAt(0).toUpperCase();

  // Helper for stable mock group counts
  const getGroupCount = (userId) => (Number(userId || 0) % 3) + 1;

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
              placeholder="Search by name, phone or username..."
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
                title="Clear search"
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
              <span>Total Members</span>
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
              <span>Regular Users</span>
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
              <span>Admins</span>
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
              <span>Blocked</span>
              <span className="mu-role-pill-count" style={counts.blocked > 0 ? { background: '#fee2e2', color: '#b91c1c' } : undefined}>
                {counts.blocked}
              </span>
            </button>
          </div>

          {/* Add Member Shortcut Action */}
          <button 
            className="mu-add-user-btn"
            onClick={() => navigate('/admin/admintool/add-user')}
            title="Go to Add Member Page"
          >
            <UserPlus size={16} />
            <span>Add Member</span>
          </button>
        </div>
      </div>

      {/* List / Table Section */}
      {status === 'loading' ? (
        <UserTableSkeleton />
      ) : status === 'error' ? (
        <div className="rn-empty">
          <RiAlertLine size={48} color="var(--danger)" style={{ marginBottom: 14 }} />
          <h3>Failed to Load</h3>
          <p>Could not fetch members from the server.</p>
          <button className="reports-refresh-btn" style={{ marginTop: 14, display: 'inline-flex', margin: '14px auto 0' }} onClick={loadUsers}>
            <RiRefreshLine size={15} /> Retry
          </button>
        </div>
      ) : currentUsers.length === 0 ? (
        <div className="rn-empty" style={{ minHeight: 'calc(100vh - 380px)' }}>
          <RiUserLine size={48} color="var(--subtle)" style={{ marginBottom: 12 }} />
          <h3>No members found</h3>
          <p>{searchQuery ? `No results match "${searchQuery}"` : 'No members registered yet.'}</p>
        </div>
      ) : (
        <>
          <div className="mu-table-container">
            <div className="mu-table-wrapper">
              <table className="mu-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Phone</th>
                    <th>Role & Status</th>
                    <th>Date of Birth</th>
                    <th>Joined Date</th>
                    <th>Groups</th>
                    <th style={{ width: 60 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {currentUsers.map(user => {
                    const isAdmin = String(user.type || '').toLowerCase() === 'admin';
                    const isBlocked = Number(user.isActive) === 0;
                    return (
                      <tr key={user.id} onClick={() => openUser(user, 'view')}>
                        <td>
                          <div className="mu-cell-member">
                            <div 
                              className="mu-cell-avatar" 
                              style={{ 
                                background: isBlocked ? '#fee2e2' : (isAdmin ? 'var(--primary-light)' : 'var(--success-bg)'), 
                                color: isBlocked ? '#b91c1c' : (isAdmin ? 'var(--primary)' : 'var(--success)'),
                                border: `1px solid ${isBlocked ? '#fca5a5' : (isAdmin ? 'rgba(40, 66, 196, 0.15)' : 'rgba(16, 185, 129, 0.15)')}`
                              }}
                            >
                              {initials(user)}
                            </div>
                            <div className="mu-cell-name-info">
                              <span className="mu-cell-name" style={{ color: isBlocked ? '#991b1b' : undefined }}>{user.name || 'Unnamed'}</span>
                              <span className="mu-cell-sub">{user.nickname ? `@${user.nickname}` : '--'}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="mu-cell-phone">
                            <RiPhoneLine size={13} color="var(--muted)" />
                            {user.phone || '--'}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <span className={`mu-role-badge ${isAdmin ? 'admin' : 'user'}`}>
                              {isAdmin ? <RiShieldUserLine size={10} /> : <RiUserLine size={10} />}
                              {isAdmin ? 'Admin' : 'User'}
                            </span>
                            {isBlocked && (
                              <span style={{ 
                                fontSize: 10, 
                                fontWeight: 800, 
                                color: '#b91c1c', 
                                background: '#fee2e2', 
                                border: '1px solid #fca5a5', 
                                borderRadius: 4, 
                                padding: '1px 6px' 
                              }}>
                                BLOCKED
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span style={{ color: '#334155', fontSize: 13, fontWeight: 500 }}>
                            {formatDOB(user.dateOfBirth)}
                          </span>
                        </td>
                        <td>
                          <span style={{ color: 'var(--muted)', fontSize: 13 }}>
                            {formatDate(user.created_at || new Date())}
                          </span>
                        </td>
                        <td>
                          <span className="mu-cell-groups">
                            <RiGroupLine size={13} color="var(--muted)" />
                            {getRealGroupCount(user)} {getRealGroupCount(user) === 1 ? 'Group' : 'Groups'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center', width: '56px' }}>
                          <button className="mu-action-btn" title="View Profile" type="button">
                            <RiArrowRightSLine size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="mu-pagination-row">
              <span className="mu-pag-text">
                Showing {(currentPage - 1) * itemsPerPage + 1}-{Math.min(currentPage * itemsPerPage, filteredUsers.length)} of {filteredUsers.length} members
              </span>
              <div className="mu-pag-controls">
                <button 
                  className="mu-pag-btn" 
                  disabled={currentPage === 1} 
                  onClick={() => setCurrentPage(p => p - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                  <button
                    key={page}
                    className={`mu-pag-btn ${currentPage === page ? 'active' : ''}`}
                    onClick={() => setCurrentPage(page)}
                  >
                    {page}
                  </button>
                ))}
                <button 
                  className="mu-pag-btn" 
                  disabled={currentPage === totalPages} 
                  onClick={() => setCurrentPage(p => p + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Detail Drawer Overlay ── */}
      {selectedUser && viewMode && (
        <div className="mu-panel-overlay" onClick={closePanel}>
          <div className="mu-panel" onClick={e => e.stopPropagation()}>
            
            {/* Panel Header */}
            <div className="mg2-panel-head">
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 800, color: '#030712' }}>
                  {selectedUser.name || selectedUser.nickname || 'Unnamed'}
                </h3>
                <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
                  {selectedUser.phone || '--'} · {String(selectedUser.type || 'User').toUpperCase()}
                </p>
              </div>
              <button className="rp-close" onClick={closePanel}>
                <RiCloseLine size={16} />
              </button>
            </div>

            {/* Panel Tabs */}
            <div className="mg2-panel-tabs">
              <button 
                className={`mg2-panel-tab ${viewMode === 'view' ? 'active' : ''}`} 
                onClick={() => setViewMode('view')}
              >
                <RiUserLine size={14} /> Profile
              </button>
              <button 
                className={`mg2-panel-tab ${viewMode === 'edit' ? 'active' : ''}`} 
                onClick={() => setViewMode('edit')}
              >
                <RiEditLine size={14} /> Edit
              </button>
              <button 
                className={`mg2-panel-tab ${viewMode === 'password' ? 'active' : ''}`} 
                onClick={() => setViewMode('password')}
              >
                <RiKeyLine size={14} /> Password
              </button>
              <button 
                className={`mg2-panel-tab ${viewMode === 'delete' ? 'active' : ''}`} 
                onClick={() => setViewMode('delete')}
              >
                <RiDeleteBinLine size={14} /> Delete
              </button>
            </div>

            {notice && (
              <div 
                style={{ 
                  background: notice.success ? '#d1fae5' : '#fee2e2', 
                  color: notice.success ? '#065f46' : '#991b1b', 
                  padding: '10px 14px', 
                  borderRadius: '6px', 
                  fontSize: 13, 
                  fontWeight: 600, 
                  marginBottom: 16, 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: 8 
                }}
              >
                {notice.success ? <RiCheckLine size={15} /> : <RiAlertLine size={15} />}
                {notice.text}
              </div>
            )}

            {/* Scrollable details */}
            <div className="mg2-details-container" style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
              
              {viewMode === 'view' && (
                <>
                  {/* Copy Notification Toast */}
                  {copyNotice && (
                    <div className="mu-copy-toast">
                      <RiCheckLine size={14} /> Copied {copyNotice} to clipboard!
                    </div>
                  )}

                  {/* Profile Hero Card */}
                  <div className="mu-profile-hero">
                    <div 
                      className="mu-profile-avatar" 
                      style={{ 
                        background: String(selectedUser.type).toLowerCase() === 'admin' ? 'var(--primary-light)' : 'var(--success-bg)', 
                        color: String(selectedUser.type).toLowerCase() === 'admin' ? 'var(--primary)' : 'var(--success)',
                        border: `2px solid ${String(selectedUser.type).toLowerCase() === 'admin' ? 'rgba(40, 66, 196, 0.2)' : 'rgba(16, 185, 129, 0.2)'}`
                      }}
                    >
                      {initials(selectedUser)}
                    </div>
                    <h2 className="mu-profile-name">{selectedUser.name || selectedUser.nickname || 'Unnamed'}</h2>
                    
                    <div className="mu-hero-pills">
                      <span className={`mu-role-badge ${String(selectedUser.type || '').toLowerCase() === 'admin' ? 'admin' : 'user'}`}>
                        {String(selectedUser.type || '').toLowerCase() === 'admin' ? <RiShieldUserLine size={12} /> : <RiUserLine size={12} />}
                        {String(selectedUser.type || '').toLowerCase() === 'admin' ? 'Admin' : 'Regular User'}
                      </span>
                      
                      <span className={`mu-status-pill ${Number(selectedUser.isActive) === 0 ? 'blocked' : 'active'}`}>
                        {Number(selectedUser.isActive) === 0 ? <RiBanLine size={12} /> : <RiCheckLine size={12} />}
                        {Number(selectedUser.isActive) === 0 ? 'Blocked' : 'Active Account'}
                      </span>
                    </div>

                    {Number(selectedUser.isActive) === 0 && selectedUser.blockReason && (
                      <div className="mu-blocked-warning">
                        <ShieldAlert size={14} />
                        <span><strong>Reason:</strong> {selectedUser.blockReason}</span>
                      </div>
                    )}
                  </div>

                  {/* ── Quick Management Shortcuts ── */}
                  <div className="mu-shortcuts-panel">
                    <div className="mu-shortcuts-title">
                      <span>QUICK SHORTCUTS</span>
                    </div>
                    
                    <div className="mu-shortcuts-grid">
                      {/* Edit Details */}
                      <button 
                        className="mu-shortcut-card"
                        onClick={() => setViewMode('edit')}
                        title="Edit profile information"
                      >
                        <div className="mu-shortcut-icon edit">
                          <RiEditLine size={16} />
                        </div>
                        <div className="mu-shortcut-info">
                          <span className="mu-shortcut-name">Edit Profile</span>
                          <span className="mu-shortcut-desc">Update name, phone, DOB</span>
                        </div>
                      </button>

                      {/* Password Management */}
                      <button 
                        className="mu-shortcut-card"
                        onClick={() => setViewMode('password')}
                        title="Manage or change member password"
                      >
                        <div className="mu-shortcut-icon key">
                          <RiLockLine size={16} />
                        </div>
                        <div className="mu-shortcut-info">
                          <span className="mu-shortcut-name">Password</span>
                          <span className="mu-shortcut-desc">Change or reset password</span>
                        </div>
                      </button>

                      {/* Reset to YOB */}
                      <button 
                        className="mu-shortcut-card"
                        onClick={handleResetPassword}
                        disabled={resetLoading}
                        title="Reset password to default year of birth"
                      >
                        <div className="mu-shortcut-icon key">
                          {resetLoading ? <RiLoader4Line size={16} className="spin-anim" /> : <RiKeyLine size={16} />}
                        </div>
                        <div className="mu-shortcut-info">
                          <span className="mu-shortcut-name">Reset to YOB</span>
                          <span className="mu-shortcut-desc">Default: {selectedUser.yearOfBirth || 'YOB'}</span>
                        </div>
                      </button>

                      {/* Block / Unblock Account */}
                      <button 
                        className={`mu-shortcut-card ${Number(selectedUser.isActive) === 0 ? 'unblock' : 'block'}`}
                        onClick={handleToggleBlock}
                        disabled={blockLoading}
                        title={Number(selectedUser.isActive) === 0 ? 'Unblock user' : 'Block user'}
                      >
                        <div className={`mu-shortcut-icon ${Number(selectedUser.isActive) === 0 ? 'success' : 'danger'}`}>
                          {blockLoading ? (
                            <RiLoader4Line size={16} className="spin-anim" />
                          ) : Number(selectedUser.isActive) === 0 ? (
                            <RiUserCheckLine size={16} />
                          ) : (
                            <RiBanLine size={16} />
                          )}
                        </div>
                        <div className="mu-shortcut-info">
                          <span className="mu-shortcut-name">
                            {Number(selectedUser.isActive) === 0 ? 'Unblock User' : 'Block User'}
                          </span>
                          <span className="mu-shortcut-desc">
                            {Number(selectedUser.isActive) === 0 ? 'Restore login access' : 'Restrict system access'}
                          </span>
                        </div>
                      </button>

                      {/* Member Location */}
                      <button 
                        className="mu-shortcut-card"
                        onClick={() => {
                          closePanel();
                          navigate('/admin/user-locations');
                        }}
                        title="View user location tracking"
                      >
                        <div className="mu-shortcut-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                          <RiMapPinLine size={16} />
                        </div>
                        <div className="mu-shortcut-info">
                          <span className="mu-shortcut-name">User Location</span>
                          <span className="mu-shortcut-desc">Track member location</span>
                        </div>
                      </button>

                      {/* Message / Chat */}
                      <button 
                        className="mu-shortcut-card"
                        onClick={() => {
                          closePanel();
                          navigate('/admin/chat');
                        }}
                        title="Open admin chat to message user"
                      >
                        <div className="mu-shortcut-icon chat">
                          <RiMessageLine size={16} />
                        </div>
                        <div className="mu-shortcut-info">
                          <span className="mu-shortcut-name">Open Chat</span>
                          <span className="mu-shortcut-desc">Send message or notice</span>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* ── User Information with Quick Copy ── */}
                  <div className="mu-details-section">
                    <div className="mu-shortcuts-title">
                      <span>MEMBER DETAILS</span>
                    </div>

                    <div className="mu-details-list">
                      <div className="rn-detail-row">
                        <span>Full Name</span>
                        <div className="mu-detail-value-wrapper">
                          <strong>{selectedUser.name || '--'}</strong>
                          {selectedUser.name && (
                            <button 
                              className="mu-copy-btn" 
                              onClick={() => copyToClipboard(selectedUser.name, 'Full Name')}
                              title="Copy name"
                            >
                              <RiCopyLine size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="rn-detail-row">
                        <span>Phone Number</span>
                        <div className="mu-detail-value-wrapper">
                          <strong>{selectedUser.phone || '--'}</strong>
                          {selectedUser.phone && (
                            <button 
                              className="mu-copy-btn" 
                              onClick={() => copyToClipboard(selectedUser.phone, 'Phone number')}
                              title="Copy phone"
                            >
                              <RiCopyLine size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="rn-detail-row">
                        <span>Nickname / Handle</span>
                        <div className="mu-detail-value-wrapper">
                          <strong>{selectedUser.nickname ? `@${selectedUser.nickname}` : '--'}</strong>
                          {selectedUser.nickname && (
                            <button 
                              className="mu-copy-btn" 
                              onClick={() => copyToClipboard(selectedUser.nickname, 'Nickname')}
                              title="Copy nickname"
                            >
                              <RiCopyLine size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="rn-detail-row">
                        <span>Date of Birth</span>
                        <div className="mu-detail-value-wrapper">
                          <strong>{formatDOB(selectedUser.dateOfBirth)}</strong>
                        </div>
                      </div>

                      <div className="rn-detail-row">
                        <span>Year of Birth</span>
                        <div className="mu-detail-value-wrapper">
                          <strong>{selectedUser.yearOfBirth || (selectedUser.dateOfBirth ? String(selectedUser.dateOfBirth).substring(0, 4) : '--')}</strong>
                        </div>
                      </div>

                      <div className="rn-detail-row">
                        <span>User ID</span>
                        <div className="mu-detail-value-wrapper">
                          <strong>#U-{String(selectedUser.id).padStart(4, '0')}</strong>
                          <button 
                            className="mu-copy-btn" 
                            onClick={() => copyToClipboard(String(selectedUser.id), 'User ID')}
                            title="Copy User ID"
                          >
                            <RiCopyLine size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="rn-detail-row">
                        <span>Joined Date</span>
                        <strong>{formatDate(selectedUser.created_at || new Date())}</strong>
                      </div>
                    </div>
                  </div>

                  {/* ── Enrolled Groups with direct shortcuts ── */}
                  <div className="mu-groups-section">
                    <div className="mu-groups-header">
                      <h4>
                        <RiGroupLine size={14} /> ENROLLED GROUPS ({getRealGroupCount(selectedUser)})
                      </h4>
                      {getRealGroupCount(selectedUser) > 0 && (
                        <button 
                          className="mu-groups-nav-link"
                          onClick={() => {
                            closePanel();
                            navigate('/admin/reports');
                          }}
                        >
                          Reports & Collections <RiExternalLinkLine size={12} />
                        </button>
                      )}
                    </div>
                    {groupsLoading ? (
                      <p style={{ color: '#64748b', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <RiLoader4Line className="spin-anim" size={14} /> Loading groups...
                      </p>
                    ) : (
                      <>
                        {/* Quick Assign Group Bar (Admin Privilege) */}
                        {allGroupsList.length > 0 && (
                          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                            <select
                              className="mu-form-select"
                              style={{ flex: 1, height: 36, fontSize: 12.5, padding: '4px 10px' }}
                              value={assignGroupId}
                              onChange={e => setAssignGroupId(e.target.value)}
                              disabled={assigningGroup}
                            >
                              <option value="">-- Assign to Chit Group --</option>
                              {allGroupsList
                                .filter(ag => !userGroups.some(ug => String(ug.id) === String(ag.id)))
                                .map(ag => (
                                  <option key={ag.id} value={ag.id}>
                                    {ag.name || ag.group_name} ({ag.duration || ag.totalMembers || 20} mo)
                                  </option>
                                ))}
                            </select>
                            <button
                              type="button"
                              disabled={!assignGroupId || assigningGroup}
                              onClick={handleAssignUserToGroup}
                              style={{
                                height: 36,
                                padding: '0 14px',
                                borderRadius: 8,
                                border: 'none',
                                background: assignGroupId ? '#1b3322' : '#cbd5e1',
                                color: '#fff',
                                fontWeight: 700,
                                fontSize: 12,
                                cursor: assignGroupId ? 'pointer' : 'not-allowed',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              {assigningGroup ? 'Saving...' : '+ Assign'}
                            </button>
                          </div>
                        )}

                        {getRealGroupCount(selectedUser) === 0 ? (
                          <p style={{ color: '#64748b', fontSize: 13, margin: '8px 0' }}>Not enrolled in any chit groups yet.</p>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {userGroups.length > 0 ? (
                              userGroups.map((g, idx) => (
                                <div 
                                  key={g.id || idx} 
                                  className="mu-group-card clickable"
                                  onClick={() => {
                                    closePanel();
                                    navigate('/admin/reports', { state: { groupId: g.id, groupName: g.name || g.group_name } });
                                  }}
                                  title="Go to group reports & collections"
                                >
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                        <h5 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                                          {g.name || g.group_name || 'Chit Plan'}
                                        </h5>
                                        <span 
                                          className={`mu-group-status ${String(g.status || '').toLowerCase().includes('comp') ? 'mu-status-pending' : 'mu-status-active'}`}
                                        >
                                          {String(g.status || 'Active').toUpperCase()}
                                        </span>
                                      </div>
                                      <p className="mu-group-meta" style={{ margin: 0 }}>
                                        ₹{Number(g.groupAmount || g.group_amount || 0).toLocaleString()} • {g.duration || g.totalMembers || 20} months
                                      </p>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleRemoveUserFromGroup(g);
                                        }}
                                        disabled={assigningGroup}
                                        title="Remove user from group"
                                        style={{
                                          background: '#fef2f2',
                                          color: '#dc2626',
                                          border: '1px solid #fecaca',
                                          borderRadius: 6,
                                          padding: '5px 7px',
                                          cursor: 'pointer',
                                          display: 'flex',
                                          alignItems: 'center'
                                        }}
                                      >
                                        <RiDeleteBinLine size={13} />
                                      </button>
                                      <button
                                        className="mu-group-arrow-btn"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          closePanel();
                                          navigate('/admin/reports', { state: { groupId: g.id, groupName: g.name || g.group_name } });
                                        }}
                                        title="Go to group reports & collections"
                                      >
                                        <RiArrowRightSLine size={16} />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ))
                            ) : (
                              getUserGroupsList(selectedUser.contributedGroups).map((gName, idx) => (
                                <div 
                                  key={idx} 
                                  className="mu-group-card clickable"
                                  onClick={() => {
                                    closePanel();
                                    navigate('/admin/reports', { state: { groupName: gName } });
                                  }}
                                  title="Go to group reports & collections"
                                >
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div style={{ flex: 1, minWidth: 0, paddingRight: 10 }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <h5 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                                          {gName}
                                        </h5>
                                        <span className="mu-group-status mu-status-active">
                                          ACTIVE
                                        </span>
                                      </div>
                                    </div>
                                    <button
                                      className="mu-group-arrow-btn"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        closePanel();
                                        navigate('/admin/reports', { state: { groupName: gName } });
                                      }}
                                      title="Go to group reports & collections"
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
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="mu-form-group">
                    <label className="mu-form-label">Full Name</label>
                    <input 
                      className="mu-form-input" 
                      value={editName} 
                      onChange={e => setEditName(e.target.value)} 
                      placeholder="Full name" 
                    />
                  </div>
                  <div className="mu-form-group">
                    <label className="mu-form-label">Phone Number</label>
                    <input 
                      className="mu-form-input" 
                      value={editPhone} 
                      onChange={e => setEditPhone(e.target.value)} 
                      placeholder="10-digit phone" 
                    />
                  </div>
                  <div className="mu-form-group">
                    <label className="mu-form-label">Email Address</label>
                    <input 
                      type="email"
                      className="mu-form-input" 
                      value={editEmail} 
                      onChange={e => setEditEmail(e.target.value)} 
                      placeholder="member@example.com" 
                    />
                  </div>
                  <div className="mu-form-group">
                    <label className="mu-form-label">Nickname</label>
                    <input 
                      className="mu-form-input" 
                      value={editNickname} 
                      onChange={e => setEditNickname(e.target.value)} 
                      placeholder="Nickname" 
                    />
                  </div>
                  <div className="mu-form-group">
                    <label className="mu-form-label">Date of Birth</label>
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
                    <label className="mu-form-label">Year of Birth (Default Password)</label>
                    <input 
                      className="mu-form-input" 
                      value={editYear} 
                      onChange={e => setEditYear(e.target.value)} 
                      placeholder="e.g. 1990" 
                      maxLength={4} 
                    />
                  </div>
                  <div className="mu-form-group">
                    <label className="mu-form-label">Role</label>
                    <select 
                      className="mu-form-select" 
                      value={editRole} 
                      onChange={e => setEditRole(e.target.value)}
                    >
                      <option value="user">User</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  
                  <button 
                    className="mu-btn-edit" 
                    onClick={saveEdit} 
                    disabled={editLoading} 
                    style={{ marginTop: 12 }}
                  >
                    {editLoading ? (
                      <><RiLoader4Line size={16} className="spin-anim" /> Saving...</>
                    ) : (
                      <><RiCheckLine size={16} /> Save Changes</>
                    )}
                  </button>
                </div>
              )}

              {viewMode === 'password' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Reset to Year of Birth Card */}
                  <div style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    padding: 16,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                      <div style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        background: '#eff6ff',
                        color: '#2563eb',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        <RiKeyLine size={16} />
                      </div>
                      <div>
                        <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0f172a' }}>Quick Reset to YOB</h4>
                        <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                          Sets password to birth year: <strong>{selectedUser.yearOfBirth || (selectedUser.dateOfBirth ? String(selectedUser.dateOfBirth).substring(0, 4) : 'YYYY')}</strong>
                        </p>
                      </div>
                    </div>
                    <button
                      className="mu-shortcut-card"
                      style={{ width: '100%', marginTop: 8, justifyContent: 'center', background: '#ffffff' }}
                      onClick={handleResetPassword}
                      disabled={resetLoading}
                    >
                      {resetLoading ? <RiLoader4Line size={15} className="spin-anim" /> : <RiRefreshLine size={15} />}
                      <span style={{ fontWeight: 600, fontSize: 13, color: '#1e293b' }}>
                        {resetLoading ? 'Resetting...' : 'Reset Password to Year of Birth'}
                      </span>
                    </button>
                  </div>

                  {/* Custom Password Form */}
                  <div style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    padding: 16,
                  }}>
                    <h4 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <RiLockLine size={16} color="#4f46e5" /> Set Custom Password
                    </h4>
                    
                    <div className="mu-form-group" style={{ marginBottom: 12 }}>
                      <label className="mu-form-label">New Password</label>
                      <div style={{ position: 'relative' }}>
                        <input
                          type={showPasswordText ? 'text' : 'password'}
                          className="mu-form-input"
                          value={newPassword}
                          onChange={e => setNewPassword(e.target.value)}
                          placeholder="Min 4 characters"
                          style={{ paddingRight: 38 }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPasswordText(!showPasswordText)}
                          style={{
                            position: 'absolute',
                            right: 10,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            color: '#94a3b8'
                          }}
                        >
                          {showPasswordText ? <RiEyeOffLine size={16} /> : <RiEyeLine size={16} />}
                        </button>
                      </div>
                    </div>

                    <div className="mu-form-group" style={{ marginBottom: 16 }}>
                      <label className="mu-form-label">Confirm New Password</label>
                      <input
                        type={showPasswordText ? 'text' : 'password'}
                        className="mu-form-input"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                      />
                    </div>

                    <button
                      className="mu-btn-edit"
                      onClick={handleChangePassword}
                      disabled={passwordLoading || !newPassword}
                      style={{ width: '100%' }}
                    >
                      {passwordLoading ? (
                        <><RiLoader4Line size={16} className="spin-anim" /> Updating...</>
                      ) : (
                        <><RiCheckLine size={16} /> Update Password</>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {viewMode === 'delete' && (
                <div>
                  <div 
                    style={{ 
                      background: 'var(--danger-bg)', 
                      border: '1px solid rgba(239, 68, 68, 0.2)', 
                      borderRadius: 12, 
                      padding: 24, 
                      textAlign: 'center', 
                      marginBottom: 24 
                    }}
                  >
                    <div 
                      style={{ 
                        width: 48, 
                        height: 48, 
                        background: 'rgba(239, 68, 68, 0.1)', 
                        color: 'var(--danger)', 
                        borderRadius: '50%', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        margin: '0 auto 16px' 
                      }}
                    >
                      <RiAlertLine size={24} />
                    </div>
                    <h3 style={{ margin: '0 0 8px', color: 'var(--danger)', fontSize: 18, fontWeight: 800 }}>
                      Delete User?
                    </h3>
                    <p style={{ margin: 0, color: 'var(--text)', fontSize: 13, lineHeight: 1.5 }}>
                      This will permanently remove <strong>{selectedUser.name || selectedUser.nickname || 'this user'}</strong> from the system. This action cannot be undone.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 12 }}>
                    <button 
                      className="mu-btn-cancel" 
                      style={{ flex: 1 }} 
                      onClick={() => setViewMode('view')}
                      disabled={deleteLoading}
                    >
                      Cancel
                    </button>
                    <button 
                      className="mu-btn-delete" 
                      style={{ flex: 1 }} 
                      onClick={deleteUser}
                      disabled={deleteLoading}
                    >
                      {deleteLoading ? (
                        <><RiLoader4Line size={16} className="spin-anim" /> Deleting...</>
                      ) : (
                        <><RiDeleteBinLine size={16} /> Delete User</>
                      )}
                    </button>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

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
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>Add New Member</h3>
                  <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>Create member account & set birth details</p>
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
                  <label className="mu-form-label">Full Name *</label>
                  <input
                    type="text"
                    className="mu-form-input"
                    value={addForm.name}
                    onChange={e => setAddForm(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Enter member's full legal name"
                    required
                  />
                </div>

                <div className="mu-form-group" style={{ marginBottom: 12 }}>
                  <label className="mu-form-label">Phone Number *</label>
                  <input
                    type="tel"
                    className="mu-form-input"
                    value={addForm.phone}
                    onChange={e => setAddForm(prev => ({ ...prev, phone: e.target.value }))}
                    placeholder="10-digit mobile number"
                    maxLength={10}
                    required
                  />
                </div>

                <div className="mu-form-group" style={{ marginBottom: 12 }}>
                  <label className="mu-form-label">Nickname / Handle (Optional)</label>
                  <input
                    type="text"
                    className="mu-form-input"
                    value={addForm.nickname}
                    onChange={e => setAddForm(prev => ({ ...prev, nickname: e.target.value }))}
                    placeholder="e.g. john_doe"
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                  <div className="mu-form-group">
                    <label className="mu-form-label">Date of Birth *</label>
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
                    <label className="mu-form-label">Year of Birth (YOB) *</label>
                    <input
                      type="text"
                      className="mu-form-input"
                      value={addForm.yob}
                      onChange={e => setAddForm(prev => ({ ...prev, yob: e.target.value }))}
                      placeholder="e.g. 1995"
                      maxLength={4}
                      required
                    />
                  </div>
                </div>

                <div className="mu-form-group" style={{ marginBottom: 12 }}>
                  <label className="mu-form-label">Role</label>
                  <select
                    className="mu-form-select"
                    value={addForm.role}
                    onChange={e => setAddForm(prev => ({ ...prev, role: e.target.value }))}
                  >
                    <option value="user">Regular User (Member)</option>
                    <option value="admin">System Admin</option>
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
                  <span>The user's initial login password will default to their <strong>Year of Birth</strong>.</span>
                </div>
              </div>

              <div className="mu-modal-footer">
                <button
                  type="button"
                  className="mu-btn-cancel"
                  onClick={() => setShowAddModal(false)}
                  disabled={addLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="mu-btn-edit"
                  disabled={addLoading}
                >
                  {addLoading ? (
                    <><RiLoader4Line size={15} className="spin-anim" /> Adding...</>
                  ) : (
                    <><RiCheckLine size={15} /> Create Member</>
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
