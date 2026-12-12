#!/usr/bin/python3
"""Poll a trusted main branch and activate CI-verified releases on the production VM."""
import argparse
import base64
import fcntl
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import subprocess
import tempfile
import time
from urllib.request import Request, urlopen

BASE = Path(os.environ['AFTERHOURS_UPDATE_ROOT']).resolve(strict=True)
STATE = Path('/var/lib/afterhours-update')
ARCHIVE = 'https://codeload.github.com/stanley021039/BGA/tar.gz'
API = 'https://api.github.com/repos/stanley021039/BGA'
UNIT = 'afterhours-local-preview.service'
DROPIN = Path('/etc/systemd/system') / (UNIT + '.d') / 'zzzz-afterhours-auto-update.conf'
DB = BASE / 'local-preview/data/afterhours.sqlite'
NODE = BASE / 'runtime/bin/node'
NPM = BASE / 'runtime/bin/npm'
ORIGIN = 'http://127.0.0.1:3000'


def run(*args, capture=False):
    return subprocess.run(args, check=True, text=True, capture_output=capture).stdout


def json_url(url):
    request = Request(url, headers={'Accept': 'application/json', 'User-Agent': 'Afterhours-VM-updater'})
    with urlopen(request, timeout=12) as response:
        return json.load(response)


def github(path):
    return json_url(API + path)


def as_ubuntu(*args):
    return run('runuser', '-u', 'ubuntu', '--', 'env', f'PATH={NODE.parent}:/usr/bin:/bin', *args)


def wait_ready(origin, version):
    for _ in range(24):
        try:
            if json_url(origin + '/api/version')['version'] == version:
                with urlopen(origin + '/', timeout=3) as response:
                    if response.status == 200 and 'text/html' in response.headers.get('Content-Type', ''):
                        return
        except (OSError, ValueError):
            pass
        time.sleep(1)
    raise RuntimeError(f'Health check failed for {origin} ({version})')


def eligible(sha):
    pulls = github(f'/commits/{sha}/pulls')
    if not any(p.get('merged_at') and p.get('merge_commit_sha') == sha
               and p['base']['ref'] == 'main' for p in pulls):
        return False
    runs = github(f'/actions/workflows/ci.yml/runs?event=push&branch=main&head_sha={sha}')['workflow_runs']
    for workflow in runs[:1]:
        if workflow['head_sha'] != sha or workflow['status'] != 'completed':
            return False
        jobs = github(f"/actions/runs/{workflow['id']}/attempts/{workflow['run_attempt']}/jobs")['jobs']
        return any(j['name'] == 'test-linux-node22' and j['conclusion'] == 'success'
                   for j in jobs)
    return False


def snapshot(source, target):
    with sqlite3.connect(source.as_uri() + '?mode=ro', uri=True) as original:
        with sqlite3.connect(target) as copy:
            original.backup(copy)
            if copy.execute('PRAGMA integrity_check').fetchone() != ('ok',):
                raise RuntimeError('SQLite integrity check failed')


def atomic_write(path, value):
    temp = path.with_suffix('.tmp')
    temp.write_text(value, encoding='utf-8')
    temp.replace(path)


def activate(release, version, previous, backup):
    old_dropin = DROPIN.read_text() if DROPIN.exists() else None
    run('systemctl', 'stop', UNIT)
    has_backup = False
    try:
        snapshot(DB, backup)
        has_backup = True
        atomic_write(DROPIN, f'[Service]\nWorkingDirectory={release}\nExecStart=\n'
                     f'ExecStart={NODE} {release}/server.js\n'
                     f'Environment=FRONTEND_ROOT={release}/frontend/dist\n')
        run('systemctl', 'daemon-reload')
        run('systemctl', 'start', UNIT)
        wait_ready(ORIGIN, version)
    except Exception:
        run('systemctl', 'stop', UNIT)
        if old_dropin is None:
            DROPIN.unlink(missing_ok=True)
        else:
            atomic_write(DROPIN, old_dropin)
        if has_backup:
            # Retain all attempted files including any writes during the failed start.
            for filename in (DB, Path(str(DB) + '-wal'), Path(str(DB) + '-shm')):
                if filename.exists():
                    filename.replace(backup.parent / (backup.name + '.failed-' + filename.name))
            shutil.copyfile(backup, DB)
            shutil.chown(DB, user='ubuntu', group='ubuntu')
            DB.chmod(0o600)
        run('systemctl', 'daemon-reload')
        run('systemctl', 'start', UNIT)
        wait_ready(ORIGIN, previous)
        raise


