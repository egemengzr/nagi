// Navigation helpers shared by the isolated content script and Node tests.
const NagiNav = (() => {
    /** Prefer cards in the same row/column over short diagonal jumps. */
    function neighbor(cards, current, direction) {
        const horizontal = direction === "left" || direction === "right";
        const sign = direction === "left" || direction === "up" ? -1 : 1;
        const primary = horizontal ? "x" : "y";
        const cross = horizontal ? "y" : "x";
        const size = horizontal ? "height" : "width";
        let best = null;
        let minimum = Infinity;
        for (const card of cards) {
            const ahead = sign * (card[primary] - current[primary]);
            const offset = Math.abs(card[cross] - current[cross]);
            if (ahead < 10 || offset > (card[size] + current[size]) * 0.48)
                continue;
            const cost = ahead + 2 * offset;
            if (cost < minimum) {
                minimum = cost;
                best = card;
            }
        }
        return best;
    }

    /** Sample the browser's own button order. SDL indices need not match it. */
    function sample(pad, buttonsOnly = false) {
        const pressed = [];
        pad.buttons.forEach((button, i) => { if (button.pressed) pressed.push(i); });
        // Button calibration must not depend on a perfectly centered stick.
        if (buttonsOnly && !pressed.length) return { kind: "neutral" };
        let axis = -1, distance = 0;
        pad.axes.forEach((value, i) => {
            if (Math.abs(value) > Math.abs(distance)) {
                axis = i;
                distance = value;
            }
        });
        if (pressed.length > 1) return { kind: "ignore" };
        if (pressed.length) return { kind: "button", index: pressed[0] };
        if (Math.abs(distance) < 0.32) return { kind: "neutral" };
        if (Math.abs(distance) < 0.65) return { kind: "ignore" };
        return { kind: "axis", index: axis, sign: Math.sign(distance) };
    }

    function learn(map, input) {
        const button = map.length < 2;
        if (map.length >= 4 || input.kind !== (button ? "button" : "axis"))
            return map;
        if (map.length % 2 && map.at(-1).index === input.index) return map;
        return [...map, input];
    }

    function action(map, input) {
        if (map.length !== 4) return null;
        const [a, b, right, down] = map;
        if (input.kind === "button") {
            if (input.index === a.index) return "select";
            if (input.index === b.index) return "back";
        }
        if (input.kind === "axis") {
            if (input.index === right.index) return input.sign === right.sign ? "right" : "left";
            if (input.index === down.index) return input.sign === down.sign ? "down" : "up";
        }
        return null;
    }

    /** Resolve relative and absolute links, including watch URLs with extra parameters. */
    function videoId(href, origin) {
        let url;
        try { url = new URL(href, origin); } catch { return null; }
        if (url.origin !== origin) return null;
        const id = url.pathname === "/watch" ? url.searchParams.get("v") :
            url.pathname.match(/^\/shorts\/([\w-]+)\/?$/)?.[1];
        return id && /^[\w-]+$/.test(id) ? id : null;
    }

    /** A thumbnail and its title are one stop. Prefer the larger visible target.
     * Keep adjacent rows available for scroll, even outside the current viewport.
     */
    function collectCards(anchors, origin, width, height, style = getComputedStyle) {
        const unique = new Map();
        let links = 0;
        for (const el of anchors) {
            const id = videoId(el.href, origin);
            if (!id) continue;
            links++;
            // aria-hidden often marks a duplicate thumbnail for screen readers.
            // Use rendered geometry for sighted navigation instead.
            if (el.closest("[hidden],[inert]")) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 32 || r.height < 12 || r.top >= height * 2 ||
                r.bottom <= -height || r.right <= 0 || r.left >= width ||
                style(el).visibility !== "visible") continue;
            const visible = r.bottom > 60 && r.top < height;
            const old = unique.get(id);
            if (old && (old.visible !== visible ? old.visible :
                old.width * old.height >= r.width * r.height)) continue;
            unique.set(id, { id, el, visible, x: r.left + r.width / 2,
                y: r.top + r.height / 2, width: r.width, height: r.height });
        }
        return { links, list: Array.from(unique.values()) };
    }

    /** A lazy-loaded thumbnail may replace the title as the preferred anchor. */
    function currentCard(list, id) {
        return list.find(card => card.id === id);
    }

    /** Dismiss only the transient YouTube guide. The pinned desktop rail
     * must not consume B or toggle itself open during calibration.
     */
    function closeGuide(doc) {
        const drawer = doc.querySelector(
            'tp-yt-app-drawer#guide[opened]:not([persistent]), ' +
            'ytd-app[guide-opened]:not([guide-persistent-and-visible]) #guide:not([persistent])'
        );
        if (!drawer || !drawer.getClientRects().length) return false;
        const toggle = drawer.querySelector("#guide-button button, button#guide-button") ||
            doc.querySelector("ytd-masthead #guide-button button, ytd-masthead button#guide-button") ||
            drawer.querySelector("#scrim");
        if (!toggle) return false;
        toggle.click();
        return true;
    }

    return { closeGuide, currentCard, neighbor, sample, learn, action, videoId, collectCards };
})();
if (typeof module !== "undefined") module.exports = NagiNav;
