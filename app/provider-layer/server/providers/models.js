// My Virtual Office (Den Claw Developer Edition). Licensed under the GNU AGPL-3.0 (see LICENSE).
// REMOVED in Den Claw: the "built-in brains" adapter that called external AI models
// (OpenAI, OpenRouter, Google, Anthropic) for the Mind / Free Will decisions. Den Claw has no
// external AI models at all; its agents are served by the Den Claw engine
// (server/providers/denclaw/).
//
// What remains are the two pure network helpers other modules import from here
// (remote.js, screen-relay.js, voice.js): privateAddress() and guardedLookup(), the SSRF guards
// that refuse private/loopback destinations. The default export is inert and is never loaded
// by vo-host, so the 'models' kind stays unimplemented.
import dns from 'node:dns';
import net from 'node:net';

const fail = (code, message, extra = {}) => Object.assign(new Error(message), { code, ...extra });

/** Whether an address is outside the public internet (loopback, private, link-local and cloud metadata, carrier NAT,
 *  multicast, reserved; IPv4-mapped IPv6 judged as IPv4). */
export function privateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32)
      || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const s = ip.toLowerCase();
    const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
    if (m) return privateAddress(m[1]);
    return s === '::' || s === '::1' || /^f[cd]/.test(s) || /^fe[89ab]/.test(s) || /^ff/.test(s);
  }
  return true;
}

/** A DNS lookup for http(s).request that refuses private addresses (checked at connect time: a name that resolves to a
 *  public address now and a private one later is checked again on every connection). */
export function guardedLookup(hostname, options, cb) {
  dns.lookup(hostname, { ...options, all: true }, (err, list) => {
    if (err) return cb(err);
    const ok = (list || []).filter(x => !privateAddress(x.address));
    if (!ok.length || ok.length !== list.length) return cb(fail('blocked', 'That server is not on the public internet'));
    if (options && options.all) return cb(null, ok);
    cb(null, ok[0].address, ok[0].family);
  });
}

const removed = async () => {
  throw Object.assign(new Error('External AI models were removed in Den Claw.'), { code: 'removed' });
};

export default {
  manifest: { id: 'models', label: 'AI models (removed in Den Claw)' },
  connect: removed,
  test: removed,
  complete: removed,
  models: removed,
};
