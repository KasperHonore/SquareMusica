import { useEffect, useRef, useState } from 'react';
import { VolumeUp, VolumeOff } from '../icons';

// Delay before a slider move is sent, so dragging sends a few updates instead of
// one per pixel.
const SEND_DELAY_MS = 100;
// Volume restored by unmuting when the volume before muting is unknown.
const UNMUTE_FALLBACK = 50;

/**
 * VolumeControl - speaker icon + slider for the bottom bar.
 *
 * Follows the server value, except while the user is dragging, so another
 * client's change never yanks the thumb out from under the pointer.
 */
export function VolumeControl({ volume, onChange }) {
  const [value, setValue] = useState(volume ?? 100);
  const dragging = useRef(false);
  const timer = useRef(null);
  const beforeMute = useRef(UNMUTE_FALLBACK);

  useEffect(() => {
    if (!dragging.current && typeof volume === 'number') {
      setValue(volume);
    }
  }, [volume]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const handleChange = (e) => {
    const next = Number(e.target.value);
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(next), SEND_DELAY_MS);
  };

  const toggleMute = () => {
    clearTimeout(timer.current);
    if (value > 0) {
      beforeMute.current = value;
      setValue(0);
      onChange(0);
    } else {
      const restored = beforeMute.current || UNMUTE_FALLBACK;
      setValue(restored);
      onChange(restored);
    }
  };

  return (
    <div
      className="flex items-center flex-shrink-0"
      style={{ gap: '6px', color: 'var(--color-text-secondary)' }}
    >
      <button
        onClick={toggleMute}
        title={value === 0 ? 'Unmute' : 'Mute'}
        aria-label={value === 0 ? 'Unmute' : 'Mute'}
        style={{
          background: 'none',
          border: 'none',
          padding: 0,
          color: 'inherit',
          cursor: 'pointer',
          display: 'flex'
        }}
      >
        {value === 0 ? <VolumeOff size={16} /> : <VolumeUp size={16} />}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        onChange={handleChange}
        onPointerDown={() => (dragging.current = true)}
        onPointerUp={() => (dragging.current = false)}
        style={{ width: '90px', accentColor: 'var(--color-accent)', cursor: 'pointer' }}
        title={`Volume: ${value}%`}
        aria-label="Volume"
        aria-valuetext={`${value}%`}
      />
    </div>
  );
}
