// MATLAB Workspace - Variable storage with scope chain

import type { MatlabValue } from '../engine/mathEngine'

export class Workspace {
  private variables: Map<string, MatlabValue> = new Map()
  private parent: Workspace | null

  constructor(parent: Workspace | null = null) {
    this.parent = parent
  }

  get(name: string): MatlabValue {
    if (this.variables.has(name)) {
      return this.variables.get(name)!
    }
    if (this.parent) {
      return this.parent.get(name)
    }
    throw new Error(`Undefined function or variable '${name}'.`)
  }

  set(name: string, value: MatlabValue): void {
    // If variable exists in parent scope, update it there (MATLAB behavior)
    if (this.parent && this.parent.has(name)) {
      this.parent.set(name, value)
      return
    }
    this.variables.set(name, value)
  }

  setLocal(name: string, value: MatlabValue): void {
    // Force set in current scope, ignoring parent
    this.variables.set(name, value)
  }

  has(name: string): boolean {
    if (this.variables.has(name)) return true
    if (this.parent) return this.parent.has(name)
    return false
  }

  hasLocal(name: string): boolean {
    return this.variables.has(name)
  }

  delete(name: string): boolean {
    return this.variables.delete(name)
  }

  clear(): void {
    this.variables.clear()
  }

  getAll(): Map<string, MatlabValue> {
    const all = new Map<string, MatlabValue>()
    // Parent variables first (overridden by local)
    if (this.parent) {
      for (const [k, v] of this.parent.getAll()) {
        all.set(k, v)
      }
    }
    // Local variables override parent
    for (const [k, v] of this.variables) {
      all.set(k, v)
    }
    return all
  }

  getLocalVars(): Map<string, MatlabValue> {
    return new Map(this.variables)
  }

  createChild(): Workspace {
    return new Workspace(this)
  }
}
