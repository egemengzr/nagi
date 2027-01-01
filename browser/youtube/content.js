(() => {
    "use strict";
    const prompts = ["Press A", "Press B", "Stick right", "Stick down"];
    const ring = document.createElement("div");
    const hint = document.createElement("div");
    ring.style.cssText = "position:fixed;pointer-events:none;z-index:2147483646;" +
        "outline:4px solid #c3c6ff;box-shadow:0 0 0 7px #141324;border-radius:12px";
    hint.style.cssText = "position:fixed;pointer-events:none;z-index:2147483647;bottom:6%;" +
        "left:50%;transform:translateX(-50%);background:#161625;color:white;" +
        "padding:14px 28px;font:600 20px sans-serif;border-radius:18px";
    ring.hidden = hint.hidden = true;
    document.body.append(ring, hint);

    let selected = null, selectedId = null, key = "", mapping = [], ready = false;
    let noticeShown = false;
    let armed = false, last = null, repeatAt = 0, timeout;
    const editable = () => document.activeElement?.matches("input,textarea,select,[contenteditable=true]");
    const blocked = () => editable() || Array.from(document.querySelectorAll(
        'dialog[open],[role="dialog"][aria-modal="true"]:not([hidden])'
    )).some(el => el.getClientRects().length);

    function notify(text, duration = 2200) {
        clearTimeout(timeout);
        hint.style.pointerEvents = text.startsWith("Skip ·") ? "none" : "auto";
        hint.textContent = "Nagi   ·   " + text;
        hint.hidden = false;
        if (duration) timeout = setTimeout(() => { hint.hidden = true; }, duration);
    }

    const expand = document.createElement("button");
    expand.type = "button";
    expand.textContent = "⛶ Full screen";
    expand.style.cssText = "position:absolute;top:12px;left:12px;z-index:2147483647;" +
        "border:0;border-radius:8px;padding:10px;background:#101020cc;color:white;font:16px sans-serif";
    const screenMode = createNagiDisplay(document, hint, expand);
    let gesture = NagiPlayer.gesture();
    let browsing = false;
    let watchId = null;
    function syncPlayer() {
        const id = location.pathname === "/watch" ? NagiNav.videoId(location.href, location.origin) : null;
        if (id !== watchId) {
            reset();
            browsing = false;
            watchId = id;
        }
        const player = id && !browsing ? document.getElementById("movie_player") : null;
        screenMode.update(player?.querySelector("video") ? player : null);
    }

    function scan() {
        const root = browsing ? document.querySelector("ytd-watch-flexy #related, #related, ytd-watch-next-secondary-results-renderer") : document;
        if (!root) return { list: [], links: 0 };
        const anchors = root.querySelectorAll('a[href*="watch?"],a[href*="shorts/"]');
        return NagiNav.collectCards(anchors, location.origin, innerWidth, innerHeight);
    }

    function refreshSelection() {
        if (selectedId) selected = NagiNav.currentCard(scan().list, selectedId)?.el ?? null;
        paint();
    }

    // Track scroll geometry once per frame. Reconcile replaced links only after
    // scrolling settles, keeping full DOM scans off the scroll event path.
    let frame = 0, settle;
    function trackScroll() {
        if (!selectedId) return;
        if (!frame) frame = requestAnimationFrame(() => {
            frame = 0;
            paint();
        });
        clearTimeout(settle);
        settle = setTimeout(refreshSelection, 150);
    }

    function paint() {
        ring.hidden = true;
        if (!selected?.isConnected || document.fullscreenElement || blocked() ||
            NagiNav.videoId(selected.href, location.origin) !== selectedId) return;
        const rect = selected.getBoundingClientRect();
        if (rect.width < 32 || rect.height < 12) return;
        Object.assign(ring.style, {
            left: rect.left + "px", top: rect.top + "px",
            width: rect.width + "px", height: rect.height + "px"
        });
        ring.hidden = false;
    }

    function choose(direction) {
        const { list, links } = scan();
        const current = NagiNav.currentCard(list, selectedId);
        const target = current ? NagiNav.neighbor(list, current, direction) :
            list.find(item => item.visible) || (browsing ? list[0] : null);
        if (!target) {
            if (!current) {
                const page = location.pathname === "/results" ? "Search" : "Page";
                notify(page + " · Links " + links + " · Nearby " + list.length, 5000);
            }
            return;
        }
        selectedId = target.id;
        selected = target.el;
        selected.focus({ preventScroll: true });
        // Recenter only at the edges, leaving the outline clear of the header.
        if (target.y - target.height / 2 < 72 || target.y + target.height / 2 > innerHeight - 16)
            selected.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
        trackScroll();
        paint();
    }

    function dispatch(action) {
        // The modal guide itself can make blocked() true. Handle it first.
        if (action === "back" && NagiNav.closeGuide(document)) return;
        if (blocked()) {
            if (watchId && (action === "up" || action === "select"))
                notify("Input blocked · close dialog or search");
            return;
        }
        syncPlayer();
        if (action === "restore") {
            browsing = false;
            reset();
            syncPlayer();
            window.scrollTo({ top: 0, behavior: "instant" });
            screenMode.request();
            return;
        }
        if (action === "back") {
            if (browsing) {
                browsing = false;
                reset();
                syncPlayer();
                return;
            }
            const back = () => {
                if (location.pathname !== "/") history.back();
                else notify("YouTube Home");
            };
            if (document.fullscreenElement) document.exitFullscreen().then(back, back);
            else back();
            return;
        }
        if (watchId && !browsing) {
            const player = document.getElementById("movie_player");
            if (action !== "down") {
                if (player) NagiPlayer.control(player, action, notify);
                return;
            }
            // Require a fresh stick movement before stepping through suggestions.
            armed = false;
            const showRelated = () => {
                if (!watchId || document.fullscreenElement) return;
                browsing = true;
                syncPlayer();
                const related = document.querySelector("#related, ytd-watch-next-secondary-results-renderer");
                related?.scrollIntoView({ block: "start", behavior: "instant" });
                choose("down");
                if (selectedId) notify("B · Return to player", 1800);
                if (!selectedId) {
                    browsing = false;
                    syncPlayer();
                    notify("No recommendations yet");
                }
            };
            if (document.fullscreenElement) document.exitFullscreen().then(showRelated, () => {});
            else showRelated();
            return;
        }
        if (action !== "select") return choose(action);
        // Never activate a recycled anchor or a video outside the visible list.
        const current = selectedId && NagiNav.currentCard(scan().list, selectedId);
        if (!current?.visible || ring.hidden) {
            selectedId = null;
            return choose("down");
        }
        selected = current.el;
        selected.click();
    }

    function reset() {
        NagiPlayer.cancelSkip();
        gesture = NagiPlayer.gesture();
        clearTimeout(settle);
        cancelAnimationFrame(frame);
        frame = 0;
        selectedId = null;
        selected = null;
        ring.hidden = true;
        armed = false;
        last = null;
    }
    function navigate() {
        browsing = false;
        reset();
        syncPlayer();
    }
    window.addEventListener("yt-navigate-finish", navigate);
    window.addEventListener("popstate", navigate);
    syncPlayer();
    window.addEventListener("resize", trackScroll);
    window.addEventListener("scroll", trackScroll, true);
    document.addEventListener("fullscreenchange", () => { screenMode.changed(); paint(); });
    // YouTube may mount or replace its player after an SPA navigation.
    let nextPlayerCheck = 0;
    window.addEventListener("blur", () => {
        gesture = NagiPlayer.gesture();
        armed = false;
    });
    // Touch the transient status label to retry without a physical keyboard.
    hint.style.pointerEvents = "auto";
    function calibrate() {
        if (!key || !ready || mapping.length !== 4) return;
        mapping = [];
        armed = false;
        chrome.storage.local.remove(key);
        notify(prompts[0], 0);
    }
    hint.addEventListener("click", calibrate);
    // Switchroot can emit Return/Backspace alongside raw A/B. Do not let a
    // calibration press activate the focused hamburger button a second time.
    function guardCalibration(event) {
        if (!chrome.runtime?.id || !key || !ready || mapping.length === 4 ||
            editable() || !["Enter", "Backspace"].includes(event.key)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
    }
    window.addEventListener("keydown", guardCalibration, true);
    window.addEventListener("keyup", guardCalibration, true);
    // F8 is a keyboard fallback for calibration. Only store control indices.
    window.addEventListener("keydown", event => {
        if (event.code === "F8" && key && !editable() && !event.repeat) {
            calibrate();
        }
    });

    let lastUrl = location.href;
    function tick() {
        if (!document.hasFocus() || document.hidden || !chrome.runtime?.id) return;
        if (location.href !== lastUrl) {
            lastUrl = location.href;
            syncPlayer();
        }
        if (watchId && performance.now() >= nextPlayerCheck) {
            nextPlayerCheck = performance.now() + 500;
            syncPlayer();
        }
        if (!noticeShown) {
            noticeShown = true;
            notify("Press A", 3000);
        }
        const pads = Array.from(navigator.getGamepads()).filter(Boolean);
        const pad = pads.find(p => /Right Joy-Con|Joy-Con \(R\)|057e.*2007/i.test(p.id)) ||
                    pads.find(p => /Combined Joy-Cons|Joy-Con.*Pair/i.test(p.id));
        if (!pad) {
            if (key) { key = ""; reset(); hint.hidden = true; }
            return;
        }
        const id = [pad.id, pad.mapping, pad.axes.length, pad.buttons.length].join(":");
        if (key !== id) {
            reset();
            key = id;
            ready = false;
            // Keep a short wake-up tap while Firefox resolves local storage.
            const wake = NagiNav.sample(pad, true);
            chrome.storage.local.get(id, saved => {
                if (key !== id) return;
                mapping = saved[id] || [];
                ready = true;
                if (mapping.length === 4) notify("Joy-Con ready", 1800);
                else {
                    NagiNav.closeGuide(document);
                    mapping = NagiNav.learn([], wake);
                    armed = wake.kind === "neutral";
                    notify(prompts[mapping.length], 0);
                }
            });
            return;
        }
        if (!ready) return;
        const input = NagiNav.sample(pad, mapping.length < 2);
        const now = performance.now();
        if (input.kind === "neutral") {
            const released = gesture(null, now);
            armed = true;
            last = null;
            if (released) dispatch(released);
            return;
        }
        if (!armed || input.kind === "ignore") return;
        if (mapping.length < 4) {
            const next = NagiNav.learn(mapping, input);
            if (next === mapping) return;
            armed = false;
            mapping = next;
            NagiNav.closeGuide(document);
            if (mapping.length === 4) {
                chrome.storage.local.set({ [key]: mapping });
                notify("Ready · A select · B back");
            } else notify(prompts[mapping.length], 0);
            return;
        }
        let action = NagiNav.action(mapping, input);
        if (!action) return;
        if (watchId && (!browsing || action === "back")) {
            const ad = action === "down" && NagiPlayer.advertising(document.getElementById("movie_player"));
            action = gesture(action, now, ad);
            if (!action) return;
            if (action === "up" || action === "down" || action === "restore") armed = false;
        }
        if (input.kind === "button") armed = false;
        if (last === action && now < repeatAt) return;
        repeatAt = now + (last === action ? 210 : 450);
        last = action;
        dispatch(action);
    }
    if (navigator.getGamepads) {
        const timer = setInterval(() => {
            if (!chrome.runtime?.id) {
                clearInterval(timer);
                window.removeEventListener("keydown", guardCalibration, true);
                window.removeEventListener("keyup", guardCalibration, true);
                NagiPlayer.cancelSkip();
                screenMode.leave();
                hint.remove();
                ring.remove();
                return;
            }
            tick();
        }, 16);
    }
})();
