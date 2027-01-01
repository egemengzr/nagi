const { test } = require("node:test");
const assert = require("node:assert/strict");
const { neighbor, sample, learn, action } = require("../browser/youtube/navigation.js");

test("aligned tiles win over diagonals and never wrap", () => {
    const card = (x, y) => ({ x, y, width: 100, height: 60 });
    const a = card(0, 0), b = card(125, 0), c = card(0, 84), d = card(101, 84);
    const items = [d, c, b, a];
    assert.equal(neighbor(items, a, "right"), b);
    assert.equal(neighbor(items, a, "down"), c);
    assert.equal(neighbor(items, b, "right"), null);
    assert.equal(neighbor(items, d, "up"), b);
    assert.equal(neighbor(items, c, "left"), null);
});

test("upright calibration survives swapped axes and reversed direction", () => {
    const pad = (axes, mask = 0) => sample({ axes,
        buttons: [1, 2].map(bit => ({ pressed: !!(bit & mask) })) });
    const a = pad([], 2), b = pad([], 1);
    const right = pad([0, -1]), down = pad([1, 0]);
    const map = [a, a, b, right, right, down].reduce(learn, []);
    assert.equal(action(map, a), "select");
    assert.equal(action(map, b), "back");
    assert.equal(action(map, right), "right");
    assert.equal(action(map, pad([0, 1])), "left");
    assert.equal(action(map, pad([-1, 0])), "up");
    assert.equal(action(map, down), "down");
    assert.equal(pad([0.1, -0.2]).kind, "neutral");
    assert.equal(pad([], 3).kind, "ignore");
});

const { videoId, collectCards } = require("../browser/youtube/navigation.js");
const origin = "https://www.youtube.com";

test("only same-origin video destinations are eligible", () => {
    assert.equal(videoId("/shorts/abc-1", origin), "abc-1");
    assert.equal(videoId(origin + "/watch?t=30&v=abc_2", origin), "abc_2");
    for (const path of ["/watch?list=abc", "/account", "/shorts/", "https://example.org/watch?v=x"])
        assert.equal(videoId(path, origin), null);
});

test("visible title, duplicate thumbnail and below-fold row form three stops", () => {
    function link(id, top, height) {
        return { href: "/watch?v=" + id, closest: () => null,
            getBoundingClientRect: () => ({ left: 10, right: 210, width: 200,
                top, bottom: top + height, height }) };
    }
    const title = link("one", 80, 20);
    const thumb = link("two", 200, 140);
    const next = link("three", 750, 140);
    const { links, list } = collectCards([title, link("two", 210, 22), thumb, next,
        link("hidden", 400, 0)], origin, 1280, 720, () => ({ visibility: "visible" }));
    assert.equal(links, 5);
    assert.deepEqual(list.map(item => item.el), [title, thumb, next]);
    assert.deepEqual(list.map(item => item.visible), [true, true, false]);
    assert.equal(neighbor(list, list[1], "down").el, next);
});

test("scroll keeps the same video when YouTube replaces or recycles links", () => {
    const { currentCard } = require("../browser/youtube/navigation.js");
    const old = { id: "second", el: {}, x: 100, y: 120, width: 120, height: 60 };
    const first = { ...old, id: "first", y: 40 };
    const replacement = { ...old, el: {} };
    const third = { ...old, el: {}, id: "third", y: 200 };
    const rows = [first, replacement, third];
    const current = currentCard(rows, old.id);
    assert.equal(current, replacement);
    assert.equal(neighbor(rows, current, "down"), third);
    assert.equal(currentCard([first, third], old.id), undefined);
});

const { control } = require("../browser/youtube/player.js");

test("player toggles playback and clamps seeks to the current range", () => {
    const video = { paused: false, currentTime: 18,
        pause() { this.paused = true; },
        async play() { this.paused = false; },
        seekable: { length: 1, start: () => 12, end: () => 26 } };
    const player = { querySelectorAll: () => [], querySelector: () => video, matches: () => false };
    const press = action => control(player, action, () => {});
    press("select");
    assert.equal(video.paused, true);
    press("select");
    assert.equal(video.paused, false);
    press("right");
    assert.equal(video.currentTime, 26);
    press("left");
    assert.equal(video.currentTime, 16);
    press("left");
    assert.equal(video.currentTime, 12);
    player.matches = () => true;
    press("right");
    assert.equal(video.currentTime, 12);
});

function mockPointer(t, button, dispatch) {
    class Event {
        constructor(type, options) { this.type = type; Object.assign(this, options); }
    }
    button.isConnected = true;
    button.ownerDocument.defaultView = { MouseEvent: Event, PointerEvent: Event };
    button.dispatchEvent = dispatch;
    t.after(require("../browser/youtube/player.js").cancelSkip);
}

