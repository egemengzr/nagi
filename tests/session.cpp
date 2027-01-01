#include "launcher/Firefox.hpp"
#include <QCoreApplication>
#include <QDebug>
#include <QFile>
#include <QTemporaryDir>
#include <QTimer>

static int fail(int code, const QString& message) {
    qCritical().noquote() << "firefox_session:" << message << "(exit" << code << ")";
    return code;
}

// Exercise the process lifecycle without opening websites or touching real profiles.
int main(int argc, char** argv) {
    QCoreApplication app(argc, argv);
    QTemporaryDir root;
    if (!root.isValid())
        return fail(1, root.errorString());

    // firefoxArguments creates a directory named firefox. Keep that directory
    // outside the executable search path, which needs a file of the same name.
    const QString data = root.filePath("data");
    const QString bin = root.filePath("bin");
    if (!QDir().mkpath(bin))
        return fail(1, "Could not create the test bin directory");
    const auto personal = nagi::firefoxArguments(1, false, data);
    const auto family = nagi::firefoxArguments(1, true, data);
    if (family.size() != 5 || personal.size() != 5 || family[2] == personal[2]
        || !family.contains("--kiosk") || !family.contains("--no-remote")
        || !nagi::firefoxArguments(-1, false, data).isEmpty()
        || !nagi::firefoxArguments(0, true, data).isEmpty())
        return fail(2, "Unexpected profile paths, kiosk flags or service validation");

    if (!qputenv("PATH", bin.toUtf8()) || !qputenv("XDG_DATA_HOME", data.toUtf8()))
        return fail(3, "Could not isolate the test environment");
    nagi::Firefox session;
    if (session.open(0, false))
        return fail(3, "Launch succeeded with an empty test PATH");

    QFile stub(root.filePath("bin/firefox"));
    if (!stub.open(QIODevice::WriteOnly | QIODevice::NewOnly))
        return fail(4, "Cannot create Firefox stub: " + stub.errorString());
    const QByteArray script = "#!/bin/sh\nexec /bin/sleep 30\n";
    if (stub.write(script) != script.size() || !stub.flush())
        return fail(4, "Cannot write Firefox stub: " + stub.errorString());
    stub.close();
    if (!stub.setPermissions(QFileDevice::ReadOwner | QFileDevice::ExeOwner))
        return fail(5, "Cannot make Firefox stub executable: " + stub.errorString());
    if (QStandardPaths::findExecutable("firefox") != stub.fileName())
        return fail(5, "Cannot resolve the test executable. Check temporary directory permissions.");

    bool homeRequested = false;
    QObject::connect(&session, &nagi::Firefox::ended, &app, [&](bool failure) {
        if (failure || !homeRequested || session.active())
            app.exit(fail(6, "Stub failed, exited before Home or remained active"));
        else
            app.exit(0);
    });
    if (!session.open(1, true))
        return fail(7, "Could not start the family session");
    if (session.open(1, false))
        return fail(7, "A second session was accepted");
    QTimer::singleShot(200, &session, [&] {
        homeRequested = true;
        session.requestHome();
    });
    QTimer::singleShot(4000, &app, [&app] {
        app.exit(fail(8, "Timed out waiting for the session to close"));
    });
    return app.exec();
}
