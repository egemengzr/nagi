// Only the packaged YouTube content script may request the fixed Return action.
// No tab URL, controller ID or page content is forwarded to the native host.
browser.runtime.onMessage.addListener(async (message, sender) => {
    if (message !== "skip" || sender.id !== browser.runtime.id ||
        !sender.tab?.active || sender.frameId !== 0 ||
        !sender.url?.startsWith("https://www.youtube.com/")) return "inactive";
    return browser.runtime.sendNativeMessage("nagi.youtube_skip", "skip");
});
