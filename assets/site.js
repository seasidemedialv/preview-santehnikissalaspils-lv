/* santehnikissalaspils.lv - phone menu (owner rule 12), services panel, jump to the form, floating key, the radiator
   selector, lead route. No dependencies. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* header height for anchors and the sticky form card */
  const head = $(".site-head");
  if (head && "ResizeObserver" in window) new ResizeObserver(() => root.style.setProperty("--head-h", `${head.offsetHeight}px`)).observe(head);

  /* phone menu: dims and blurs the page, stops it scrolling behind */
  const toggle = $(".burger"), nav = $("#nav"), backdrop = $(".nav-backdrop");
  if (toggle && nav) {
    const setOpen = (open) => {
      root.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? toggle.dataset.close : toggle.dataset.open);
    };
    toggle.addEventListener("click", () => setOpen(!root.classList.contains("nav-open")));
    nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
    if (backdrop) backdrop.addEventListener("click", () => setOpen(false));
    addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("nav-open")) { setOpen(false); toggle.focus(); } });
    matchMedia("(min-width: 75.01rem)").addEventListener("change", (m) => { if (m.matches) setOpen(false); });
  }

  /* the services panel closes with Escape and opens again on the next visit */
  $$(".has-sub").forEach((li) => {
    li.addEventListener("keydown", (e) => { if (e.key === "Escape") { li.classList.add("is-shut"); $("a", li).focus(); } });
    li.addEventListener("mouseleave", () => li.classList.remove("is-shut"));
    li.addEventListener("focusout", (e) => { if (!li.contains(e.relatedTarget)) li.classList.remove("is-shut"); });
  });

  /* the floating phone key steps aside while a lead form or the hero actions are on screen */
  const sticky = $(".mcta"), zones = $$("[data-form-zone], .hero .actions");
  if (sticky && zones.length && "IntersectionObserver" in window) {
    const seen = new Set();
    let focused = false;
    const update = () => sticky.classList.toggle("is-away", focused || seen.size > 0);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => (en.isIntersecting ? seen.add(en.target) : seen.delete(en.target)));
      update();
    });
    zones.forEach((f) => io.observe(f));
    zones.forEach((f) => {
      f.addEventListener("focusin", () => { focused = true; update(); });
      f.addEventListener("focusout", () => { setTimeout(() => { focused = zones.some((x) => x.contains(document.activeElement)); update(); }, 0); });
    });
  }

  /* jump to the form and focus its first field */
  const toForm = () => {
    const zone = $("#forma");
    if (!zone) return;
    zone.scrollIntoView({ behavior: still() ? "auto" : "smooth", block: "start" });
    const first = $$("input:not([type=hidden]), select, textarea", zone).find((el) => el.tabIndex !== -1 && el.offsetParent !== null);
    setTimeout(() => first && first.focus({ preventScroll: true }), 450);
  };
  $$("[data-to-form]").forEach((a) => a.addEventListener("click", (e) => { if ($("#forma")) { e.preventDefault(); toForm(); } }));

  /* the radiator selector writes one line into the form description (the visitor can edit or delete it) */
  const rad = $(".rad"), add = $(".rad__add");
  if (rad && add) {
    const done = $(".rad__done", rad);
    $$('input[name="rad"]', rad).forEach((i) => i.addEventListener("change", () => { done.textContent = ""; }));
    add.addEventListener("click", () => {
      const pick = $('input[name="rad"]:checked', rad), box = $("#forma textarea[name=message]");
      if (!pick || !box) return;
      const key = `${add.dataset.key}: `;
      const rest = box.value.split("\n").filter((line) => line && !line.startsWith(key));
      rest.unshift(key + pick.dataset.n.toLowerCase());
      box.value = rest.join("\n");
      done.textContent = add.dataset.done;
    });
  }
})();

/* Lead route (owner rule 6; kit submit sequence). The inline form script builds the owner's ORIGINAL data object and calls
   window.leadSend(data, proxy, webhook): the site's own Pages Function first (/api/forma/pieteikums saves the lead in KV and
   forwards it to Activepieces with retries), twice, 1.5 s apart; then the original webhook directly as the last resort; after
   a direct success a fire-and-forget {action:"direct_ok"} tells the proxy. Resolves true when one leg answered ok. */
window.leadSend = async (data, proxy, webhook) => {
  const post = (url, body, ms) => {
    const c = new AbortController(), timer = setTimeout(() => c.abort(), ms);
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: c.signal })
      .catch(() => ({ ok: false }))                                             // network error counts as a failed attempt
      .finally(() => clearTimeout(timer));
  };
  const id = (window.crypto && typeof crypto.randomUUID === "function") ? crypto.randomUUID()
    : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
  const pause = () => new Promise((r) => setTimeout(r, 1500));
  let res = { ok: false };
  if (proxy) {
    res = await post(proxy, { ...data, client_id: id, attempt: "proxy-1" }, 35000);
    if (!res.ok) { await pause(); res = await post(proxy, { ...data, client_id: id, attempt: "proxy-2" }, 35000); }
  }
  if (!res.ok && webhook) {
    if (proxy) await pause();
    res = await post(webhook, { ...data, via: "direct-fallback", record_id: id }, 20000);
    if (res.ok && proxy) post(proxy, { action: "direct_ok", id }, 8000);
  }
  return !!res.ok;
};
