<!-- fb-zipcode-autofill.js としてホストし、FormBridgeにURL登録して使います -->
<script>
/**
 * FormBridge 郵便番号→住所 自動入力（ZipCloud API）
 * - フィールドコード:
 *   郵便番号 / 都道府県 / 市区町村 / 番地 / 建物名
 * - 仕様:
 *   郵便番号が7桁になったら検索し、都道府県=address1、市区町村=address2、番地=address3（町域まで）を自動反映。
 *   建物名はAPIから取得できないため空のまま（利用者が入力）。
 * - すべて「文字列（1行）」想定。
 */
(function () {
  // ===== 設定（あなたのフィールドコードをそのまま使用）=====
  const F = {
    zipcode:  '郵便番号',
    pref:     '都道府県',
    city:     '市区町村',
    street:   '番地',
    building: '建物名'
  };

  // ===== ユーティリティ =====
  const getFieldEl = (code) =>
    document.querySelector(`[name="${CSS.escape(code)}"], [data-fb-field-code="${CSS.escape(code)}"]`);

  // 連続入力の呼び出しを間引く
  const debounce = (fn, wait = 300) => {
    let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
  };

  // Fetchにタイムアウトを付与
  const fetchWithTimeout = (url, ms = 6000) => {
    const ctrl = new AbortController();
    const id = setTimeout(() => ctrl.abort(), ms);
    return fetch(url, { signal: ctrl.signal, mode: 'cors', cache: 'no-cache' })
      .finally(() => clearTimeout(id));
  };

  // 住所反映
  const setAddress = ({ address1 = '', address2 = '', address3 = '' }) => {
    const prefEl   = getFieldEl(F.pref);
    const cityEl   = getFieldEl(F.city);
    const streetEl = getFieldEl(F.street);
    const bldEl    = getFieldEl(F.building);

    if (prefEl)   prefEl.value   = address1;
    if (cityEl)   cityEl.value   = address2;
    if (streetEl) streetEl.value = address3;  // 町域名。丁目・番地以降は利用者が追記
    if (bldEl && !bldEl.value)   bldEl.value = ''; // 建物名は常に手入力
  };

  // 郵便番号の自動ハイフン整形（3-4）※任意
  const autoHyphen = (el) => {
    const raw = (el.value || '').replace(/[^\d]/g, '');
    if (raw.length >= 4) {
      el.value = `${raw.slice(0,3)}-${raw.slice(3,7)}`;
    } else {
      el.value = raw;
    }
  };

  // Zip検索
  const searchByZip = async (rawZip) => {
    const zip7 = (rawZip || '').replace(/[^\d]/g, '');
    if (zip7.length !== 7) return null;

    const url = `https://zipcloud.ibsnet.co.jp/api/search?zipcode=${encodeURIComponent(zip7)}`;
    const res = await fetchWithTimeout(url, 6000);
    const json = await res.json();

    if (json.status !== 200 || !json.results || !json.results.length) {
      throw new Error(json.message || '住所が見つかりません');
    }
    const r = json.results[0];
    return { address1: r.address1, address2: r.address2, address3: r.address3 };
  };

  // 初期化
  const init = () => {
    const zipEl = getFieldEl(F.zipcode);
    if (!zipEl) return;

    // 入力に追随（デバウンス）
    const handler = debounce(async () => {
      const value = zipEl.value || '';
      // 任意: 入力の見た目を3-4形式に整える
      autoHyphen(zipEl);

      const digits = value.replace(/[^\d]/g, '');
      if (digits.length !== 7) return;

      try {
        const data = await searchByZip(value);
        if (data) {
          setAddress(data);
        }
      } catch (e) {
        // 見つからない/タイムアウト時はクリア
        setAddress({ address1: '', address2: '', address3: '' });
        // 必要に応じてエラーメッセージ表示を追加可能
        // console.warn(e);
      }
    }, 350);

    ['input', 'change', 'blur'].forEach(evt => zipEl.addEventListener(evt, handler));
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
</script>
