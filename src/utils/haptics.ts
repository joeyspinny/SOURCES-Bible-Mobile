import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

function isNativeOrAvailable(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Haptics');
  } catch {
    return false;
  }
}

export async function hapticLight(): Promise<void> {
  if (!isNativeOrAvailable()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Degrade silently on web / unsupported hardware
  }
}

export async function hapticMedium(): Promise<void> {
  if (!isNativeOrAvailable()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Medium });
  } catch {
    // Degrade silently
  }
}

export async function hapticHeavy(): Promise<void> {
  if (!isNativeOrAvailable()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Heavy });
  } catch {
    // Degrade silently
  }
}

export async function hapticSelection(): Promise<void> {
  if (!isNativeOrAvailable()) return;
  try {
    await Haptics.selectionChanged();
  } catch {
    // Degrade silently
  }
}

export async function hapticSuccess(): Promise<void> {
  if (!isNativeOrAvailable()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {
    // Degrade silently
  }
}
