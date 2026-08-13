'use client';

import React, { useState, useRef, useEffect } from 'react';
import SpecularButton from './ui/SpecularButton';

interface Message {
  sender: 'user' | 'bot';
  text: string;
}

const SUGGESTIONS = [
  'Do I need a lawyer to apply for a visa?',
  'What is the difference between a migration agent and a solicitor?',
  'Do you handle Partner Visas?',
  'What is the Administrative Review Tribunal (ART)?'
];

export default function Chatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      sender: 'bot',
      text: "Hello! Welcome to Yantra Legal. I am your assistant here to help answer questions using information across our site.\n\nAsk me about visa types, migration assistance, or legal representation."
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const handleSend = async (textToSend: string) => {
    if (!textToSend.trim()) return;

    const userMsg = textToSend.trim();
    setMessages((prev) => [...prev, { sender: 'user', text: userMsg }]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: userMsg }),
      });

      if (!response.ok) {
        throw new Error('Failed to get answer');
      }

      const data = await response.json();
      setMessages((prev) => [...prev, { sender: 'bot', text: data.reply }]);
    } catch (error) {
      console.error('Chatbot error:', error);
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: "I'm sorry, I encountered an error while processing your request. Please try again or [contact our office](/contact) directly."
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  // Safe and simple custom parser to render text with Markdown links [Label](/path)
  const renderMessageText = (text: string) => {
    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    const parts = [];
    let lastIndex = 0;
    let match;

    while ((match = linkRegex.exec(text)) !== null) {
      // Add text preceding the link
      if (match.index > lastIndex) {
        parts.push(text.substring(lastIndex, match.index));
      }

      const linkLabel = match[1];
      const linkUrl = match[2];

      parts.push(
        <a
          key={match.index}
          href={linkUrl}
          style={{
            color: 'var(--clr-yellow)',
            textDecoration: 'underline',
            fontWeight: 600,
          }}
          target={linkUrl.startsWith('http') ? '_blank' : undefined}
          rel={linkUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
        >
          {linkLabel}
        </a>
      );

      lastIndex = linkRegex.lastIndex;
    }

    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }

    return parts.length > 0 ? (
      <div style={{ whiteSpace: 'pre-wrap' }}>
        {parts.map((part, idx) => (
          <React.Fragment key={idx}>{part}</React.Fragment>
        ))}
      </div>
    ) : (
      <span style={{ whiteSpace: 'pre-wrap' }}>{text}</span>
    );
  };

  return (
    <>
      <style>{`
        .mindblowing-chat-btn {
          position: fixed;
          left: 50%;
          transform: translateX(-50%);
          z-index: 1000;
          transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
          font-family: var(--font-sans);
          letter-spacing: 0.5px;
          text-transform: none;
        }
        .mindblowing-chat-btn:hover {
          transform: translateX(-50%) translateY(-3px) scale(1.05);
        }
        .mindblowing-chat-btn:active {
          transform: translateX(-50%) translateY(1px) scale(0.97);
        }
      `}</style>

      {/* Floating Action Button */}
      <SpecularButton
        onClick={() => setIsOpen(!isOpen)}
        size="lg"
        radius={28}
        tint="#dfad3e"
        tintOpacity={0.15}
        textColor="#dfad3e"
        lineColor="#dfad3e"
        baseColor="#061912"
        intensity={2.0}
        shineSize={12}
        shineFade={45}
        thickness={2.2}
        speed={0.4}
        followMouse={true}
        proximity={300}
        autoAnimate={true}
        className="mindblowing-chat-btn"
        style={{
          bottom: isOpen ? '20px' : '30px',
          backgroundColor: '#061912',
          boxShadow: '0 8px 32px rgba(6, 25, 18, 0.6), 0 0 0 1px rgba(223, 173, 62, 0.1)',
        }}
      >
        {isOpen ? (
          <>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '6px' }}>
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
            <span>Close</span>
          </>
        ) : (
          <>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: '6px', color: 'var(--clr-yellow)' }}>
              <path d="M12 2c-.1 3.9-3.1 7-7 7.1 3.9.1 7 3.1 7.1 7 .1-3.9 3.1-7 7-7.1-3.9-.1-7-3.1-7.1-7zm-8 14c-.1 1.9-1.5 3.5-3.5 3.5 1.9.1 3.5 1.5 3.5 3.5.1-1.9 1.5-3.5 3.5-3.5-1.9-.1-3.5-1.5-3.5-3.5zm15-2c0 1 .8 1.8 1.8 1.8-1 0-1.8.8-1.8 1.8 0-1-.8-1.8-1.8-1.8 1 0 1.8-.8 1.8-1.8z" />
            </svg>
            <span>Chat Here !</span>
          </>
        )}
      </SpecularButton>

      {/* Chat Window */}
      {isOpen && (
        <div style={chatWindowStyle}>
          {/* Header */}
          <div style={headerStyle}>
            <div>
              <h3 style={titleStyle}>Yantra Legal Assistant</h3>
              <p style={subtitleStyle}>Online Site Helper</p>
            </div>
            <button onClick={() => setIsOpen(false)} style={closeButtonStyle}>
              ✕
            </button>
          </div>

          {/* Messages List */}
          <div style={messagesListStyle}>
            {messages.map((msg, idx) => (
              <div
                key={idx}
                style={{
                  ...messageContainerStyle,
                  justifyContent: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                }}
              >
                <div
                  style={{
                    ...messageBubbleStyle,
                    backgroundColor: msg.sender === 'user' ? 'var(--clr-yellow)' : 'rgba(255, 255, 255, 0.06)',
                    color: msg.sender === 'user' ? '#061912' : '#ffffff',
                    border: msg.sender === 'user' ? 'none' : '1px solid var(--clr-border)',
                  }}
                >
                  {renderMessageText(msg.text)}
                </div>
              </div>
            ))}
            {isLoading && (
              <div style={{ ...messageContainerStyle, justifyContent: 'flex-start' }}>
                <div style={typingBubbleStyle}>
                  <span style={dotStyle}></span>
                  <span style={{ ...dotStyle, animationDelay: '0.2s' }}></span>
                  <span style={{ ...dotStyle, animationDelay: '0.4s' }}></span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Suggestions */}
          {messages.length === 1 && (
            <div style={suggestionsContainerStyle}>
              <p style={suggestionsTitleStyle}>Suggested Questions:</p>
              <div style={suggestionsListStyle}>
                {SUGGESTIONS.map((s, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(s)}
                    style={suggestionItemStyle}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(input);
            }}
            style={inputFormStyle}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question..."
              style={inputStyle}
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              style={{
                ...sendButtonStyle,
                opacity: input.trim() ? 1 : 0.5,
              }}
            >
              Send
            </button>
          </form>
        </div>
      )}
    </>
  );
}

// Styling definitions
const floatingButtonStyle: React.CSSProperties = {
  position: 'fixed',
  left: '50%',
  transform: 'translateX(-50%)',
  height: '56px',
  borderRadius: '28px',
  backgroundColor: 'var(--clr-yellow)',
  color: '#061912',
  border: 'none',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '8px',
  padding: '0 24px',
  cursor: 'pointer',
  zIndex: 1000,
  boxShadow: '0 4px 24px rgba(0, 0, 0, 0.4), 0 0 0 4px rgba(223, 173, 62, 0.25)',
  transition: 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
  fontWeight: 600,
  fontSize: '0.92rem',
  fontFamily: 'Inter, system-ui, sans-serif',
  whiteSpace: 'nowrap',
};

const chatWindowStyle: React.CSSProperties = {
  position: 'fixed',
  bottom: '100px',
  left: '50%',
  transform: 'translateX(-50%)',
  width: 'calc(100vw - 60px)',
  maxWidth: '380px',
  maxHeight: '600px',
  height: 'calc(100vh - 140px)',
  backgroundColor: 'rgba(6, 25, 18, 0.95)',
  border: '1px solid rgba(223, 173, 62, 0.3)',
  borderRadius: '16px',
  display: 'flex',
  flexDirection: 'column',
  zIndex: 1000,
  backdropFilter: 'blur(12px)',
  boxShadow: '0 12px 40px rgba(0, 0, 0, 0.5)',
  overflow: 'hidden',
};

const headerStyle: React.CSSProperties = {
  padding: '16px 20px',
  borderBottom: '1px solid var(--clr-border)',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  backgroundColor: 'rgba(11, 43, 32, 0.6)',
};

const titleStyle: React.CSSProperties = {
  fontSize: '1rem',
  fontWeight: 700,
  color: 'var(--clr-yellow)',
  fontFamily: 'var(--font-serif)',
  margin: 0,
};

const subtitleStyle: React.CSSProperties = {
  fontSize: '0.75rem',
  color: 'var(--clr-text-muted)',
  margin: 0,
};

const closeButtonStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: 'var(--clr-text-muted)',
  fontSize: '1.1rem',
  cursor: 'pointer',
};

