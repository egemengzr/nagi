// Own only the current YouTube player. Browser fullscreen and manual popovers
// both escape ancestor stacking contexts without moving the video in the DOM.
function createNagiDisplay(doc, hint, button) {
    let active = null, generation = 0, pending = false, fallback = false;

    let hideButton;
    function dismiss() {
        clearTimeout(hideButton);
        button.remove();
    }

    function lower() {
        if (!fallback) return;
        fallback = false;
        if (active.matches(":popover-open")) active.hidePopover();
        active.removeAttribute("popover");
    }

    function leave() {
        ++generation;
        pending = false;
        lower();
        if (active) {
            active.removeAttribute("data-nagi-screen");
            if (doc.fullscreenElement === active) doc.exitFullscreen().catch(() => {});
        }
        active = null;
        doc.documentElement.removeAttribute("data-nagi-cinema");
        dismiss();
        if (hint.parentNode !== doc.body) doc.body.append(hint);
    }

    function raise() {
        if (!active || doc.fullscreenElement || fallback || pending) return;
        if (active.showPopover && !active.hasAttribute("popover")) {
            active.setAttribute("popover", "manual");
            try {
                active.showPopover();
                fallback = true;
            } catch {
                active.removeAttribute("popover");
            }
        }
        dismiss();
        active.append(button);
        hideButton = setTimeout(dismiss, 5000);
    }

    async function request() {
        if (!active || pending || doc.fullscreenElement) return;
        const token = ++generation;
        pending = true;
        lower();
        dismiss();
        try {
            await active.requestFullscreen();
        } catch {
            // Gamepad polling may lack transient user activation. A touch on
            // the explicit retry button runs this request within its click.
        }
        if (token !== generation) return;
        pending = false;
        raise();
    }

    function update(player) {
        if (player === active) return;
        leave();
        if (!player) return;
        active = player;
        doc.documentElement.setAttribute("data-nagi-cinema", "");
        player.setAttribute("data-nagi-screen", "");
        player.append(hint);
        if (!doc.fullscreenElement) request();
    }

    function changed() {
        if (!active) return;
        if (doc.fullscreenElement) dismiss();
        else raise();
    }

    button.addEventListener("click", event => {
        event.stopPropagation();
        request();
    });
    return { update, request, changed, leave };
}
if (typeof module !== "undefined") module.exports = createNagiDisplay;
