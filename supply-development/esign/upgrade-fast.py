"""Upgrade an exported supply 1.13.0 backend, preserving all unrelated code.

The full export stays private. Stop on unknown integration points rather than
overwriting a different deployment. No database schema or inventory changes.
"""
from pathlib import Path
import sys

def upgrade(src):
    def once(old, new):
        nonlocal src
        if src.count(old) != 1:
            raise ValueError('Unknown or already upgraded integration point: ' + old)
        src = src.replace(old, new)
    once("const API_VERSION = '1.13.0';", "const API_VERSION = '1.14.0';")
    once('requestSign:     { write: true, fn: esRequestSign_ },',
         'requestSign:     { write: true, fn: esRequestSign_ },\n    signContext:     { fn: esSignContext_ },')
    once("const TRAINING_ACTIONS_ = ['reqSignModeSave'", "const TRAINING_ACTIONS_ = ['signContext','reqSignModeSave'")
    once('    if (!canValue_(ctx.user)) out = stripValue_(out);',
         "    if (action === 'requestSign') out = esSignResponse_(ctx, data, out);\n    if (!canValue_(ctx.user)) out = stripValue_(out);")
    once('      } else result=route.fn(ctx,d);',
         "      } else result=route.fn(ctx,d);\n      if(action==='requestSign') result=esSignResponse_(ctx,d,result);")
    marker = '// SOURCE: Signature.gs'
    if src.count(marker) != 1:
        raise ValueError('Missing signature extension marker')
    prefix, old = src.split(marker)
    if not old.lstrip().startswith('/** Supply electronic signatures.') or not old.rstrip().endswith('return out;\n}'):
        raise ValueError('Unknown code after the signature extension')
    return prefix + marker + '\n' + Path(__file__).with_name('Signature.gs').read_text()

if __name__ == '__main__':
    source, destination = map(Path, sys.argv[1:3])
    destination.write_text(upgrade(source.read_text()))
