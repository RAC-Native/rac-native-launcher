"""Exercise the Android SDL slot installer with a small synthetic game."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class SdlInstallTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.slot = self.root/'b'
        for name in ['a','b/tools','b/kit','bin']:
            (self.root/name).mkdir(parents=True)
        (self.root/'a/game.so').write_bytes(b'current')
        (self.root/'disc.iso').write_bytes(b'example')
        (self.slot/'kit/recipe.json').write_text(json.dumps({
            'chapter':2, 'flags':[[]], 'units':{'build/gen/unit.cpp':0}, 'link':[],
        }))
        (self.slot/'tools/setup.py').write_text("""
from pathlib import Path
MRP_ASSETS = Path('assets/generated/mrp')
MRP_ASSETS_VERSION = '1'
def check_disc(image):
    if Path(image).read_bytes() != b'example':
        raise ValueError('bad disc')
def prepare_code(image,force,jobs):
    assert jobs==1
    Path('build/gen').mkdir(parents=True)
    Path('build/gen/unit.cpp').touch()
""")
        for name,script in {
                'clang-bin':'if [ "$1" != "--version" ]; then echo object >"$7"; fi',
                'lld-bin':'if [ "$3" != "--version" ]; then echo success >game.so; fi',
                'rac2-extract':'test "$2" = export',
        }.items():
            exe = self.root/'bin'/f'lib{name}.so'
            exe.write_text('#!/bin/sh\n'+script+'\n')
            exe.chmod(0o700)

    def invoke(self,mode='build',chapter=2):
        result=subprocess.run([sys.executable,'-B',str(Path(__file__).with_name('sdl_install.py').resolve()),
                               mode,'../disc.iso',str(self.root/'bin')],cwd=self.slot,
                              env={**os.environ,'PYTHONHOME':sys.prefix,'RAC_CHAPTER':str(chapter)},
                              capture_output=True,text=True)
        self.assertEqual((self.root/'a/game.so').read_bytes(),b'current')
        return result

    def test_verify_then_install(self):
        result=self.invoke('check')
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertFalse((self.slot/'game.so').exists())
        result=self.invoke()
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertEqual((self.slot/'game.so').stat().st_mode & 0o777,0o500)
        self.assertEqual((self.slot/'assets/generated/mrp/version.txt').read_text(),'1\n')

    def seed_cache(self):
        import shutil
        shutil.copytree(self.slot/'kit', self.root/'kit')
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        (self.slot/'compiled').rename(self.root/'a/compiled')
        (self.root/'kit').rename(self.slot/'kit')
        (self.slot/'game.so').unlink()
        shutil.rmtree(self.slot/'assets')

    def test_update_relinks_without_translation(self):
        self.seed_cache()
        kit = self.slot/'kit/recipe.json'
        recipe = json.loads(kit.read_text())
        recipe['link'] = ['new-host.o']
        kit.write_text(json.dumps(recipe))
        result = self.invoke('update')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('Riutilizzo', result.stdout)
        self.assertNotIn('Compilazione ARM64', result.stdout)
        self.assertTrue((self.slot/'assets/generated/mrp/version.txt').is_file())
        self.assertEqual((self.slot/'game.so').read_text(), 'success\n')
        (self.slot/'compiled/unit0.o').write_bytes(b'changed')
        self.assertEqual((self.root/'a/compiled/unit0.o').read_text(), 'object\n')

    def test_update_rejects_bad_object(self):
        self.seed_cache()
        (self.root/'a/compiled/unit0.o').write_bytes(b'broken')
        result = self.invoke('update')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('Compilazione ARM64', result.stdout)

    def test_update_rejects_new_header(self):
        self.seed_cache()
        header = self.slot/'kit/game/example.h'
        header.parent.mkdir()
        header.touch()
        result = self.invoke('update')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('Compilazione ARM64', result.stdout)

    def test_translation_inputs(self):
        import sdl_install
        from contextlib import chdir
        from unittest.mock import patch
        with chdir(self.slot), patch.dict(os.environ, PYTHONHOME=str(self.root)):
            recipe = json.loads(Path('kit/recipe.json').read_text())
            image = self.root/'disc.iso'
            def key():
                return sdl_install.translation_key(recipe, image, self.root/'bin')
            before = key()
            recipe['flags'][0].append('-O0')
            self.assertNotEqual(before, key())
            recipe['flags'][0].clear()
            image.write_bytes(b'other')
            self.assertNotEqual(before, key())

    def interrupted_build(self):
        import shutil
        linker = self.root/'bin/liblld-bin.so'
        script = linker.read_bytes()
        linker.write_text('#!/bin/sh\nexit 1\n')
        result = self.invoke()
        self.assertNotEqual(result.returncode,0)
        linker.write_bytes(script)
        # Reproduce the launcher's fresh unpack on the next attempt.
        shutil.rmtree(self.slot/'build')
        obj = self.root/'partial-b/unit0.o'
        self.assertTrue(obj.is_file())
        return obj

    def test_recover_after_link_interrupted(self):
        obj = self.interrupted_build()
        result = self.invoke()
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertIn('1 recuperati',result.stdout)
        self.assertFalse(obj.parent.exists())
        self.assertEqual(sorted(p.name for p in (self.slot/'compiled').iterdir()),
                         ['manifest.json','unit0.o'])

    def test_recovery_rejects_bad_object(self):
        self.interrupted_build().write_bytes(b'truncated')
        result = self.invoke()
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertNotIn('recuperati',result.stdout)
        self.assertEqual((self.slot/'compiled/unit0.o').read_bytes(),b'object\n')

    def test_recovery_rejects_different_kit(self):
        self.interrupted_build()
        (self.slot/'tools/new.py').touch()
        result = self.invoke()
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertNotIn('recuperati',result.stdout)

    def test_update_link_failure_keeps_previous_slot(self):
        self.seed_cache()
        (self.root/'bin/liblld-bin.so').write_text('#!/bin/sh\nexit 1\n')
        result = self.invoke('update')
        self.assertIn('Riutilizzo', result.stdout)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((self.root/'a/compiled/unit0.o').read_text(), 'object\n')


    def test_wrong_chapter(self):
        self.assertNotEqual(self.invoke(chapter=3).returncode,0)
        self.assertFalse((self.slot/'game.so').exists())

    def test_wrong_disc(self):
        (self.root/'disc.iso').write_bytes(b'wrong')
        self.assertNotEqual(self.invoke('check').returncode,0)

    def test_failed_compiler(self):
        (self.root/'bin/libclang-bin.so').write_text('#!/bin/sh\nexit 1\n')
        self.assertNotEqual(self.invoke('update').returncode,0)
        self.assertFalse((self.slot/'game.so').exists())

    def test_disc_links_follow_final_name(self):
        # The launcher checks incoming.iso before renaming it to a stable
        # slot name. Only the inactive directory should change.
        for chapter, boot in ((3,'SCUS_973.53'), (4,'SCUS_974.65')):
            with self.subTest(chapter=chapter):
                kit = self.slot/'kit/recipe.json'
                kit.write_text(json.dumps({'chapter':chapter}))
                tools = self.slot/'tools'
                package = tools/'rac_setup'
                package.mkdir(exist_ok=True)
                (package/'disc.py').write_text(f"""
