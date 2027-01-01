// Player actions are independent of the active controller's physical layout.
const NagiPlayer = (() => {
    /** Never seek through an ad, a live gap or an unbuffered, non-seekable stream. */
    function seek(video, seconds) {
        const ranges = video.seekable;
        const now = video.currentTime;
        for (let i = 0; i < ranges.length; ++i) {
            const start = ranges.start(i), end = ranges.end(i);
            if (now < start || now > end) continue;
            video.currentTime = Math.max(start, Math.min(end, now + seconds));
            return true;
        }
        return false;
    }

    /** Limit text matching to explicit ad controls, never page-wide buttons. */
    function skipCandidate(button) {
        if (button.matches(".ytp-skip-ad-button,.ytp-ad-skip-button,.ytp-ad-skip-button-modern"))
            return true;
        const label = /^(?:skip(?: ads?)?|(?:reklamı |reklamları )?atla)$/iu;
        return [button.getAttribute("aria-label"), button.textContent].some(text =>
            text && label.test(text.trim().replace(/\s+/g, " ")));
    }

    /** Report the last failed eligibility check without logging page content. */
    function findSkip(player) {
        const buttons = player.querySelectorAll(
            ".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, " +
            ".video-ads :is(button,[role=button]), .ytp-ad-module :is(button,[role=button]), " +
            ".ytp-skip-ad-button__container :is(button,[role=button])"
        );
        let status = "not found";
        for (const button of buttons) {
            if (!skipCandidate(button)) continue;
            if (button.disabled || button.closest('[hidden],[inert],[aria-disabled="true"]')) {
                status = "not ready";
                continue;
            }
            const rect = button.getBoundingClientRect();
            const css = getComputedStyle(button);
            if (!rect.width || !rect.height || css.visibility !== "visible" ||
                css.pointerEvents === "none" || Number(css.opacity) === 0) {
                status = "hidden";
                continue;
            }
            const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
            const hit = button.ownerDocument.elementFromPoint(x, y);
            if (!hit || !button.contains(hit)) {
                status = "covered";
                continue;
            }
            // A wrapper may contain an actual control. Never activate a nested
            // advertiser link or an unrelated call to action.
            const nested = hit.closest("a,button,[role=button]");
            if (nested && nested !== button && button.contains(nested)) continue;
            return { button, hit, x, y };
        }
        return { status };
    }

    /** Send one coordinate-bearing sequence to the hit-tested child. These
     * are synthetic events. Do not assume a click implies a playback change.
     */
    function activate({ button, hit, x, y }) {
        const doc = button.ownerDocument;
        const view = doc.defaultView;
        for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
            // A handler can replace the ad before the sequence finishes.
            if (!button.isConnected || button.disabled || doc.elementFromPoint(x, y) !== hit)
                return;
            const EventType = type.startsWith("pointer") ? view.PointerEvent : view.MouseEvent;
            hit.dispatchEvent(new EventType(type, {
                bubbles: true, cancelable: true, composed: true, view,
                clientX: x, clientY: y, button: 0, buttons: type.endsWith("down") ? 1 : 0,
                pointerId: 1, pointerType: "mouse", isPrimary: true, detail: 1
            }));
        }
    }

    // Only the disposable test package opts into the native Return bridge.
    function requestReturn(target, send) {
        const { button } = target;
        const doc = button.ownerDocument;
        button.focus({ preventScroll: true });
        if (!doc.hasFocus() || doc.activeElement !== button || !button.isConnected)
            return Promise.resolve("not focused");
        return send("skip").catch(() => "host unavailable");
    }

    let pending = null;
    function cancelSkip() {
        if (pending !== null) clearTimeout(pending);
        pending = null;
    }

    function trySkip(player, notify, explicit) {
        if (pending !== null) return true;
        const target = findSkip(player);
        const wasAd = advertising(player);
        if (!target.button) {
            if (!explicit && !wasAd) return false;
            notify("Skip · " + target.status, 2000);
            return true;
        }
        const native = typeof browser !== "undefined" &&
            browser.runtime.getManifest().permissions.includes("nativeMessaging");
        notify(native ? "Skip · Return" : "Skip · checking", 1000);
        pending = setTimeout(() => {
            pending = null;
            if (!player.isConnected) return;
            const current = findSkip(player);
            if (current.button) {
                // Leave the real button ready for the desktop Return mapping.
                current.button.focus({ preventScroll: true });
                notify("Skip · still visible", 2200);
            } else if (advertising(player)) {
                notify("Skip · ad active", 2200);
            } else if (wasAd) {
                notify("Skip · ad ended", 1200);
            } else {
                notify("Skip · button gone", 1500);
            }
        }, 1500);
        if (native) {
            const ticket = pending;
            requestReturn(target, message => browser.runtime.sendMessage(message)).then(result => {
                if (ticket !== pending || result === "sent") return;
                cancelSkip();
                notify("Skip · " + (result || "no host"), 3000);
            });
        } else activate(target);
        return true;
    }

    function control(player, action, notify) {
        if ((action === "up" || action === "select") && trySkip(player, notify, action === "up"))
            return;
        const video = player.querySelector("video.html5-main-video") || player.querySelector("video");
        if (!video) return;
        if (action === "select") {
            if (video.paused) video.play().catch(() => notify("Tap the player to start"));
            else video.pause();
        } else if (action === "left" || action === "right") {
            const delta = action === "right" ? 10 : -10;
            if (player.matches(".ad-showing,.ad-interrupting") || !seek(video, delta))
                notify("Seeking unavailable", 900);
            else notify(delta > 0 ? "+10 s" : "−10 s", 650);
        }
    }
    /** An ad may end while the stick is held. Consume the gesture until release. */
    function gesture() {
        let held = null, start = 0;
        return (action, now, ad = false) => {
            if (held === "back" && action === null) {
                held = null;
                return now - start >= 650 ? "restore" : "back";
            }
            if (action !== held) {
                held = action;
                start = now;
            }
            if (action === "back") {
                if (now - start < 650) return null;
                held = null;
                return "restore";
            }
            if (action === "down") {
                if (ad) return "up";
                if (now - start < 400) return null;
            }
            return action;
        };
    }

    function advertising(player) {
        return !!player?.matches(".ad-showing,.ad-interrupting");
    }
    return { control, gesture, advertising, cancelSkip, requestReturn };
})();
if (typeof module !== "undefined") module.exports = NagiPlayer;
