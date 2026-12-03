"""Append approved-request archiving to an exported 1.14.0 backend."""
from pathlib import Path
import sys

def upgrade(src):
    def once(old,new):
        nonlocal src
        if src.count(old)!=1: raise ValueError('Unknown integration point: '+old)
        src=src.replace(old,new)
    once("const API_VERSION = '1.14.0';","const API_VERSION = '1.15.0';")
    once('me:              { fn: esMe_ },','me:              { fn: arMe_ },')
    once('    signContext:     { fn: esSignContext_ },', '''    signContext:     { fn: esSignContext_ },
    approvedArchiveList: { roles: OA, fn: arList_ },
    approvedArchivePrepare: { roles: OA, fn: arPrepare_ },
    approvedArchivePdf: { roles: OA, fn: arPdf_ },
    approvedArchiveVersions: { roles: OA, fn: arVersions_ },
    approvedArchiveZip: { roles: OA, fn: arZip_ },''')
    once("const TRAINING_ACTIONS_ = ['signContext'", "const TRAINING_ACTIONS_ = ['approvedArchiveList','approvedArchivePrepare','approvedArchivePdf','approvedArchiveVersions','approvedArchiveZip','signContext'")
    here=Path(__file__).resolve().parent
    return src+'\n\n// SOURCE: Archive.gs\n'+(here/'Archive.gs').read_text()+'\n// SOURCE: ArchiveAssets.gs\n'+(here/'ArchiveAssets.gs').read_text()+'\n// SOURCE: ArchiveRender.gs\n'+(here/'ArchiveRender.gs').read_text()

if __name__=='__main__':
    src,dst=map(Path,sys.argv[1:3]);dst.write_text(upgrade(src.read_text()))
