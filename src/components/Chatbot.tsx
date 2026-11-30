"use client";

// src/components/Chatbot.tsx
// Floating chat widget for Yantra Legal.
// Self-contained: no Tailwind or external CSS required (styles are scoped below).
// Usage: import Chatbot from "@/components/Chatbot" and render it once in your root layout.

import { useEffect, useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; content: string };

const GREETING =
  "Namaste 👋 I'm Yantra Legal's assistant. I can answer general questions about Australian visas, appeals, and family law — in English, Nepali, or Hindi. How can I help?";

// Two-level menu: top-level chips, some expand to a second level. Never deeper.
const TOP_CHIPS: { label: string; children?: string[]; prompt?: string; href?: string }[] = [
  {
    label: "Visa options",
    children: [
      "Partner visas",
      "Skilled migration",
      "Employer sponsored visas",
      "Parent & child visas",
      "Visitor visas",
    ],
  },
  {
    label: "Visa refused or cancelled",
    children: ["My visa was refused", "My visa was cancelled", "ART appeals", "Judicial review"],
  },
  { label: "Divorce & family law", prompt: "How can you help with divorce and family law?" },
  { label: "Fees & consultations", prompt: "How much does a consultation cost and how do I book?" },
  { label: "Book a consultation", href: "/contact" },
];

const CHIP_PROMPTS: Record<string, string> = {
  "Partner visas": "What partner visa options are available?",
  "Skilled migration": "How does skilled migration to Australia work?",
  "Employer sponsored visas": "How do employer sponsored visas work?",
  "Parent & child visas": "What visa options exist for parents and children?",
  "Visitor visas": "What should I know about visitor visas?",
  "My visa was refused": "My visa was refused. What are my options?",
  "My visa was cancelled": "My visa was cancelled. What can I do?",
  "ART appeals": "How do ART appeals work?",
  "Judicial review": "What is judicial review of a migration decision?",
};

export default function Chatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([{ role: "assistant", content: GREETING }]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null); // which top chip is expanded
  const [chipsVisible, setChipsVisible] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading, open]);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setChipsVisible(false);
    setExpanded(null);
    setInput("");
    const next: Msg[] = [...messages, { role: "user", content: trimmed }];
    setMessages(next);
    setLoading(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const data = await res.json();
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content:
            data.reply ??
            "Sorry, I couldn't process that. Please try again or email info@yantralegal.com.au.",
        },
      ]);
    } catch {
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: "Sorry, I'm having connection trouble. Please try again in a moment.",
        },
      ]);
    } finally {
      setLoading(false);
      setChipsVisible(true);
    }
  }

  function onChip(chip: (typeof TOP_CHIPS)[number]) {
    if (chip.href) {
      window.location.href = chip.href;
      return;
    }
    if (chip.children) {
      setExpanded(expanded === chip.label ? null : chip.label);
      return;
    }
    if (chip.prompt) send(chip.prompt);
  }

  // Render assistant text with clickable links for "Read more: <url>" lines
  function renderContent(text: string) {
    const parts = text.split(/(https?:\/\/[^\s]+|\/[a-z0-9\-\/]+(?=[\s.,)]|$))/gi);
    return parts.map((p, i) =>
      /^(https?:\/\/|\/[a-z])/i.test(p) ? (
        <a key={i} href={p} className="yl-link">
          {p.replace(/^https?:\/\/(localhost:\d+)?/, "") || p}
        </a>
      ) : (
        <span key={i}>{p}</span>
      )
    );
  }

  return (
    <>
      <style>{css}</style>

      {/* Launcher button */}
      <button
        aria-label={open ? "Close chat" : "Chat with Yantra Legal"}
        className={`yl-launcher ${open ? "yl-launcher-open" : ""}`}
        onClick={() => setOpen(!open)}
      >
        {open ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        ) : (
          <>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2c-.1 3.9-3.1 7-7 7.1 3.9.1 7 3.1 7.1 7 .1-3.9 3.1-7 7-7.1-3.9-.1-7-3.1-7.1-7zm-8 14c-.1 1.9-1.5 3.5-3.5 3.5 1.9.1 3.5 1.5 3.5 3.5.1-1.9 1.5-3.5 3.5-3.5-1.9-.1-3.5-1.5-3.5-3.5zm15-2c0 1 .8 1.8 1.8 1.8-1 0-1.8.8-1.8 1.8 0-1-.8-1.8-1.8-1.8 1 0 1.8-.8 1.8-1.8z" />
            </svg>
            <span style={{ fontWeight: 600, fontSize: "14px", fontFamily: "system-ui, sans-serif" }}>Chat With Us</span>
          </>
        )}
      </button>

      {/* Panel */}
      {open && (
        <div className="yl-panel" role="dialog" aria-label="Yantra Legal chat assistant">
          <header className="yl-header">
            <div>
              <div className="yl-header-title">Yantra Legal Assistant</div>
              <div className="yl-header-sub">General information only — not legal advice</div>
            </div>
          </header>

          <div className="yl-scroll" ref={scrollRef}>
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "yl-row yl-row-user" : "yl-row"}>
                <div className={m.role === "user" ? "yl-bubble yl-bubble-user" : "yl-bubble"}>
                  {m.role === "assistant" ? renderContent(m.content) : m.content}
                </div>
              </div>
            ))}

            {loading && (
              <div className="yl-row">
                <div className="yl-bubble yl-typing">
                  <span /><span /><span />
                </div>
              </div>
            )}

            {/* Quick chips */}
            {chipsVisible && !loading && (
              <div className="yl-chips">
                {(expanded
                  ? TOP_CHIPS.find((c) => c.label === expanded)?.children ?? []
                  : TOP_CHIPS.map((c) => c.label)
                ).map((label) => {
                  const top = TOP_CHIPS.find((c) => c.label === label);
                  return (
                    <button
                      key={label}
                      className="yl-chip"
                      onClick={() => (top ? onChip(top) : send(CHIP_PROMPTS[label] ?? label))}
                    >
                      {label}
                      {top?.children && <span className="yl-chip-caret">›</span>}
                    </button>
                  );
                })}
                {expanded && (
                  <button className="yl-chip yl-chip-back" onClick={() => setExpanded(null)}>
                    ‹ Back
                  </button>
                )}
              </div>
            )}
          </div>

          <form
            className="yl-inputbar"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your question…"
              aria-label="Type your question"
              maxLength={1000}
            />
            <button type="submit" disabled={loading || !input.trim()} aria-label="Send">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" />
              </svg>
            </button>
          </form>
        </div>
      )}
    </>
  );
}

