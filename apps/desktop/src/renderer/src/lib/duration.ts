import type { TFunction } from 'i18next'

/**
 * How long something took, as the interface says it: whole seconds up to a minute, then minutes and
 * seconds (「1 分 5 秒」, `1m 5s`). One formatter for the thinking block and the status line, so the
 * two never disagree about what 65 seconds is called. The wording is the catalogue's (`duration`);
 * this only splits the number.
 */
export function splitDuration(totalSeconds: number): {
  readonly minutes: number
  readonly seconds: number
} {
  const whole = Math.max(0, Math.floor(totalSeconds))
  return { minutes: Math.floor(whole / 60), seconds: whole % 60 }
}

export function formatDuration(t: TFunction, totalSeconds: number): string {
  return t('duration', splitDuration(totalSeconds))
}
