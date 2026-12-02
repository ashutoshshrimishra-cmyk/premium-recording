/**
 * Global shortcuts stay suspended until every renderer that requested suspension has released it.
 * A Set also makes duplicate focus events idempotent.
 */
export class ShortcutSuspensionOwners {
  private readonly owners = new Set<number>()

  get suspended(): boolean {
    return this.owners.size > 0
  }

  set(ownerId: number, suspended: boolean): boolean {
    const before = this.suspended
    if (suspended) this.owners.add(ownerId)
    else this.owners.delete(ownerId)
    return before !== this.suspended
  }

  clear(): boolean {
    const changed = this.suspended
    this.owners.clear()
    return changed
  }
}
