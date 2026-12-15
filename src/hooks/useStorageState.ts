import { useState, useEffect } from "react";

type StorageType = "localStorage" | "sessionStorage";

/**
 * A custom React hook that returns a stateful value and a function to update it, and persists the value in storage.
 * @param {any} defaultValue - The default value for the state.
 * @param {string} key - The key under which the value will be stored.
 * @param {StorageType} storageType - The type of storage to use ("localStorage" or "sessionStorage").
 * @returns {[any, Function]} A tuple containing the current state value and a function to update it.
 * @example const [count, setCount] = useStorageState(1, "count", "localStorage");
 */
/** storage may be blocked (strict privacy settings, some in-app browsers): fall back to memory */
const memoryStore = new Map<string, string>();
const memoryStorage = {
  getItem: (k: string) => memoryStore.get(k) ?? null,
  setItem: (k: string, v: string) => void memoryStore.set(k, v),
  removeItem: (k: string) => void memoryStore.delete(k),
} as unknown as Storage;
function getStorage(type: StorageType): Storage {
  try {
    const s = window[type];
    s.getItem("__probe__");
    return s;
  } catch {
    return memoryStorage;
  }
}

/** a stored value of another kind than the default (null, array vs not) is replaced by the default */
function fitsDefault<T>(parsed: unknown, defaultValue: T): T {
  if (defaultValue === null || defaultValue === undefined) return parsed as T;
  if (parsed === null || parsed === undefined) return defaultValue;
  if (Array.isArray(defaultValue) !== Array.isArray(parsed)) return defaultValue;
  if (typeof defaultValue !== typeof parsed) return defaultValue;
  return parsed as T;
}

export function useStorageState<T>(
  defaultValue: T,
  key: string,
  storageType: StorageType = "localStorage",
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const storage = getStorage(storageType);

  // Initialize state with the stored value or the default value
  const [value, setValue] = useState<T>(() => {
    const storedValue = storage.getItem(key);
    if (storedValue === null || storedValue === undefined || storedValue === "undefined") {
      return defaultValue;
    }
    try {
      return fitsDefault(JSON.parse(storedValue), defaultValue);
    } catch {
      // broken value in storage: start fresh instead of a blank screen
      return defaultValue;
    }
  });

  // Update storage whenever the key or value changes
  useEffect(() => {
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch (err) {
      // full storage or private mode: keep working in memory
      console.error("Failed to save", key, err);
    }
  }, [key, value, storage]);

  // This allows to synchronize localStorage between tabs in real time

  // Listen for storage events and update state if the key matches
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === key && event.newValue !== null && event.key !== "") {
        try {
          setValue(fitsDefault(JSON.parse(event.newValue), defaultValue));
        } catch {
          /* ignore broken values */
        }
      }
    };

    window.addEventListener("storage", handleStorageChange);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [key]);

  // Return the state value and update function
  return [value, setValue];
}
