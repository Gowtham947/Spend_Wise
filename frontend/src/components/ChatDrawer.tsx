import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  MessageSquare,
  Minus,
  RotateCcw,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AnalysisSessionSummary, SourceCitation } from '../types/finance';
import { SafeMarkdown } from './SafeMarkdown';

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: SourceCitation[];
  toolCalls?: string[];
  safetyNotices?: string[];
  geminiActive?: boolean;
  modelUsed?: string | null;
}

interface ChatDrawerProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  householdId: string | null;
  activeSession?: AnalysisSessionSummary | null;
  geminiConfigured: boolean;
}

interface Position {
  x: number;
  y: number;
}

const FAB_SIZE = 56;
const DEFAULT_MARGIN = 24;
const EDGE_PADDING = 12;
const DRAG_THRESHOLD = 6;
const STORAGE_KEY = 'spendwise_ai_chat_fab_pos_v1';

const SUGGESTED_QUESTIONS = [
  'What is my monthly income and available balance after commitments?',
  'Why is my financial stability score at its current level?',
  'What are my projected 12-month expenses and savings?',
  'Which official portals list schemes for senior citizens?',
];

function getViewportSize(): { w: number; h: number } {
  if (typeof window === 'undefined') return { w: 1280, h: 720 };
  const vv = window.visualViewport;
  return {
    w: Math.round(vv?.width || document.documentElement.clientWidth || window.innerWidth),
    h: Math.round(vv?.height || document.documentElement.clientHeight || window.innerHeight),
  };
}

function getDefaultFabPos(vw: number, vh: number): Position {
  return {
    x: Math.max(EDGE_PADDING, vw - FAB_SIZE - DEFAULT_MARGIN),
    y: Math.max(EDGE_PADDING, vh - FAB_SIZE - DEFAULT_MARGIN),
  };
}

function clampFabPos(x: number, y: number, vw: number, vh: number): Position {
  const maxX = Math.max(EDGE_PADDING, vw - FAB_SIZE - EDGE_PADDING);
  const maxY = Math.max(EDGE_PADDING, vh - FAB_SIZE - EDGE_PADDING);
  return {
    x: Math.min(Math.max(EDGE_PADDING, Math.round(x)), maxX),
    y: Math.min(Math.max(EDGE_PADDING, Math.round(y)), maxY),
  };
}

function readStoredPosition(vw: number, vh: number): Position | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Position>;
    if (typeof parsed.x !== 'number' || typeof parsed.y !== 'number') return null;
    if (!Number.isFinite(parsed.x) || !Number.isFinite(parsed.y)) return null;
    return clampFabPos(parsed.x, parsed.y, vw, vh);
  } catch {
    return null;
  }
}

function saveStoredPosition(pos: Position | null): void {
  try {
    if (pos === null) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
    }
  } catch {
    // ignore storage quota/privacy mode failures
  }
}