def update(check_only):
    head = github('/branches/main')['commit']
    sha = head['sha']
    if not re.fullmatch('[a-f0-9]{40}', sha):
        raise RuntimeError('Invalid main SHA')
    seen = STATE / 'seen-sha'
    if not check_only and seen.exists() and seen.read_text() == sha:
        return
    current = Path(run('systemctl', 'show', UNIT, '-p', 'WorkingDirectory', '--value',
                       capture=True).strip())
    if current == BASE / 'releases' / ('auto-' + sha):
        print(f'Already running {sha}', flush=True)
        return
    previous = json_url(ORIGIN + '/api/version')['version']
    if not eligible(sha):
        print(f'Waiting for merged main SHA {sha} and a passing Linux CI job', flush=True)
        return
    if check_only:
        print(f'Eligible {sha}. Current site {previous}. Dry run completed.', flush=True)
        return

    content = github(f'/contents/package.json?ref={sha}')
    version = json.loads(base64.b64decode(content['content']))['version']
    if tuple(map(int, version.split('.'))) <= tuple(map(int, previous.split('.'))):
        print(f'Already running {previous}; main has {version}', flush=True)
        atomic_write(seen, sha)
        return

    release = BASE / 'releases' / ('auto-' + sha)
    if release.exists():
        raise RuntimeError(f'Candidate {release} already exists; inspect previous attempt')
    build = Path(tempfile.mkdtemp(prefix='auto-build-', dir=BASE / 'releases'))
    shutil.chown(build, user='ubuntu', group='ubuntu')
    try:
        archive = build / '.afterhours-source.tar.gz'
        as_ubuntu('curl', '--http1.1', '--fail', '--location', '--silent', '--show-error',
                  '--retry', '3', '--retry-all-errors', '--connect-timeout', '12',
                  '--max-time', '300', '--output', archive, f'{ARCHIVE}/{sha}')
        as_ubuntu('tar', '--extract', '--gzip', '--file', archive, '--directory', build,
                  '--strip-components=1', '--no-same-owner', '--no-same-permissions')
        archive.unlink()
        if json.loads((build / 'package.json').read_text())['version'] != version:
            raise RuntimeError('Candidate package version did not match GitHub')
        as_ubuntu(NPM, '--prefix', build, 'ci', '--ignore-scripts')
        as_ubuntu(NPM, '--prefix', build / 'frontend', 'ci')
        as_ubuntu(NPM, '--prefix', build, 'run', 'frontend:build')
        as_ubuntu(NPM, '--prefix', build, 'run', 'perf:check', '--', '--build', '--runtime')

        # Use an isolated database and an unpublished loopback listener.
        test_db = build / 'deployment-smoke.sqlite'
        snapshot(DB, test_db)
        shutil.chown(test_db, user='ubuntu', group='ubuntu')
        with subprocess.Popen(['runuser', '-u', 'ubuntu', '--', 'env',
                               'HOST=127.0.0.1', 'PORT=3491',
                               'FRONTEND_ENABLED=true', f'FRONTEND_ROOT={build}/frontend/dist',
                               f'DB_FILE={test_db}', 'EXTERNAL_SIDE_EFFECTS_ENABLED=false',
                               'MARKET_AUTOMATION_ENABLED=false', 'COC_ADVENTURE_ENABLED=false',
                               'ACHIEVEMENT_PURPOSE=test', NODE, build / 'server.js'], cwd=build) as candidate:
            try:
                wait_ready('http://127.0.0.1:3491', version)
                with sqlite3.connect(test_db) as connection:
                    if connection.execute('PRAGMA integrity_check').fetchone() != ('ok',):
                        raise RuntimeError('Candidate database failed integrity check')
            finally:
                candidate.terminate()
                candidate.wait(timeout=15)
        for suffix in ('', '-wal', '-shm'):
            Path(str(test_db) + suffix).unlink(missing_ok=True)

        if github('/branches/main')['commit']['sha'] != sha:
            print(f'Main advanced during the build of {sha}', flush=True)
            return
        build.rename(release)
        backup_dir = Path(tempfile.mkdtemp(prefix='auto-', dir=BASE / 'backups'))
        activate(release, version, previous, backup_dir / 'afterhours.sqlite')
        atomic_write(STATE / 'seen-sha', sha)
        print(f'Activated {version} ({sha})', flush=True)
    finally:
        if build.exists():
            shutil.rmtree(build)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    STATE.mkdir(mode=0o700, exist_ok=True)
    with (STATE / 'update.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        update(args.check)


if __name__ == '__main__':
    main()
