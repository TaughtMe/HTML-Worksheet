import { MAX_PAGES, MAX_PIXELS, type Raster } from './capture.ts';
import { Budget, decode, exact, jsonLimits, positive, validateState } from '../../security-lab/src/contract.ts';
import type { State } from '../../security-lab/src/contract.ts';
import { childPolicy, strictChildPolicy } from '../../security-lab/src/runner-policy.ts';
import { check } from './model.ts';
import type { Repository } from './repository.ts';
import { normalizeInteractive } from './interactive-import.ts';
import { unpackInteractive } from './interactive-state.ts';
declare const __RUNNER_SOURCE__: string;
type Opened = Awaited<ReturnType<Repository['read']>>;
interface Hooks { measure?(frame: HTMLIFrameElement, width: number, height: number, single: boolean, index: number, count: number, gate: 'free' | 'guided' | 'locked', show: (index: number) => void): void; saving(): void; confirmed(revision: number): void; failed(code: string): void }
export interface ConfirmedSnapshot { revision: number; state: State }
interface Snapshot { requestId: number; crossed: boolean; resolve: (snapshot: ConfirmedSnapshot) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }
const literal = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
export class DurableSession {
  readonly loaded: Opened; readonly frame = document.createElement('iframe'); readonly port: MessagePort;
  readonly sessionId = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  readonly repo: Repository; readonly hooks: Hooks;
  phase = 'await-load'; revision: number; state: State; unsaved: State | null = null;
  input = 0; output = 0; changes = 0; requests = 1; inputBudget = new Budget(); outputBudget = new Budget();
  ready: Promise<void>; private resolveReady!: () => void; private rejectReady!: (error: Error) => void;
  private phaseTimer?: ReturnType<typeof setTimeout>; private commitTimer?: ReturnType<typeof setTimeout>;
  private committing: Promise<void> | null = null; private snapshot: Snapshot | null = null; private snapshotPromise: Promise<ConfirmedSnapshot> | null = null;
  private unconfirmed = false;
  private abort = new AbortController();
  constructor(repo: Repository, loaded: Opened, nonce: string, mount: HTMLElement, hooks: Hooks) {
    this.repo = repo; this.loaded = loaded; this.hooks = hooks; this.state = loaded.revision.state; this.revision = loaded.instance.headRevision;
    this.ready = new Promise((resolve, reject) => { this.resolveReady = resolve; this.rejectReady = reject; }); void this.ready.catch(() => {});
    const channel = new MessageChannel(); this.port = channel.port1; this.port.onmessage = event => this.receive(event); this.port.onmessageerror = () => this.close('PROTOCOL'); this.port.start();
    this.frame.setAttribute('sandbox', 'allow-scripts'); this.frame.setAttribute('referrerpolicy', 'no-referrer'); this.frame.title = 'Arbeitsblatt bearbeiten';
    const parsed = loaded.parsed;
    const config = literal({ origin: location.origin, measure: !!hooks.measure, manifest: parsed.manifest, mode: parsed.mode,
      action: parsed.mode === 'strict-v1' ? parsed.action : undefined,
      initialStorage: parsed.mode === 'interactive-v1' ? unpackInteractive(this.state).storage : undefined,
      durability: 'committed', readOnly: loaded.instance.status === 'completed' });
    const policy = parsed.mode === 'strict-v1' ? strictChildPolicy(nonce) : `script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src data:`;
    const bootstrap = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${childPolicy}"><meta http-equiv="Content-Security-Policy" content="${policy}"><script nonce="${nonce}">(()=>{const __LAB_CONFIG__=${config};${__RUNNER_SOURCE__}\n})();<\/script>`;
    if (parsed.mode === 'interactive-v1') {
      const document = normalizeInteractive(new TextDecoder('utf-8', { fatal: true }).decode(parsed.sourceBytes), parsed.sourceBytes, nonce, bootstrap);
      this.frame.srcdoc = document.content;
    } else {
      this.frame.srcdoc = `<!doctype html><html><head>${bootstrap}</head><body>${parsed.content}</body></html>`;
    }
    this.frame.onload = () => {
      if (this.phase !== 'await-load') { this.close('NAVIGATION'); return; }
      this.phase = 'await-ready'; this.deadline(3000); this.frame.contentWindow!.postMessage({ v: 1, type: 'INIT', sessionId: this.sessionId }, '*', [channel.port2]);
    };
    this.deadline(5000); mount.append(this.frame);
  }
  private deadline(ms: number) { clearTimeout(this.phaseTimer); this.phaseTimer = setTimeout(() => this.close('TIMEOUT'), ms); }
  private send(type: string, payload: unknown, ports: MessagePort[] = []) {
    if (this.phase === 'closed') return; jsonLimits(payload);
    const data = JSON.stringify({ v: 1, sessionId: this.sessionId, seq: ++this.output, type, payload }); decode(data, [], this.outputBudget); this.port.postMessage(data, ports);
  }
  private receive(event: MessageEvent) {
    try {
      const x = decode(event.data, event.ports, this.inputBudget), p = x.payload; check(x.sessionId === this.sessionId && x.seq === ++this.input, 'PROTOCOL');
      if (x.type === 'DIRTY' && this.hooks.measure && this.phase === 'active' && exact(p, [])) {
        this.unconfirmed = true; this.hooks.saving(); return;
      }
      if (x.type === 'SHEET_SIZE' && this.hooks.measure && this.phase === 'active'
        && exact(p, ['width', 'height', 'single', 'index', 'count', 'gate']) && ['free', 'guided', 'locked'].includes(p.gate) && positive(p.width) && p.width <= 65536
        && positive(p.height) && p.height <= 65536 && typeof p.single === 'boolean'
        && Number.isSafeInteger(p.count) && (p.count === 0 || p.count >= 2 && p.count <= 200)
        && Number.isSafeInteger(p.index) && p.index >= 0 && p.index <= p.count && (!p.index || p.single)) {
        this.hooks.measure(this.frame, p.width, p.height, p.single, p.index, p.count, p.gate, index => {
          if (this.phase !== 'active' || !Number.isSafeInteger(index) || index < 0 || index > p.count) return;
          try { this.send('SHOW_PAGE', { index }); } catch { this.close('PROTOCOL'); }
        });
        return;
      }
      if (x.type === 'CAPTURE_FAILED' && this.loaded.template.adapterId === 'interactive-storage'
        && this.phase === 'active' && !this.committing && exact(p, ['requestId', 'code']) && ['STATE_LIMIT', 'STATE_BUSY'].includes(p.code)
        && (p.requestId === 0 || p.requestId === this.snapshot?.requestId)) {
        if (p.requestId) { const pending = this.snapshot!; clearTimeout(pending.timer); this.snapshot = null; pending.reject(Error(p.code)); }
        this.hooks.failed(p.code); return;
      }
      if (x.type === 'ADAPTER_ERROR' && exact(p, ['code']) && ['UNSUPPORTED_FIELD', 'AMBIGUOUS_ID', 'RESTORE_FAILED', 'SERIALIZE_FAILED'].includes(p.code)) { this.close('ADAPTER_ERROR'); return; }
      if (x.type === 'READY' && this.phase === 'await-ready' && exact(p, ['adapterId', 'adapterVersion']) && p.adapterId === this.loaded.template.adapterId && p.adapterVersion === 1) {
        this.phase = 'await-restore'; this.deadline(3000); this.send('RESTORE_STATE', { requestId: 1, revision: this.revision, adapterId: this.loaded.template.adapterId, adapterVersion: 1, state: this.state }); return;
      }
      if (x.type === 'RESTORED' && this.phase === 'await-restore' && exact(p, ['requestId', 'revision']) && p.requestId === 1 && p.revision === this.revision) {
        clearTimeout(this.phaseTimer); this.phase = 'active'; this.hooks.confirmed(this.revision); this.resolveReady(); return;
      }
      if (x.type === 'STATE_CHANGED' && this.phase === 'active' && !this.committing && exact(p, ['changeId', 'baseRevision', 'state']) && positive(p.changeId) && p.changeId === this.changes + 1 && (!this.snapshot || !this.snapshot.crossed)) {
        this.changes++; if (this.snapshot) this.snapshot.crossed = true; this.startCommit(p, 'STATE', p.changeId); return;
      }
      if (x.type === 'STATE_SNAPSHOT' && this.phase === 'active' && !this.committing && this.snapshot && exact(p, ['requestId', 'baseRevision', 'state']) && p.requestId === this.snapshot.requestId) {
        this.startCommit(p, 'SNAPSHOT', p.requestId); return;
      }
      if (x.type === 'SNAPSHOT_SETTLED' && this.loaded.template.adapterId === 'interactive-storage' && this.phase === 'active' && !this.committing && this.snapshot
        && exact(p, ['requestId', 'revision']) && p.requestId === this.snapshot.requestId && p.revision === this.revision) {
        const pending = this.snapshot; clearTimeout(pending.timer); this.snapshot = null;
        pending.resolve({ revision: this.revision, state: structuredClone(this.state) }); return;
      }
      throw Error('PROTOCOL');
    } catch { this.close('PROTOCOL'); }
  }
  private startCommit(payload: any, kind: 'STATE' | 'SNAPSHOT', id: number) {
    const next = validateState(payload.state, this.loaded.template.adapterManifest);
    if (this.loaded.template.adapterId === 'interactive-storage') unpackInteractive(next);
    this.unconfirmed = false; this.unsaved = next; this.hooks.saving();
    this.commitTimer = setTimeout(() => this.close('TIMEOUT', this.loaded.template.adapterId === 'interactive-storage'), 5000);
    const work = async () => {
      try {
        check(payload.baseRevision === this.revision, 'CONFLICT');
        const result = await this.repo.commit(this.loaded.instance.id, this.loaded.template.id, payload.baseRevision, next, this.loaded.template.adapterManifest, this.abort.signal);
        if (this.phase === 'closed') return; // No ACK after close, even if a transaction completed just before cancellation.
        this.revision = result.revision; this.state = result.state; this.unsaved = null;
        this.send(kind + '_ACCEPTED', { [kind === 'STATE' ? 'changeId' : 'requestId']: id, revision: this.revision, durability: 'committed' });
        if (!this.unconfirmed) this.hooks.confirmed(this.revision);
        if (kind === 'SNAPSHOT' && this.loaded.template.adapterId !== 'interactive-storage') { const pending = this.snapshot; this.snapshot = null; if (pending) { clearTimeout(pending.timer); pending.resolve({ revision: this.revision, state: structuredClone(this.state) }); } }
      } catch (error) {
        if (this.phase === 'closed') return;
        const code = String(error).includes('CONFLICT') ? 'CONFLICT' : String(error).includes('READ_ONLY') ? 'READ_ONLY' : 'STORAGE_ERROR';
        try { this.send(kind + '_REJECTED', { [kind === 'STATE' ? 'changeId' : 'requestId']: id, code }); } catch { /* best effort */ }
        this.close(code);
      } finally { clearTimeout(this.commitTimer); this.committing = null; }
    };
    this.committing = work();
  }
  checkpoint(reason: 'checkpoint' | 'close' | 'export' = 'checkpoint'): Promise<ConfirmedSnapshot> {
    if (this.snapshotPromise) return this.snapshotPromise;
    const run = async () => {
      await this.ready; if (this.committing) await this.committing; check(this.phase === 'active', 'SESSION_CLOSED');
      return new Promise<ConfirmedSnapshot>((resolve, reject) => {
        const requestId = ++this.requests; check(positive(requestId), 'REQUEST_OVERFLOW');
        const interactive = this.loaded.template.adapterId === 'interactive-storage';
        this.snapshot = { requestId, crossed: false, resolve, reject, timer: setTimeout(() => this.close('TIMEOUT', interactive), interactive ? 10000 : 2000) };
        try { this.send('REQUEST_STATE', { requestId, reason }); } catch { this.close('PROTOCOL'); }
      });
    };
    this.snapshotPromise = run().finally(() => { this.snapshotPromise = null; }); return this.snapshotPromise;
  }
  async raster(revision: number): Promise<Raster[]> {
    check(this.phase === 'active' && !this.unconfirmed && this.revision === revision, 'STATE_BUSY');
    const { port1, port2 } = new MessageChannel();
    return new Promise((resolve, reject) => {
      const close = () => {
        clearTimeout(timer);
        this.abort.signal.removeEventListener('abort', failed);
        port1.close(); port2.close();
      };
      const failed = () => { close(); reject(Error('VISUAL_FAILED')); };
      const timer = setTimeout(failed, 15000);
      this.abort.signal.addEventListener('abort', failed, { once: true });
      port1.onmessageerror = failed;
      port1.onmessage = ({ data, ports }) => {
        close();
        try {
          check(this.phase === 'active' && this.revision === revision && !this.unconfirmed && !this.committing, 'STATE_BUSY');
          check(data !== 'SIZE', 'VISUAL_SIZE');
          check(!ports.length && Array.isArray(data) && data.length > 0 && data.length <= MAX_PAGES, 'VISUAL_FAILED');
          let area = 0;
          for (const item of data) {
            check(exact(item, ['width', 'height', 'pixels']) && positive(item.width) && item.width <= 4096
              && positive(item.height) && item.height <= 12000 && item.pixels instanceof ArrayBuffer
              && item.pixels.byteLength === 4 * item.width * item.height, 'VISUAL_FAILED');
            area += item.width * item.height;
            check(area <= MAX_PIXELS, 'VISUAL_SIZE');
          }
          resolve(data);
        } catch (error) { reject(error); }
      };
      try { this.send('RENDER_VIEW', { revision }, [port2]); } catch { failed(); }
    });
  }
  close(code = 'USER_CLOSE', preserveFrame = false) {
    if (this.phase === 'closed') return;
    try { this.send('CLOSE', { code: ['USER_CLOSE', 'REPLACED', 'TIMEOUT', 'PROTOCOL', 'NAVIGATION'].includes(code) ? code : 'PROTOCOL' }); } catch { /* best effort */ }
    this.phase = 'closed'; this.abort.abort(); clearTimeout(this.phaseTimer); clearTimeout(this.commitTimer);
    if (this.snapshot) { clearTimeout(this.snapshot.timer); this.snapshot.reject(Error(code)); this.snapshot = null; }
    this.rejectReady(Error(code)); this.port.onmessage = this.port.onmessageerror = null; this.port.close(); this.frame.onload = null;
    if (preserveFrame) { this.unsaved ??= structuredClone(this.state); this.frame.inert = true; }
    else this.frame.remove();
    if (!['USER_CLOSE', 'REPLACED'].includes(code)) this.hooks.failed(code);
  }
}
