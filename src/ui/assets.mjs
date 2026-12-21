// Resolve against this module so both HACS and a versioned manual folder work.
export function asset(path) { return new URL('../assets/'+path, import.meta.url).href; }
let route = 'lovelace-harborline';
export function configureRoute(value) {
  if (value && /^[a-z0-9][a-z0-9-]*$/.test(value)) route=value;
}
export function isDashboardRoute() {
  return location.pathname.split('/')[1] === route;
}
