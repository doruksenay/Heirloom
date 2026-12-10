import { isNative } from '../platform/native';
import type { SfxId } from './catalog';

/**
 * Light haptics on phones (brief §5): a tap for the age-up, a selection for a choice, a success for the big good
 * moments. Never a warning, and nothing at a death. On the web this does nothing. The plugin is loaded only on a phone.
 */
type Feel = 'light' | 'select' | 'success';

const FEEL: Partial<Record<SfxId, Feel>> = {
  age_tick_01: 'light',
  age_tick_02: 'light',
  age_tick_03: 'light',
  age_tick_04: 'light',
  ui_choice: 'select',
  event_good: 'select',
  event_bad: 'select',
  event_big: 'success',
  life_birth: 'success',
  life_marriage: 'success',
  life_legacy: 'success',
  life_new_family: 'success',
  heirloom_award: 'success',
  ribbon_award: 'success',
};

let plugin: Promise<typeof import('@capacitor/haptics') | null> | null = null;

export function hapticFor(id: SfxId, enabled: boolean): void {
  const feel = FEEL[id];
  if (!feel || !enabled || !isNative()) return;
  plugin ??= import('@capacitor/haptics').catch(() => null);
  void plugin.then(async (h) => {
    if (!h) return;
    try {
      if (feel === 'light') await h.Haptics.impact({ style: h.ImpactStyle.Light });
      else if (feel === 'select') {
        // iOS gives the selection tick only inside a started selection
        await h.Haptics.selectionStart();
        await h.Haptics.selectionChanged();
        await h.Haptics.selectionEnd();
      }
      else await h.Haptics.notification({ type: h.NotificationType.Success });
    } catch {
      /* a phone without a vibration motor */
    }
  });
}
