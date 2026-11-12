/**
 * Leave the page after an auth change (sign-in, sign-up, social login, sign-out, account deletion) with a FULL navigation.
 * A client-side `router.push` + `router.refresh()` can race the session store (and a refresh issued right after a push can
 * supersede it), leaving the user on a stale, signed-out view until they reload by hand. A full load always starts from the
 * server-side truth: the new session cookie.
 */
export function hardNavigate(url = "/") {
  window.location.assign(url);
}
