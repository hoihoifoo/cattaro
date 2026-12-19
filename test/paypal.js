/* CatTaro PayPal 前端（Unity WebGL 用）
 * 由 Unity 嘅 CatTaroPayPal.jslib 呼叫 window.CatTaroPayPal.open(packJson)
 * 流程：Worker /create-order → PayPal 授權 → Worker /capture-order（驗金額）→ SendMessage 返 Unity
 * 要喺 paypal-config.js 填 clientId（PayPal Developer app）同 apiBase（Worker URL）。
 */
(function () {
  var overlay = null;
  var hostEl = null;
  var msgEl = null;
  var sdkPromise = null;
  var busy = false;

  function cfg() { return window.CATTARO_PAYPAL || {}; }

  function send(payload) {
    var msg = JSON.stringify(payload);
    try {
      if (window.unityInstance && window.unityInstance.SendMessage) {
        window.unityInstance.SendMessage("CatPayPalHost", "OnPayPalResult", msg);
      } else if (typeof window.SendMessage === "function") {
        window.SendMessage("CatPayPalHost", "OnPayPalResult", msg);
      } else {
        console.warn("[PayPal] no Unity bridge", msg);
      }
    } catch (e) {
      console.warn("[PayPal] SendMessage failed", e);
    }
  }

  function ensureDom() {
    if (overlay) return;
    overlay = document.createElement("div");
    overlay.id = "cat-paypal-overlay";
    overlay.style.cssText = [
      "position:fixed", "inset:0", "z-index:9999", "display:none",
      "align-items:center", "justify-content:center",
      "background:rgba(20,10,4,.72)", "backdrop-filter:blur(3px)",
      "-webkit-backdrop-filter:blur(3px)",
      "font-family:-apple-system,\"PingFang TC\",\"Microsoft JhengHei\",sans-serif",
      "padding:24px", "box-sizing:border-box",
    ].join(";");

    var card = document.createElement("div");
    card.style.cssText = [
      "width:min(360px,92vw)", "background:#fff8ec", "border-radius:24px",
      "padding:22px 22px 16px", "box-shadow:0 18px 50px rgba(0,0,0,.45)",
      "text-align:center", "box-sizing:border-box",
    ].join(";");

    var title = document.createElement("div");
    title.textContent = "用 PayPal 付款";
    title.style.cssText = "font-size:20px;font-weight:800;color:#3a2410;margin-bottom:4px";

    var sub = document.createElement("div");
    sub.id = "cat-paypal-sub";
    sub.style.cssText = "font-size:14px;color:#8a6a45;margin-bottom:14px";

    hostEl = document.createElement("div");
    hostEl.id = "cat-paypal-host";
    hostEl.style.cssText = "min-height:48px";

    msgEl = document.createElement("div");
    msgEl.style.cssText = "font-size:13px;color:#b0453a;min-height:18px;margin-top:8px;word-break:break-word";

    var cancel = document.createElement("button");
    cancel.textContent = "取消";
    cancel.style.cssText = [
      "margin-top:10px", "width:100%", "padding:12px", "border:none", "border-radius:999px",
      "background:#efe2cc", "color:#5a4126", "font-size:15px", "font-weight:700",
    ].join(";");
    cancel.addEventListener("click", function () {
      close();
      send({ ok: false, error: "cancel" });
    });

    card.appendChild(title);
    card.appendChild(sub);
    card.appendChild(hostEl);
    card.appendChild(msgEl);
    card.appendChild(cancel);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  }

  function show(subtitle) {
    ensureDom();
    var c = cfg();
    document.getElementById("cat-paypal-sub").textContent =
      (subtitle || "") + (c.sandbox ? "　·　沙盒測試，唔會扣款" : "");
    msgEl.textContent = "";
    overlay.style.display = "flex";
  }

  function close() {
    if (overlay) overlay.style.display = "none";
    busy = false;
  }

  function fail(code, detail) {
    if (msgEl) msgEl.textContent = "付款未完成（" + code + "）";
    console.warn("[PayPal]", code, detail || "");
  }

  function loadSdk(clientId) {
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise(function (resolve, reject) {
      if (window.paypal && window.paypal.Buttons) { resolve(window.paypal); return; }
      var s = document.createElement("script");
      var q = "?client-id=" + encodeURIComponent(clientId) +
              "&currency=" + encodeURIComponent(cfg().currency || "USD") +
              "&intent=capture&components=buttons";
      s.src = "https://www.paypal.com/sdk/js" + q;
      s.async = true;
      s.onload = function () {
        if (window.paypal && window.paypal.Buttons) resolve(window.paypal);
        else reject(new Error("sdk_load_failed"));
      };
      s.onerror = function () { reject(new Error("sdk_load_failed")); };
      document.head.appendChild(s);
    });
    return sdkPromise;
  }

  function open(packJson) {
    var pack;
    try { pack = JSON.parse(packJson); } catch (e) { send({ ok: false, error: "bad_pack" }); return; }
    if (busy) return;

    var c = cfg();
    var serverMode = !!(c.clientId && c.apiBase);
    var clientMode = !!(c.clientId && !c.apiBase && c.allowClientSide !== false);
    if (!serverMode && !clientMode) {
      send({ ok: false, error: "not_configured" });
      return;
    }

    busy = true;
    show(pack.priceLabel || (pack.coins + " 金幣"));

    loadSdk(c.clientId).then(function (paypal) {
      hostEl.innerHTML = "";
      paypal.Buttons({
        style: { layout: "vertical", shape: "pill", color: "gold", label: "paypal", height: 46 },
        createOrder: serverMode
          ? function () {
              msgEl.textContent = "連線中…";
              return fetch(c.apiBase.replace(/\/$/, "") + "/create-order", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ packId: pack.packId }),
              }).then(function (r) { return r.json(); }).then(function (d) {
                if (!d || !d.id) throw new Error((d && d.error) || "create_failed");
                msgEl.textContent = "";
                return d.id;
              });
            }
          : function (data, actions) {
              // 前端開單（Sandbox 試玩）：冇後端先咁做
              return actions.order.create({
                purchase_units: [{
                  description: pack.coins + " coins — CatTaro Sort",
                  amount: { currency_code: c.currency || "USD", value: String(pack.amount) },
                }],
              });
            },
        onApprove: serverMode
          ? function (data) {
              msgEl.textContent = "確認付款中…";
              return fetch(c.apiBase.replace(/\/$/, "") + "/capture-order", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ orderId: data.orderID, packId: pack.packId }),
              }).then(function (r) { return r.json(); }).then(function (d) {
                if (d && d.ok) {
                  close();
                  send({ ok: true, coins: d.coins, orderId: d.orderId, status: d.status });
                } else {
                  fail((d && d.error) || "capture_failed", d);
                  send({ ok: false, error: (d && d.error) || "capture_failed" });
                }
              });
            }
          : function (data, actions) {
              msgEl.textContent = "確認付款中…";
              return actions.order.capture().then(function (details) {
                if (details && details.status === "COMPLETED") {
                  close();
                  send({ ok: true, coins: pack.coins, orderId: details.id, status: "COMPLETED" });
                } else {
                  fail("capture_failed", details);
                  send({ ok: false, error: "capture_failed" });
                }
              });
            },
        onCancel: function () {
          close();
          send({ ok: false, error: "cancel" });
        },
        onError: function (err) {
          fail("paypal_error", err);
          send({ ok: false, error: "paypal_error" });
        },
      }).render(hostEl);
    }).catch(function (e) {
      fail(String((e && e.message) || e));
      send({ ok: false, error: String((e && e.message) || e) });
    });
  }

  window.CatTaroPayPal = { open: open, close: close, isOpen: function () { return !!overlay && overlay.style.display === "flex"; } };
})();
