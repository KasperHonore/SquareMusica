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
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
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

/**
 * Shown when web playback starts while the bot is not in voice and people are
 * in several voice channels: the user picks where the bot joins.
 */
export function VoiceChannelPicker() {
  const { voiceChoice, chooseVoiceChannel, cancelVoiceChoice } = useSocketContext();
  if (!voiceChoice) return null;

  return (
    <div style={overlay} onClick={(e) => e.target === e.currentTarget && cancelVoiceChoice()}>
      <div style={box} role="dialog" aria-label="Choose a voice channel">
        <div
          style={{
            fontFamily: 'var(--font-heading)',
            fontSize: '20px',
            color: 'var(--color-text-primary)',
            marginBottom: '6px'
          }}
        >
          Join which channel?
        </div>
        {voiceChoice.channels.map((c) => (
          <button
            key={c.id}
            style={option}
            onClick={() => chooseVoiceChannel(c.id)}
            onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--color-accent)')}
            onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--color-border)')}
          >
            <span>🔊 {c.name}</span>
            <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
              {c.members} {c.members === 1 ? 'person' : 'people'}
            </span>
          </button>
        ))}
        <button
          onClick={cancelVoiceChoice}
          style={{
            ...option,
            justifyContent: 'center',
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
