<script>
/**
 * FormBridge 郵便番号→住所 自動入力（堅牢版）
 * フィールドコード: 郵便番号 / 都道府県 / 市区町村 / 番地 / 建物名（すべて 文字列(1行)）
 * 改善点:
 * - フィールド特定を強化（name, data属性, ラベル紐付け、フォールバック）
 * - 描画完了待ち (MutationObserver)
 * - 値反映時に input/change イベントを発火（FB側の双方向バインド対策）
 * - コンソールログ（デバッグ用）
 */
(function () {
  const CFG = {
    zipcode:  '郵便番号',
    pref:     '都道府県',
    city:     '市区町村',
    street:   '番地',
    building: '建物名',
    enableAutoHyphen: true,
    debug: true,              // デバッグログを出したくなければ false
    zipApiTimeoutMs: 6000,
    observerTimeoutMs: 15000, // 15秒で監視打ち切り
  };

  const log = (...args) => { if (CFG.debug) console.log('[FB-ZIP]', ...args); };

  // === 候補セレクタを総当たりで探す ===
  const selCandidates = (code) => [
    `[name="${CSS.escape(code)}"]`,
    `[data-fb-field-code="${CSS.escape(code)}"]`,
    `[data-kintone-field-code="${CSS.escape(code)}"]`,
    // label[for] 経由
    `label[for]`,
    // 予備（誤爆回避のため後方）
    `input[aria-label="${CSS.escape(code)}"]`,
    `input[placeholder="${CSS.escape(code)}"]`,
    `input[name*="${CSS.escape(code)}"]`
  ];

  // labelテキストから近傍のinputを推定
  function findByLabelText(code) {
    const labels = Array.from(document.querySelectorAll('label'));
    const target = labels.find(l => (l.textContent || '').trim() === code);
    if (!target) return null;
    if (target.htmlFor) {
      const el = document.getElementById(target.htmlFor);
      if (el) return el;
    }
    // labelの次兄弟などを探索
    const input = target.querySelector('input,textarea,select') ||
                  target.parentElement?.querySelector('input,textarea,select');
    return input || null;
  }

  function findFieldEl(code) {
    // 1) 代表的なdata/name属性
    for (const s of selCandidates(code)) {
      const el = document.querySelector(s);
      if (el && el.tagName) {
        if (s === 'label[for]') continue; // ラベルはここではスキップ
        return el;
      }
    }
    // 2) ラベルテキストから推定
    const byLabel = findByLabelText(code);
    if (byLabel) return byLabel;

    return null;
  }

  // 値設定 + イベント発火（FB側連動のため）
  function setValue(el, v) {
    if (!el) return;
    el.value = v ?? '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // 自動ハイフン
  function autoHyphen(el) {
    const raw = (el.value || '').replace(/[^\d]/g, '');
    if (raw.length >= 4) {
      el.value = `${raw.slice(0,3)}-${raw.slice(3,7)}`;
    } else {
      el.value = raw;
    }
  }

  // Fetch(ZipCloud) with timeout
  function fetchWithTimeout(url, ms) {
    const ctrl = new AbortController();
    const id = setTimeout(() => ctrl.abort(), ms);
    return fetch(url, { signal: ctrl.signal, mode: 'cors', cache: 'no-cache' })
      .finally(() => clearTimeout(id));
  }

  async function searchZip(zip7) {
    const url = `https://zipcloud.ibsnet.co.jp/api/search?zipcode=${encodeURIComponent(zip7)}`;
    const res = await fetchWithTimeout(url, CFG.zipApiTimeoutMs);
    const json = await res.json();
    if (json.status !== 200 || !json.results || !json.results.length) {
      throw new Error(json.message || '住所が見つかりません');
    }
    const r = json.results[0];
    return { address1: r.address1, address2: r.address2, address3: r.address3 };
  }

  function attach(zipEl, prefEl, cityEl, streetEl, bldEl) {
    const handler = async () => {
      if (CFG.enableAutoHyphen) autoHyphen(zipEl);
      const digits = (zipEl.value || '').replace(/[^\d]/g, '');
      if (digits.length !== 7) return;
      try {
        const { address1, address2, address3 } = await searchZip(digits);
        log('resolved:', address1, address2, address3);
        setValue(prefEl, address1 || '');
        setValue(cityEl, address2 || '');
        setValue(streetEl, address3 || '');   // 町域まで。丁目以降は手入力
        if (bldEl && !bldEl.value) setValue(bldEl, ''); // 建物名は手入力想定
      } catch (e) {
        log('zip search error:', e.message || e);
        setValue(prefEl, '');
        setValue(cityEl, '');
        setValue(streetEl, '');
      }
    };
    ['input','change','blur'].forEach(evt => zipEl.addEventListener(evt, handler));
    log('handlers attached');
  }

  // ====== フィールド出現を待つ ======
  function waitAndInit() {
    const deadline = Date.now() + CFG.observerTimeoutMs;

    const tryInit = () => {
      const zipEl   = findFieldEl(CFG.zipcode);
      const prefEl  = findFieldEl(CFG.pref);
      const cityEl  = findFieldEl(CFG.city);
      const streetEl= findFieldEl(CFG.street);
      const bldEl   = findFieldEl(CFG.building);

      if (zipEl && prefEl && cityEl && streetEl) {
        log('fields found:', {zipEl, prefEl, cityEl, streetEl, bldEl});
        attach(zipEl, prefEl, cityEl, streetEl, bldEl);
        return true;
      }
      return false;
    };

    if (tryInit()) return;

    const obs = new MutationObserver(() => {
      if (tryInit()) {
        obs.disconnect();
      } else if (Date.now() > deadline) {
        obs.disconnect();
        log('timeout: fields not found. セレクタ不一致の可能性があります。');
      }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitAndInit);
  } else {
    waitAndInit();
  }
})();
</script>
