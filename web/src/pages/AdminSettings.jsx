import { useState, useEffect, useCallback } from 'react';

const card = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '16px',
  padding: '14px 16px',
  borderRadius: '8px',
  backgroundColor: 'var(--color-bg-raised)',
  border: '1px solid var(--color-border)'
};

const input = {
  width: '120px',
  padding: '6px 8px',
  borderRadius: '6px',
  border: '1px solid var(--color-border-strong)',
  backgroundColor: 'var(--color-bg-elevated)',
  color: 'var(--color-text-primary)',
  fontSize: '13px',
  fontFamily: 'var(--font-body)'
};

const button = {
  padding: '6px 12px',
  borderRadius: '6px',
  border: '1px solid var(--color-border-strong)',
  backgroundColor: 'transparent',
  color: 'var(--color-text-secondary)',
  fontSize: '12px',
  cursor: 'pointer',
  fontFamily: 'var(--font-body)'
};

function sourceLabel(setting) {
  if (setting.overridden) return 'set here';
  if (setting.envValue !== null) return `.env (${setting.env})`;
  return 'default';
}

async function request(url, options) {
  const response = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.message || 'Request failed');
  return data;
}

function SettingRow({ setting, onSave }) {
  const [draft, setDraft] = useState(String(setting.value));
  useEffect(() => setDraft(String(setting.value)), [setting.value]);

  const changed = draft !== String(setting.value);

  let control;
  if (setting.type === 'bool') {
    control = (
      <input
        type="checkbox"
        checked={setting.value === true}
        onChange={(e) => onSave(setting.key, e.target.checked)}
        style={{ width: '16px', height: '16px', accentColor: 'var(--color-accent)' }}
      />
    );
  } else if (setting.type === 'enum') {
    control = (
      <select
        value={setting.value}
        onChange={(e) => onSave(setting.key, e.target.value)}
        style={input}
      >
        {setting.values.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    );
  } else {
    control = (
      <>
        <input
          type="number"
          min={setting.min}
          max={setting.max}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && changed && onSave(setting.key, draft)}
          style={input}
        />
        {changed && (
          <button style={button} onClick={() => onSave(setting.key, draft)}>
            Save
          </button>
        )}
      </>
    );
  }

  return (
    <div style={card}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '14px', color: 'var(--color-text-primary)' }}>{setting.label}</div>
        <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
          {setting.description}
          {setting.type === 'int' && ` (${setting.min}–${setting.max})`} · {sourceLabel(setting)}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
        {control}
        {setting.overridden && (
          <button style={button} onClick={() => onSave(setting.key, null)} title="Use .env/default">
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * AdminSettings - runtime settings for admins (ADMIN_IDS). Values saved here
 * override the .env until reset.
 */
export function AdminSettings() {
  const [settings, setSettings] = useState([]);
  const [error, setError] = useState(null);
  const [updateResult, setUpdateResult] = useState(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    request('/api/admin/settings')
      .then((data) => setSettings(data.settings))
      .catch((err) => setError(err.message));
  }, []);

  const save = useCallback(async (key, value) => {
    try {
      setError(null);
      const data = await request('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ [key]: value })
      });
      setSettings(data.settings);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const updateNow = async () => {
    setUpdating(true);
    setUpdateResult(null);
    try {
      const data = await request('/api/admin/yt-dlp/update', { method: 'POST' });
      setUpdateResult(data.message);
    } catch (err) {
      setUpdateResult(`Update failed: ${err.message}`);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingBottom: '24px' }}>
      {error && (
        <div style={{ ...card, color: 'var(--color-danger)', fontSize: '13px' }}>{error}</div>
      )}

      {settings.map((s) => (
        <SettingRow key={s.key} setting={s} onSave={save} />
      ))}

      <div style={card}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '14px', color: 'var(--color-text-primary)' }}>Update yt-dlp</div>
          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
            {updateResult || 'Fetch the latest yt-dlp now.'}
          </div>
        </div>
        <button style={button} onClick={updateNow} disabled={updating}>
          {updating ? 'Updating…' : 'Update now'}
        </button>
      </div>
    </div>
  );
}
