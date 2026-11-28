(function () {
  if (customElements.get('whatsapp-chat')) return;

  const GLYPH = '<svg width="30" height="30" viewBox="0 0 39 39" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M12.9821 10.1115C12.7029 10.7767 11.5862 11.442 10.7486 11.575C10.1902 11.7081 9.35269 11.8411 6.84003 10.7767C3.48981 9.44628 1.39593 6.25317 1.25634 6.12012C1.11674 5.85403 2.13001e-06 4.39053 2.13001e-06 2.92702C2.13001e-06 1.46351 0.83755 0.665231 1.11673 0.399139C1.39592 0.133046 1.8147 1.01506e-06 2.23348 1.01506e-06C2.37307 1.01506e-06 2.51267 1.01506e-06 2.65226 1.01506e-06C2.93144 1.01506e-06 3.21063 -2.02219e-06 3.35022 0.532183C3.62941 1.19741 4.32736 2.66092 4.32736 2.79397C4.46696 2.92702 4.46696 3.19311 4.32736 3.32616C4.18777 3.59225 4.18777 3.59224 3.90858 3.85834C3.76899 3.99138 3.6294 4.12443 3.48981 4.39052C3.35022 4.52357 3.21063 4.78966 3.35022 5.05576C3.48981 5.32185 4.18777 6.38622 5.16491 7.18449C6.42125 8.24886 7.39839 8.51496 7.81717 8.78105C8.09636 8.91409 8.37554 8.9141 8.65472 8.648C8.93391 8.38191 9.21309 7.98277 9.49228 7.58363C9.77146 7.31754 10.0507 7.1845 10.3298 7.31754C10.609 7.45059 12.2841 8.11582 12.5633 8.38191C12.8425 8.51496 13.1217 8.648 13.1217 8.78105C13.1217 8.78105 13.1217 9.44628 12.9821 10.1115Z" transform="translate(12.9597 12.9597)" fill="#FAFAFA"/><path d="M0.196998 23.295L0.131434 23.4862L0.323216 23.4223L5.52771 21.6875C7.4273 22.8471 9.47325 23.4274 11.6637 23.4274C18.134 23.4274 23.4274 18.134 23.4274 11.6637C23.4274 5.19344 18.134 -0.1 11.6637 -0.1C5.19344 -0.1 -0.1 5.19344 -0.1 11.6637C-0.1 13.9996 0.624492 16.3352 1.93021 18.2398L0.196998 23.295ZM5.87658 19.8847L5.84025 19.8665L5.80154 19.8788L2.78138 20.8398L3.73978 17.9646L3.75932 17.906L3.71562 17.8623L3.43104 17.5777C2.27704 15.8437 1.55796 13.8245 1.55796 11.6637C1.55796 6.03288 6.03288 1.55796 11.6637 1.55796C17.2945 1.55796 21.7695 6.03288 21.7695 11.6637C21.7695 17.2945 17.2945 21.7695 11.6637 21.7695C9.64222 21.7695 7.76778 21.1921 6.18227 20.039L6.17557 20.0342L6.16817 20.0305L5.87658 19.8847Z" transform="translate(7.7758 7.77582)" fill="white" stroke="white" stroke-width="0.2"/></svg>';

  const CLOSE = '<svg viewBox="0 0 52 52" width="26" height="26" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="27.1433" height="3.89857" rx="1.94928" transform="translate(18.35 15.6599) scale(0.998038 1.00196) rotate(45)" fill="white"/><rect width="27.1433" height="3.89857" rx="1.94928" transform="translate(37.5056 18.422) scale(0.998038 1.00196) rotate(135)" fill="white"/></svg>';

  class WhatsappChat extends HTMLElement {
    connectedCallback() {
      if (this._built) return;
      this._built = true;

      const phone = this.getAttribute('phone') || '2977440399';
      const name = this.getAttribute('name') || 'AXIOMA';
      const status = this.getAttribute('status') || 'Typically replies within an hour';
      const greeting = this.getAttribute('greeting') || 'Hi there! How can we help you?';

      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = `
        <style>
          :host { all: initial; }
          * { box-sizing: border-box; font-family: Archivo, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
          .wrap { position: fixed; right: clamp(16px, 1.8vw, 28px); bottom: clamp(16px, 1.8vw, 28px); z-index: 2147483000; display: flex; flex-direction: column; align-items: flex-end; gap: 14px; pointer-events: none; }
          .panel { width: min(330px, calc(100vw - 36px)); background: #0A0C11; border: 1px solid rgba(255,255,255,0.14); box-shadow: 0 24px 60px rgba(0,0,0,0.6); opacity: 0; transform: translateY(12px) scale(0.97); transform-origin: bottom right; pointer-events: none; transition: opacity .22s ease, transform .22s ease; }
          .panel[data-open="true"] { opacity: 1; transform: none; pointer-events: auto; }
          .head { display: flex; align-items: center; gap: 12px; padding: 16px 18px; background: #128C4B; }
          .avatar { width: 38px; height: 38px; border-radius: 50%; background: #0E6E3B; display: flex; align-items: center; justify-content: center; flex: none; }
          .avatar svg { width: 22px; height: 22px; }
          .meta { display: block; min-width: 0; }
          .who { display: block; font-size: 15px; font-weight: 600; color: #fff; line-height: 1.2; }
          .status { display: block; font-size: 11.5px; color: rgba(255,255,255,0.78); margin-top: 3px; line-height: 1.3; }
          .body { padding: 20px 18px 18px; background: #0A0C11; }
          .bubble { position: relative; background: #151A24; color: #D3D7DE; font-size: 14px; line-height: 1.6; padding: 13px 15px; max-width: 92%; }
          .bubble::before { content: ""; position: absolute; left: -6px; top: 12px; width: 0; height: 0; border-top: 6px solid transparent; border-bottom: 6px solid transparent; border-right: 6px solid #151A24; }
          .stamp { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 8.5px; letter-spacing: .18em; color: #5E646E; margin: 9px 0 0 2px; }
          form { display: flex; gap: 8px; margin-top: 16px; }
          textarea { flex: 1; min-height: 44px; max-height: 120px; resize: none; background: #06070A; border: 1px solid rgba(255,255,255,0.16); color: #EDEEF0; font-size: 14px; line-height: 1.5; padding: 12px 13px; }
          textarea::placeholder { color: #5E646E; }
          textarea:focus { outline: none; border-color: #49E670; }
          button.send { flex: none; width: 44px; background: #49E670; border: 0; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: filter .2s; }
          button.send:hover { filter: brightness(1.08); }
          button.send svg { width: 19px; height: 19px; }
          .trigger { pointer-events: auto; width: 56px; height: 56px; border-radius: 50%; border: 0; cursor: pointer; display: flex; align-items: center; justify-content: center; background: #49E670; box-shadow: 0 10px 28px rgba(0,0,0,0.5); transition: transform .2s, box-shadow .2s, background .2s; }
          .trigger:hover { transform: scale(1.06); box-shadow: 0 14px 34px rgba(0,0,0,0.6); }
          .trigger[data-open="true"] { background: #A886CD; }
          .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
          @media (prefers-reduced-motion: reduce) { .panel, .trigger { transition: none; } }
        </style>
        <div class="wrap">
          <div class="panel" part="panel" data-open="false" role="dialog" aria-label="WhatsApp chat">
            <div class="head">
              <span class="avatar">${GLYPH}</span>
              <span class="meta">
                <span class="who">${name}</span>
                <span class="status">${status}</span>
              </span>
            </div>
            <div class="body">
              <div class="bubble">${greeting}</div>
              <div class="stamp">VIA WHATSAPP</div>
              <form>
                <textarea placeholder="Write a message…" aria-label="Message"></textarea>
                <button class="send" type="submit" aria-label="Send on WhatsApp">
                  <svg viewBox="0 0 24 24" fill="#04140A" xmlns="http://www.w3.org/2000/svg"><path d="M2.01 21 23 12 2.01 3 2 10l15 2-15 2z"/></svg>
                </button>
              </form>
            </div>
          </div>
          <button class="trigger" type="button" data-open="false" aria-expanded="false" title="Contact Us">
            <span class="icon">${GLYPH}</span>
            <span class="sr">Open WhatsApp chat</span>
          </button>
        </div>
      `;

      const panel = root.querySelector('.panel');
      const trigger = root.querySelector('.trigger');
      const icon = root.querySelector('.icon');
      const form = root.querySelector('form');
      const field = root.querySelector('textarea');

      const setOpen = (open) => {
        panel.dataset.open = String(open);
        trigger.dataset.open = String(open);
        trigger.setAttribute('aria-expanded', String(open));
        trigger.title = open ? 'Close' : 'Contact Us';
        icon.innerHTML = open ? CLOSE : GLYPH;
        if (open) setTimeout(() => field.focus(), 180);
      };

      trigger.addEventListener('click', () => setOpen(panel.dataset.open !== 'true'));

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = field.value.trim() || "Hi AXIOMA, I'd like to talk.";
        window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
        field.value = '';
        setOpen(false);
      });

      field.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && panel.dataset.open === 'true') setOpen(false);
      });
    }
  }

  customElements.define('whatsapp-chat', WhatsappChat);
})();