def boot_elf(image):
    return '{boot}', {{'{boot}':(0,4), 'I5BOOTN.ELF':(4,4)}}
def read_file(image,offset,size):
    return b'\\x7fELF' if not offset else b'boot'
""")
                link_name = f'game{chapter}.iso'
                (tools/'setup.json').write_text(json.dumps({'discs':{boot:{'link':link_name}}}))
                link = self.slot/'assets/iso'/link_name
                link.parent.mkdir(parents=True,exist_ok=True)
                link.symlink_to(self.root/'incoming.iso')
                kit.write_text(json.dumps({'chapter':7-chapter}))
                wrong = self.invoke('check',7-chapter)
                kit.write_text(json.dumps({'chapter':chapter}))
                self.assertNotEqual(wrong.returncode,0)
                self.assertEqual(link.readlink(),self.root/'incoming.iso')
                result = self.invoke('check',chapter)
                self.assertEqual(result.returncode,0,result.stderr)
                self.assertEqual(link.resolve(strict=True),self.root/'disc.iso')
                self.assertEqual((self.slot/'assets/dumps'/boot).read_bytes(),b'\x7fELF')
                if chapter == 3:
                    self.assertEqual((self.slot/'assets/dumps/I5BOOTN.ELF').read_bytes(),b'boot')

    def test_generator_progress_and_failure(self):
        import contextlib
        import io
        import sdl_install
        command = [sys.executable,'-c',"""
