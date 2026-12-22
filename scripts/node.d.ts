// El poc de Node que fa servir `npm run sim`, sense afegir @types/node al projecte.
declare module 'node:child_process' {
  export function fork(path: string, args: string[], opts: { serialization: 'advanced' }): {
    send(m: unknown): void;
    on(e: 'exit', f: (codi: number) => void): void;
    once(e: 'message', f: (m: unknown) => void): void;
    removeAllListeners(e: 'exit' | 'message'): void;
    disconnect(): void;
  };
}
declare module 'node:os' {
  export function availableParallelism(): number;
}
declare module 'node:url' {
  export function fileURLToPath(url: string): string;
}
