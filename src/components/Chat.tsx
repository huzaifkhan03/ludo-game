'use client';

import { useState, useRef, useEffect } from 'react';

interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  playerColor: string;
  message: string;
  timestamp: number;
}

interface ChatProps {
  messages: ChatMessage[];
  onSendMessage: (message: string) => void;
  currentPlayerId: string;
}

const colorMap: Record<string, string> = {
  red: 'text-red-400',
  green: 'text-green-400',
  yellow: 'text-yellow-300',
  blue: 'text-blue-400',
};

const bgColorMap: Record<string, string> = {
  red: 'bg-red-500/10 border-red-500/20',
  green: 'bg-green-500/10 border-green-500/20',
  yellow: 'bg-yellow-500/10 border-yellow-500/20',
  blue: 'bg-blue-500/10 border-blue-500/20',
};

export default function Chat({ messages, onSendMessage, currentPlayerId }: ChatProps) {
  const [input, setInput] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevMessageCount = useRef(messages.length);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  useEffect(() => {
    if (!isOpen && messages.length > prevMessageCount.current) {
      setUnread((prev) => prev + (messages.length - prevMessageCount.current));
    }
    prevMessageCount.current = messages.length;
  }, [messages, isOpen]);

  const handleOpen = () => {
    setIsOpen(!isOpen);
    if (!isOpen) setUnread(0);
  };

  const handleSend = () => {
    if (input.trim()) {
      onSendMessage(input.trim());
      setInput('');
    }
  };

  return (
    <>
      {/* Chat toggle button */}
      <button
        onClick={handleOpen}
        className="fixed bottom-4 right-4 z-50 w-14 h-14 bg-gradient-to-br from-purple-600 to-indigo-700 rounded-full shadow-lg flex items-center justify-center hover:scale-110 transition-transform lg:hidden"
      >
        <span className="text-2xl">{isOpen ? '✕' : '💬'}</span>
        {unread > 0 && !isOpen && (
          <span className="absolute -top-1 -right-1 w-6 h-6 bg-red-500 rounded-full text-xs flex items-center justify-center font-bold animate-bounce">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {/* Chat panel */}
      <div
        className={`
          fixed lg:static inset-0 z-40 lg:z-auto
          ${isOpen ? 'flex' : 'hidden'} lg:flex
          flex-col
          bg-black/90 lg:bg-white/5
          lg:backdrop-blur-lg lg:rounded-2xl lg:border lg:border-white/10
          lg:h-full
        `}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <h3 className="font-bold text-lg">💬 Live Chat</h3>
          <button onClick={handleOpen} className="lg:hidden text-gray-400 hover:text-white text-xl">
            ✕
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
          {messages.length === 0 && (
            <div className="text-center text-gray-500 py-8">
              <p className="text-3xl mb-2">💬</p>
              <p className="text-sm">No messages yet. Say hello!</p>
            </div>
          )}
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`chat-message p-3 rounded-lg border ${bgColorMap[msg.playerColor] || 'bg-white/5 border-white/10'} ${
                msg.playerId === currentPlayerId ? 'ml-4' : 'mr-4'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className={`text-sm font-bold ${colorMap[msg.playerColor] || 'text-white'}`}>
                  {msg.playerName}
                  {msg.playerId === currentPlayerId ? ' (You)' : ''}
                </span>
                <span className="text-gray-500 text-xs">
                  {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="text-sm text-gray-200 break-words">{msg.message}</p>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="p-4 border-t border-white/10">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Type a message..."
              maxLength={200}
              className="flex-1 px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 text-sm"
            />
            <button
              onClick={handleSend}
              disabled={!input.trim()}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm"
            >
              Send
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
