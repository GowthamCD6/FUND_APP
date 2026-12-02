import React, { useState, useEffect } from 'react';
import { X as RiCloseLine, Check as RiCheckLine } from 'lucide-react';

const EditModal = ({ isOpen, onClose, initialData, onSave, isSaving = false }) => {
  const [form, setForm] = useState({
    groupName: '',
    groupCode: '',
    totalAmount: '',
    numberOfUsers: '',
    duration: '',
    status: 'OnGoing',
    createdDate: '',
  });
  const [errors, setErrors] = useState({});

  const normalizeInitialStatus = (raw) => {
    const low = String(raw || '').trim().toLowerCase();
    if (low === 'completed' || low === 'closed') return 'Completed';
    if (low === 'not started' || low === 'not-started') return 'not started';
    return 'OnGoing';
  };

  useEffect(() => {
    if (initialData) {
      setForm({
        groupName: initialData.name || initialData.groupName || '',
        groupCode: initialData.groupCode || initialData.group_code || '',
        totalAmount: initialData.groupAmount || initialData.totalAmount || '',
        numberOfUsers: initialData.totalMembers || initialData.numberOfUsers || '',
        duration: initialData.duration || initialData.totalMembers || initialData.numberOfUsers || '',
        status: normalizeInitialStatus(initialData.status),
        createdDate: initialData.startDate ? initialData.startDate.split('T')[0] : (initialData.createdDate || ''),
      });
      setErrors({});
    }
  }, [initialData, isOpen]);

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
    <div className="rn-modal-backdrop" onClick={!isSaving ? onClose : undefined}>
      <div className="rn-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 450 }}>
        <div className="mg2-modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, borderBottom: '1px solid #e2e8f0', paddingBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#0f172a' }}>Edit Group Information</h3>
          <button className="rp-close" onClick={onClose} disabled={isSaving} style={{ border: 'none', background: 'transparent', cursor: isSaving ? 'not-allowed' : 'pointer' }}>
            <RiCloseLine size={18} />
          </button>
        </div>
        
        <form onSubmit={handleSubmit}>
          <div className="mg2-input-group" style={{ marginBottom: 14 }}>
            <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Group Name *</label>
            <input
              type="text"
              className={`mg2-form-input ${errors.groupName ? 'input-error' : ''}`}
              value={form.groupName}
              onChange={e => handleChange('groupName', e.target.value)}
              placeholder="Enter group name"
              disabled={isSaving}
            />
            {errors.groupName && <p className="mg2-input-error-txt">{errors.groupName}</p>}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
            <div className="mg2-input-group" style={{ marginBottom: 0 }}>
              <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Group Code</label>
              <input
                type="text"
                className="mg2-form-input"
                value={form.groupCode}
                onChange={e => handleChange('groupCode', e.target.value)}
                placeholder="e.g. GDK-101"
                disabled={isSaving}
              />
            </div>

            <div className="mg2-input-group" style={{ marginBottom: 0 }}>
              <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Group Status *</label>
              <select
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

          <div className="mg2-input-group" style={{ marginBottom: 14 }}>
            <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Total Amount *</label>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: '#059669', fontSize: 14 }}>₹</span>
              <input
                type="number"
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

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
            <div className="mg2-input-group" style={{ marginBottom: 0 }}>
              <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Number of Users *</label>
              <input
                type="number"
                className={`mg2-form-input ${errors.numberOfUsers ? 'input-error' : ''}`}
                value={form.numberOfUsers}
                onChange={e => handleChange('numberOfUsers', e.target.value)}
                placeholder="20"
                disabled={isSaving}
              />
              {errors.numberOfUsers && <p className="mg2-input-error-txt">{errors.numberOfUsers}</p>}
            </div>

            <div className="mg2-input-group" style={{ marginBottom: 0 }}>
              <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Duration (Months) *</label>
              <input
                type="number"
                className={`mg2-form-input ${errors.duration ? 'input-error' : ''}`}
                value={form.duration}
                onChange={e => handleChange('duration', e.target.value)}
                placeholder="20"
                disabled={isSaving}
              />
              {errors.duration && <p className="mg2-input-error-txt">{errors.duration}</p>}
            </div>
          </div>

          <div className="mg2-input-group" style={{ marginBottom: 20 }}>
            <label className="mg2-input-label" style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>Start Date *</label>
            <input
              type="date"
              className={`mg2-form-input ${errors.createdDate ? 'input-error' : ''}`}
              value={form.createdDate}
              onChange={e => handleChange('createdDate', e.target.value)}
              disabled={isSaving}
            />
            {errors.createdDate && <p className="mg2-input-error-txt">{errors.createdDate}</p>}
          </div>

          <div className="rn-form-row" style={{ marginTop: 20, borderTop: '1px solid #e2e8f0', paddingTop: 14 }}>
            <button type="button" className="mg2-modal-cancel-btn" onClick={onClose} disabled={isSaving}>Cancel</button>
            <button type="submit" className="mg2-modal-save-btn" disabled={isSaving} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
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
