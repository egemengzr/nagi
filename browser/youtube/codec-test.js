// Disposable profile only. Run before YouTube queries MediaSource support.
// This page-world experiment has no extension or native messaging privileges.
(() => {
    "use strict";
    if (!window.MediaSource) return;
    const mode = sessionStorage.getItem("nagi.codec") === "avc";
    const other = /\b(?:av01|vp0?9|vp0?8|hev1|hvc1)\b/i;
    const supported = MediaSource.isTypeSupported;
    if (mode && supported.call(MediaSource, 'video/mp4; codecs="avc1.42E01E"')) {
        MediaSource.isTypeSupported = function(type) {
            if (other.test(type)) return false;
            return supported.call(this, type);
        };
    }

    // Track the buffer attached to the playing video rather than the most
    // recent decoder query, which may refer to an unrelated thumbnail.
    const sources = new Map();
    const codecs = new WeakMap();
    const create = URL.createObjectURL;
    URL.createObjectURL = function(object) {
        const url = create.call(this, object);
        if (object instanceof MediaSource) {
            if (sources.size >= 12) sources.delete(sources.keys().next().value);
            sources.set(url, new WeakRef(object));
        }
        return url;
    };
    function observe(proto, name) {
        const original = proto[name];
        if (!original) return;
        proto[name] = function(type) {
            const result = original.call(this, type);
            if (/^video\//i.test(type)) {
                const codec = /\bavc[13]\b/i.test(type) ? "H264" :
                    /\bvp0?9\b/i.test(type) ? "VP9" : /\bav01\b/i.test(type) ? "AV1" : "?";
                codecs.set(result || this, codec);
            }
            return result;
        };
    }
    observe(MediaSource.prototype, "addSourceBuffer");
    observe(SourceBuffer.prototype, "changeType");
    setInterval(() => {
        const video = document.querySelector("#movie_player video.html5-main-video");
        if (!video) return;
        const source = sources.get(video.currentSrc)?.deref();
        const codec = Array.from(source?.activeSourceBuffers || []).map(b => codecs.get(b)).find(Boolean);
        video.setAttribute("data-nagi-codec", codec || "?");
    }, 1000);
})();
