"""Install or remove this companion for the current user without admin access."""
import json
import os
from pathlib import Path
import shlex
import shutil
import sys

NAME = "com.bxff.readaloud"
FILES = ["host.py", "player.js", "index.html", "style.css", "speech.js", "icon.svg"]
source = Path(__file__).resolve().parent


def install(remove=False):
    if sys.platform == "darwin":
        support = Path.home() / "Library/Application Support"
        target = support / "Read Aloud Companion"
        manifests = [support / name / "NativeMessagingHosts" / (NAME + ".json")
                     for name in ("Mozilla", "zen")]
        runner = target / "run"
    elif os.name == "nt":
        import winreg
        target = Path(os.environ["LOCALAPPDATA"]) / "Read Aloud Companion"
        manifests = [target / (NAME + ".json")]
        runner = target / "run.bat"
        key = r"Software\Mozilla\NativeMessagingHosts" + "\\" + NAME
    else:
        sys.exit("Requires macOS or Windows.")
    if remove:
        if os.name == "nt":
            try:
                winreg.DeleteKey(winreg.HKEY_CURRENT_USER, key)
            except FileNotFoundError:
                pass
        for path in manifests + [runner] + [target / f for f in FILES]:
            path.unlink(missing_ok=True)
        if target.exists() and not any(target.iterdir()):
            target.rmdir()
        print("Removed Read Aloud Companion.")
        return
    for name in FILES:
        if not (source / name).is_file():
            sys.exit("Extract the complete companion archive before installing.")
    target.mkdir(mode=0o700, parents=True, exist_ok=True)
    for name in FILES:
        shutil.copyfile(source / name, target / name)
    if os.name == "nt":
        runner.write_text('@echo off\n"%s" -u "%s"\n' % (sys.executable, target / "host.py"), encoding="mbcs")
    else:
        runner.write_text("#!/bin/sh\nexec " + shlex.join([sys.executable, "-u", str(target / "host.py")]) + "\n")
        runner.chmod(0o700)
    for path in manifests:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(dict(name=NAME, type="stdio", path=str(runner),
            description="Read Aloud Companion", allowed_extensions=["read-aloud-companion@bxff"]), indent=2))
    if os.name == "nt":
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key) as handle:
            winreg.SetValueEx(handle, "", 0, winreg.REG_SZ, str(manifests[0]))
    print("Installed. Select a word in Firefox or Zen, then activate Read Aloud Companion.")


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["--remove"]):
        sys.exit("Usage: install.py [--remove]")
    install("--remove" in sys.argv)
