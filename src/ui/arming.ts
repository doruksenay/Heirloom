import { useEffect, useState } from 'preact/hooks';

/**
 * Friend playtest (2026-12-10): a fast second tap on Age up landed on a choice of the event that had just opened in
 * the same spot. What opens under the finger ignores taps for a moment, so only a deliberate tap answers: the event's
 * choices (CSS `.sheet.arming`) and every "are you sure?" (ConfirmEnd, the cloud questions; playtest round 7).
 * `key` changes with every new question; '' means none is open.
 */
export const ARM_MS = 450;
export function useArmed(key: string): boolean {
  const [armedKey, setArmedKey] = useState('');
  useEffect(() => {
    if (!key) return setArmedKey('');
    const t = setTimeout(() => setArmedKey(key), ARM_MS);
    return () => clearTimeout(t);
  }, [key]);
  return !key || armedKey === key;
}
