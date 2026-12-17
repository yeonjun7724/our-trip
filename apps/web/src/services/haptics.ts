/** Light vibration on Android (iOS Safari ignores navigator.vibrate). Never throws. */
const PATTERN = { tap: 8, select: 12, success: [10, 40, 18], error: [24, 50, 24] } as const;

export function haptic(kind: keyof typeof PATTERN = "tap") {
  try { navigator.vibrate?.(PATTERN[kind] as number | number[]); } catch { /* not supported */ }
}
