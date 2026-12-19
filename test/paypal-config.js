// CatTaro PayPal 設定（Sandbox 骨架）
//
// 1) clientId：去 https://developer.paypal.com → Apps & Credentials
//    - 測試：揀「Sandbox」→ 建立 app → 複製 Client ID
//    - 正式：揀「Live」→ 複製 Client ID
// 2) apiBase：你部署好 paypal-worker 之後嘅 Worker URL
//    例如 "https://cattaro-paypal.YOUR-SUBDOMAIN.workers.dev"
// 3) 未填之前，遊戲商店撳購買會收到 error="not_configured"。
//
// 注意：Secret 唔可以放喺呢個檔（呢個檔會公開派出去）；Secret 只放 Worker 環境變數。

window.CATTARO_PAYPAL = {
  clientId: "BAAuiSZ62JSN5RGELnXWOxvrbiOqMsbtApYg9uhao7D6IhfCxYDzItxBKKI3tRjt3CnbkyI7Qm-NhqPztY",
  apiBase: "https://cattaro-paypal.hoihoifoo.workers.dev",
  currency: "USD",

  // true = 沙盒測試（付款視窗會顯示「測試模式，唔會扣款」）；轉 live 時改 false
  sandbox: true,

  // 未有 Worker 之前可以暫時用「前端開單」模式（Sandbox 試玩用；金額由前端定，唔安全，正式收錢一定要開 Worker）
  allowClientSide: false
};
