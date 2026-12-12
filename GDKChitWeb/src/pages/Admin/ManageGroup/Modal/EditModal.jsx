import React, { useState } from 'react';
import { X as RiCloseLine, Check as RiCheckLine } from 'lucide-react';

const EditModal = ({ isOpen, onClose, initialData, onSave, isSaving = false }) => {
  const normalizeInitialStatus = (raw) => {
    const low = String(raw || '').trim().toLowerCase();
    if (low === 'completed' || low === 'closed') return 'Completed';
    if (low === 'not started' || low === 'not-started') return 'not started';
    return 'OnGoing';
  };

  const [form, setForm] = useState(() => ({
    groupName: initialData?.name || initialData?.groupName || '',
    groupCode: initialData?.groupCode || initialData?.group_code || '',
    totalAmount: initialData?.groupAmount || initialData?.totalAmount || '',
    numberOfUsers: initialData?.totalMembers || initialData?.numberOfUsers || '',
    duration: initialData?.duration || initialData?.totalMembers || initialData?.numberOfUsers || '',
    status: normalizeInitialStatus(initialData?.status),
    createdDate: initialData?.startDate ? initialData.startDate.split('T')[0] : (initialData?.createdDate || ''),
  }));
  const [errors, setErrors] = useState({});

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!form.groupName.trim()) {
      newErrors.groupName = 'Group name is required';
    }
    if (!form.totalAmount || parseFloat(form.totalAmount) <= 0) {
      newErrors.totalAmount = 'Please enter a valid pool amount';
    }
    if (!form.numberOfUsers || parseInt(form.numberOfUsers, 10) <= 0) {
      newErrors.numberOfUsers = 'Please enter a valid number of users';
    }
    if (!form.duration || parseInt(form.duration, 10) <= 0) {
      newErrors.duration = 'Please enter valid duration (months)';
    }
    if (!form.createdDate) {
      newErrors.createdDate = 'Start date is required';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate() && !isSaving) {
      onSave(form);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="rn-modal-backdrop mg-edit-backdrop" onClick={!isSaving ? onClose : undefined}>
      <div className="rn-modal mg-edit-modal" role="dialog" aria-modal="true" aria-labelledby="mg-edit-title" onClick={e => e.stopPropagation()}>
        <div className="mg-edit-header">
          <div>
            <span className="mg-edit-eyebrow">GROUP SETTINGS</span>
            <h3 id="mg-edit-title">Edit group information</h3>
            <p>Update the group details and cycle settings.</p>
          </div>
          <button className="rp-close" aria-label="Close edit group dialog" onClick={onClose} disabled={isSaving}>
            <RiCloseLine size={18} />
          </button>
        </div>
        
        <form className="mg-edit-form" onSubmit={handleSubmit}>
          <div className="mg-edit-field">
            <label className="mg2-input-label" htmlFor="mg-edit-name">Group name <span>*</span></label>
            <input
              id="mg-edit-name"
              type="text"
              className={`mg2-form-input ${errors.groupName ? 'input-error' : ''}`}
              value={form.groupName}
              onChange={e => handleChange('groupName', e.target.value)}
              placeholder="Enter group name"
              disabled={isSaving}
            />
            {errors.groupName && <p className="mg2-input-error-txt">{errors.groupName}</p>}
          </div>

          <div className="mg-edit-grid">
            <div className="mg-edit-field">
              <label className="mg2-input-label" htmlFor="mg-edit-code">Group code</label>
              <input
                id="mg-edit-code"
                type="text"
                className="mg2-form-input"
                value={form.groupCode}
                onChange={e => handleChange('groupCode', e.target.value)}
                placeholder="e.g. DK-101"
                disabled={isSaving}
              />
            </div>

            <div className="mg-edit-field">
              <label className="mg2-input-label" htmlFor="mg-edit-status">Group status</label>
              <select
                id="mg-edit-status"
                className="mg2-form-input"
                value={form.status}
                onChange={e => handleChange('status', e.target.value)}
                disabled={isSaving}
              >
                <option value="not started">Not Started</option>
                <option value="OnGoing">Active (OnGoing)</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="mg-edit-field">
            <label className="mg2-input-label" htmlFor="mg-edit-amount">Total fund pool <span>*</span></label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: '#059669', fontSize: 14 }}>₹</span>
              <input
                id="mg-edit-amount"
                type="number"
                min="1"
                step="any"
                className={`mg2-form-input ${errors.totalAmount ? 'input-error' : ''}`}
                style={{ paddingLeft: 26 }}
                value={form.totalAmount}
                onChange={e => handleChange('totalAmount', e.target.value)}
                placeholder="10000"
                disabled={isSaving}
              />
            </div>
            {errors.totalAmount && <p className="mg2-input-error-txt">{errors.totalAmount}</p>}
          </div>

          <div className="mg-edit-grid">
            <div className="mg-edit-field">
              <label className="mg2-input-label" htmlFor="mg-edit-members">Member capacity <span>*</span></label>
              <input
                id="mg-edit-members"
                type="number"
                min="1"
                className={`mg2-form-input ${errors.numberOfUsers ? 'input-error' : ''}`}
                value={form.numberOfUsers}
                onChange={e => handleChange('numberOfUsers', e.target.value)}
                placeholder="20"
                disabled={isSaving}
              />
              {errors.numberOfUsers && <p className="mg2-input-error-txt">{errors.numberOfUsers}</p>}
            </div>

            <div className="mg-edit-field">
              <label className="mg2-input-label" htmlFor="mg-edit-duration">Duration (months) <span>*</span></label>
              <input
                id="mg-edit-duration"
                type="number"
                min="1"
                className={`mg2-form-input ${errors.duration ? 'input-error' : ''}`}
                value={form.duration}
                onChange={e => handleChange('duration', e.target.value)}
                placeholder="20"
                disabled={isSaving}
              />
              {errors.duration && <p className="mg2-input-error-txt">{errors.duration}</p>}
            </div>
          </div>

          <div className="mg-edit-field">
            <label className="mg2-input-label" htmlFor="mg-edit-date">Start date <span>*</span></label>
            <input
              id="mg-edit-date"
              type="date"
              className={`mg2-form-input ${errors.createdDate ? 'input-error' : ''}`}
              value={form.createdDate}
              onChange={e => handleChange('createdDate', e.target.value)}
              disabled={isSaving}
            />
            {errors.createdDate && <p className="mg2-input-error-txt">{errors.createdDate}</p>}
          </div>

          <div className="mg-edit-footer">
            <button type="button" className="mg2-modal-cancel-btn" onClick={onClose} disabled={isSaving}>Cancel</button>
            <button type="submit" className="mg2-modal-save-btn" disabled={isSaving}>
              {isSaving ? (
                <>
                  <span className="spinner-border spinner-border-sm" style={{ width: 14, height: 14, border: '2px solid #ffffff', borderTopColor: 'transparent', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.6s linear infinite' }} />
                  Saving...
                </>
              ) : (
                <>
                  <RiCheckLine size={16} /> Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditModal;
