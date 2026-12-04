"""Narrow category exemptions, applied only to exported backend 1.15.0."""
from pathlib import Path
import sys

def upgrade(src):
    def once(old,new):
        nonlocal src
        if src.count(old)!=1: raise ValueError('Unknown integration point: '+old)
        src=src.replace(old,new)
    once("const API_VERSION = '1.15.0';", "const API_VERSION = '1.15.1';")
    once("const p = blockingPending_(mine, '');", "const p = pendingRuleItems_(d.items) ? blockingPending_(mine.filter(pendingRuleRequest_), '') : null;")
    once('return openIds[i.req_id] && pre[i.mat_id];', 'return openIds[i.req_id] && pre[i.mat_id] && !repeatMaterial_(i.mat_id);')
    once('const p = blockingPending_(mine, req.req_id);', 'const p = pendingRuleItems_(d.items) ? blockingPending_(mine.filter(pendingRuleRequest_), req.req_id) : null;')
    once('if (raw.length) return raw;', "if (raw.length) return raw.filter(function(id){return !repeatCategory_(find_('CATEGORIES',id));});")
    once('const out = { mode: mode, days: days, cats: cats, cat_names: catNames, close: RW_CLOSE,', 'const out = { mode: mode, days: days, cats: cats, cat_names: catNames, repeat_cats: repeatCategoryIds_(), close: RW_CLOSE,')
    once("valid[String(c.cat_id)] = 1;", "if (!repeatCategory_(c)) valid[String(c.cat_id)] = 1;")
    return src+'\n\n// SOURCE: CategoryRepeat.gs\n'+Path(__file__).with_name('CategoryRepeat.gs').read_text()

if __name__=='__main__':
    src,dst=map(Path,sys.argv[1:3]);dst.parent.mkdir(parents=True,exist_ok=True);dst.write_text(upgrade(src.read_text()))
