"""Run the same IDEA project with cached Maven dependencies only."""
import os
import sys
import webbrowser
import subprocess
from pathlib import Path

import start

def main():
    os.environ.update(ADV1_HEADLESS="1", MAVEN_ARGS="--offline", NO_PROXY="127.0.0.1,localhost")
    # Use UTF-8 output from the existing launcher, also when called from pythonw.
    process = subprocess.run(
        [sys.executable, "-X", "utf8", str(Path(__file__).with_name("start.py"))],
        cwd=start.PROJECT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        encoding="utf-8", errors="replace", creationflags=subprocess.CREATE_NO_WINDOW,
    )
    if process.returncode:
        raise RuntimeError(process.stdout[-900:])
    if "--check" not in sys.argv:
        webbrowser.open(start.URL + "partners.html?network=1")

if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        if "--check" in sys.argv:
            raise
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, str(error), "广告系统启动失败", 16)
        sys.exit(1)
