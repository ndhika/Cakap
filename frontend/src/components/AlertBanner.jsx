import iconAlertRefer from '../assets/figma/icon-alert-refer.svg';
import iconAlertRisk from '../assets/figma/icon-alert-risk.svg';
import iconCheckNormal from '../assets/figma/icon-check-normal.svg';
import iconLockInfo from '../assets/figma/icon-lock-info.svg';

const TONE_STYLES = {
  error: {
    container: 'border-[#b3261e]/35 bg-[#fbe4e1] text-[#b3261e]',
    icon: iconAlertRefer,
    button: 'text-[#b3261e] hover:bg-[#b3261e]/10',
  },
  warning: {
    container: 'border-[#f2a93b]/70 bg-[#fdf1d8] text-[#8f5b00]',
    icon: iconAlertRisk,
    button: 'text-[#8f5b00] hover:bg-[#8f5b00]/10',
  },
  success: {
    container: 'border-[#1e7b46]/35 bg-[#e3f4ea] text-[#1e7b46]',
    icon: iconCheckNormal,
    button: 'text-[#1e7b46] hover:bg-[#1e7b46]/10',
  },
  info: {
    container: 'border-[#1d5fa8]/35 bg-[#e1edfa] text-[#1d5fa8]',
    icon: iconLockInfo,
    button: 'text-[#1d5fa8] hover:bg-[#1d5fa8]/10',
  },
};

function resolveTone(meta) {
  if (!meta) return 'info';
  if (meta.level === 'warning') {
    return 'warning';
  }
  if (
    meta.success === false ||
    meta.level === 'error' ||
    (typeof meta.http_status === 'number' && meta.http_status >= 400)
  ) {
    return 'error';
  }
  const code = String(meta.code || '').toUpperCase();
  if (
    meta.level === 'success' ||
    meta.http_status === 201 ||
    code.includes('SUCCESS') ||
    code.endsWith('_OK') ||
    code.endsWith('_READY') ||
    code.endsWith('_OFFLINE') ||
    code.endsWith('_CREATED') ||
    code.endsWith('_UPDATED')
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
 * Merender pesan envelope { meta, data, errors } dalam bahasa Indonesia yang ringkas
 * tanpa mengekspos label sistem atau kode galat mentah ke pengguna.
 */
export default function AlertBanner({
  response = null,
  meta = null,
  errors = null,
  onDismiss = null,
  children = null,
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
      data-meta-code={activeMeta?.code || undefined}
      className={`rounded-[14px] border px-4 py-3 text-sm ${style.container} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <img
            src={style.icon}
            alt=""
            width="20"
            height="20"
            className="mt-0.5 h-5 w-5 shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            {activeMeta?.message && (
              <p className="text-[14px] leading-snug font-medium text-[#12211f]">
                {activeMeta.message}
              </p>
            )}

            {fieldErrors.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-4 text-[13px] text-[#3a4a47]">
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

            {children}
          </div>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Tutup pemberitahuan"
            className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[10px] text-lg font-semibold transition ${style.button}`}
          >
            &times;
          </button>
        )}
      </div>
    </div>
  );
}
