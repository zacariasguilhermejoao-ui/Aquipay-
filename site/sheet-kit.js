/* AquiPay · Modal único: arrastar para baixo para fechar (alça no topo) */
(function () {
  "use strict";
  var GRIP = ".sheet-grip,.sk-grip,.aq-sheet-handle-wrap";
  var SKIP = 'input,textarea,select,button,a,[contenteditable="true"],canvas,[data-nodrag]';

  function attach(o) {
    var card = o.card, ov = o.overlay || null, close = o.close;
    var isOpen = o.isOpen || function () { return true; };
    if (!card || typeof close !== "function" || card.__skAttached) return;
    card.__skAttached = true;
    var sy = 0, sx = 0, st = 0, dy = 0, armed = false, drag = false, fromGrip = false;

    function inGrip(t) { return !!(t && t.closest && t.closest(GRIP)); }
    function down(x, y, t) {
      if (!isOpen()) return;
      fromGrip = inGrip(t);
      if (!fromGrip && ((t.closest && t.closest(SKIP)) || card.scrollTop > 0)) return;
      sy = y; sx = x; st = Date.now(); dy = 0; armed = true; drag = false;
    }
    function move(x, y, ev) {
      if (!armed) return;
      var ddy = y - sy, ddx = x - sx;
      if (!drag) {
        if (!fromGrip && Math.abs(ddx) > Math.abs(ddy)) { armed = false; return; }
        if (ddy < -6 && !fromGrip) { armed = false; return; }
        if (ddy <= 6) return;
        drag = true;
      }
      if (ev && ev.cancelable) ev.preventDefault();
      dy = Math.max(0, ddy);
      card.style.transition = "none";
      card.style.transform = "translateY(" + dy + "px)";
      if (ov) { ov.style.transition = "none"; ov.style.opacity = String(Math.max(0, 1 - dy / (card.offsetHeight || 420))); }
    }
    function reset(closed) {
      card.style.transition = closed ? "" : "transform .28s cubic-bezier(.32,.72,0,1)";
      card.style.transform = "";
      if (ov) { ov.style.transition = closed ? "" : "opacity .28s"; ov.style.opacity = ""; }
      if (!closed) setTimeout(function () { card.style.transition = ""; if (ov) ov.style.transition = ""; }, 300);
    }
    function up() {
      if (!armed) return;
      armed = false;
      if (!drag) return;
      drag = false;
      var v = dy / Math.max(1, Date.now() - st);
      if (dy > 110 || v > 0.6) {
        card.style.transition = "transform .22s ease-out";
        card.style.transform = "translateY(110%)";
        if (ov) { ov.style.transition = "opacity .22s ease-out"; ov.style.opacity = "0"; }
        setTimeout(function () { close(); reset(true); }, 200);
      } else {
        reset(false);
      }
    }

    card.addEventListener("touchstart", function (e) {
      if (e.touches.length === 1) down(e.touches[0].clientX, e.touches[0].clientY, e.target);
    }, { passive: true });
    card.addEventListener("touchmove", function (e) {
      if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY, e);
    }, { passive: false });
    card.addEventListener("touchend", up, { passive: true });
    card.addEventListener("touchcancel", up, { passive: true });

    /* rato (computador): só a partir da alça */
    card.addEventListener("mousedown", function (e) {
      if (e.button !== 0 || !inGrip(e.target)) return;
      down(e.clientX, e.clientY, e.target);
      function mm(ev) { move(ev.clientX, ev.clientY, ev); }
      function mu() { document.removeEventListener("mousemove", mm); document.removeEventListener("mouseup", mu); up(); }
      document.addEventListener("mousemove", mm);
      document.addEventListener("mouseup", mu);
    });
  }
  window.AquiSheetKit = { attach: attach };
})();
