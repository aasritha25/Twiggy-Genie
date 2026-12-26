import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Mic,
  MicOff,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
} from "lucide-react";
import { API_BASE, apiFetch, getToken } from "../api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";

const SUGGESTED_PROMPTS = [
  "Mujhe ₹350 ke andar veg dinner chahiye",
  "Find top rated Jain-friendly dishes",
  "What is in my cart right now?",
];

export default function GenieSidebar({ fullWidth = false, onClose }) {
  const { user } = useAuth();
  const { setCart } = useCart();
  const navigate = useNavigate();

  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hi! I'm Twiggy Genie. Tell me what you're craving in veg, non veg—I'll respect your diet, budget, and delivery ETA.",
      tool_calls: [],
    },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [expandedTraces, setExpandedTraces] = useState({});
  const [pendingPreview, setPendingPreview] = useState(null);
  const [listening, setListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);

  const endRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (!user) return;
    apiFetch("/api/agent/sessions")
      .then((d) => setSessions(d.sessions || []))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const speakText = (text) => {
    if (!ttsEnabled || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[*#`]/g, ""));
    utter.lang = "en-IN";
    window.speechSynthesis.speak(utter);
  };

  const toggleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert("Voice recognition is not supported in this browser. Please type your request.");
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const loadSession = async (sid) => {
    try {
      const data = await apiFetch(`/api/agent/sessions/${sid}/messages`);
      setSessionId(sid);
      setMessages(data.messages || []);
      setPendingPreview(null);
    } catch {
      // ignore
    }
  };

  const startNewChat = () => {
    setSessionId(null);
    setPendingPreview(null);
    setMessages([
      {
        role: "assistant",
        content: "Started a fresh conversation! What would you like to order today?",
        tool_calls: [],
      },
    ]);
  };

  const sendMessage = async (textToSend, confirmHighValue = false) => {
    const trimmed = (textToSend || input).trim();
    if (!trimmed || streaming) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setMessages((prev) => [
      ...prev,
      { role: "assistant", content: "", tool_calls: [], isStreaming: true },
    ]);
    setStreaming(true);

    try {
      const res = await fetch(`${API_BASE}/api/agent/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          message: trimmed,
          session_id: sessionId,
          confirm_high_value: confirmHighValue,
        }),
      });

      if (!res.ok) {
        throw new Error(`Chat error (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "message";
      let fullReply = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            const raw = line.slice(5).trim();
            if (!raw) continue;
            try {
              const payload = JSON.parse(raw);
              if (currentEvent === "session") {
                setSessionId(payload.session_id);
              } else if (currentEvent === "tool_trace") {
                setMessages((prev) => {
                  const copy = [...prev];
                  const last = { ...copy[copy.length - 1] };
                  last.tool_calls = [...(last.tool_calls || []), payload];
                  copy[copy.length - 1] = last;
                  return copy;
                });
              } else if (currentEvent === "cart_update") {
                setCart(payload);
              } else if (currentEvent === "preview") {
                setPendingPreview(payload);
              } else if (currentEvent === "order") {
                setPendingPreview(null);
                setMessages((prev) => {
                  const copy = [...prev];
                  const last = { ...copy[copy.length - 1] };
                  last.order = payload;
                  copy[copy.length - 1] = last;
                  return copy;
                });
              } else if (currentEvent === "token") {
                fullReply += payload.text;
                setMessages((prev) => {
                  const copy = [...prev];
                  const last = { ...copy[copy.length - 1] };
                  last.content = fullReply;
                  copy[copy.length - 1] = last;
                  return copy;
                });
              }
            } catch {
              // ignore parse error
            }
          }
        }
      }

      setMessages((prev) => {
        const copy = [...prev];
        const last = { ...copy[copy.length - 1] };
        last.isStreaming = false;
        copy[copy.length - 1] = last;
        return copy;
      });
      if (fullReply) speakText(fullReply);
      apiFetch("/api/agent/sessions")
        .then((d) => setSessions(d.sessions || []))
        .catch(() => {});
    } catch (err) {
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = {
          role: "assistant",
          content: `Sorry, I hit an error: ${err.message}`,
          tool_calls: [],
          isStreaming: false,
        };
        return copy;
      });
    } finally {
      setStreaming(false);
    }
  };

  const toggleTrace = (msgIdx) => {
    setExpandedTraces((prev) => ({ ...prev, [msgIdx]: !prev[msgIdx] }));
  };

  return (
    <aside
      className={`flex flex-col bg-white border-l border-stone-200 ${
        fullWidth ? "w-full h-full" : "w-full lg:w-[410px] xl:w-[440px] h-full"
      }`}
    >
      {/* Header */}
      <div className="px-4 py-3 bg-twiggy-charcoal text-white flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-twiggy-orange flex items-center justify-center">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-sm font-semibold leading-tight flex items-center gap-1.5">
              Twiggy Genie <Sparkles className="w-3.5 h-3.5 text-twiggy-orange" />
            </h2>
            <p className="text-[11px] text-stone-300">MCP-Powered AI Ordering</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTtsEnabled((v) => !v)}
            title={ttsEnabled ? "Mute Genie voice" : "Read replies aloud"}
            className="p-1.5 rounded hover:bg-white/10 text-stone-300 hover:text-white"
          >
            {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={startNewChat}
            title="New chat"
            className="p-1.5 rounded hover:bg-white/10 text-stone-300 hover:text-white"
          >
            <Plus className="w-4 h-4" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Genie"
              className="p-1.5 rounded hover:bg-white/10 text-stone-300 hover:text-white"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Recent Chats Switcher with left close button */}
      {user && (
        <div className="px-3 py-2 bg-blue-50/70 border-b border-blue-100 flex items-center justify-between text-xs shrink-0">
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              title="Close Ask Genie"
              className="w-6 h-6 rounded-full bg-white border border-stone-200 hover:bg-stone-100 text-stone-600 flex items-center justify-center font-bold text-sm leading-none"
            >
              ×
            </button>
          ) : (
            <span />
          )}
          <select
            value={sessionId || ""}
            onChange={(e) => e.target.value && loadSession(e.target.value)}
            className="text-xs bg-white border border-stone-200 rounded px-2 py-1 max-w-[200px] truncate"
          >
            <option value="">Recent chats...</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-stone-50">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
          >
            {/* Expandable Tool Trace */}
            {msg.role === "assistant" && msg.tool_calls && msg.tool_calls.length > 0 && (
              <div className="mb-1.5 w-full max-w-[92%]">
                <button
                  type="button"
                  onClick={() => toggleTrace(idx)}
                  className="flex items-center gap-1.5 text-[11px] font-medium text-stone-600 hover:text-twiggy-orange bg-white border border-stone-200 rounded-md px-2 py-1"
                >
                  <Wrench className="w-3 h-3 text-twiggy-orange" />
                  <span>{msg.tool_calls.length} MCP tool call(s)</span>
                  {expandedTraces[idx] ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                </button>
                {expandedTraces[idx] && (
                  <div className="mt-1 space-y-1 bg-twiggy-charcoal text-stone-100 rounded-lg p-2 text-[11px] font-mono overflow-x-auto">
                    {msg.tool_calls.map((tc, tIdx) => (
                      <div key={tIdx} className="border-b border-white/10 pb-1 last:border-0 last:pb-0">
                        <div className="flex items-center justify-between">
                          <span className="text-twiggy-orange font-semibold">{tc.tool}</span>
                          <span className={tc.status === "success" ? "text-twiggy-orange" : "text-red-400"}>
                            {tc.status} ({tc.duration_ms}ms)
                          </span>
                        </div>
                        <div className="text-stone-400 truncate">{JSON.stringify(tc.args)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div
              className={`rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap max-w-[92%] shadow-sm ${
                msg.role === "user"
                  ? "bg-twiggy-orange text-white rounded-br-sm"
                  : "bg-white text-twiggy-charcoal border border-stone-200 rounded-bl-sm"
              }`}
            >
              {msg.content || (msg.isStreaming ? "Thinking..." : "")}
            </div>

            {msg.order && (
              <button
                type="button"
                onClick={() => navigate(`/orders/${msg.order.order_id}`)}
                className="mt-1.5 text-xs font-semibold text-twiggy-orange hover:underline"
              >
                Track Order {msg.order.order_id} →
              </button>
            )}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {/* Inline Order Confirmation Card */}
      {pendingPreview && (
        <div className="mx-3 mb-2 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs space-y-2">
          <div className="flex items-center justify-between font-semibold text-twiggy-charcoal">
            <span>Order Preview ({pendingPreview.restaurant_name})</span>
            <span>₹{pendingPreview.total_rupees}</span>
          </div>
          {pendingPreview.requires_high_value_confirm && (
            <div className="p-2 rounded bg-blue-100 text-amber-900 font-medium">
              High-value order (&gt; ₹2,000). Explicit secondary confirmation required.
            </div>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={streaming}
              onClick={() =>
                sendMessage(
                  "Yes, confirm and place my order.",
                  Boolean(pendingPreview.requires_high_value_confirm)
                )
              }
              className="flex-1 py-1.5 px-3 rounded-lg bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-semibold"
            >
              {pendingPreview.requires_high_value_confirm
                ? "Confirm >₹2,000 & Place Order"
                : "Confirm & Place Order"}
            </button>
          </div>
        </div>
      )}

      {/* Suggested Prompts */}
      <div className="px-3 py-1.5 border-t border-stone-200 bg-white flex gap-1.5 overflow-x-auto">
        {SUGGESTED_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            disabled={streaming}
            onClick={() => sendMessage(p)}
            className="shrink-0 text-[11px] px-2.5 py-1 rounded-full bg-stone-100 hover:bg-blue-100 text-stone-700 hover:text-twiggy-orangeDark transition"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-3 border-t border-stone-200 bg-white flex items-center gap-2"
      >
        <button
          type="button"
          onClick={toggleVoiceInput}
          title="Voice input"
          className={`p-2 rounded-lg border ${
            listening
              ? "bg-red-50 border-red-300 text-red-600 animate-pulse"
              : "border-stone-200 text-stone-600 hover:text-twiggy-orange"
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Genie in English or Hinglish..."
          className="flex-1 text-sm px-3 py-2 rounded-lg border border-stone-200 focus:outline-none focus:border-twiggy-orange"
        />
        <button
          type="submit"
          disabled={streaming || !input.trim()}
          className="p-2 rounded-lg bg-twiggy-orange hover:bg-twiggy-orangeDark disabled:opacity-40 text-white"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </aside>
  );
}
