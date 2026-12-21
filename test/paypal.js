/* CatTaro Stripe 前端（Unity WebGL 用）
 * 由 Unity 嘅 CatTaroPayPal.jslib 呼叫 window.CatTaroPayPal.open(packJson)
 * 流程：Worker /stripe-buy（Stripe Checkout Session，港元）→ 轉去 Stripe 全頁付款（信用卡／Apple Pay／Google Pay）
 *       → 付完轉返遊戲頁 ?stripe=1&session_id=… → Worker /stripe-verify → SendMessage 返 Unity 發金幣
 * 要喺 paypal-config.js 填 apiBase（Worker URL）。Stripe secret 只放 Worker，前端唔使 key。
 */
(function () {
  var busy = false;

  function cfg() { return window.CATTARO_PAYPAL || {}; }
  function api() { return String(cfg().apiBase || "").replace(/\/$/, ""); }

  function send(payload) {
    var msg = JSON.stringify(payload);
    try {
      if (window.unityInstance && window.unityInstance.SendMessage) {
        window.unityInstance.SendMessage("CatPayPalHost", "OnPayPalResult", msg);
      } else if (typeof window.SendMessage === "function") {
        window.SendMessage("CatPayPalHost", "OnPayPalResult", msg);
      } else {
        console.warn("[Stripe] no Unity bridge", msg);
      }
    } catch (e) {
      console.warn("[Stripe] SendMessage failed", e);
    }
  }

  function toast(text) {
    try {
      var el = document.getElementById("cat-pay-toast");
      if (!el) {
        el = document.createElement("div");
        el.id = "cat-pay-toast";
        el.style.cssText = [
          "position:fixed", "left:50%", "bottom:22%", "transform:translateX(-50%)",
          "z-index:9999", "background:rgba(24,14,6,.92)", "color:#ffe9c2",
          "padding:14px 22px", "border-radius:999px", "font-size:15px",
          "font-weight:700", "font-family:-apple-system,\"PingFang TC\",sans-serif",
          "box-shadow:0 10px 30px rgba(0,0,0,.4)", "max-width:86vw", "text-align:center",
        ].join(";");
        document.body.appendChild(el);
      }
      el.textContent = text;
      el.style.display = "block";
    } catch (e) { }
  }

  function hideToast() {
    try {
      var el = document.getElementById("cat-pay-toast");
      if (el) el.style.display = "none";
    } catch (e) { }
  }

  function showPaidPopup(coins) {
    try {
      var old = document.getElementById("cat-paid-overlay");
      if (old) old.parentNode.removeChild(old);

      var ov = document.createElement("div");
      ov.id = "cat-paid-overlay";
      ov.style.cssText = [
        "position:fixed", "inset:0", "z-index:10000", "display:flex",
        "align-items:center", "justify-content:center",
        "background:rgba(20,10,4,.72)", "padding:24px", "box-sizing:border-box",
        "font-family:-apple-system,\"PingFang TC\",\"Microsoft JhengHei\",sans-serif",
      ].join(";");

      var card = document.createElement("div");
      card.style.cssText = [
        "width:min(360px,92vw)", "background:#fff8ec", "border-radius:24px",
        "padding:26px 24px 20px", "box-shadow:0 18px 50px rgba(0,0,0,.45)",
        "text-align:center", "box-sizing:border-box",
      ].join(";");

      var emoji = document.createElement("div");
      emoji.textContent = "🎉";
      emoji.style.cssText = "font-size:46px;line-height:1;margin-bottom:10px";

      var title = document.createElement("div");
      title.textContent = "付款成功";
      title.style.cssText = "font-size:22px;font-weight:800;color:#3a2410;margin-bottom:6px";

      var msg = document.createElement("div");
      msg.textContent = "已收到付款，已增加 " + coins + " 個金幣！";
      msg.style.cssText = "font-size:16px;line-height:1.5;color:#6b4a26;font-weight:700";

      var msgEn = document.createElement("div");
      msgEn.textContent = "Payment received — " + coins + " coins have been added.";
      msgEn.style.cssText = "font-size:13px;color:#9a7a52;margin-top:4px";

      var btn = document.createElement("button");
      btn.textContent = "好 · OK";
      btn.style.cssText = [
        "margin-top:18px", "width:100%", "padding:14px", "border:none",
        "border-radius:999px", "background:linear-gradient(180deg,#5cb068,#3f8f4f)",
        "color:#fff", "font-size:17px", "font-weight:800",
        "box-shadow:0 8px 18px rgba(63,143,79,.28)",
      ].join(";");
      btn.addEventListener("click", function () { ov.parentNode && ov.parentNode.removeChild(ov); });

      card.appendChild(emoji);
      card.appendChild(title);
      card.appendChild(msg);
      card.appendChild(msgEn);
      card.appendChild(btn);
      ov.appendChild(card);
      document.body.appendChild(ov);
    } catch (e) { console.warn("[Stripe] popup failed", e); }
  }

  function waitUnityThenSend(payload, tries) {
    tries = tries || 0;
    if (window.unityInstance && window.unityInstance.SendMessage) {
      send(payload);
      return;
    }
    if (tries > 240) { console.warn("[Stripe] Unity never ready", payload); return; }
    setTimeout(function () { waitUnityThenSend(payload, tries + 1); }, 250);
  }

  function open(packJson) {
    var pack;
    try { pack = JSON.parse(packJson); } catch (e) { send({ ok: false, error: "bad_pack" }); return; }
    if (busy) return;

    if (!api()) { send({ ok: false, error: "not_configured" }); return; }

    busy = true;
    toast("轉去安全付款頁…");
    var returnUrl = window.location.origin + window.location.pathname;
    fetch(api() + "/stripe-buy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ packId: pack.packId, returnUrl: returnUrl }),
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.ok && d.url) {
        try { sessionStorage.setItem("cat_stripe_pending", JSON.stringify({ packId: pack.packId, at: Date.now() })); } catch (e) { }
        window.location.href = d.url;
        return;
      }
      busy = false;
      hideToast();
      send({ ok: false, error: (d && d.error) || "create_failed" });
    }).catch(function (e) {
      busy = false;
      hideToast();
      send({ ok: false, error: String((e && e.message) || e) });
    });
  }

  // ---- 由 Stripe 轉返嚟：?stripe=1&session_id=… ----
  (function resume() {
    var q;
    try { q = new URLSearchParams(window.location.search); } catch (e) { return; }
    var flag = q.get("stripe");
    var sid = q.get("session_id");
    if (!flag) return;

    try { window.history.replaceState(null, "", window.location.pathname); } catch (e) { }

    if (flag === "0" || !sid) {
      waitUnityThenSend({ ok: false, error: "cancel" });
      return;
    }
    if (!api()) { waitUnityThenSend({ ok: false, error: "not_configured" }); return; }

    toast("確認付款中…");
    fetch(api() + "/stripe-verify?session_id=" + encodeURIComponent(sid))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok && d.coins > 0) {
          hideToast();
          showPaidPopup(d.coins);
          // already = 之前 reload 已經發過金幣；唔再 SendMessage（防重複加）
          if (!d.already) {
            waitUnityThenSend({ ok: true, coins: d.coins, orderId: sid, status: "COMPLETED" });
          }
        } else if (d && d.ok) {
          hideToast();
        } else {
          hideToast();
          waitUnityThenSend({ ok: false, error: (d && d.error) || "capture_failed" });
        }
      }).catch(function (e) {
        hideToast();
        waitUnityThenSend({ ok: false, error: String((e && e.message) || e) });
      });
  })();

  window.CatTaroPayPal = { open: open, close: function () { busy = false; }, isOpen: function () { return false; } };
})();
