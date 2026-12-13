import React, { useState, useEffect, useMemo, useRef } from 'react';
import { makeRequest, resolveMediaUrl } from '../../../../api/apiClient.js';
import { useAuth } from '../../../../context/AuthContext.jsx';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import {
  applyIncomingMessageToChats,
  formatChatListTime,
  sortChatsWhatsAppStyle,
} from '../../../../utils/chatSortUtils.js';
import {
  Search as RiSearchLine, RefreshCw as RiRefreshLine, Plus as RiAddLine,
  Users as RiGroupLine, User as RiUserLine, Bot as RiBotLine, MoreVertical as RiMore2Fill,
  Settings as RiSettings3Line
} from 'lucide-react';

const ChatList = ({ onSelectChat, selectedChatId }) => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [chats, setChats] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [showDropdown, setShowDropdown] = useState(false);
  const selectedChatIdRef = useRef(selectedChatId);
  const syncTimeoutRef = useRef(null);

  useEffect(() => {
    selectedChatIdRef.current = selectedChatId;
  }, [selectedChatId]);

  const loadChats = async (showLoading = false) => {
    try {
      if (showLoading) setLoading(true);
      const response = await makeRequest('/chats');
      const data = await response.json();
      if (data.success) {
        setChats(data.chats || []);
      }
    } catch (error) {
      console.error('Error fetching chats:', error);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    loadChats(true);
    const interval = setInterval(() => {
      loadChats(false);
    }, 5000);

    const scheduleSilentSync = () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = setTimeout(() => {
        loadChats(false);
      }, 400);
    };

    const handleRealtimeChatUpdate = (e) => {
      const msgData = e?.detail;
      if (!msgData) return;
      setChats((prev) => {
        const { chats: nextChats, matched } = applyIncomingMessageToChats(prev, msgData, {
          currentUserId: user?.id || user?.userId,
          activeChatId: selectedChatIdRef.current,
        });
        scheduleSilentSync();
        return matched ? nextChats : prev;
      });
    };

    window.addEventListener('dk-chat-list-update', handleRealtimeChatUpdate);

    return () => {
      clearInterval(interval);
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      window.removeEventListener('dk-chat-list-update', handleRealtimeChatUpdate);
    };
  }, [user]);

  const filteredChats = useMemo(() => {
    let filtered = [...chats];
    const query = searchQuery.trim().toLowerCase();
    if (query !== '') {
      filtered = filtered.filter(chat =>
        (chat.name || '').toLowerCase().includes(query) ||
        (chat.lastMessage || '').toLowerCase().includes(query)
      );
    }
    return sortChatsWhatsAppStyle(filtered);
  }, [chats, searchQuery]);

  const handleSearch = (e) => {
    setSearchQuery(e.target.value);
  };

  const formatTime = (chatOrDate) => formatChatListTime(chatOrDate);

  const handleChatPress = (chat) => {
    if (chat.unread > 0) {
      setChats(prev => prev.map(c => c.id === chat.id ? { ...c, unread: 0 } : c));
    }
    onSelectChat({
      chatId: chat.id,
      chatName: chat.name,
      chatAvatar: chat.avatar,
      isGroup: chat.isGroup,
      isBot: Boolean(chat.isBot || chat.type === 'bot'),
      isReadOnly: Boolean(chat.isReadOnly || chat.isBot || chat.type === 'bot'),
      groupId: chat.groupId,
    });
  };

  return (
    <>
      <div className="chat-list-header">
        <div className="chat-list-title-row">
          <div>
            <h2 className="chat-list-title">{t('Messages')}</h2>
            <div className="chat-list-subtitle">{t('DK Chit Fund Chat')}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', color: 'var(--chat-primary)' }} onClick={() => loadChats(true)}>
              <RiRefreshLine size={20} />
            </button>
            <div style={{ position: 'relative' }}>
              <button style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', color: '#1F2937' }} onClick={() => setShowDropdown(!showDropdown)}>
                <RiMore2Fill size={20} />
              </button>
              {showDropdown && (
                <>
                  <div style={{ position: 'fixed', inset: 0, zIndex: 10 }} onClick={() => setShowDropdown(false)} />
                  <div className="chat-dropdown-menu">
                    <button className="chat-dropdown-item" onClick={() => setShowDropdown(false)}>
                      <RiAddLine size={16} /> {t('New Chat')}
                    </button>
                    <button className="chat-dropdown-item" onClick={() => setShowDropdown(false)}>
                      <RiSettings3Line size={16} /> {t('Chat Settings')}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="chat-search">
          <RiSearchLine size={16} color="#9CA3AF" />
          <input 
            type="text" 
            placeholder={t('Search conversations...')} 
            value={searchQuery}
            onChange={handleSearch}
          />
        </div>
      </div>
      
      <div className="chat-list-content">
        {loading ? (
          <div style={{ textAlign: 'center', padding: '20px', color: 'var(--muted)' }}>{t('Loading...')}</div>
        ) : filteredChats.length > 0 ? (
          filteredChats.map((chat) => (
            <div 
              key={chat.id} 
              className={`chat-item ${chat.unread > 0 ? 'unread' : ''} ${selectedChatId === chat.id ? 'active' : ''}`}
              onClick={() => handleChatPress(chat)}
            >
              <div className="chat-avatar">
                {chat.avatar && typeof chat.avatar === 'string' && (chat.avatar.startsWith('http') || chat.avatar.startsWith('/uploads') || chat.avatar.includes('/uploads/')) ? (
                  <img 
                    src={resolveMediaUrl(chat.avatar)} 
                    alt="avatar" 
                    style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} 
                    onError={(e) => {
                      e.target.style.display = 'none';
                      if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                    }}
                  />
                ) : null}
                <div style={{ display: chat.avatar && typeof chat.avatar === 'string' && (chat.avatar.startsWith('http') || chat.avatar.startsWith('/uploads') || chat.avatar.includes('/uploads/')) ? 'none' : 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                  {chat.isBot ? <RiBotLine size={22} /> : chat.isGroup ? <RiGroupLine size={22} /> : <RiUserLine size={22} />}
                </div>
                {!chat.isGroup && !chat.isBot && <div className="online-dot" />}
              </div>
              <div className="chat-item-info">
                <div className="chat-item-top">
                  <span className="chat-item-name">
                    {chat.name}
                    {chat.isBot && (
                      <span className="chat-bot-badge">
                        {t('BOT')}
                      </span>
                    )}
                  </span>
                  <span className="chat-item-time">{formatTime(chat)}</span>
                </div>
                <div className="chat-item-bottom">
                  <span className="chat-item-msg">{chat.lastMessage}</span>
                  {chat.unread > 0 && (
                    <span className="chat-unread">{chat.unread}</span>
                  )}
                </div>
              </div>
            </div>
          ))
        ) : (
          <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--muted)' }}>
            {t('No conversations found.')}
          </div>
        )}
      </div>
    </>
  );
};

export default ChatList;
