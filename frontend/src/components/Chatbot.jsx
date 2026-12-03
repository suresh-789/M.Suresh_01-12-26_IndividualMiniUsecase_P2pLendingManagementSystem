import { useState, useEffect, useRef } from "react";
import API from "../api.js";

const SUGGESTIONS = {
  borrower: [
    "What is my loan application status?",
    "What is my current EMI?",
    "How much loan can I afford?",
    "Why is my predicted default risk what it is?",
    "What are my upcoming repayments?",
    "What happens if I miss a payment?",
  ],
  lender: [
    "What loans match my preferences?",
    "Why was this loan recommended?",
    "What is my current invested amount?",
    "What is my remaining investment budget?",
    "What is the funding status of my investments?",
    "What does the predicted default probability mean?",
  ],
  admin: [
    "How many applications are pending?",
    "Summarize lending and repayment statistics",
    "What are the top SHAP risk factors?",
    "Which transactions require fraud review?",
    "Which applications need manual attention?",
  ],
};

export default function Chatbot({ role }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [currentId, setCurrentId] = useState(null);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const scrollRef = useRef(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    API.chatConversations()
      .then((d) => {
        const first = d.conversations?.[0];
        if (first) {
          setCurrentId(first.id);
          return API.chatConversation(first.id).then((c) =>
            setMessages(c.conversation.messages || [])
          );
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const send = async (text) => {
    const msg = (text ?? input).trim();
    if (!msg || loading) return;
    setError("");
    setInput("");
    setShowSuggestions(false);
    setMessages((m) => [...m, { role: "user", content: msg }]);
    setLoading(true);
    try {
      const res = await API.chatMessage({ message: msg });
      setCurrentId(res.conversation_id);
      setMessages((m) => [
        ...m,
        { role: "assistant", content: res.reply, sources: res.sources || [] },
      ]);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const newChat = async () => {
    if (currentId) {
      try {
        await API.chatDeleteConversation(currentId);
      } catch {
        /* ignore */
      }
    }
    setCurrentId(null);
    setMessages([]);
    setError("");
    setShowSuggestions(true);
  };

  const suggestions = SUGGESTIONS[role] || [];
  const roleLabels = {
    borrower: "Loans & Repayments",
    lender: "Investments & Portfolio",
    admin: "Platform Analytics",
  };
  const roleIcons = {
    borrower: "💰",
    lender: "📈",
    admin: "📊",
  };

  return (
    <section className="chatbot-panel" aria-label="AI Assistant">
      <header className="chatbot-header">
        <div className="chatbot-header-left">
          <div className="chatbot-avatar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="2" y="3" width="20" height="14" rx="2" />
              <path d="M22 17H2" />
              <path d="M15 22v-4" />
              <path d="M9 22v-4" />
            </svg>
          </div>
          <div className="chatbot-title-block">
            <h3 className="chatbot-title">AI Assistant</h3>
            <span className="chatbot-status">
              <span className="status-dot" aria-hidden="true"></span>
              {roleLabels[role]}
            </span>
          </div>
        </div>
        <button className="chatbot-new-chat" onClick={newChat} aria-label="Start new conversation" title="New Chat">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </header>

      <div className="chatbot-messages" ref={scrollRef} role="log" aria-live="polite">
        {messages.length === 0 && showSuggestions && (
          <div className="chatbot-welcome">
            <div className="chatbot-welcome-avatar" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z" />
                <path d="M12 6v6l4 2" />
              </svg>
            </div>
            <p className="chatbot-welcome-text">Hello! How can I help you with your <strong>{roleLabels[role].toLowerCase()}</strong> today?</p>
            <div className="chatbot-suggestions" role="list">
              {suggestions.map((s, idx) => (
                <button
                  key={s}
                  className="chatbot-suggestion-chip"
                  onClick={() => send(s)}
                  disabled={loading}
                  role="listitem"
                  style={{ animationDelay: `${idx * 40}ms` }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="chatbot-message-list">
          {messages.map((m, i) => (
            <div key={i} className={`chatbot-message ${m.role}`}>
              <div className="chatbot-message-bubble">
                <div className="chatbot-message-content">
                  {m.content}
                  {m.sources?.length > 0 && (
                    <div className="chatbot-message-sources">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M21 13v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                        <polyline points="17 1 23 7 17 13" />
                      </svg>
                      <span>Sources: {m.sources.join(", ")}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
          {loading && (
            <div className="chatbot-message assistant typing" aria-label="AI is typing">
              <div className="chatbot-message-bubble">
                <div className="chatbot-typing-indicator">
                  <span className="chatbot-typing-dot" aria-hidden="true"></span>
                  <span className="chatbot-typing-dot" aria-hidden="true"></span>
                  <span className="chatbot-typing-dot" aria-hidden="true"></span>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {error && (
        <div className="chatbot-error" role="alert">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
          <span>{error}</span>
        </div>
      )}

      <div className="chatbot-input-area">
        <form className="chatbot-input-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <div className="chatbot-input-wrapper">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") send(); }}
              placeholder="Type your message..."
              className="chatbot-input"
              disabled={loading}
              aria-label="Your message"
              autoComplete="off"
            />
            <button
              type="submit"
              className="chatbot-send-btn"
              disabled={loading || !input.trim()}
              aria-label="Send message"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}