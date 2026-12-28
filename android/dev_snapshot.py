"""Report local Android revisions against dev without switching or rebasing."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

REPOS = ('rac-engine', 'rac-native-launcher', 'rac1-native-game',
         'rac2-native-game', 'rac3-native-game', 'deadlocked-native-game')


def inspect(repo, fetch):
    def git(*args):
        return subprocess.check_output(['git', *args], cwd=repo, text=True).strip()

    if fetch:
        git('fetch', '--quiet', '--no-recurse-submodules', '--no-tags', 'origin', 'refs/heads/dev:refs/remotes/origin/dev')
    base = git('rev-parse', '--verify', 'refs/remotes/origin/dev^{commit}')
    head = git('rev-parse', '--verify', 'HEAD^{commit}')
    behind, ahead = map(int, git('rev-list', '--left-right', '--count', base+'...'+head).split())
    return dict(branch=git('branch', '--show-current'), head=head, dev=base,
                behind=behind, ahead=ahead, dirty=bool(git('status', '--porcelain')))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument('--fetch', action='store_true', help='refresh each origin/dev first')
    args = parser.parse_args()
    revisions = {}
    for name in REPOS:
        try:
            revisions[name] = inspect(args.root/name, args.fetch)
        except (OSError, subprocess.CalledProcessError) as error:
            sys.exit(f'{name}: {error}')
    print(json.dumps(revisions, indent=2))
    return int(any(r['behind'] or r['dirty'] for r in revisions.values()))


if __name__ == '__main__':
    sys.exit(main())
