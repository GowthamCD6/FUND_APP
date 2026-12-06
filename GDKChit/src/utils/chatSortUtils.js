/**
 * Shared WhatsApp-style timestamp parsing, real-time room bumping,
 * formatting, and conversation sorting helpers for mobile chat lists.
 */

export const parseChatTimestampMs = (dateInput) => {
  if (!dateInput) return 0;
  if (dateInput instanceof Date) {
    const ms = dateInput.getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof dateInput === 'number') {
    return Number.isFinite(dateInput) ? dateInput : 0;
  }

  const raw = String(dateInput).trim();
  if (!raw) return 0;

  let normalized = raw;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(normalized)) {
    normalized = normalized.replace(' ', 'T');
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(normalized)) {
    normalized = `${normalized}Z`;
  }

  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? 0 : ms;
};

export const isPlaceholderLastMessage = (lastMessage) => {
  const text = String(lastMessage || '').trim();
  return (
    !text ||
    text === 'No messages yet' ||
    text === 'Automated payment, overdue & auction alerts'
  );
};

/**
 * Returns the real latest-message timestamp for a chat room.
 * Guards against legacy servers that inject `new Date()` when a room has no messages yet.
 */
export const getEffectiveChatTimestamp = (chat) => {
  if (!chat) return null;
  if (chat.hasMessages === false) return null;
  if (chat.hasMessages !== true && isPlaceholderLastMessage(chat.lastMessage)) {
    return null;
  }
  return chat.timestamp || null;
};

/**
 * Formats chat list timestamp in WhatsApp style:
 * - Today: actual clock time (e.g. "9:04 pm")
 * - Yesterday: "Yesterday"
 * - Older: "6 Dec"
 * - No messages yet: ""
 */
export const formatChatListTime = (chatOrDate) => {
  const ts =
    chatOrDate && typeof chatOrDate === 'object' && !(chatOrDate instanceof Date)
      ? getEffectiveChatTimestamp(chatOrDate)
      : chatOrDate;
  const ms = parseChatTimestampMs(ts);
  if (!ms) return '';

  const date = new Date(ms);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMsgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfMsgDay) / 86400000);

  if (dayDiff <= 0) {
    return date.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }
  if (dayDiff === 1) {
    return 'Yesterday';
  }
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export const formatChatPreview = (rawMessage, fallback = '') => {
  if (!rawMessage || typeof rawMessage !== 'string') return fallback;
  const trimmed = rawMessage.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('[GROUP_INVITE]')) {
    try {
      const inviteObj = JSON.parse(trimmed.replace('[GROUP_INVITE]', ''));
      return `📢 Invite: ${inviteObj.groupName || 'Fund Group'}`;
    } catch (_) {
      return '📢 Group Invite';
    }
  }
  return trimmed;
};

/**
 * Optimistically updates the matching room in state when a message arrives
 * so the conversation jumps to the top immediately by timestamp.
 */
export const applyIncomingMessageToChats = (prevChats, msgData, options = {}) => {
  if (!Array.isArray(prevChats) || !msgData) {
    return { chats: prevChats || [], matched: false };
  }

  const targetRoomId = Number(msgData.roomId || msgData.room_id || 0);
  const sourceRoomId = Number(msgData.sourceRoomId || msgData.source_room_id || 0);
  if (!targetRoomId && !sourceRoomId) {
    return { chats: prevChats, matched: false };
  }

  const currentUserId = options.currentUserId ? Number(options.currentUserId) : null;
  const activeOpenChatId = options.activeOpenChatId ? Number(options.activeOpenChatId) : null;
  const senderId = Number(msgData.senderId || msgData.sender_id || 0);
  const isOwnMessage = Boolean(currentUserId && senderId && currentUserId === senderId);

  const incomingTimestamp = msgData.created_at || msgData.timestamp || new Date().toISOString();
  const incomingMs = parseChatTimestampMs(incomingTimestamp) || Date.now();
  const preview = formatChatPreview(msgData.message || msgData.text, '');

  let matched = false;
  const nextChats = prevChats.map((chat) => {
    const cid = Number(chat.id);
    const matchesTarget = Boolean(targetRoomId && cid === targetRoomId);
    const matchesSource = Boolean(sourceRoomId && isOwnMessage && cid === sourceRoomId);
    if (!matchesTarget && !matchesSource) {
      return chat;
    }
    matched = true;

    const existingMs = parseChatTimestampMs(getEffectiveChatTimestamp(chat));
    const shouldReplaceTs = incomingMs >= existingMs;
    const isViewingRoom = Boolean(activeOpenChatId && activeOpenChatId === cid);
    const shouldIncrementUnread = !isOwnMessage && !isViewingRoom && options.incrementUnread !== false;

    return {
      ...chat,
      hasMessages: true,
      lastMessage: preview || chat.lastMessage,
      timestamp: shouldReplaceTs ? incomingTimestamp : chat.timestamp,
      unread: shouldIncrementUnread ? (Number(chat.unread) || 0) + 1 : chat.unread,
    };
  });

  return { chats: nextChats, matched };
};

/**
 * WhatsApp-style comparator:
 * 1. Pinned chats first (ordered by newest message timestamp among pinned)
 * 2. Rooms with newer message timestamps float to the top
 * 3. Empty rooms without messages stay below active chats ordered by roomCreatedAt / id DESC
 */
export const sortChatsWhatsAppStyle = (list, sortMode = 'newest') => {
  return [...list].sort((a, b) => {
    const aPinned = Boolean(a.pinned ?? a.isPinned);
    const bPinned = Boolean(b.pinned ?? b.isPinned);
    if (aPinned && !bPinned) return -1;
    if (!aPinned && bPinned) return 1;

    if (sortMode === 'unread') {
      const diff = (Number(b.unread) || 0) - (Number(a.unread) || 0);
      if (diff !== 0) return diff;
    } else if (sortMode === 'name') {
      const nameDiff = (a.name || '').localeCompare(b.name || '');
      if (nameDiff !== 0) return nameDiff;
    }

    const timeB = parseChatTimestampMs(getEffectiveChatTimestamp(b));
    const timeA = parseChatTimestampMs(getEffectiveChatTimestamp(a));
    if (timeB !== timeA) return timeB - timeA;

    const createdB = parseChatTimestampMs(b.roomCreatedAt);
    const createdA = parseChatTimestampMs(a.roomCreatedAt);
    if (createdB !== createdA) return createdB - createdA;

    return (Number(b.id) || 0) - (Number(a.id) || 0);
  });
};
