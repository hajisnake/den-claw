// My Virtual Office (Den Claw Developer Edition). Licensed under the GNU AGPL-3.0 (see LICENSE).
// REMOVED in Den Claw: the OpenClaw device identity (Ed25519 pairing for the OpenClaw gateway)
// was deleted with the OpenClaw provider. vo-migrate.mjs still imports identityFrom for its
// legacy gateway-adoption route; it now fails clearly instead of pairing with a gateway that
// this build does not have.
export function identityFrom() {
  throw new Error('OpenClaw was removed in the Den Claw Developer Edition; there is no gateway device identity.');
}
