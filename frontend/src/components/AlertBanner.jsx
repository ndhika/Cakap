import iconAlertRefer from '../assets/figma/icon-alert-refer.svg';
import iconAlertRisk from '../assets/figma/icon-alert-risk.svg';
import iconCheckNormal from '../assets/figma/icon-check-normal.svg';
import iconLockInfo from '../assets/figma/icon-lock-info.svg';
import {
  humanizeComparisonText,
  humanizeFieldName,
  resolveAlertMetaCopy,
} from '../utils/uiCopy.js';

const TONE_STYLES = {
  error: {
    container: 'border-[#f0b4ae] bg-[#fde5e3] text-[#a31e16]',
    iconWrap: 'bg-white/80 ring-1 ring-[#f0b4ae]',
    title: 'text-[#8c1912]',
    icon: iconAlertRefer,
    button:
      'border border-[#f0b4ae] bg-white/80 text-[#8c1912] hover:bg-white',
  },
  warning: {
    container: 'border-[#f3cb83] bg-[#fef0d5] text-[#7a4d00]',
    iconWrap: 'bg-white/80 ring-1 ring-[#f3cb83]',
    title: 'text-[#7a4d00]',
    icon: iconAlertRisk,
    button:
      'border border-[#f3cb83] bg-white/80 text-[#7a4d00] hover:bg-white',
  },
  success: {
    container: 'border-[#a5dec0] bg-[#dff3e7] text-[#176839]',
    iconWrap: 'bg-white/80 ring-1 ring-[#a5dec0]',
    title: 'text-[#145830]',
    icon: iconCheckNormal,
    button:
      'border border-[#a5dec0] bg-white/80 text-[#145830] hover:bg-white',
  },
  info: {
    container: 'border-[#abcaf0] bg-[#e3eefb] text-[#185293]',
    iconWrap: 'bg-white/80 ring-1 ring-[#abcaf0]',
    title: 'text-[#15467d]',
    icon: iconLockInfo,
    button:
      'border border-[#abcaf0] bg-white/80 text-[#15467d] hover:bg-white',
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
      .map((msg, idx) => ({
        field: `item-${idx}`,
        label: '',
        message: humanizeComparisonText(msg),
      }));
  }
  if (typeof errors === 'object') {
    const items = [];
    for (const [field, value] of Object.entries(errors)) {
      const label = humanizeFieldName(field);
      if (Array.isArray(value)) {
        for (const msg of value) {
          if (msg) {
            items.push({
              field,
              label,
              message: humanizeComparisonText(msg),
            });
          }
        }
      } else if (value) {
        items.push({
          field,
          label,
          message: humanizeComparisonText(value),
        });
      }
    }
    return items;
  }
  return [
    {
      field: 'error',
      label: '',
      message: humanizeComparisonText(errors),
    },
  ];
}

/**
 * Merender pesan envelope { meta, data, errors } dalam bahasa Indonesia yang ringkas
 * dan actionable tanpa mengekspos label sistem atau kode galat mentah ke pengguna.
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
  const { title, hint } = resolveAlertMetaCopy(tone, activeMeta?.code);
  const displayMessage = activeMeta?.message
    ? humanizeComparisonText(activeMeta.message)
    : '';
  const showHint =
    (tone === 'error' || tone === 'warning') &&
    hint &&
    !displayMessage.toLowerCase().includes(hint.slice(0, 24).toLowerCase());

  return (
    <div
      role={roleAttr}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      data-meta-code={activeMeta?.code || undefined}
      className={`rounded-[16px] border px-4 py-3.5 text-sm shadow-[0_2px_8px_rgba(16,33,31,0.04)] ${style.container} ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${style.iconWrap}`}
          >
            <img
              src={style.icon}
              alt=""
              width="20"
              height="20"
              className="h-5 w-5"
            />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <p className={`text-[13px] font-bold tracking-tight ${style.title}`}>
              {title}
            </p>

            {displayMessage && (
              <p className="text-[14px] leading-snug font-medium text-[#10211f]">
                {displayMessage}
              </p>
            )}

            {showHint && (
              <p className="text-[12.5px] leading-relaxed text-[#2f423f]">
                {hint}
              </p>
            )}

            {fieldErrors.length > 0 && (
              <ul className="list-disc space-y-0.5 pt-1 pl-4 text-[13px] text-[#2f423f]">
                {fieldErrors.map((item, idx) => (
                  <li key={`${item.field}-${idx}`}>
                    {item.label ? (
                      <span className="font-semibold text-[#10211f]">
                        {item.label}:{' '}
                      </span>
                    ) : null}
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
            className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-[10px] px-3 text-[12px] font-semibold transition ${style.button}`}
          >
            Tutup
          </button>
        )}
      </div>
    </div>
  );
}
