import iconAlertRefer from '../assets/figma/icon-alert-refer.svg';
import iconAlertRisk from '../assets/figma/icon-alert-risk.svg';
import iconCheckNormal from '../assets/figma/icon-check-normal.svg';
import iconLockInfo from '../assets/figma/icon-lock-info.svg';

const TONE_STYLES = {
  error: {
    container: 'border-[#b3261e]/35 bg-[#fbe4e1] text-[#b3261e]',
    badge: 'bg-[#b3261e] text-white',
    label: 'GALAT',
    icon: iconAlertRefer,
    button: 'text-[#b3261e] hover:bg-[#b3261e]/10',
  },
  warning: {
    container: 'border-[#f2a93b]/70 bg-[#fdf1d8] text-[#8f5b00]',
    badge: 'bg-[#8f5b00] text-white',
    label: 'PERINGATAN',
    icon: iconAlertRisk,
    button: 'text-[#8f5b00] hover:bg-[#8f5b00]/10',
  },
  success: {
    container: 'border-[#1e7b46]/35 bg-[#e3f4ea] text-[#1e7b46]',
    badge: 'bg-[#1e7b46] text-white',
    label: 'BERHASIL',
    icon: iconCheckNormal,
    button: 'text-[#1e7b46] hover:bg-[#1e7b46]/10',
  },
  info: {
    container: 'border-[#1d5fa8]/35 bg-[#e1edfa] text-[#1d5fa8]',
    badge: 'bg-[#1d5fa8] text-white',
    label: 'INFO',
    icon: iconLockInfo,
    button: 'text-[#1d5fa8] hover:bg-[#1d5fa8]/10',
  },
};

function resolveTone(meta) {
  if (!meta) return 'info';
  if (
    meta.success === false ||
    meta.level === 'error' ||
    (typeof meta.http_status === 'number' && meta.http_status >= 400)
  ) {
    return 'error';
  }
  if (meta.level === 'warning') {
    return 'warning';
  }
  const code = String(meta.code || '').toUpperCase();
  if (
    meta.level === 'success' ||
    code.includes('SUCCESS') ||
    code.endsWith('_OK') ||
    code.endsWith('_READY')
  ) {
    return 'success';
  }
  return 'info';
}

function flattenFieldErrors(errors) {
  if (!errors) return [];
  if (Array.isArray(errors)) {
    return errors
      .filter(Boolean)
      .map((msg, idx) => ({ field: `item-${idx}`, message: String(msg) }));
  }
  if (typeof errors === 'object') {
    const items = [];
    for (const [field, value] of Object.entries(errors)) {
      if (Array.isArray(value)) {
        for (const msg of value) {
          if (msg) items.push({ field, message: String(msg) });
        }
      } else if (value) {
        items.push({ field, message: String(value) });
      }
    }
    return items;
  }
  return [{ field: 'error', message: String(errors) }];
}

/**
 * Komponen generik sesuai palet status Figma CAKAP untuk merender seluruh
 * envelope { meta, data, errors } (API backend maupun createLocalMeta).
 */
export default function AlertBanner({
  response = null,
  meta = null,
  errors = null,
  onDismiss = null,
  className = '',
}) {
  const activeMeta = meta || response?.meta || null;
  const activeErrors = errors || response?.errors || null;

  if (!activeMeta && !activeErrors) {
    return null;
  }

  const tone = resolveTone(activeMeta);
  const style = TONE_STYLES[tone];
  const fieldErrors = flattenFieldErrors(activeErrors);
  const roleAttr = tone === 'error' || tone === 'warning' ? 'alert' : 'status';

  return (
    <div
      role={roleAttr}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={`rounded-[14px] border px-4 py-3 text-sm ${style.container} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <img
            src={style.icon}
            alt=""
            className="mt-0.5 h-5 w-5 shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold tracking-wide ${style.badge}`}
              >
                {style.label}
              </span>
              {activeMeta?.code && (
                <code className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-xs font-semibold">
                  [{activeMeta.code}]
                </code>
              )}
            </div>

            {activeMeta?.message && (
              <p className="text-[13px] leading-snug font-medium text-[#12211f]">
                {activeMeta.message}
              </p>
            )}

            {fieldErrors.length > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-[#3a4a47]">
                {fieldErrors.map((item, idx) => (
                  <li key={`${item.field}-${idx}`}>
                    <span className="font-semibold capitalize text-[#12211f]">
                      {item.field.replaceAll('_', ' ')}:
                    </span>{' '}
                    {item.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup pemberitahuan"
            className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-base font-bold transition ${style.button}`}
          >
            &times;
          </button>
        )}
      </div>
    </div>
  );
}
