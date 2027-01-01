#include "input/Controller.hpp"
#include <QCursor>
#include "launcher/Firefox.hpp"
#include <QQmlEngine>
#include <QElapsedTimer>
#include <QGuiApplication>
#include <QLockFile>
#include <QQmlContext>
#include <QQuickView>
#include <QStandardPaths>
#include <QTimer>

using nagi::Action;

/// Bridge the Qt event loop to SDL without letting a background launcher
/// react to input intended for a foreground player.
class Shell final : public QObject {
    Q_OBJECT
    Q_PROPERTY(int setup READ setup NOTIFY setupChanged)
public:
    explicit Shell(QQuickView& view) : view_(view) {
        connect(&browser_, &nagi::Firefox::ended, this, [this](bool failed) {
            controller_.pause();
            view_.raise();
            view_.requestActivate();
            updateRate();
            if (failed)
                emit launchFailed();
        });
        clock_.start();
        connect(&timer_, &QTimer::timeout, this, &Shell::poll);
        connect(&view_, &QWindow::activeChanged, this, [this] {
            updateRate();
        });
        timer_.start(16);
    }

    /// -2 is explicit keyboard mode. -1 waits for a controller while accepting
    /// keyboard input. Steps 0 through 4 request calibration.
    int setup() const { return setup_; }

    Q_INVOKABLE void toggleInput() {
        keyboard_ = !keyboard_;
        controller_.reset();
        poll();
    }

    Q_INVOKABLE void toggleFullscreen() {
        if (view_.visibility() == QWindow::FullScreen) {
            view_.showNormal();
            view_.unsetCursor();
        } else {
            view_.setCursor(QCursor(Qt::BlankCursor));
            view_.showFullScreen();
        }
    }

    Q_INVOKABLE bool launch(int index) { return open(index, false); }
    Q_INVOKABLE bool launchFamilyYouTube() { return open(1, true); }

    Q_INVOKABLE void key(int key) {
        if (browser_.active()) {
            if (key == Qt::Key_Escape)
                browser_.requestHome();
            return;
        }
        if (key == Qt::Key_F6) {
            toggleInput();
            return;
        }
        if (key == Qt::Key_F11) {
            toggleFullscreen();
            return;
        }
        // Ignore X11 joystick-to-keyboard echoes during calibration and play.
        if (setup_ >= 0)
            return;
        switch (key) {
        case Qt::Key_Left: dispatch(Action::Left); break;
        case Qt::Key_Right: dispatch(Action::Right); break;
        case Qt::Key_Up: dispatch(Action::Up); break;
        case Qt::Key_Down: dispatch(Action::Down); break;
        case Qt::Key_Return:
        case Qt::Key_Enter: dispatch(Action::Select); break;
        case Qt::Key_Backspace:
        case Qt::Key_Escape: dispatch(Action::Back); break;
        }
    }

    Q_INVOKABLE int next(int current, int count, int columns, int action) const {
        return nagi::move(current, count, columns, static_cast<Action>(action));
    }

signals:
    void setupChanged();
    void navigate(int action);
    void selectTile();
    void back();
    void launchFailed();
    void homePressed();

private:
    bool open(int index, bool family) {
        if (!browser_.open(index, family))
            return false;
        controller_.pause();
        updateRate();
        return true;
    }

    void updateRate() {
        timer_.setInterval(browser_.active() ? 32 : (view_.isActive() ? 16 : 250));
    }

    void poll() {
        const bool kiosk = browser_.active();
        // Never calibrate behind Firefox. Reconnects need a visible prompt.
        const bool listen = kiosk ? controller_.step() == nagi::Mapping::Step::Ready
                                  : view_.isActive();
        const auto action = controller_.poll(clock_.elapsed(), listen && !keyboard_);
        if (kiosk) {
            if (action == Action::Home)
                browser_.requestHome();
            return;
        }
        const int step = keyboard_ ? -2 : (controller_.connected()
            ? static_cast<int>(controller_.step()) : -1);
        if (step != setup_) {
            setup_ = step;
            emit setupChanged();
        }
        dispatch(action);
    }

    void dispatch(Action action) {
        switch (action) {
        case Action::None: break;
        case Action::Home: emit homePressed(); break;
        case Action::Select: emit selectTile(); break;
        case Action::Back: emit back(); break;
        default: emit navigate(static_cast<int>(action)); break;
        }
    }

    QQuickView& view_;
    nagi::Controller controller_;
    nagi::Firefox browser_;
    QElapsedTimer clock_;
    QTimer timer_;
    int setup_ = -1;
    bool keyboard_ = false;
};

int main(int argc, char** argv) {
    // The user service owns login startup. Plasma session restore must not
    // relaunch an unsupervised copy alongside it.
    QCoreApplication::setAttribute(Qt::AA_DisableSessionManager);
    QGuiApplication app(argc, argv);
    app.setApplicationName("nagi");
    const bool smoke = app.arguments().contains("--smoke-test");
    QLockFile lock(QStandardPaths::writableLocation(QStandardPaths::RuntimeLocation) + "/nagi.lock");
    lock.setStaleLockTime(0);
    // Offscreen startup checks must also work during a deployed session.
    if (!smoke && !lock.tryLock()) {
        qWarning("Cannot acquire Nagi session lock");
        return 1;
    }
    // Let Switchroot expose the Linux input devices instead of claiming
    // Nintendo HID interfaces alongside the operating system.
    SDL_SetHint("SDL_JOYSTICK_HIDAPI_SWITCH", "0");
    SDL_SetHint("SDL_JOYSTICK_HIDAPI_JOY_CONS", "0");
    SDL_SetHint(SDL_HINT_JOYSTICK_ALLOW_BACKGROUND_EVENTS, "1");
    if (SDL_Init(SDL_INIT_JOYSTICK) != 0)
        qWarning("SDL joystick initialization failed: %s", SDL_GetError());
    int result = 1;
    {
        QQuickView view;
        Shell shell(view);
        QObject::connect(view.engine(), &QQmlEngine::quit, &app, &QCoreApplication::quit);
        view.rootContext()->setContextProperty("shell", &shell);
        view.setResizeMode(QQuickView::SizeRootObjectToView);
        view.setSource(QUrl("qrc:/ui/Main.qml"));
        if (view.status() == QQuickView::Ready) {
            view.resize(1024, 576);
            if (smoke)
                QTimer::singleShot(150, &app, &QCoreApplication::quit);
            if (smoke || app.arguments().contains("--windowed"))
                view.show();
            else
                shell.toggleFullscreen();
            result = app.exec();
        }
        view.setSource(QUrl());
    }
    SDL_Quit();
    return result;
}

#include "main.moc"
