import React, { useState } from 'react';
import Lottie from 'lottie-react';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import ChatList from './components/ChatList.jsx';
import ChatScreen from './components/ChatScreen.jsx';
import './UserChat.css';
import messageAnimation from '../../../animation/message.json';

const UserChat = () => {
  const { t } = useLanguage();
  const [selectedChat, setSelectedChat] = useState(null);

  return (
    <div className={`chat-container ${selectedChat ? 'has-selected-chat' : ''}`}>
      <div className="chat-sidebar">
        <ChatList
          onSelectChat={setSelectedChat}
          selectedChatId={selectedChat?.chatId}
        />
      </div>
      <div className="chat-main">
        {selectedChat ? (
          <ChatScreen
            chat={selectedChat}
            onBack={() => setSelectedChat(null)}
          />
        ) : (
          <div className="chat-empty-state">
            <div className="chat-empty-lottie">
              {React.createElement(Lottie.default || Lottie, {
                animationData: messageAnimation,
                loop: true
              })}
            </div>
            <h3>{t('DK Chit Fund Chat')}</h3>
            <p>{t('Select a group or user to start messaging')}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default UserChat;
