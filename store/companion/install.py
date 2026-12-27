"""Register the two native messaging endpoints for the current user only."""
import json
import os
from pathlib import Path
import shlex
import shutil
import sys

NAME = "com.bxff.readaloud.direct"
EDGE_ID = "aopploagnbealblljmeobpidjefmapmm"
source = Path(__file__).resolve().parent


def install(remove=False):
    mac = sys.platform == "darwin"
    if mac:
        support = Path.home() / "Library/Application Support"
        target = support / "Read Aloud Direct"
        paths = {name: support / name / "NativeMessagingHosts" / (NAME + ".json")
                 for name in ("Mozilla", "zen", "Microsoft Edge")}
    elif os.name == "nt":
        import winreg
        target = Path(os.environ["LOCALAPPDATA"]) / "Read Aloud Direct"
        paths = {"Mozilla": target / "firefox.json", "Microsoft Edge": target / "edge.json"}
    else:
        sys.exit("Requires macOS or Windows.")
    host = target / "host.py"
    if not remove:
        target.mkdir(mode=0o700, parents=True, exist_ok=True)
        shutil.copyfile(source / "host.py", host)
    for name, path in paths.items():
        edge = name == "Microsoft Edge"
        runner = target / (("edge" if edge else "firefox") + ("" if mac else ".bat"))
        if not mac:
            product = r"Microsoft\Edge" if edge else "Mozilla"
            key = "Software\\%s\\NativeMessagingHosts\\%s" % (product, NAME)
        if remove:
            if not mac:
                try:
                    winreg.DeleteKey(winreg.HKEY_CURRENT_USER, key)
                except FileNotFoundError:
                    pass
            path.unlink(missing_ok=True)
            runner.unlink(missing_ok=True)
            continue
        if mac:
            args = [sys.executable, "-u", str(host)] + (["--edge"] if edge else [])
            runner.write_text("#!/bin/sh\nexec " + shlex.join(args) + "\n")
            runner.chmod(0o700)
        else:
            runner.write_text('@echo off\n"%s" -u "%s"%s\n' % (
                sys.executable, host, " --edge" if edge else ""), encoding="mbcs")
        access = ({"allowed_origins": [f"chrome-extension://{EDGE_ID}/"]} if edge else
                  {"allowed_extensions": ["read-aloud-companion@bxff"]})
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(dict(name=NAME, type="stdio", path=str(runner),
            description="Read Aloud Companion", **access), indent=2))
        if not mac:
            with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key) as handle:
                winreg.SetValueEx(handle, "", 0, winreg.REG_SZ, str(path))
    if remove:
        host.unlink(missing_ok=True)
        (target / "player.json").unlink(missing_ok=True)
        if target.exists() and not any(target.iterdir()):
            target.rmdir()
        print("Removed the native messaging hosts.")
    else:
        print("Native hosts installed. Install the matching Edge extension before reading.")
        print("Starting a reading command sends reading text to Microsoft, including local HTML.")


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["--remove"]):
        sys.exit("Usage: install.py [--remove]")
    install("--remove" in sys.argv)
