import { useEffect, useState } from 'react';
import { useSocketContext } from '../../context/SocketContext';
import { Play } from '../icons';

function formatPosition(seconds) {
  const m = Math.floor(seconds / 60);
  const s = String(Math.floor(seconds % 60)).padStart(2, '0');
  return `${m}:${s}`;
}

/**
 * "Continue" for the logged-in user: the queue as it was when it was last
 * cleared (bot left, /stop, or replaced), with the position in its first track.
 */
export function ContinueCard() {
  const { sessionVersion, restoreSession } = useSocketContext();
  const [session, setSession] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/queue/session', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : { session: null }))
      .then((data) => !cancelled && setSession(data.session || null))
      .catch(() => !cancelled && setSession(null));
    return () => {
      cancelled = true;
    };
  }, [sessionVersion]);

  if (!session) return null;

  const details = [
    session.artist,
    session.count > 1 ? `+${session.count - 1} more` : null,
    session.position > 0 ? `at ${formatPosition(session.position)}` : null
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        padding: '16px',
        borderRadius: '10px',
        border: '1px solid var(--color-border-strong)',
        background: 'var(--color-bg-elevated)'
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: '10px',
            fontWeight: 600,
            letterSpacing: '1.2px',
            textTransform: 'uppercase',
            color: 'var(--color-accent)'
          }}
        >
          Continue where you left off
        </div>
        <div
          style={{
            fontSize: '14px',
            color: 'var(--color-text-primary)',
            marginTop: '4px',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}
        >
          {session.title}
        </div>
        {details && (
          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
            {details}
          </div>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flexShrink: 0 }}>
        <button
          onClick={() => restoreSession(true)}
          title="Replace the queue and continue"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            padding: '8px 14px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 500,
            border: 'none',
            cursor: 'pointer',
            fontFamily: 'var(--font-body)',
            background: 'var(--color-accent)',
            color: '#0d0d0f'
          }}
        >
          <Play size={14} />
          Continue
        </button>
        <button
          onClick={() => restoreSession(false)}
          style={{
            background: 'none',
            border: 'none',
            padding: '2px 0',
            fontSize: '11px',
            fontFamily: 'var(--font-body)',
            color: 'var(--color-text-muted)',
            cursor: 'pointer',
            textDecoration: 'underline',
            textUnderlineOffset: '2px'
          }}
        >
          Continue (add to queue)
        </button>
      </div>
    </div>
  );
}
