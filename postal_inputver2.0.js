<!-- 例：/js/fb-zipcode-autofill.js としてホストしてURL指定 -->
<script>
/**
 * FormBridge 郵便番号→住所 自動入力
 * - ZipCloud API https://zipcloud.ibsnet.co.jp/api/search
 * - 4分割（都道府県／市区町村／番地／建物名）に対応
 * - 建物名はAPIでは取得できないため空のまま（利用者が入力）
 * - FormBridgeの「フィールドコード」で要素を特定
 */
(function () {
  // === 設定：FormBridgeのフィールドコード ===
  const F = {
    zipcode:  'zip',       // 郵便番号
    pref:     'pref',      // 都道府県
    city:     'city',      // 市区町村
    street:   'street',    // 番地（町域名 + 以降は手入力）
    building: 'building'   // 建物名
  };

  // ===== ユーティリティ（FBの入力要素取得）=====
  const qByField = (code) => document.querySelector(`[name="${code}"], [data-fb-field-code="${code}"]`) || null;

  // ===== デバウンス =====
  const debounce = (fn, d=300) => {
    let t; return (...args) => { clearTimeout(t); t=setTimeout(()=>fn(...args), d); };
  };

  // ===== 住所セット =====
  const setAddress = ({address1, address2, address3}) => {
    const prefEl = qByField(F.pref);
    const cityEl = qByField(F.city);
    const streetEl = qByField(F.street);
    if (prefEl)   prefEl.value   = address1 || '';
    if (cityEl)   cityEl.value   = address2 || '';
    if (streetEl) streetEl.value = [address3].filter(Boolean).join('') || '';
    // 建物名はAPIから取得不可。空のままにしておく。
    const bldEl = qByField(F.building);
    if (bldEl && !bldEl.value) bldEl.value = '';
  };

  // ===== 検索処理 =====
  const fetchByZip = async (zip) => {
    const res = await fetch(`https://zipcloud.ibsnet.co.jp/api/search?zipcode=${encodeURIComponent(zip)}`, {
      mode: 'cors',
      cache: 'no-cache',
    });
    const json = await res.json();
    if (json.status !== 200 || !json.results || !json.results.length) {
      throw new Error(json.message || '該当する住所が見つかりません。');
    }
    // 複数候補が返る場合は先頭を採用（必要なら候補UIを足す）
    const r = json.results[0];
    return { address1: r.address1, address2: r.address2, address3: r.address3 };
  };

  // ===== 郵便番号入力イベント =====
  const init = () => {
    const zipEl = qByField(F.zipcode);
    if (!zipEl) return;

    const handler = debounce(async () => {
      let raw = (zipEl.value || '').replace(/[^\d]/g, ''); // 数字以外を除去
      if (raw.length !== 7) return; // 7桁になったら検索
      try {
        const data = await fetchByZip(raw);
        setAddress(data);
      } catch (e) {
        // 見つからない等：住所フィールドをクリア
        setAddress({address1:'', address2:'', address3:''});
        // 必要ならエラーメッセージを表示
        // console.warn(e.message);
      }
    }, 350);

    // 入力時・フォーカスアウト時に動作
    ['input', 'change', 'blur'].forEach(evt => zipEl.addEventListener(evt, handler));
  };

  // DOM準備後に初期化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
</script>