test("skip requires an enabled, unobstructed YouTube control", t => {
    let clicks = 0, hit = null;
    const button = { matches: () => true, disabled: true, closest: () => null, contains: el => el === button,
        ownerDocument: { elementFromPoint: () => hit },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 32 }),
        isConnected: true };
    mockPointer(t, button, event => { if (event.type === "click") clicks++; });
    const player = { querySelectorAll: () => [button], matches: () => false };
    globalThis.getComputedStyle = () => ({ visibility: "visible", opacity: "1" });
    t.after(() => { delete globalThis.getComputedStyle; });
    const press = () => control(player, "up", () => {});
    press();
    button.disabled = false;
    press();
    assert.equal(clicks, 0);
    hit = button;
    press();
    assert.equal(clicks, 1);
});

test("button calibration accepts a wake tap and release despite stick drift", () => {
    const pad = { axes: [0.48], buttons: [{ pressed: true }, { pressed: false }] };
    const first = learn([], sample(pad, true));
    assert.equal(first[0].index, 0);
    pad.buttons[0].pressed = false;
    assert.equal(sample(pad, true).kind, "neutral");
    pad.buttons[1].pressed = true;
    assert.equal(learn(first, sample(pad, true)).length, 2);
});

const { gesture } = require("../browser/youtube/player.js");

test("short B backs out on release and a long B requests recovery", () => {
    const step = gesture();
    assert.equal(step("back", 0), null);
    assert.equal(step(null, 80), "back");
    assert.equal(step(null, 100), null);
    assert.equal(step("back", 120), null);
    assert.equal(step("back", 770), "restore");
    assert.equal(step(null, 790), null);
    assert.equal(step("back", 900), null);
    assert.equal(step(null, 1600), "restore");
});

test("down requires a sustained gesture and never opens suggestions in an ad", () => {
    const step = gesture();
    assert.equal(step("down", 0), null);
    assert.equal(step(null, 50), null);
    assert.equal(step("down", 100), null);
    assert.equal(step("down", 490), null);
    assert.equal(step("down", 500), "down");
    assert.equal(step("down", 520, true), "up");
});

const createDisplay = require("../browser/youtube/display.js");

function displayFixture() {
    const element = () => ({
        attrs: new Set(), append(child) { child.parentNode = this; },
        remove() { this.parentNode = null; },
        hasAttribute(name) { return this.attrs.has(name); },
        setAttribute(name) { this.attrs.add(name); },
        removeAttribute(name) { this.attrs.delete(name); },
        addEventListener() {}
    });
    const doc = { body: element(), documentElement: element(), fullscreenElement: null,
        async exitFullscreen() { this.fullscreenElement = null; } };
    const hint = element(), button = element();
    const player = Object.assign(element(), {
        showPopover() { this.open = true; },
        hidePopover() { this.open = false; },
        matches() { return this.open; },
        async requestFullscreen() { doc.fullscreenElement = this; }
    });
    return { doc, player, button, hint, screen: createDisplay(doc, hint, button) };
}

test("fullscreen owns only the player and restores page state on exit", async () => {
    const { doc, player, button, hint, screen } = displayFixture();
    screen.update(player);
    await Promise.resolve();
    assert.equal(doc.fullscreenElement, player);
    assert.equal(hint.parentNode, player);
    assert.equal(button.parentNode, null);
    screen.update(null);
    assert.equal(doc.fullscreenElement, null);
    assert.equal(hint.parentNode, doc.body);
    assert.equal(player.attrs.size, 0);
});

test("denied fullscreen falls back to top layer and supports retry", async () => {
    const { doc, player, button, screen } = displayFixture();
    const allow = player.requestFullscreen;
    player.requestFullscreen = async () => { throw new Error("activation required"); };
    screen.update(player);
    await Promise.resolve();
    assert.equal(player.open, true);
    assert.equal(button.parentNode, player);
    player.requestFullscreen = allow;
    await screen.request();
    assert.equal(player.open, false);
    assert.equal(doc.fullscreenElement, player);
    assert.equal(button.parentNode, null);
    screen.leave();
});

test("a late rejection cannot reopen playback after B", async () => {
    const { player, button, screen } = displayFixture();
    player.requestFullscreen = async () => { throw new Error("late"); };
    screen.update(player);
    screen.leave();
    await Promise.resolve();
    assert.equal(button.parentNode, null);
    assert.equal(player.attrs.size, 0);
});

test("A prefers an available ad skip and never clicks other ad actions", t => {
    const messages = [];
    let clicks = 0;
    const button = { matches: () => false, closest: () => null, contains: el => el === button,
        getAttribute: () => null, textContent: "Visit advertiser",
        ownerDocument: { elementFromPoint: () => button },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 80, height: 32 }),
        isConnected: true };
    mockPointer(t, button, event => { if (event.type === "click") clicks++; });
    const player = { querySelectorAll: () => [button], matches: () => true };
    globalThis.getComputedStyle = () => ({ visibility: "visible", opacity: "1" });
    t.after(() => { delete globalThis.getComputedStyle; });
    const press = () => control(player, "select", text => messages.push(text));
    press();
    assert.equal(clicks, 0);
    button.textContent = "Reklamı atla";
    press();
    assert.equal(clicks, 1);
    assert.deepEqual(messages, ["Skip · not found", "Skip · checking"]);
});

