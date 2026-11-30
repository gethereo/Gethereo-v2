/**
 * Custom domains: only the rules, not the feature. Nothing calls this yet, and custom domains stay off until the
 * owner decides (the project rules: v1 had a critical authorization hole here). The design is in docs/CUSTOM-DOMAINS.md.
 *
 * What is fixed in advance, so the later build cannot get it wrong:
 *  - a person may only attach a domain they can PROVE they control (a TXT record with a random token);
 *  - a domain can belong to one project only;
 *  - no gethereo.com name, no IP address, no local name.
 */
export const OUR_DOMAIN = 'gethereo.com'

export type DomainCheck =
  | { ok: true; hostname: string }
  | { ok: false; code: 'empty' | 'too_long' | 'bad_format' | 'ip_address' | 'local_name' | 'ours' }

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/

/** Cleans what a person typed ("https://Www.Example.com/path") and checks that it is a public host name they could own. */
export function checkCustomDomain(input: string): DomainCheck {
  let h = input.trim().toLowerCase()
  if (!h) return { ok: false, code: 'empty' }
  h = h.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '')
  if (h.length > 253) return { ok: false, code: 'too_long' }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':')) return { ok: false, code: 'ip_address' }
  const labels = h.split('.')
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return { ok: false, code: h === 'localhost' || h.endsWith('.localhost') ? 'local_name' : 'bad_format' }
  if (['localhost', 'local', 'internal', 'lan', 'test', 'invalid', 'example'].includes(labels[labels.length - 1]!)) return { ok: false, code: 'local_name' }
  if (!/^([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(labels[labels.length - 1]!)) return { ok: false, code: 'bad_format' }
  if (h === OUR_DOMAIN || h.endsWith(`.${OUR_DOMAIN}`)) return { ok: false, code: 'ours' }
  return { ok: true, hostname: h }
}

/** The DNS record a person must add to prove they control the domain. */
export function challengeRecord(hostname: string, token: string): { type: 'TXT'; name: string; value: string } {
  return { type: 'TXT', name: `_gethereo-challenge.${hostname}`, value: `gethereo-verify=${token}` }
}
