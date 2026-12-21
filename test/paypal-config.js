// CatTaro 付款設定（Stripe）
//
// 流程：Unity → paypal.js → Cloudflare Worker /stripe-buy → Stripe Checkout（全頁付款）
// 付完 Stripe 轉返遊戲頁 ?stripe=1&session_id=… → Worker /stripe-verify → 發金幣
//
// 只需要 apiBase（Worker URL）。Stripe secret key 只放 Worker 環境變數（wrangler secret），
// 唔可以放喺呢個檔（呢個檔會公開派出去）。Stripe Publishable key 唔使（Checkout 係全頁 redirect）。
// 未設 STRIPE_SECRET 之前，商店撳購買會收到 error="missing_stripe_secret"。

window.CATTARO_PAYPAL = {
  apiBase: "https://cattaro-paypal.hoihoifoo.workers.dev",
  currency: "HKD"
};