const css = `
.yl-launcher {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 9999;
  height: 48px;
  border-radius: 24px;
  border: 1.5px solid #cdbf9a;
  cursor: pointer;
  background: linear-gradient(135deg, #ffffff 0%, #fbf9f3 100%);
  color: #8a6d2f;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 20px;
  box-shadow: 0 8px 30px rgba(138, 109, 47, 0.15), 0 2px 8px rgba(0, 0, 0, 0.05);
  transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}
.yl-launcher-open {
  width: 48px;
  padding: 0;
  border-radius: 50%;
}
.yl-launcher:hover {
  transform: scale(1.08) translateY(-2px);
  box-shadow: 0 12px 35px rgba(138, 109, 47, 0.25);
  border-color: #8a6d2f;
  color: #122a44;
}
.yl-launcher:active {
  transform: scale(0.96) translateY(0);
}
.yl-panel {
  position: fixed;
  bottom: 94px;
  right: 24px;
  z-index: 9999;
  width: min(380px, calc(100vw - 32px));
  height: min(560px, calc(100vh - 120px));
  background: #fdfcf9;
  border: 1px solid #e4dfd3;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 12px 48px rgba(18, 42, 68, 0.22);
  font-family: Georgia, 'Times New Roman', serif;
}
.yl-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: #122a44;
  color: #fdfcf9;
}
.yl-header-mark {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: #e8d5a3;
  color: #122a44;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 14px;
  letter-spacing: .5px;
}
.yl-header-title {
  font-size: 15px;
  font-weight: 600;
}
.yl-header-sub {
  font-size: 11px;
  color: #b9c4d4;
  font-family: system-ui, sans-serif;
}
.yl-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.yl-row {
  display: flex;
}
.yl-row-user {
  justify-content: flex-end;
}
.yl-bubble {
  max-width: 85%;
  padding: 10px 14px;
  border-radius: 12px;
  font-size: 14px;
  line-height: 1.55;
  background: #f0ece1;
  color: #2a2a26;
  border-bottom-left-radius: 4px;
  white-space: pre-wrap;
  font-family: system-ui, -apple-system, sans-serif;
}
.yl-bubble-user {
  background: #122a44;
  color: #fdfcf9;
  border-bottom-left-radius: 12px;
  border-bottom-right-radius: 4px;
}
.yl-link {
  color: #8a6d2f;
  text-decoration: underline;
  word-break: break-all;
}
.yl-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 4px;
}
.yl-chip {
  border: 1px solid #cdbf9a;
  background: #fdfcf9;
  color: #122a44;
  border-radius: 999px;
  padding: 7px 14px;
  font-size: 13px;
  cursor: pointer;
  font-family: system-ui, sans-serif;
  transition: background .12s ease;
}
.yl-chip:hover {
  background: #f3edda;
}
.yl-chip-caret {
  margin-left: 6px;
  color: #8a6d2f;
}
.yl-chip-back {
  border-style: dashed;
  color: #6b6b64;
}
.yl-typing {
  display: flex;
  gap: 4px;
  align-items: center;
  padding: 14px;
}
.yl-typing span {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #8a6d2f;
  animation: ylb 1.1s infinite;
}
.yl-typing span:nth-child(2) {
  animation-delay: .18s;
}
.yl-typing span:nth-child(3) {
  animation-delay: .36s;
}
@keyframes ylb {
  0%, 60%, 100% {
    opacity: .25;
    transform: translateY(0);
  }
  30% {
    opacity: 1;
    transform: translateY(-3px);
  }
}
.yl-inputbar {
  display: flex;
  gap: 8px;
  padding: 12px;
  border-top: 1px solid #e4dfd3;
  background: #fdfcf9;
}
.yl-inputbar input {
  flex: 1;
  border: 1px solid #d5cfbf;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 14px;
  outline: none;
  background: #fff;
  font-family: system-ui, sans-serif;
  color: #2a2a26;
}
.yl-inputbar input:focus {
  border-color: #8a6d2f;
}
.yl-inputbar button {
  width: 42px;
  height: 42px;
  border: none;
  border-radius: 10px;
  background: #122a44;
  color: #e8d5a3;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.yl-inputbar button:disabled {
  opacity: .4;
  cursor: default;
}
@media (max-width: 480px) {
  .yl-panel {
    right: 16px;
    bottom: 88px;
  }
}
`;
