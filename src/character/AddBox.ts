// 사진과 이름을 받아 새 캐릭터를 만드는 창.
// 캔버스에는 글자판도 한글 조합도 파일 고르기도 없으므로 이 창만 DOM 으로 띄운다. 닫으면 지운다.
// 사진은 이 기기 안에서 줄여 저장할 뿐 어디에도 보내지 않는다.
import { NAME_MAX, cleanName } from './roster';

/** 저장하는 그림의 한 변(px). */
const SIZE = 256;
const ZOOM_MAX = 4;
const CSS = `
.addbox{position:fixed;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;background:rgba(4,20,16,.78);touch-action:manipulation;
  padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));
  font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;color:#20233f}
.addbox form{width:min(340px,100%);max-height:100%;overflow:auto;background:#f4efe2;border-radius:18px;border-bottom:6px solid #b9ad8c;padding:16px;display:grid;gap:10px;justify-items:center}
.addbox h2{font-size:20px;font-weight:900}
.addbox canvas{display:block;position:static;width:min(180px,42vh);height:auto;aspect-ratio:1;border-radius:50%;background:#dcd5c0;touch-action:none;cursor:grab;outline-offset:3px}
.addbox p{white-space:pre-line;font-size:13px;line-height:1.45;text-align:center;color:#4a4f6b}
.addbox p.bad{color:#b3261e;font-weight:700}
.addbox input[type=range]{width:180px;accent-color:#17745d}
.addbox input[type=text]{width:100%;min-height:46px;font:inherit;font-size:17px;padding:8px 12px;border:2px solid #b9ad8c;border-radius:10px;background:#fff;color:inherit;user-select:text;-webkit-user-select:text}
.addbox button{min-height:46px;font:inherit;font-size:16px;font-weight:800;border:0;border-radius:12px;padding:0 16px;background:#dcd5c0;color:inherit;cursor:pointer}
.addbox button.main{background:#ffd23c}
.addbox button:disabled{opacity:.45}
.addbox :focus-visible{outline:3px solid #17745d}
.addbox .row{display:flex;gap:10px;width:100%}.addbox .row button{flex:1}
.addbox input[type=file]{display:none}
@media (max-height:480px) and (min-width:520px){
  .addbox form{width:min(600px,100%);grid-template-columns:180px 1fr;padding:12px 16px;gap:8px 18px}
  .addbox form>*{grid-column:2}
  .addbox .photo{grid-column:1;grid-row:1/span 5}
}
.addbox .photo{display:grid;gap:8px;justify-items:center}`;

export interface NewCharacter { name: string; picture: string }

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Node[]): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

export class AddBox {
  private root: HTMLElement | null = null;
  private done: ((c: NewCharacter | null) => void) | null = null;

  get isOpen(): boolean { return this.root !== null; }

