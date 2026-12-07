import { useSocketContext } from '../../context/SocketContext';

const overlay = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.7)',
  zIndex: 90,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '16px'
};

const box = {
  background: 'var(--color-bg-raised)',
  border: '1px solid var(--color-border-strong)',
  borderRadius: '14px',
  padding: '24px',
  width: '360px',
  maxWidth: '100%',
  display: 'flex',
  flexDirection: 'column',
  gap: '8px'
};

const option = {
  width: '100%',
  padding: '10px 12px',
  borderRadius: '8px',
  border: '1px solid var(--color-border)',
  background: 'var(--color-bg-elevated)',
  color: 'var(--color-text-primary)',
  fontSize: '14px',
  fontFamily: 'var(--font-body)',
  cursor: 'pointer',
  textAlign: 'left'
};

const hint = { display: 'block', fontSize: '12px', color: 'var(--color-text-muted)' };

/**
 * Asked when a playlist is started while the queue already has tracks:
 * replace the queue or add the playlist to it.
 */
export function StartPlaylistPicker() {
  const { pendingStart, confirmStart, cancelStart } = useSocketContext();
  if (!pendingStart) return null;

  const hover = {
    onMouseEnter: (e) => (e.currentTarget.style.borderColor = 'var(--color-accent)'),
    onMouseLeave: (e) => (e.currentTarget.style.borderColor = 'var(--color-border)')
  };

  return (
    <div style={overlay} onClick={(e) => e.target === e.currentTarget && cancelStart()}>
      <div style={box} role="dialog" aria-label="Start playlist">
        <div
          style={{
            fontFamily: 'var(--font-heading)',
            fontSize: '20px',
            color: 'var(--color-text-primary)',
            marginBottom: '6px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {pendingStart.shuffle ? 'Shuffle' : 'Play'} “{pendingStart.album.name}”
        </div>
        <button style={option} onClick={() => confirmStart('replace')} {...hover}>
          Replace queue
          <span style={hint}>Stop the current queue and play this playlist now.</span>
        </button>
        <button style={option} onClick={() => confirmStart('add')} {...hover}>
          Add to queue
          <span style={hint}>Play it after the tracks already queued.</span>
        </button>
        <button
          onClick={cancelStart}
          style={{
            ...option,
            textAlign: 'center',
            background: 'transparent',
            color: 'var(--color-text-secondary)',
            marginTop: '4px'
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
