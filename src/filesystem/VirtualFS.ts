// Virtual File System - localStorage-backed

export interface FileEntry {
  name: string
  path: string
  content: string
  type: 'file' | 'directory'
  modified: number
  created: number
}

const STORAGE_KEY = 'matlabonline_fs'

export class VirtualFS {
  private entries: Map<string, FileEntry>

  constructor() {
    this.entries = new Map()
    this.load()
    if (this.entries.size === 0) {
      this.initDefaults()
    }
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const data = JSON.parse(raw) as [string, FileEntry][]
        this.entries = new Map(data)
      }
    } catch {
      this.entries = new Map()
    }
  }

  private save(): void {
    try {
      const data = Array.from(this.entries.entries())
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch { /* quota exceeded, ignore */ }
  }

  private initDefaults(): void {
    this.mkdir('/')
    this.mkdir('/scripts')
    this.writeFile('/scripts/example.m', `% Example MATLAB script
% Try running this code!

x = linspace(0, 2*pi, 100);
y = sin(x);

figure
plot(x, y, 'r-')
xlabel('x')
ylabel('sin(x)')
title('Sine Wave')
grid on

A = [1 2 3; 4 5 6; 7 8 9]
det_A = det(A)

function r = fibonacci(n)
  if n <= 1
    r = n
  else
    r = fibonacci(n-1) + fibonacci(n-2)
  end
end

for k = 1:10
  fprintf('fib(%d) = %d\\n', k, fibonacci(k))
end
`)
  }

  readFile(path: string): string {
    const entry = this.entries.get(this.normalize(path))
    if (!entry || entry.type !== 'file') throw new Error(`File not found: ${path}`)
    return entry.content
  }

  writeFile(path: string, content: string): void {
    const norm = this.normalize(path)
    const name = this.basename(norm)
    const now = Date.now()
    const existing = this.entries.get(norm)
    this.entries.set(norm, {
      name,
      path: norm,
      content,
      type: 'file',
      modified: now,
      created: existing?.created ?? now,
    })
    // Ensure parent directories exist
    const parent = this.dirname(norm)
    if (parent && !this.entries.has(parent)) {
      this.mkdir(parent)
    }
    this.save()
  }

  deleteFile(path: string): void {
    const norm = this.normalize(path)
    const entry = this.entries.get(norm)
    if (!entry) throw new Error(`Not found: ${path}`)
    if (entry.type === 'directory') {
      // Delete all children
      for (const [key] of this.entries) {
        if (key.startsWith(norm + '/')) {
          this.entries.delete(key)
        }
      }
    }
    this.entries.delete(norm)
    this.save()
  }

  listDir(path: string): FileEntry[] {
    const norm = this.normalize(path)
    const prefix = norm === '/' ? '/' : norm + '/'
    const result: FileEntry[] = []
    const seen = new Set<string>()

    for (const [key, entry] of this.entries) {
      if (key === norm) continue
      if (key.startsWith(prefix)) {
        const rest = key.slice(prefix.length)
        const topName = rest.split('/')[0]
        if (!seen.has(topName)) {
          seen.add(topName)
          const childPath = prefix + topName
          const child = this.entries.get(childPath)
          if (child) {
            result.push(child)
          } else {
            result.push({
              name: topName,
              path: childPath,
              content: '',
              type: 'directory',
              modified: 0,
              created: 0,
            })
          }
        }
      }
    }

    return result.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1
      return a.name.localeCompare(b.name)
    })
  }

  mkdir(path: string): void {
    const norm = this.normalize(path)
    if (!this.entries.has(norm)) {
      this.entries.set(norm, {
        name: this.basename(norm),
        path: norm,
        content: '',
        type: 'directory',
        modified: Date.now(),
        created: Date.now(),
      })
      this.save()
    }
  }

  exists(path: string): boolean {
    return this.entries.has(this.normalize(path))
  }

  rename(oldPath: string, newPath: string): void {
    const oldNorm = this.normalize(oldPath)
    const newNorm = this.normalize(newPath)
    const entry = this.entries.get(oldNorm)
    if (!entry) throw new Error(`Not found: ${oldPath}`)

    this.entries.delete(oldNorm)
    this.entries.set(newNorm, { ...entry, name: this.basename(newNorm), path: newNorm })

    // Rename children if directory
    if (entry.type === 'directory') {
      for (const [key, child] of Array.from(this.entries)) {
        if (key.startsWith(oldNorm + '/')) {
          const newKey = newNorm + key.slice(oldNorm.length)
          this.entries.delete(key)
          this.entries.set(newKey, { ...child, path: newKey })
        }
      }
    }
    this.save()
  }

  isMatlabFile(path: string): boolean {
    return path.endsWith('.m')
  }

  private normalize(path: string): string {
    if (!path.startsWith('/')) path = '/' + path
    return path.replace(/\/+/g, '/').replace(/\/$/, '') || '/'
  }

  private basename(path: string): string {
    const parts = path.split('/').filter(Boolean)
    return parts[parts.length - 1] || '/'
  }

  private dirname(path: string): string {
    const parts = path.split('/').filter(Boolean)
    parts.pop()
    return '/' + parts.join('/')
  }
}
