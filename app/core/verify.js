// Proving that an address belongs to the person. The rules only look at one thing: the sign-in service says
// "this address was checked" (email_verified). How it got checked is decided here and nowhere else.
//
// Today: 'link', the mail Firebase sends by itself, free. A 6-digit code needs a mail sender and a small server that
// may mark the address as checked; add it as another entry with the same two functions and set config.verify = 'code'.
/** After Google's own page: a button back to this app. Only on the real address; a try-out on this computer has none. */
export const backHere = () => globalThis.location?.protocol === 'https:' ? { url: location.origin + location.pathname } : undefined;
export const WAYS = {
  link: {
    send: (A, user) => A.sendEmailVerification(user, backHere()),
    /** -> true once the address is checked. `code` is not used by links. */
    async check(A, user) { await user.reload(); return user.emailVerified; },
  },
};
export const verifier = (kind = 'link') => { const w = WAYS[kind]; if (!w) throw new Error('unknown way to check an address: ' + kind); return { kind, ...w }; };
