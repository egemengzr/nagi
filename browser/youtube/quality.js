// Test-only, local counters. Do not attribute a transition interval to either
// stream: Firefox can reuse one HTMLVideoElement and reset its counters.
function qualityMeter() {
    const totals = { Ad: [0, 0], Video: [0, 0] };
    let previous;
    const opening = [0, 0], steady = [0, 0];
    let elapsedVideo = 0;
    let seconds = 0, segmentFrames = 0, lostFrames = 0, segment = "";
    return (kind, video) => {
        const q = video?.getVideoPlaybackQuality?.();
        if (!q || video.paused || video.seeking) {
            previous = null;
            return "";
        }
        const total = q.totalVideoFrames, dropped = q.droppedVideoFrames;
        const raw = video.getAttribute?.("data-nagi-codec");
        const codec = ["AV1", "VP9", "H264"].includes(raw) ? raw : "?";
        const format = kind + " " + video.videoHeight + "p " + codec;
        if (previous && previous.video === video && previous.kind === kind &&
            previous.src === video.currentSrc && total >= previous.total && dropped >= previous.dropped) {
            const frames = total - previous.total, lost = dropped - previous.dropped;
            if (lost >= 0 && frames >= lost) {
                totals[kind][0] += lost;
                totals[kind][1] += frames;
                if (segment !== format) seconds = segmentFrames = lostFrames = 0;
                const elapsed = video.currentTime - previous.time;
                if (elapsed > 0 && elapsed < 2.5) {
                    // Attribute whole samples by interval start. Changes in resolution
                    // reset format statistics but do not restart the opening window.
                    if (kind === "Video") {
                        const bucket = elapsedVideo < 10 ? opening : steady;
                        bucket[0] += lost;
                        bucket[1] += frames;
                        elapsedVideo += elapsed;
                    }
                    seconds += elapsed;
                    segmentFrames += frames;
                    lostFrames += lost;
                }
            }
        } else {
            seconds = segmentFrames = lostFrames = 0;
        }
        segment = format;
        previous = { kind, video, total, dropped, src: video.currentSrc, time: video.currentTime };
        const rate = seconds ? Math.round(segmentFrames / seconds) : 0;
        const loss = segmentFrames ? (100 * lostFrames / segmentFrames).toFixed(2) : "–";
        return format + " · " + Math.floor(seconds) + "s · ~" + rate + " fps · loss " + loss + "%\n" +
            Object.entries(totals).map(([name, counts]) => name + " " + counts.join("/")).join(" · ") +
            "\nVideo first ~10s " + opening.join("/") + " · later " + steady.join("/");
    };
}

if (typeof module !== "undefined") module.exports = qualityMeter;
else {
    let meter = qualityMeter(), lastId;
    const avc = sessionStorage.getItem("nagi.codec") === "avc";
    const label = document.createElement("div");
    label.style.cssText = "position:absolute;top:9%;left:2%;background:#111c;color:white;" +
        "z-index:2147483646;pointer-events:auto;white-space:pre;cursor:pointer;font:15px monospace;padding:6px 8px";
    // Explicit touch only. Keep the same tab, video URL and Joy-Con mapping.
    label.addEventListener("click", event => {
        event.stopPropagation();
        if (!event.isTrusted) return;
        sessionStorage.setItem("nagi.codec", avc ? "auto" : "avc");
        location.reload();
    });
    const timer = setInterval(() => {
        if (!chrome.runtime?.id) {
            clearInterval(timer);
            label.remove();
            return;
        }
        const id = location.pathname === "/watch" ? new URL(location.href).searchParams.get("v") : null;
        if (lastId !== id) {
            lastId = id;
            meter = qualityMeter();
        }
        const player = location.pathname === "/watch" && document.getElementById("movie_player");
        const video = player && player.querySelector("video.html5-main-video,video");
        const text = meter(player && NagiPlayer.advertising(player) ? "Ad" : "Video", video);
        if (!text) return label.remove();
        if (label.parentNode !== player) player.append(label);
        label.textContent = (avc ? "AVC test" : "Auto") + " · " + text + "\nTap to compare and reload";
    }, 1000);
}
