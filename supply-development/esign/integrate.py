"""Create the candidate from an exported current backend. Fail on unknown source."""
from pathlib import Path
import sys

def integrate(src):
    if 'function esSchemaGuard_(' in src:
        raise ValueError('Signature extension already installed')
    def replace(old, new):
        nonlocal src
        if src.count(old) != 1:
            raise ValueError('Expected one integration point: ' + old)
        src = src.replace(old, new)
    replace("const API_VERSION = '1.11.0';", "const API_VERSION = '1.14.0';")
    for action, old, new in [('me','apiMe_','esMe_'),('masters','apiMasters_','esMasters_'),('submitRequest','apiSubmitRequest_','esSubmit_'),('approveRequest','apiApproveRequest_','esApprove_'),('issueRequest','apiIssueRequest_','esIssue_'),('getRequest','apiGetRequest_','esGetRequest_')]:
        import re
        pattern = r'(' + action + r':\s*\{[^\n]*fn: )' + old + r'( \},)'
        src, n = re.subn(pattern, r'\g<1>' + new + r'\2', src)
        if n != 1: raise ValueError('Unknown route ' + action)
    replace('    reqTextSave:     { write: true, roles: OA, fn: apiReqTextSave_ },', '''    reqTextSave:     { write: true, roles: OA, fn: apiReqTextSave_ },
    reqSignModeSave: { write: true, roles: OA, fn: esModeSave_ },
    signerList:      { roles: OA, fn: esSignerList_ },
    signerSave:      { write: true, roles: OA, fn: esSignerSave_ },
    deptSignerSave:  { write: true, roles: OA, fn: esSignerSave_ },
    mySignature:     { fn: esMySignature_ },
    mySignatureSave: { write: true, fn: esMySignatureSave_ },
    requestSign:     { write: true, fn: esRequestSign_ },
    signContext:     { fn: esSignContext_ },''')
    # Both live and practice dispatchers must prepare the selected database.
    if src.count('schemaGuard_();') < 2: raise ValueError('Missing schema guards')
    src = src.replace('schemaGuard_();', 'schemaGuard_(); esSchemaGuard_();')
    replace("const TRAINING_ACTIONS_ = ['me'", "const TRAINING_ACTIONS_ = ['signContext','reqSignModeSave','signerList','signerSave','deptSignerSave','mySignature','mySignatureSave','requestSign','me'")
    if src.count('const o = byKey_(u.t)[u.key];') != 2: raise ValueError('Unknown recovery integration points')
    src = src.replace('const o = byKey_(u.t)[u.key];', 'const o = esPlanRow_(u);')
    replace('have[String(o[t.head[0]])] = 1;', 'have[esPlanKey_(a.t, t.head.map(function (k) { return o[k]; }))] = 1;')
    replace('!have[String(r[0])]', '!have[esPlanKey_(a.t, r)]')
    replace('    if (!canValue_(ctx.user)) out = stripValue_(out);',
            "    if (action === 'requestSign') out = esSignResponse_(ctx, data, out);\n    if (!canValue_(ctx.user)) out = stripValue_(out);")
    replace('      } else result=route.fn(ctx,d);',
            "      } else result=route.fn(ctx,d);\n      if(action==='requestSign') result=esSignResponse_(ctx,d,result);")
    return src + '\n\n// SOURCE: Signature.gs\n' + Path(__file__).with_name('Signature.gs').read_text()

if __name__ == '__main__':
    source, destination = map(Path, sys.argv[1:3])
    destination.write_text(integrate(source.read_text()))
