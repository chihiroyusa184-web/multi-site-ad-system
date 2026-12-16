"""本机启动工具：构建项目、运行 Tomcat、打开浏览器。"""
import os
import hashlib
import json
from pathlib import Path
import re
import signal
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser

PROJECT = Path(__file__).resolve().parent.parent
LOCAL = PROJECT / 'local'
JDK = Path(os.environ.get('ADV1_JAVA_HOME', Path.home() / 'Documents/Codex/2026-11-10/new-chat/.runtime/web-lab1/jdk-17.0.21.1+2'))
TOMCAT = Path(os.environ.get('ADV1_TOMCAT_HOME', r'D:\yingyong\apache-tomcat-11.0.27'))
MAVEN = Path(os.environ.get('ADV1_MAVEN_CMD', r'D:\yingyong\IntelliJ IDEA 2026.2.3\plugins\maven-plugin\lib\maven3\bin\mvn.cmd'))
URL = 'http://127.0.0.1:8190/ad-v1/'
STAMP = LOCAL / 'running-build.json'


def listening():
    try:
        with socket.create_connection(('127.0.0.1', 8190), timeout=1):
            return True
    except OSError:
        return False


def server_responds():
    try:
        with urllib.request.urlopen(URL + 'api/console', timeout=3) as response:
            return response.status == 200 and json.load(response).get('demo') is True
    except (OSError, UnicodeError):
        return False


def source_fingerprint():
    digest = hashlib.sha256()
    files = [PROJECT / 'pom.xml', LOCAL / 'LocalTomcat.java', LOCAL / 'start.py']
    files.extend(path for path in (PROJECT / 'src').rglob('*') if path.is_file())
    for path in sorted(files, key=lambda item: str(item.relative_to(PROJECT))):
        digest.update(str(path.relative_to(PROJECT)).replace('\\', '/').encode('utf-8'))
        digest.update(b'\0')
        digest.update(path.read_bytes())
        digest.update(b'\0')
    return digest.hexdigest()


def listener_pid():
    output = subprocess.check_output(['netstat', '-ano', '-p', 'tcp'], text=True,
                                     encoding='utf-8', errors='replace')
    matches = set()
    for line in output.splitlines():
        fields = line.split()
        if (len(fields) >= 5 and fields[0].upper() == 'TCP' and
                re.search(r':8190$', fields[1]) and fields[3].upper() == 'LISTENING'):
            matches.add(int(fields[4]))
    if len(matches) != 1:
        raise RuntimeError('无法确认 8190 端口归属，请检查端口占用。')
    return matches.pop()


def verify_own_process(pid):
    # 只重启命令行同时包含本项目启动类、WAR 和 Tomcat 目录的 Java 进程。
    query = f"(Get-CimInstance Win32_Process -Filter 'ProcessId={pid}').CommandLine"
    command = subprocess.check_output(['powershell.exe', '-NoProfile', '-Command', query],
                                      text=True, encoding='utf-8', errors='replace').lower().replace('/', '\\')
    required = [str(JDK / 'bin/java.exe').lower(), 'localtomcat',
                str(LOCAL / 'tomcat').lower(), str(PROJECT / 'target/ad-v1.war').lower()]
    if not all(value in command for value in required):
        raise RuntimeError('8190 被其他程序占用；为避免影响其他程序，未停止它。')


def main():
    for path in (JDK / 'bin/java.exe', JDK / 'bin/javac.exe', TOMCAT / 'lib', MAVEN):
        if not path.exists():
            raise RuntimeError('找不到运行所需文件：' + str(path))
    fingerprint = source_fingerprint()
    old_pid = None
    if listening():
        old_pid = listener_pid()
        verify_own_process(old_pid)
        try:
            stamp = json.loads(STAMP.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            stamp = {}
        if stamp.get('pid') == old_pid and stamp.get('source') == fingerprint and server_responds():
            print('网站已是最新版本：' + URL, flush=True)
            if not os.environ.get('ADV1_HEADLESS'):
                webbrowser.open(URL)
            return
    environment = os.environ.copy()
    environment['JAVA_HOME'] = str(JDK)
    environment['PATH'] = str(JDK / 'bin') + os.pathsep + environment.get('PATH', '')
    print('正在编译项目，请稍等……', flush=True)
    subprocess.run([str(MAVEN), '-q', 'package'], cwd=PROJECT, env=environment, check=True)
    war = PROJECT / 'target/ad-v1.war'
    if not war.exists():
        raise RuntimeError('编译完成，但找不到项目 WAR 文件。')
    classes = LOCAL / 'classes'
    classes.mkdir(parents=True, exist_ok=True)
    classpath = str(classes) + ';' + str(TOMCAT / 'lib/*') + ';' + str(TOMCAT / 'bin/tomcat-juli.jar')
    subprocess.run([str(JDK / 'bin/javac.exe'), '-encoding', 'UTF-8', '-cp', classpath,
                    '-d', str(classes), str(LOCAL / 'LocalTomcat.java')], check=True, cwd=PROJECT)
    if source_fingerprint() != fingerprint:
        raise RuntimeError('编译期间源码发生变化，请再运行一次。')
    if old_pid is not None:
        if listener_pid() != old_pid:
            raise RuntimeError('端口使用者发生变化，未停止任何程序，请重试。')
        verify_own_process(old_pid)
        print('正在更新本项目服务，保留广告数据库……', flush=True)
        os.kill(old_pid, signal.SIGTERM)
        for _ in range(100):
            if not listening():
                break
            time.sleep(.1)
        else:
            raise RuntimeError('旧服务未能退出，请稍后重试。')
    (PROJECT / 'data').mkdir(exist_ok=True)
    with (LOCAL / 'tomcat.log').open('ab') as log:
        process = subprocess.Popen([
            str(JDK / 'bin/java.exe'), '-Dfile.encoding=UTF-8',
            '-Dadv1.data=' + str(PROJECT / 'data'), '-cp', classpath, 'LocalTomcat',
            str(LOCAL / 'tomcat'), str(war), str(TOMCAT),
        ], cwd=PROJECT, env=environment, stdin=subprocess.DEVNULL, stdout=log, stderr=log,
            creationflags=subprocess.CREATE_NO_WINDOW | subprocess.DETACHED_PROCESS)
    for _ in range(100):
        if process.poll() is not None:
            raise RuntimeError('Tomcat 启动失败，请查看 local/tomcat.log。')
        if server_responds():
            STAMP.write_text(json.dumps({'pid': process.pid, 'source': fingerprint}), encoding='utf-8')
            print('网站已启动：' + URL, flush=True)
            if not os.environ.get('ADV1_HEADLESS'):
                webbrowser.open(URL)
            return
        time.sleep(0.3)
    process.terminate()
    raise RuntimeError('启动超时，请查看 local/tomcat.log。')


if __name__ == '__main__':
    try:
        main()
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        print('启动失败：' + str(error), file=sys.stderr, flush=True)
        sys.exit(1)