test("B consumes an open guide once and leaves a closed guide alone", () => {
    const { closeGuide } = require("../browser/youtube/navigation.js");
    let open = true;
    const drawer = { getClientRects: () => [{}],
        querySelector: () => ({ click() { open = false; } }) };
    const doc = { querySelector: () => open ? drawer : null };
    assert.equal(closeGuide(doc), true);
    assert.equal(closeGuide(doc), false);
});

test("skip targets the visible child, checks the outcome and never retries automatically", t => {
    const events = [], messages = [];
    let callback, visible = true, ad = true, focused = false;
    const button = {
        matches: () => true, closest: () => null, contains: el => el === child,
        ownerDocument: { elementFromPoint: () => child },
        getBoundingClientRect: () => ({ left: 100, top: 30, width: 80, height: 40 }),
        focus: () => { focused = true; }
    };
    const child = { closest: () => button, dispatchEvent: e => {
        assert.deepEqual([e.clientX, e.clientY], [140, 50]);
        events.push(e.type);
    } };
    mockPointer(t, button, () => assert.fail("wrapper was targeted"));
    const player = { isConnected: true, querySelectorAll: () => visible ? [button] : [],
        matches: () => ad };
    globalThis.getComputedStyle = () => ({ visibility: "visible", opacity: "1" });
    t.after(() => { delete globalThis.getComputedStyle; });
    t.mock.method(globalThis, "setTimeout", fn => { callback = fn; return 1; });
    const press = () => control(player, "up", text => messages.push(text));
    press();
    press();
    callback();
    assert.deepEqual(events, ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]);
    assert.equal(messages.at(-1), "Skip · still visible");
    assert.equal(focused, true);
    press();
    visible = false;
    callback();
    assert.equal(messages.at(-1), "Skip · ad active");
    visible = true;
    press();
    ad = visible = false;
    callback();
    assert.equal(messages.at(-1), "Skip · ad ended");
});

test("native Return requires the actual foreground skip control", async () => {
    const { requestReturn } = require("../browser/youtube/player.js");
    const doc = { hasFocus: () => true };
    const button = { ownerDocument: doc, isConnected: true, focus() {} };
    const sent = [];
    const send = async message => { sent.push(message); return "sent"; };
    assert.equal(await requestReturn({ button }, send), "not focused");
    doc.activeElement = button;
    assert.equal(await requestReturn({ button }, send), "sent");
    doc.hasFocus = () => false;
    assert.equal(await requestReturn({ button }, send), "not focused");
    assert.deepEqual(sent, ["skip"]);
});

test("quality separates ad and main video across counter resets", () => {
    const sample = require("../browser/youtube/quality.js")();
    let totalVideoFrames = 100, droppedVideoFrames = 2;
    const video = { videoHeight: 720,
        getVideoPlaybackQuality: () => ({ totalVideoFrames, droppedVideoFrames }) };
    sample("Ad", video);
    totalVideoFrames += 30;
    droppedVideoFrames++;
    assert.match(sample("Ad", video), /Ad 1\/30/);
    sample("Video", video);
    totalVideoFrames = droppedVideoFrames = 0;
    sample("Video", video);
    totalVideoFrames = 60;
    assert.match(sample("Video", video), /Ad 1\/30 · Video 0\/60/);
});

test("opening loss stays separate from steady playback across a quality change", () => {
    const sample = require("../browser/youtube/quality.js")();
    const video = { videoHeight: 480, currentTime: 0,
        getVideoPlaybackQuality: () => ({ totalVideoFrames: video.currentTime * 30,
            droppedVideoFrames: Math.min(video.currentTime, 2) }) };
    sample("Video", video);
    let report;
    for (let i = 1; i <= 60; ++i) {
        video.currentTime = i;
        if (i === 6) video.videoHeight = 720;
        report = sample("Video", video);
    }
    assert.match(report, /Video first ~10s 2\/300 · later 0\/1500/);
});

test("AVC mode leaves audio available and labels the attached buffer", () => {
    const vm = require("node:vm");
    const code = require("node:fs").readFileSync(require.resolve("../browser/youtube/codec-test.js"), "utf8");
    for (const mode of ["auto", "avc"]) {
        class SourceBuffer { changeType() {} }
        class MediaSource {
            static isTypeSupported() { return true; }
            addSourceBuffer() { const b = new SourceBuffer(); this.activeSourceBuffers = [b]; return b; }
        }
        let tick, codec;
        const video = { currentSrc: "blob:test", setAttribute: (_, value) => { codec = value; } };
        const url = { createObjectURL: () => video.currentSrc };
        vm.runInNewContext(code, { window: { MediaSource }, MediaSource, SourceBuffer, URL: url,
            sessionStorage: { getItem: () => mode }, setInterval: fn => { tick = fn; },
            document: { querySelector: () => video } });
        assert.equal(MediaSource.isTypeSupported('video/webm; codecs="vp09.00.10.08"'), mode === "auto");
        assert.equal(MediaSource.isTypeSupported('audio/webm; codecs="opus"'), true);
        const source = new MediaSource();
        url.createObjectURL(source);
        source.addSourceBuffer('video/mp4; codecs="avc1.42E01E"');
        tick();
        assert.equal(codec, "H264");
    }
});