  /** done 은 만든 것을 받는다. 그만두면 null. */
  open(done: (c: NewCharacter | null) => void): void {
    if (this.root) return;
    this.done = done;

    let photo: HTMLImageElement | null = null;
    // 사진의 가운데에서 벗어난 만큼(사진의 화소)과 키운 배율
    let dx = 0, dy = 0, zoom = 1;

    const view = make('canvas', { width: SIZE, height: SIZE });
    view.setAttribute('role', 'img');
    view.setAttribute('aria-label', '사진 미리 보기');
    const file = make('input', { type: 'file', accept: 'image/*' });
    const choose = make('button', { type: 'button', textContent: '사진 고르기' });
    const slider = make('input', { type: 'range', min: '1', max: String(ZOOM_MAX), step: '0.01', value: '1', disabled: true });
    slider.setAttribute('aria-label', '사진 크기');
    const name = make('input', { type: 'text', placeholder: `이름 (${NAME_MAX}자까지)`, autocomplete: 'off', spellcheck: false });
    name.setAttribute('aria-label', '이름');
    name.setAttribute('enterkeyhint', 'done');
    const note = make('p', { textContent: '사진은 이 기기에만 저장돼요.' });
    note.setAttribute('aria-live', 'polite');
    const cancel = make('button', { type: 'button', textContent: '취소' });
    const ok = make('button', { type: 'submit', textContent: '추가', className: 'main', disabled: true });
    const form = make('form', { noValidate: true },
      make('h2', { textContent: '캐릭터 추가' }), make('div', { className: 'photo' }, view, slider), choose, file, name, note, make('div', { className: 'row' }, cancel, ok));
    const root = make('div', { className: 'addbox' }, make('style', { textContent: CSS }), form);
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', '캐릭터 추가');

    const ctx = view.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    const say = (text: string, bad = false): void => { note.textContent = text; note.className = bad ? 'bad' : ''; };
    const paint = (): void => {
      ctx.clearRect(0, 0, SIZE, SIZE);
      if (photo) {
        const side = Math.min(photo.naturalWidth, photo.naturalHeight) / zoom;
        const mx = (photo.naturalWidth - side) / 2, my = (photo.naturalHeight - side) / 2;
        dx = Math.max(-mx, Math.min(mx, dx));
        dy = Math.max(-my, Math.min(my, dy));
        ctx.fillStyle = '#fff'; // a see-through picture gets a white ground
        ctx.fillRect(0, 0, SIZE, SIZE);
        ctx.drawImage(photo, mx + dx, my + dy, side, side, 0, 0, SIZE, SIZE);
      }
      ok.disabled = !photo || !cleanName(name.value);
    };

    choose.onclick = () => file.click();
    file.onchange = () => {
      const f = file.files?.[0];
      file.value = ''; // picking the same file again must count
      if (!f) return;
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        photo = img;
        dx = dy = 0;
        zoom = 1;
        slider.value = '1';
        slider.disabled = false;
        say('사진을 끌어 얼굴을 가운데로 맞추세요.\n사진은 이 기기에만 저장돼요.');
        paint();
      };
      img.onerror = () => { URL.revokeObjectURL(url); say('이 파일은 그림으로 읽을 수 없어요.', true); };
      img.src = url;
    };
    slider.oninput = () => { zoom = Number(slider.value); paint(); };

    let held: { id: number; x: number; y: number } | null = null;
    view.onpointerdown = (e) => {
      if (!photo) { file.click(); return; }
      held = { id: e.pointerId, x: e.clientX, y: e.clientY };
      view.setPointerCapture(e.pointerId);
    };
    view.onpointermove = (e) => {
      if (!photo || held?.id !== e.pointerId) return;
      const k = Math.min(photo.naturalWidth, photo.naturalHeight) / zoom / view.clientWidth;
      dx -= (e.clientX - held.x) * k;
      dy -= (e.clientY - held.y) * k;
      held = { id: e.pointerId, x: e.clientX, y: e.clientY };
      paint();
    };
    view.onpointerup = view.onpointercancel = () => { held = null; };

    name.oninput = paint;
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!photo || !cleanName(name.value)) { say(photo ? '이름을 적어 주세요.' : '사진을 먼저 골라 주세요.', true); return; }
      // A browser that cannot write WebP gives a PNG, which is stored just the same
      this.finish({ name: cleanName(name.value), picture: view.toDataURL('image/webp', 0.88) });
    };
    cancel.onclick = () => this.cancel();
    root.onkeydown = (e) => {
      e.stopPropagation(); // the game's keys must not hear the typing
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); this.cancel(); }
    };

    this.root = root;
    document.body.append(root);
    paint();
    choose.focus({ preventScroll: true });
  }

  /** 열려 있었으면 닫고 true. */
  cancel(): boolean {
    if (!this.root) return false;
    this.finish(null);
    return true;
  }

  private finish(result: NewCharacter | null): void {
    this.root?.remove();
    this.root = null;
    const done = this.done;
    this.done = null;
    done?.(result);
  }
}
