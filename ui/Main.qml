import QtQuick
import QtQml

Rectangle {
    id: root
    width: 1280
    height: 720
    focus: true
    gradient: Gradient {
        GradientStop { position: 0; color: "#191a29" }
        GradientStop { position: 1; color: "#090a10" }
    }

    readonly property real unit: Math.min(width / 1280, height / 720)
    readonly property var titles: ["Netflix", "YouTube", "Max",
                                   qsTr("Controls"), qsTr("Toggle fullscreen"), qsTr("Exit to desktop")]
    readonly property var prompts: [qsTr("Press A"), qsTr("Press B"),
                                    qsTr("Move the stick right"), qsTr("Move the stick down"),
                                    qsTr("Press Home or another return button")]
    readonly property bool learning: shell.setup >= 0 && shell.setup < prompts.length
    // Avoid flashing a prompt during Bluetooth discovery. Keyboard users can
    // dismiss it without disabling the automatic handoff to a late controller.
    property bool waiting: false
    property bool dismissed: false
    readonly property bool missing: shell.setup === -1
    onMissingChanged: {
        waiting = false
        dismissed = false
    }
    Timer {
        interval: 2000
        running: root.missing && !root.dismissed && !root.waiting
        onTriggered: root.waiting = root.missing && !root.dismissed
    }
    function dismissPrompt() {
        dismissed = true
        waiting = false
    }
    property int selected: 0
    property int profileIndex: 0
    readonly property bool choosing: panel === "profiles"
    property string panel: ""
    property bool errorVisible: false
    property string timeText: Qt.formatTime(new Date(), "HH:mm")

    Keys.onPressed: event => {
        if (!event.isAutoRepeat) {
            const wasWaiting = root.waiting
            if (root.missing)
                root.dismissPrompt()
            // A wake-up Enter must never open a streaming service.
            if (!wasWaiting || (event.key !== Qt.Key_Return && event.key !== Qt.Key_Enter))
                shell.key(event.key)
        }
        event.accepted = true
    }

    function failed() {
        errorVisible = true
        clearError.restart()
    }

    Timer { id: clearError; interval: 4500; onTriggered: root.errorVisible = false }
    Timer {
        interval: 10000
        running: true
        repeat: true
        onTriggered: root.timeText = Qt.formatTime(new Date(), "HH:mm")
    }

    Connections {
        target: shell
        function onNavigate(action) {
            if (root.choosing)
                root.profileIndex = shell.next(root.profileIndex, 2, 2, action)
            else if (!root.panel)
                root.selected = shell.next(root.selected, root.titles.length, 3, action)
        }
        function onBack() {
            if (root.panel)
                root.panel = ""
            else
                root.selected = 0
        }
        function onHomePressed() { root.panel = "" }
        function onLaunchFailed() { root.failed() }
        function onSelectTile() {
            if (root.panel === "exit") {
                Qt.quit()
            } else if (root.choosing) {
                root.panel = ""
                const sent = root.profileIndex === 0 ? shell.launchFamilyYouTube() : shell.launch(1)
                if (!sent)
                    root.failed()
            } else if (root.panel) {
                root.panel = ""
            } else if (root.selected === 1) {
                // A second viewer should never inherit the last personal choice.
                root.profileIndex = 0
                root.panel = "profiles"
            } else if (root.selected < 3) {
                if (!shell.launch(root.selected))
                    root.failed()
            } else if (root.selected === 3) {
                root.panel = "controls"
            } else if (root.selected === 4) {
                shell.toggleFullscreen()
            } else {
                root.panel = "exit"
            }
        }
    }

    Item {
        width: 1280
        height: 720
        anchors.centerIn: parent
        scale: root.unit
        Text {
            x: 84; y: 48
            text: "nagi"
            color: "#c3c6ff"
            font { pixelSize: 52; bold: true; letterSpacing: -2 }
        }
        Text {
            x: 650; y: 70; width: 546
            horizontalAlignment: Text.AlignRight
            color: "#c8c9da"
            font.pixelSize: 22
            text: (shell.setup < 0 ? qsTr("Keyboard") : qsTr("Joy-Con")) + "    ·    " + root.timeText
        }
        Text {
            x: 84; y: 156
            text: qsTr("Watch")
            color: "white"
            font { pixelSize: 30; weight: Font.DemiBold }
        }
        Repeater {
            model: root.titles.length
            delegate: Rectangle {
                id: tile
                required property int index
                readonly property bool current: root.selected === index && !root.panel && !root.learning
                readonly property bool service: index < 3
                x: 84 + (index % 3) * 376
                y: service ? 218 : 468
                width: 360
                height: service ? 218 : 88
                radius: 20
                scale: current ? 1.035 : 1
                Behavior on scale { NumberAnimation { duration: 125; easing.type: Easing.OutCubic } }
                gradient: Gradient {
                    GradientStop {
                        position: 0
                        color: ["#ab253c", "#f7f9fc", "#285cd6", "#292b3b", "#292b3b", "#292b3b"][tile.index]
                    }
                    GradientStop {
                        position: 1
                        color: ["#490d20", "#cad9e8", "#14226c", "#1a1b28", "#1a1b28", "#1a1b28"][tile.index]
                    }
                }
                Rectangle {
                    anchors.fill: parent
                    anchors.margins: -5
                    color: "transparent"
                    radius: 24
                    border.width: 4
                    border.color: "#c3c6ff"
                    visible: tile.current
                }
                Text {
                    anchors.centerIn: parent
                    text: root.titles[tile.index]
                    font.pixelSize: tile.service ? 43 : 22
                    font.weight: tile.service ? Font.Bold : Font.Medium
                    color: tile.index === 1 ? "#152338" : "#f5f9ff"
                }
            }
        }
        Text {
            anchors.horizontalCenter: parent.horizontalCenter
            y: 628
            font.pixelSize: 21
            color: root.errorVisible ? "#ffb0ae" : "#c8c9da"
            text: root.errorVisible ? qsTr("Firefox could not start or exited unexpectedly")
                  : shell.setup < 0 ? qsTr("Arrows  ·  Move       Enter  ·  Select       Esc  ·  Back")
                  : qsTr("Stick  ·  Move       A  ·  Select       B  ·  Back       Home  ·  Return")
        }
    }

    Rectangle {
        anchors.fill: parent
        visible: root.learning || root.panel !== ""
        color: "#f20c0d16"
        Column {
            anchors.centerIn: parent
            spacing: 24 * root.unit
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                font { pixelSize: 40 * root.unit; bold: true }
                color: "#c3c6ff"
                text: root.learning ? root.prompts[shell.setup]
                      : root.choosing ? qsTr("Who's watching YouTube?")
                      : root.panel === "exit" ? qsTr("Exit to desktop?") : qsTr("Controls")
            }
            Row {
                visible: root.choosing && !root.learning
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 24 * root.unit
                Repeater {
                    model: [qsTr("Family"), qsTr("Personal")]
                    delegate: Rectangle {
                        required property int index
                        required property string modelData
                        readonly property bool chosen: index === root.profileIndex
                        width: 280 * root.unit
                        height: 112 * root.unit
                        radius: 18 * root.unit
                        color: chosen ? "#c3c6ff" : "#292b3b"
                        Text {
                            anchors.centerIn: parent
                            text: parent.modelData
                            color: parent.chosen ? "#10111f" : "#f5f5fa"
                            font.pixelSize: 28 * root.unit
                            font.bold: true
                        }
                    }
                }
            }
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                font.pixelSize: 23 * root.unit
                horizontalAlignment: Text.AlignHCenter
                color: "white"
                text: root.learning ? qsTr("Hold the right Joy-Con upright. Release after each step.\nF6 switches to keyboard.")
                      : root.choosing ? qsTr("Left / Right   Choose      A   Open      B   Back")
                      : root.panel === "exit" ? qsTr("A / Enter   Confirm      B / Esc   Cancel")
                      : qsTr("Stick / arrows   Move      A / Enter   Open      B / Esc   Back\nF6   Switch input      F11   Toggle fullscreen")
            }
        }
    }

    Rectangle {
        anchors.fill: parent
        visible: root.waiting && root.missing
        color: "#10111f"
        Item {
            width: 1280
            height: 720
            anchors.centerIn: parent
            scale: root.unit
            Text {
                x: 84; y: 48
                text: "nagi"
                color: "#c3c6ff"
                font { pixelSize: 52; bold: true; letterSpacing: -2 }
            }
            // Upright right controller. Mark A so the wake action is clear
            // even at TV distance or before the first calibration.
            Rectangle {
                anchors.horizontalCenter: parent.horizontalCenter
                y: 116
                width: 104; height: 204; radius: 45
                color: "#303253"
                border.color: "#c3c6ff"; border.width: 3
                Repeater {
                    model: 4
                    delegate: Rectangle {
                        required property int index
                        x: [40, 66, 40, 14][index]
                        y: [24, 50, 76, 50][index]
                        width: 24; height: 24; radius: 12
                        color: index === 1 ? "#ffffff" : "#8387ae"
                        Text {
                            anchors.centerIn: parent
                            text: parent.index === 1 ? "A" : ""
                            color: "#181a31"
                            font { pixelSize: 17; bold: true }
                        }
                    }
                }
                Rectangle {
                    x: 30; y: 121
                    width: 44; height: 44; radius: 22
                    color: "#161729"
                    border.color: "#9296bd"; border.width: 3
                }
            }
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                y: 354
                text: qsTr("Connect your right Joy-Con")
                color: "#fafaff"
                font { pixelSize: 44; bold: true }
            }
            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                y: 430
                text: qsTr("Press A to wake it, then release. You can also attach it to the console.")
                color: "#c8c9da"
                font.pixelSize: 24
            }
            Row {
                anchors.horizontalCenter: parent.horizontalCenter
                y: 532
                spacing: 20
                Repeater {
                    model: [qsTr("Continue without controller"), qsTr("Exit to desktop")]
                    delegate: Rectangle {
                        required property int index
                        required property string modelData
                        width: index === 0 ? 340 : 230
                        height: 68; radius: 16
                        color: tap.pressed ? "#55597e" : "#292b43"
                        Text {
                            anchors.centerIn: parent
                            text: parent.modelData
                            color: "#f5f5fa"
                            font.pixelSize: 21
                        }
                        MouseArea {
                            id: tap
                            anchors.fill: parent
                            onClicked: {
                                if (parent.index === 0)
                                    root.dismissPrompt()
                                else
                                    Qt.quit()
                            }
                        }
                    }
                }
            }
        }
    }
}