import sys
if '--list' in sys.argv:
    print('mkall:level1 main.cpp')
    print('fold:levels folded.cpp')
else:
    print('mkall:level1 ok 5 s')
    print('mkall:level1 ok 5 s')
    print('another message')
    if '--fail' in sys.argv:
        print('fold:levels FAIL 8 s')
        sys.exit(2)
    print('fold:levels ok 8 s')
"""]
        with contextlib.redirect_stdout(io.StringIO()) as out:
            sdl_install.generate_units(command,[])
        self.assertEqual([line.split()[1] for line in out.getvalue().splitlines()
                          if line.startswith('@@ ')],['32','37'])
        with contextlib.redirect_stdout(io.StringIO()) as out:
            with self.assertRaises(subprocess.CalledProcessError):
                sdl_install.generate_units(command,['--fail'])
        self.assertNotIn('2/2',out.getvalue())

    def test_large_mobile_translation_units(self):
        # Record Clang's actual arguments, including order. -O0 by itself
        # still runs the pass that exhausted memory in Deadlocked's boot.
        import sdl_install
        from contextlib import chdir, redirect_stdout
        import io
        (self.root/'bin/libclang-bin.so').write_text('#!/bin/sh\nfor arg in "$@"; do last=$arg; done\necho "$@" > "$last.args"\n')
        recipe = {'chapter':4, 'flags':[['-O1']], 'units':{'boot.cpp':0,'small.cpp':0}, 'link':[]}
        with chdir(self.slot), redirect_stdout(io.StringIO()):
            with Path('boot.cpp').open('wb') as f:
                f.truncate(23_000_000)
            Path('small.cpp').touch()
            from unittest.mock import patch
            with patch.dict(os.environ, PYTHONHOME=sys.prefix):
                sdl_install.compile_game(recipe,self.root/'bin')
            args = [p.read_text() for p in Path('.').rglob('*.args')]
            self.assertEqual(len(args),2)
            self.assertIn('-O1 -O0 -Xclang -disable-llvm-passes -c boot.cpp',
                          next(a for a in args if 'boot.cpp' in a))
            self.assertIn('-O1 -c small.cpp', next(a for a in args if 'small.cpp' in a))

    def test_reviewed_installer_migration(self):
        import sdl_install
        from contextlib import chdir
        from unittest.mock import patch
        self.seed_cache()
        with chdir(self.slot), patch.dict(os.environ, PYTHONHOME=str(self.root)):
            recipe=json.loads(Path('kit/recipe.json').read_text())
            args=recipe,self.root/'disc.iso',self.root/'bin'
            current=sdl_install.digest(Path(sdl_install.__file__))
            policy=Path('kit/compatible.json')
            policy.write_text(json.dumps({current:['0'*64]}))
            key,legacy=sdl_install.translation_keys(*args)
            self.assertNotEqual(key,legacy)
            policy.write_text(json.dumps({'1'*64:['0'*64]}))
            self.assertEqual(sdl_install.translation_keys(*args),[key])
            policy.write_text(json.dumps({current:['0'*64]}))
            manifest=self.root/'a/compiled/manifest.json'
            m=json.loads(manifest.read_text())
            self.assertEqual(key,m['key'])
            m['key']=legacy
            manifest.write_text(json.dumps(m))
        result=self.invoke('update')
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertIn('Riutilizzo',result.stdout)
        self.assertEqual(json.loads((self.slot/'compiled/manifest.json').read_text())['key'],key)
