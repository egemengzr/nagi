#include <QFile>
#include <QGuiApplication>
#include <QQmlContext>
#include <QQuickItem>
#include <QQuickView>
#include <QTimer>
#include <QtWebEngineQuick>
#include <QtWebEngineCore/qtwebenginecoreglobal.h>

int main(int argc, char **argv) {
    QtWebEngineQuick::initialize();
    QGuiApplication app(argc, argv);
    app.setApplicationName("nagi-media-probe");
    if (argc != 2 || !QByteArray(argv[1]).startsWith("http://127.0.0.1:"))
        return 2;
    qInfo() << "Qt" << qVersion() << "Chromium" << qWebEngineChromiumVersion()
            << "security patch" << qWebEngineChromiumSecurityPatchVersion();
    QQuickView view;
    view.rootContext()->setContextProperty("probeUrl", QUrl(QString::fromUtf8(argv[1])));
    view.setResizeMode(QQuickView::SizeRootObjectToView);
    view.setSource(QUrl("qrc:/Probe.qml"));
    if (view.status() != QQuickView::Ready)
        return 1;
    view.showFullScreen();

    // Inspect this view's renderer, never an unrelated browser process.
    QTimer::singleShot(6500, &view, [&view] {
        const auto pid = view.rootObject()->property("renderer").toLongLong();
        QFile status(QString("/proc/%1/status").arg(pid));
        if (pid > 0 && status.open(QIODevice::ReadOnly)) {
            for (const auto &line : status.readAll().split('\n')) {
                if (line.startsWith("Seccomp:") || line.startsWith("NoNewPrivs:"))
                    qInfo().noquote() << "Renderer" << line.trimmed();
            }
        } else {
            qInfo() << "Renderer status unavailable";
        }
    });
    QTimer::singleShot(30000, &app, &QCoreApplication::quit);
    return app.exec();
}
