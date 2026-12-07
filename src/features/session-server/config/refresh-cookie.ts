export const REFRESH_COOKIE_NAME = 'relay_rt';

// Browsers refuse a __Host- cookie that names a Domain, so a sibling subdomain can't plant one; they take the prefix only on a Secure cookie.
export const SECURE_REFRESH_COOKIE_NAME = `__Host-${REFRESH_COOKIE_NAME}`;
