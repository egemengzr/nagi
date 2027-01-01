#pragma once

#include <QDir>
#include <QFileInfo>
#include <QProcess>
#include <QStandardPaths>
#include <QStringList>
#include <array>

namespace nagi {

/// Only launch known sites. Profiles persist across starts but never share
/// cookies with the desktop browser or an existing Chromium installation.
inline QStringList firefoxArguments(int tile, bool family, const QString& base) {
    static const std::array<QString, 3> urls{
        QStringLiteral("https://www.netflix.com/"),
        QStringLiteral("https://www.youtube.com/"),
        QStringLiteral("https://www.max.com/")
    };
    if (tile < 0 || tile >= static_cast<int>(urls.size()) || (family && tile != 1)
        || !QDir::isAbsolutePath(base))
        return {};

    const QString profiles = base + "/firefox";
    const QString path = profiles + (family ? "/family" : "/personal");
    if (QFileInfo(profiles).isSymLink() || QFileInfo(path).isSymLink()
        || !QDir().mkpath(path))
        return {};

    return {"--no-remote", "--profile", path, "--kiosk", urls[tile]};
}

/// Own exactly one Firefox child. Never send signals by executable name.
/// Release the launcher as soon as startup fails or the process exits.
class Firefox final : public QObject {
    Q_OBJECT
public:
    explicit Firefox(QObject* parent = nullptr) : QObject(parent) {
        connect(&child_, &QProcess::started, this, [this] {
            if (closing_)
                child_.terminate();
        });
        connect(&child_, &QProcess::errorOccurred, this, [this](QProcess::ProcessError error) {
            if (error == QProcess::FailedToStart)
                finish(true);
        });
        connect(&child_, &QProcess::finished, this, [this](int code, QProcess::ExitStatus status) {
            finish(!closing_ && (code != 0 || status != QProcess::NormalExit));
        });
    }

    bool active() const { return active_; }

    /// Returns false on preflight failure. Later failures arrive through ended().
    bool open(int tile, bool family) {
        if (active_)
            return false;
        const auto binary = QStandardPaths::findExecutable("firefox");
        if (binary.isEmpty())
            return false;
        const auto args = firefoxArguments(tile, family,
            QStandardPaths::writableLocation(QStandardPaths::AppDataLocation));
        if (args.isEmpty())
            return false;
        active_ = true;
        closing_ = false;
        // Keep browser logs and account-specific URLs out of the SSH console.
        child_.setStandardOutputFile(QProcess::nullDevice());
        child_.setStandardErrorFile(QProcess::nullDevice());
        child_.start(binary, args);
        return true;
    }

    /// Ask the dedicated kiosk process to exit, without force-killing it.
    void requestHome() {
        if (!active_ || closing_)
            return;
        closing_ = true;
        if (child_.state() == QProcess::Running)
            child_.terminate();
    }

signals:
    void ended(bool failed);

private:
    void finish(bool failed) {
        if (!active_)
            return;
        active_ = false;
        closing_ = false;
        emit ended(failed);
    }

    QProcess child_;
    bool active_ = false;
    bool closing_ = false;
};
} // namespace nagi