const messagesListStyle: React.CSSProperties = {
  flex: 1,
  padding: '20px',
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: '16px',
};

const messageContainerStyle: React.CSSProperties = {
  display: 'flex',
  width: '100%',
};

const messageBubbleStyle: React.CSSProperties = {
  maxWidth: '85%',
  padding: '12px 16px',
  borderRadius: '12px',
  fontSize: '0.9rem',
  lineHeight: '1.45',
};

const typingBubbleStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '4px',
  padding: '12px 16px',
  borderRadius: '12px',
  backgroundColor: 'rgba(255, 255, 255, 0.06)',
  border: '1px solid var(--clr-border)',
};

const dotStyle: React.CSSProperties = {
  width: '6px',
  height: '6px',
  borderRadius: '50%',
  backgroundColor: 'var(--clr-yellow)',
  display: 'inline-block',
  animation: 'chatbot-bounce 1.4s infinite ease-in-out both',
};

const suggestionsContainerStyle: React.CSSProperties = {
  padding: '0 20px 16px',
};

const suggestionsTitleStyle: React.CSSProperties = {
  fontSize: '0.78rem',
  color: 'var(--clr-text-muted)',
  marginBottom: '8px',
  fontWeight: 600,
};

const suggestionsListStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
};

const suggestionItemStyle: React.CSSProperties = {
  background: 'rgba(255, 255, 255, 0.04)',
  border: '1px solid var(--clr-border)',
  borderRadius: '8px',
  padding: '8px 12px',
  fontSize: '0.8rem',
  textAlign: 'left',
  color: '#ffffff',
  cursor: 'pointer',
  transition: 'all 0.2s ease',
};

const inputFormStyle: React.CSSProperties = {
  padding: '16px 20px',
  borderTop: '1px solid var(--clr-border)',
  display: 'flex',
  gap: '10px',
  backgroundColor: 'rgba(11, 43, 32, 0.4)',
};

const inputStyle: React.CSSProperties = {
  flex: 1,
  padding: '10px 14px',
  borderRadius: '8px',
  border: '1px solid var(--clr-border)',
  backgroundColor: 'rgba(255, 255, 255, 0.05)',
  color: '#ffffff',
  fontSize: '0.9rem',
  outline: 'none',
};

const sendButtonStyle: React.CSSProperties = {
  padding: '10px 16px',
  borderRadius: '8px',
  backgroundColor: 'var(--clr-yellow)',
  color: '#061912',
  border: 'none',
  fontWeight: 600,
  fontSize: '0.9rem',
  cursor: 'pointer',
};