export const ChatDrawer: React.FC<ChatDrawerProps> = ({
  open,
  onOpen,
  onClose,
  householdId,
  activeSession,
  geminiConfigured,
}) => {
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const [viewport, setViewport] = useState(() => getViewportSize());
  const [fabPos, setFabPos] = useState<Position>(() => {
    const vp = getViewportSize();
    return readStoredPosition(vp.w, vp.h) || getDefaultFabPos(vp.w, vp.h);
  });
  const [hasCustomPos, setHasCustomPos] = useState<boolean>(() => {
    const vp = getViewportSize();
    return readStoredPosition(vp.w, vp.h) !== null;
  });
  const [isDragging, setIsDragging] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fabBtnRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Reset conversation only when switching active dataset session
  useEffect(() => {
    setMessages([]);
    setSessionId(null);
    setError(null);
    setLastFailedPrompt(null);
  }, [activeSession?.session_id]);

  // Keep button and panel inside viewport on resize or mobile keyboard open
  useEffect(() => {
    const handleResize = () => {
      const vp = getViewportSize();
      setViewport(vp);
      setFabPos((prev) =>
        hasCustomPos ? clampFabPos(prev.x, prev.y, vp.w, vp.h) : getDefaultFabPos(vp.w, vp.h)
      );
    };
    window.addEventListener('resize', handleResize);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleResize);
    vv?.addEventListener('scroll', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      vv?.removeEventListener('resize', handleResize);
      vv?.removeEventListener('scroll', handleResize);
    };
  }, [hasCustomPos]);

  // Escape closes floating chat panel without discarding conversation
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        fabBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Scroll to bottom and focus input when opened
  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
    const timer = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, open]);

  const handleResetPosition = useCallback(() => {
    const vp = getViewportSize();
    const def = getDefaultFabPos(vp.w, vp.h);
    setFabPos(def);
    setHasCustomPos(false);
    saveStoredPosition(null);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: fabPos.x,
      originY: fabPos.y,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!drag.moved) {
      drag.moved = true;
      setIsDragging(true);
    }
    const next = clampFabPos(drag.originX + dx, drag.originY + dy, viewport.w, viewport.h);
    setFabPos(next);
  };

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    dragRef.current = null;
    if (drag.moved) {
      setIsDragging(false);
      suppressClickRef.current = true;
      const clamped = clampFabPos(
        drag.originX + (e.clientX - drag.startX),
        drag.originY + (e.clientY - drag.startY),
        viewport.w,
        viewport.h
      );
      setFabPos(clamped);
      setHasCustomPos(true);
      saveStoredPosition(clamped);
    }
  };

  const handleFabClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (open) {
      onClose();
    } else {
      onOpen();
    }
  };

  const handleFabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 40 : 16;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else if (e.key === 'Home') {
      e.preventDefault();
      handleResetPosition();
      return;
    } else {
      return;
    }
    e.preventDefault();
    const next = clampFabPos(fabPos.x + dx, fabPos.y + dy, viewport.w, viewport.h);
    setFabPos(next);
    setHasCustomPos(true);
    saveStoredPosition(next);
  };

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || !householdId || sending) return;

    setError(null);
    setLastFailedPrompt(null);
    const tempUserId = `u-${Date.now()}`;
    setMessages((prev) => {
      const lastMsg = prev[prev.length - 1];
      if (lastMsg && lastMsg.role === 'user' && lastMsg.content === text) {
        return prev;
      }
      return [...prev, { id: tempUserId, role: 'user', content: text }];
    });
    if (!promptText) setInput('');
    setSending(true);

    try {
      const res = await api.sendChatMessage(householdId, {
        session_id: sessionId,
        analysis_session_id: activeSession?.session_id || null,
        message: text,
      });
      setSessionId(res.session_id);
      setMessages((prev) => [
        ...prev,
        {
          id: res.assistant_message_id,
          role: 'assistant',
          content: res.reply,
          citations: res.citations,
          toolCalls: res.tool_calls_used,
          safetyNotices: res.safety_notices,
          geminiActive: res.gemini_active,
          modelUsed: res.model_used,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message. Please retry.');
      setLastFailedPrompt(text);
    } finally {
      setSending(false);
    }
  };

  // Compute responsive floating panel coordinates anchored near the draggable button
  const panelStyle = useMemo<React.CSSProperties>(() => {
    const isMobile = viewport.w < 640;
    const vvOffsetTop = typeof window !== 'undefined' ? window.visualViewport?.offsetTop || 0 : 0;

    if (isMobile) {
      const maxH = Math.max(280, viewport.h - 24);
      const height = Math.min(540, maxH);
      return {
        left: EDGE_PADDING,
        width: Math.max(260, viewport.w - EDGE_PADDING * 2),
        height,
        top: Math.max(EDGE_PADDING, vvOffsetTop + viewport.h - height - EDGE_PADDING),
      };
    }

    const width = Math.min(400, viewport.w - EDGE_PADDING * 2);
    const height = Math.min(560, viewport.h - EDGE_PADDING * 2);
    const gap = 12;

    const btnCenterX = fabPos.x + FAB_SIZE / 2;
    const spaceAbove = fabPos.y - EDGE_PADDING - gap;
    const spaceBelow = viewport.h - (fabPos.y + FAB_SIZE) - EDGE_PADDING - gap;
    const spaceRight = viewport.w - (fabPos.x + FAB_SIZE) - EDGE_PADDING - gap;
    const spaceLeft = fabPos.x - EDGE_PADDING - gap;

    let left: number;
    let top: number;

    if (spaceAbove >= height) {
      // Cleanly above button
      left = btnCenterX >= viewport.w / 2 ? fabPos.x + FAB_SIZE - width : fabPos.x;
      top = fabPos.y - gap - height;
    } else if (spaceBelow >= height) {
      // Cleanly below button
      left = btnCenterX >= viewport.w / 2 ? fabPos.x + FAB_SIZE - width : fabPos.x;
      top = fabPos.y + FAB_SIZE + gap;
    } else if (Math.max(spaceRight, spaceLeft) >= 340) {
      // Button is near vertical middle: open cleanly beside button (never behind it)
      const placeRight = spaceRight >= spaceLeft;
      const maxSideWidth = Math.min(400, placeRight ? spaceRight : spaceLeft);
      left = placeRight ? fabPos.x + FAB_SIZE + gap : fabPos.x - gap - maxSideWidth;
      top = Math.min(
        Math.max(EDGE_PADDING, fabPos.y + FAB_SIZE / 2 - height / 2),
        viewport.h - height - EDGE_PADDING
      );
      return { left, top, width: maxSideWidth, height };
    } else {
      // Very tight viewport fallback: shrink height to fit strictly above or below
      const placeAbove = spaceAbove >= spaceBelow;
      const fitHeight = Math.max(280, Math.min(height, placeAbove ? spaceAbove : spaceBelow));
      left = btnCenterX >= viewport.w / 2 ? fabPos.x + FAB_SIZE - width : fabPos.x;
      top = placeAbove ? fabPos.y - gap - fitHeight : fabPos.y + FAB_SIZE + gap;
      left = Math.min(Math.max(EDGE_PADDING, left), viewport.w - width - EDGE_PADDING);
      top = Math.min(Math.max(EDGE_PADDING, top), viewport.h - fitHeight - EDGE_PADDING);
      return { left, top, width, height: fitHeight };
    }

    left = Math.min(Math.max(EDGE_PADDING, left), viewport.w - width - EDGE_PADDING);
    top = Math.min(Math.max(EDGE_PADDING, top), viewport.h - height - EDGE_PADDING);

    return { left, top, width, height };
  }, [fabPos, viewport]);

  const showTooltipOnLeft = fabPos.x + FAB_SIZE / 2 >= viewport.w / 2;

  return (
    <>
      {/* Floating Chat Panel (no click-outside discard) */}
      <div
        role="dialog"
        aria-modal="false"
        aria-label="SpendWise AI Assistant"
        aria-hidden={!open}
        style={panelStyle}
        className={`fixed z-50 flex flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#151E1A] shadow-2xl transition-all duration-200 ease-out ${
          open
            ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none translate-y-2 scale-[0.97] opacity-0'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#101815] px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#214D36] text-[#46C98A]">
              <MessageSquare className="h-4 w-4" strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[#F1F3EF]">
                SpendWise AI Assistant
              </h2>
              <p className="truncate text-[10px] text-[#7A867F]">
                {geminiConfigured
                  ? 'Gemini AI · Verified calculations'
                  : 'Deterministic mode · Verified data'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {hasCustomPos && (
              <button
                type="button"
                onClick={handleResetPosition}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#A5B1AB] transition-colors hover:bg-[#1B2721] hover:text-[#D7B56D]"
                title="Reset button position"
                aria-label="Reset floating button position"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#A5B1AB] transition-colors hover:bg-[#1B2721] hover:text-[#F1F3EF]"
              title="Minimize"
              aria-label="Minimize SpendWise AI Assistant"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                fabBtnRef.current?.focus();
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#A5B1AB] transition-colors hover:bg-[#1B2721] hover:text-[#F1F3EF]"
              title="Close (keeps conversation)"
              aria-label="Close SpendWise AI Assistant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Subtle Safety Notice */}
        <div className="flex items-center gap-2 border-b border-white/[0.06] bg-[#101815]/60 px-4 py-2 text-[11px] text-[#A5B1AB]">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#D7B56D]" />
          <span className="truncate">Never share Aadhaar, PAN, OTPs, or UPI PINs.</span>
        </div>

        {/* Conversation Area */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="space-y-3.5 py-2">
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#F1F3EF]">
                  How can I help with your finances?
                </p>
                <p className="text-xs leading-relaxed text-[#A5B1AB]">
                  Ask about your active ledger, goals, projections, or official Indian schemes.
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7A867F]">
                  Suggested questions
                </p>
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="block w-full rounded-xl border border-white/[0.07] bg-[#1B2721]/60 px-3 py-2 text-left text-xs leading-snug text-[#F1F3EF] transition-colors hover:border-[#10B981]/40 hover:bg-[#1B2721]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div key={msg.id} className={msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              {msg.role === 'user' ? (
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#214D36] px-3.5 py-2.5 text-sm leading-relaxed text-[#F1F3EF]">
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              ) : (
                <div className="max-w-[94%] space-y-2 rounded-2xl rounded-tl-sm border border-white/[0.07] bg-[#1B2721]/75 px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-[#7A867F]">
                    <span className="font-medium text-[#46C98A]">
                      {msg.geminiActive ? `SpendWise AI · ${msg.modelUsed || 'Gemini'}` : 'SpendWise AI'}
                    </span>
                    {msg.toolCalls && msg.toolCalls.length > 0 && (
                      <span className="max-w-[140px] truncate">{msg.toolCalls.join(', ')}</span>
                    )}
                  </div>
                  <SafeMarkdown content={msg.content} />

                  {msg.citations && msg.citations.length > 0 && (
                    <div className="space-y-1 border-t border-white/[0.07] pt-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7A867F]">
                        Sources
                      </p>
                      <ul className="space-y-1">
                        {msg.citations.map((c) => (
                          <li key={c.slug} className="text-[11px] text-[#A5B1AB]">
                            <a
                              href={c.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-[#46C98A] hover:underline"
                            >
                              {c.title}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                            <span className="ml-1 text-[10px] text-[#7A867F]">
                              ({c.authority} · {c.last_checked_at})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#A5B1AB]">
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#10B981]/30 border-t-[#10B981]" />
              Checking your ledger and sources...
            </div>
          )}

          {error && (
            <div className="space-y-2 rounded-xl border border-[#E77F77]/40 bg-[#E77F77]/10 p-3 text-xs text-[#E77F77]">
              <p>{error}</p>
              {lastFailedPrompt && (
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleSend(lastFailedPrompt)}
                    className="btn-secondary px-2.5 py-1 text-[11px]"
                  >
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInput(lastFailedPrompt);
                      setError(null);
                      setLastFailedPrompt(null);
                    }}
                    className="text-[11px] font-medium text-[#46C98A] hover:underline"
                  >
                    Edit question
                  </button>
                </div>
              )}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Sticky Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-white/[0.08] bg-[#101815] p-3"
        >
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about cash flow, EMIs, goals, or schemes..."
              className="input-field flex-1 text-sm"
              disabled={!householdId || sending}
            />
            <button
              type="submit"
              disabled={!householdId || sending || !input.trim()}
              className="btn-primary flex shrink-0 items-center justify-center px-3.5"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>

      {/* Draggable Floating Launcher Button */}
      <div
        style={{
          left: fabPos.x,
          top: fabPos.y,
          width: FAB_SIZE,
          height: FAB_SIZE,
        }}
        className={`group fixed z-50 ${
          open ? 'hidden sm:block' : 'block'
        }`}
      >
        <button
          ref={fabBtnRef}
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onClick={handleFabClick}
          onKeyDown={handleFabKeyDown}
          aria-label="Ask SpendWise AI — drag or use arrow keys to move, Home to reset position"
          aria-expanded={open}
          title="Ask SpendWise AI"
          style={{ touchAction: 'none' }}
          className={`relative flex h-full w-full select-none items-center justify-center rounded-full border border-[#46C98A]/35 bg-[#10B981] text-[#07140E] shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-transform duration-150 hover:bg-[#46C98A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D7B56D] ${
            isDragging ? 'scale-105 cursor-grabbing shadow-[0_12px_32px_rgba(0,0,0,0.6)]' : 'cursor-grab hover:scale-[1.03]'
          }`}
        >
          {open ? (
            <X className="h-5 w-5" strokeWidth={2.2} />
          ) : (
            <MessageSquare className="h-5 w-5" strokeWidth={2} />
          )}

          {/* Subtle dot when a conversation exists while collapsed */}
          {!open && messages.length > 0 && (
            <span
              className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full border-2 border-[#0A0F0D] bg-[#D7B56D]"
              aria-hidden="true"
            />
          )}
        </button>

        {/* Hover Tooltip (hidden while dragging or open) */}
        {!isDragging && !open && (
          <div
            role="tooltip"
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg border border-white/[0.1] bg-[#1B2721] px-2.5 py-1.5 text-xs font-medium text-[#F1F3EF] opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 ${
              showTooltipOnLeft ? 'right-[calc(100%+10px)]' : 'left-[calc(100%+10px)]'
            }`}
          >
            Ask SpendWise AI
          </div>
        )}
      </div>
    </>
  );
};
