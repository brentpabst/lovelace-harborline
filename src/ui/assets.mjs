// Resolve against this module so both HACS and a versioned manual folder work.
export function asset(path) { return new URL('../assets/'+path, import.meta.url).href; }
