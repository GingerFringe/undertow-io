// Things this device remembers. Everything keeps working when the browser does not allow it.
const KEY = 'undertow.';

export function load(name, fallback) {
  try {
    return JSON.parse(localStorage.getItem(KEY + name)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function save(name, value) {
  try {
    localStorage.setItem(KEY + name, JSON.stringify(value));
  } catch {
    // Private windows may refuse. Nothing is lost but the memory of it.
  }
}
