import QtQuick
import QtWebEngine

Rectangle {
    id: root
    width: 1280
    height: 720
    color: "#10111d"
    readonly property int renderer: web.renderProcessPid
    WebEngineView {
        id: web
        anchors.fill: parent
        profile: WebEngineProfile { offTheRecord: true }
        settings.playbackRequiresUserGesture: false
        url: probeUrl
    }
    // This overlay lives in Qt Quick, outside the HTML document.
    Rectangle {
        anchors.right: parent.right
        anchors.top: parent.top
        anchors.margins: 24
        width: 246
        height: 56
        radius: 14
        color: "#e6c3c6ff"
        Text {
            anchors.centerIn: parent
            text: "nagi   /   Qt Quick overlay"
            color: "#161629"
            font.pixelSize: 18
        }
    }
}
