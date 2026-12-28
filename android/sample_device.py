"""Read-only ADB samples for the Android preview. Stop when it loses focus."""
import argparse
import json
import re
import shlex
import subprocess
import time

PACKAGE = 'it.racnative.launcher.preview'


def read(*command):
    return subprocess.check_output(['adb', 'shell', shlex.join(command)],
                                   text=True, timeout=15)


def number(pattern, text):
    match = re.search(pattern, text, re.MULTILINE)
    return int(match[1]) if match else None


def presentation_times(latency):
    # SurfaceFlinger reports the actual present timestamp in column two.
    # An unfulfilled fence appears as INT64_MAX. Ignore repeated presents.
    return sorted({int(row[1]) for line in latency.splitlines()
                   if len(row := line.split()) == 3 and row[1].isdigit()
                   and 0 < int(row[1]) < 2**63 - 1})


def sample():
    focus = next((s for s in read('dumpsys','window').splitlines()
                  if 'mCurrentFocus=' in s), '')
    if PACKAGE + '/' not in focus:
        return None
    activity = focus.split(PACKAGE + '/', 1)[1].split('}')[0].split()[0].split('.')[-1]
    process = PACKAGE + {'Game':':game', 'SdlGame':':sdl'}.get(activity, '')
    mem = read('dumpsys','meminfo','-s', process)
    battery = read('dumpsys','battery')
    temp = number(r'^\s*temperature:\s*(-?\d+)', battery)
    result = dict(activity=activity, pss_kib=number(r'TOTAL PSS:\s*(\d+)',mem),
                  battery_c=temp/10 if temp is not None else None,
                  thermal_status=number(r'Thermal Status:\s*(\d+)',read('dumpsys','thermalservice')))
    if activity in ('Game','SdlGame'):
        layers = read('dumpsys','SurfaceFlinger','--list')
        # Samsung reports RequestedLayerState{name parentId=...}. NativeActivity
        # presents on its own VRI layer. The SDL surface is a separate child.
        names=[re.sub(r'^RequestedLayerState\{(.+?)(?: parentId=.*|\})$',r'\1',s) for s in layers.splitlines()]
        layer=next((s for s in names if 'SurfaceView' in s and 'launcher.'+activity in s and 'BLAST' in s),None)
        if not layer and activity=='Game':
            layer=next((s for s in names if s.startswith('VRI-'+PACKAGE+'/') and '.Game$' in s),None)
        if layer:
            times = presentation_times(read('dumpsys','SurfaceFlinger','--latency',layer))
            result.update(presents=len(times), last_present_ns=times[-1] if times else None)
            if len(times) > 1:
                result['present_hz'] = round((len(times)-1)*1e9/(times[-1]-times[0]),2)
                result['max_gap_ms'] = round(max(b-a for a,b in zip(times,times[1:]))/1e6,2)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--samples', type=int, default=1)
    parser.add_argument('--interval', type=float, default=10)
    args = parser.parse_args()
    if args.samples < 1 or args.interval < 1:
        parser.error('samples and interval must be at least one')
    start = time.monotonic()
    for i in range(args.samples):
        if i:
            time.sleep(args.interval)
        stats = sample()
        if stats is None:
            break
        print(json.dumps(dict(seconds=round(time.monotonic()-start,1), **stats)),flush=True)
