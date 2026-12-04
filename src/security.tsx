import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import React, { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

type PinResult = 'unlocked' | 'incorrect' | 'cooldown' | 'unavailable';

type SecurityValue = {
  loading: boolean;
  enabled: boolean;
  locked: boolean;
  biometricAvailable: boolean;
  storageUnavailable: boolean;
  pinRetryAt: number;
  retryStorage: () => Promise<void>;
  setLock: (enabled: boolean, pin?: string) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<PinResult>;
  unlockWithBiometrics: () => Promise<boolean>;
  lockNow: () => void;
};

const Context = createContext<SecurityValue | null>(null);
const appLockKey = 'motorly.appLock';
const keychainOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const validPin = /^\d{4}$/;
const attemptLimit = 5;
const retryDelay = 30_000;

async function readLock() {
  const saved = await SecureStore.getItemAsync(appLockKey, keychainOptions);
  if (saved === 'off') return { enabled: false, pin: null };
  if (saved !== null) {
    if (!validPin.test(saved)) throw new Error('Invalid app lock setting.');
    return { enabled: true, pin: saved };
  }

  // Existing installs may have the two original SecureStore keys.
  const enabled = await SecureStore.getItemAsync('lockEnabled') === 'true';
  const pin = enabled ? await SecureStore.getItemAsync('appPin') : null;
  return { enabled, pin };
}

export function SecurityProvider({ children }: PropsWithChildren) {
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const [pinRetryAt, setPinRetryAt] = useState(0);
  const enabledRef = useRef(false);
  const failedAttempts = useRef(0);
  const retryAt = useRef(0);

  const retryStorage = useCallback(async () => {
    setLoading(true);
    try {
      const config = await readLock();
      enabledRef.current = config.enabled;
      setEnabled(config.enabled);
      setLocked(config.enabled);
      setStorageUnavailable(false);
    } catch {
      setLocked(true);
      setStorageUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void retryStorage();
    let mounted = true;
    void LocalAuthentication.getEnrolledLevelAsync()
      .then(level => {
        if (mounted) setBiometricAvailable(level >= LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG);
      })
      .catch(() => {
        if (mounted) setBiometricAvailable(false);
      });
    return () => { mounted = false; };
  }, [retryStorage]);

  const clearAttempts = useCallback(() => {
    failedAttempts.current = 0;
    retryAt.current = 0;
    setPinRetryAt(0);
  }, []);

  const setLock = useCallback(async (on: boolean, pin?: string) => {
    const credential = on ? pin : 'off';
    if (!credential || (on && !validPin.test(credential))) throw new Error('Enter a four-digit PIN.');
    await SecureStore.setItemAsync(appLockKey, credential, keychainOptions);
    enabledRef.current = on;
    setEnabled(on);
    clearAttempts();
    if (!on) setLocked(false);
    await Promise.allSettled([
      SecureStore.deleteItemAsync('appPin'),
      SecureStore.deleteItemAsync('lockEnabled')
    ]);
  }, [clearAttempts]);

  const unlockWithPin = useCallback(async (pin: string): Promise<PinResult> => {
    if (retryAt.current > Date.now()) return 'cooldown';
    let storedPin: string | null;
    try {
      storedPin = (await readLock()).pin;
    } catch {
      return 'unavailable';
    }
    if (!storedPin) return 'unavailable';
    if (storedPin === pin) {
      clearAttempts();
      setLocked(false);
      return 'unlocked';
    }
    failedAttempts.current += 1;
    if (failedAttempts.current < attemptLimit) return 'incorrect';
    failedAttempts.current = 0;
    retryAt.current = Date.now() + retryDelay;
    setPinRetryAt(retryAt.current);
    return 'cooldown';
  }, [clearAttempts]);

  const unlockWithBiometrics = useCallback(async () => {
    if (!biometricAvailable || storageUnavailable) return false;
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Motorly',
        cancelLabel: 'Use PIN',
        disableDeviceFallback: true,
        biometricsSecurityLevel: 'strong'
      });
      if (!result.success) return false;
      clearAttempts();
      setLocked(false);
      return true;
    } catch {
      return false;
    }
  }, [biometricAvailable, storageUnavailable, clearAttempts]);

  const lockNow = useCallback(() => {
    if (enabledRef.current) setLocked(true);
  }, []);

  const value = useMemo(() => ({
    loading, enabled, locked, biometricAvailable, storageUnavailable, pinRetryAt,
    retryStorage, setLock, unlockWithPin, unlockWithBiometrics, lockNow
  }), [
    loading, enabled, locked, biometricAvailable, storageUnavailable, pinRetryAt,
    retryStorage, setLock, unlockWithPin, unlockWithBiometrics, lockNow
  ]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSecurity() {
  const value = useContext(Context);
  if (!value) throw new Error('useSecurity must be inside SecurityProvider');
  return value;
}
