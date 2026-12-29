#!/usr/bin/python3
"""Glasswave OS desktop: a desktop-type GTK window showing ui/index.html, plus the few system actions the UI may ask for."""
import json, os, pathlib, shutil, signal, subprocess
import gi
gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gdk, Gio, GLib, Gtk, WebKit2

UI = pathlib.Path(__file__).resolve().parent / "ui" / "index.html"
TITLE = "GlasswaveShell"
ACTIONS = {
    "files": ["pcmanfm"], "terminal": ["lxterminal"], "browser": ["firefox-esr"], "editor": ["mousepad"],
    "network": ["lxterminal", "-e", "nmtui"], "sound": ["pavucontrol"], "install": ["install-debian"],
    "poweroff": ["systemctl", "poweroff"], "reboot": ["systemctl", "reboot"], "logout": ["openbox", "--exit"],
}

def run(*cmd):
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=2).stdout
    except (OSError, subprocess.TimeoutExpired):
        return ""

class Shell:
    def __init__(self):
        self.apps = {a.get_id(): a for a in Gio.AppInfo.get_all() if a.should_show() and a.get_id()}
        manager = WebKit2.UserContentManager()
        manager.register_script_message_handler("glasswave")
        manager.connect("script-message-received::glasswave", self.on_message)
        self.view = WebKit2.WebView.new_with_user_content_manager(manager)
        settings = self.view.get_settings()
        settings.set_enable_webgl(True)
        settings.set_allow_file_access_from_file_urls(True)
        self.view.connect("context-menu", lambda *_: True)
        self.view.connect("decide-policy", self.on_policy)
        self.win = Gtk.Window(title=TITLE)
        self.win.set_type_hint(Gdk.WindowTypeHint.DESKTOP)
        self.win.set_decorated(False)
        screen = self.win.get_screen()
        self.win.set_default_size(screen.get_width(), screen.get_height())
        self.win.move(0, 0)
        screen.connect("size-changed", lambda s: self.win.resize(s.get_width(), s.get_height()))
        self.win.add(self.view)
        self.win.connect("destroy", Gtk.main_quit)
        self.view.load_uri(UI.as_uri())
        self.win.show_all()
        GLib.timeout_add_seconds(1, self.tick)
        GLib.unix_signal_add(GLib.PRIORITY_DEFAULT, signal.SIGUSR1, self.summon)

    def on_policy(self, _view, decision, kind):
        # the privileged page never navigates anywhere else
        if kind == WebKit2.PolicyDecisionType.NAVIGATION_ACTION:
            if decision.get_navigation_action().get_request().get_uri() != UI.as_uri():
                decision.ignore()
                return True
        return False

    def js(self, call, data):
        code = f"window.glasswave && glasswave.{call}({json.dumps(data)})"
        self.view.evaluate_javascript(code, -1, None, None, None, None, None)

    def summon(self):
        run("wmctrl", "-k", "on")
        self.win.present()
        self.view.grab_focus()
        self.js("openLauncher", None)
        return True

    def on_message(self, _manager, result):
        msg = json.loads(result.get_js_value().to_string())
        cmd, arg = msg.get("cmd"), msg.get("arg")
        if cmd == "ready":
            apps = sorted(({"id": i, "name": a.get_display_name()} for i, a in self.apps.items()), key=lambda a: a["name"].lower())
            self.js("init", {"apps": apps, "live": os.path.exists("/run/live/medium") and bool(shutil.which("install-debian"))})
        elif cmd == "action" and arg in ACTIONS:
            try:
                subprocess.Popen(ACTIONS[arg], start_new_session=True)
            except OSError as e:
                print(e)
        elif cmd == "app" and arg in self.apps:
            self.apps[arg].launch([], None)
        elif cmd == "focus" and isinstance(arg, str) and arg.startswith("0x"):
            run("wmctrl", "-i", "-a", arg)
        elif cmd == "showdesktop":
            run("wmctrl", "-k", "on")

    def tick(self):
        windows = []
        for line in run("wmctrl", "-lx").splitlines():
            part = line.split(None, 4)
            if len(part) == 5 and part[4] != TITLE:
                windows.append({"id": part[0], "app": part[2].split(".")[-1], "title": part[4]})
        active = run("xprop", "-root", "_NET_ACTIVE_WINDOW").split()
        active = int(active[-1], 16) if active and active[-1].startswith("0x") else 0
        title = next((w["title"] for w in windows if int(w["id"], 16) == active), "Desktop")
        battery = None
        for f in pathlib.Path("/sys/class/power_supply").glob("BAT*/capacity"):
            battery = f.read_text().strip()
        self.js("state", {"windows": windows, "title": title, "battery": battery})
        return True

if __name__ == "__main__":
    Shell()
    Gtk.main()
