/* benking – app lock: PIN (SHA-256 + salt) and optional biometric via WebAuthn. */
(function (root) {
  'use strict';
  const DB = () => root.BenkingDB;

  async function sha256(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function randomSalt() {
    const a = new Uint8Array(16);
    crypto.getRandomValues(a);
    return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  const Lock = {
    unlocked: false,

    async isEnabled() {
      return (await DB().getMeta('lockEnabled')) === true;
    },

    async setupPin(pin) {
      if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN muss 4–6 Ziffern haben');
      const salt = randomSalt();
      const hash = await sha256(salt + ':' + pin);
      await DB().setMeta('pinSalt', salt);
      await DB().setMeta('pinHash', hash);
      await DB().setMeta('lockEnabled', true);
    },

    async verifyPin(pin) {
      const salt = await DB().getMeta('pinSalt');
      const hash = await DB().getMeta('pinHash');
      if (!salt || !hash) return false;
      return (await sha256(salt + ':' + pin)) === hash;
    },

    async disable() {
      await DB().setMeta('lockEnabled', false);
      await DB().setMeta('bioEnabled', false);
      await DB().setMeta('bioCredId', null);
    },

    async bioAvailable() {
      return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false));
    },

    async enableBio() {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'benking' },
          user: { id: new Uint8Array(16), name: 'benking-user', displayName: 'benking' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
          timeout: 60000
        }
      });
      if (!cred) throw new Error('Biometrie nicht verfügbar');
      await DB().setMeta('bioCredId', Array.from(new Uint8Array(cred.rawId)).map(b => b.toString(16).padStart(2, '0')).join(''));
      await DB().setMeta('bioEnabled', true);
    },

    async verifyBio() {
      const credIdHex = await DB().getMeta('bioCredId');
      if (!credIdHex) return false;
      const idBytes = new Uint8Array(credIdHex.match(/../g).map(h => parseInt(h, 16)));
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ type: 'public-key', id: idBytes }],
          userVerification: 'required',
          timeout: 60000
        }
      });
      return !!assertion;
    }
  };

  root.BenkingLock = Lock;
})(typeof self !== 'undefined' ? self : globalThis);
