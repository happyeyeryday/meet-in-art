"""Add audience, data/storage and visual-design slides to the supplied deck."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.etree import ElementTree as E
import copy
import re

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'deliverables/与画相逢-作业介绍.pptx'
if not SOURCE.exists():
    SOURCE = ROOT / 'deliverables/archive/2026-11-23/与画相逢-作业介绍.pptx'
DEST = ROOT / 'deliverables/提交版/朱昭荣+宋琪语_与画相逢_作业介绍.pptx'
NS = {'p':'http://schemas.openxmlformats.org/presentationml/2006/main',
      'a':'http://schemas.openxmlformats.org/drawingml/2006/main',
      'r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
REL = 'http://schemas.openxmlformats.org/package/2006/relationships'
CT = 'http://schemas.openxmlformats.org/package/2006/content-types'
for k,v in NS.items(): E.register_namespace(k,v)
def q(ns,name): return '{'+NS[ns]+'}'+name
def encoded(e): return E.tostring(e,encoding='utf-8',xml_declaration=True)
with ZipFile(SOURCE) as z: files={n:z.read(n) for n in z.namelist()}

template=E.fromstring(files['ppt/slides/slide4.xml'])
shape_template=template.find('p:cSld/p:spTree/p:sp',NS)

def textbox(tree,identifier,value,x,y,w,h,size=18,color='292929',bold=False):
    s=copy.deepcopy(shape_template)
    props=s.find('p:nvSpPr/p:cNvPr',NS);props.set('id',str(identifier));props.set('name',f'Handin text {identifier}')
    transform=s.find('p:spPr/a:xfrm',NS)
    transform.find('a:off',NS).attrib.update(x=str(round(x*12700)),y=str(round(y*12700)))
    transform.find('a:ext',NS).attrib.update(cx=str(round(w*12700)),cy=str(round(h*12700)))
    old=s.find('p:txBody',NS);s.remove(old)
    body=E.SubElement(s,q('p','txBody'))
    E.SubElement(body,q('a','bodyPr'),{'wrap':'square','lIns':'0','rIns':'0','tIns':'0','bIns':'0','anchor':'t'})
    E.SubElement(body,q('a','lstStyle'))
    for line in value.split('\n'):
        p=E.SubElement(body,q('a','p'))
        pp=E.SubElement(p,q('a','pPr'));ls=E.SubElement(pp,q('a','lnSpc'));E.SubElement(ls,q('a','spcPct'),{'val':'135000'})
        r=E.SubElement(p,q('a','r'));rp=E.SubElement(r,q('a','rPr'),{'lang':'zh-CN','sz':str(round(size*100)),'b':'1' if bold else '0'})
        fill=E.SubElement(rp,q('a','solidFill'));E.SubElement(fill,q('a','srgbClr'),{'val':color})
        E.SubElement(rp,q('a','latin'),{'typeface':'Microsoft YaHei'});E.SubElement(rp,q('a','ea'),{'typeface':'Microsoft YaHei'})
        E.SubElement(r,q('a','t')).text=line
        E.SubElement(p,q('a','endParaRPr'),{'lang':'zh-CN','sz':str(round(size*100))})
    tree.append(s)

def new_slide(title,kicker,rows,closing):
    root=copy.deepcopy(template);tree=root.find('p:cSld/p:spTree',NS)
    for element in list(tree):
        if element.tag in [q('p','nvGrpSpPr'),q('p','grpSpPr')]:continue
        if element.tag==q('p','pic'):
            ext=element.find('p:spPr/a:xfrm/a:ext',NS)
            if ext is not None and int(ext.get('cx','0'))>12000000:continue
        tree.remove(element)
    textbox(tree,100,title,36,8,860,46,27,'AA1739',True)
    textbox(tree,101,kicker,38,507,640,22,9,'777777')
    textbox(tree,102,'00 / 20',839,507,90,22,9,'777777')
    for i,(heading,body) in enumerate(rows):
        y=85+i*112
        textbox(tree,110+i*2,heading,48,y,232,36,20,'AA1739',True)
        textbox(tree,111+i*2,body,300,y,595,86,18)
    textbox(tree,120,closing,48,449,850,45,16,'AA1739',True)
    return root

new = [
 (18,3,new_slide('谁会走进这个画框？','01 / 用户定位',[
  ('主要用户','对艺术感兴趣、但缺少美术基础的大学生与初学者。\n以普通手机和日常衣物参与，无需专业绘画技巧。'),
  ('使用场景','艺术通识课程、同学之间的仿拍活动，以及课外自主探索。\n从选择一幅画，到完成两次尝试并记录自己的发现。'),
  ('核心需求','看懂姿态、构图和配色的具体关系，获得可以尝试的建议。\n保存创作过程，而不只是得到一个相似度数字。')],
  '这是设计阶段的用户定位；目前未开展真人用户研究。')),
 (19,7,new_slide('作品库与个人记录，怎样组织？','02 / 素材与数据库',[
  ('作品资料库','40 件探索作品，按 6 个时期与地点组织。\n字段包括作品名、艺术家、年代、地域、图片和来源链接。'),
  ('交互所需数据','每幅画包含观察要点、道具建议、难度与参考关键点。\n三幅完整演示附六张标明 AI 合成的仿拍照片。'),
  ('本地存储','作品目录随网页提供；两次照片与说明保存在 IndexedDB。\n护照封面、贴纸排版与参考点缓存保存在 localStorage。')],
  '无需另建服务器数据库；默认模式下，照片和作品记录留在当前浏览器。')),
 (20,8,new_slide('让界面延续“走进画框”的体验','03 / 界面设计',[
  ('视觉风格','纸张米白、地图棕色与印章红，连接画册和旅行护照意象。\n用原画作为视觉中心，辅助信息保持克制。'),
  ('页面层级','顶部保留探索世界、创作室、我的护照三个稳定入口。\n地图与时期选择用于浏览，作品卡用于进入具体任务。'),
  ('反馈与控制','骨架与三分线可开关，照片可镜像，建议对应具体画面。\n本地保存、导出与识别失败提示保持可见。')],
  '浏览 → 尝试 → 反馈 → 收藏，让每一步都能回到作品本身。')),
]

rels=E.fromstring(files['ppt/_rels/presentation.xml.rels'])
presentation=E.fromstring(files['ppt/presentation.xml']);listing=presentation.find('p:sldIdLst',NS)
original=list(listing);listing.clear();ct=E.fromstring(files['[Content_Types].xml'])
for number,after,slide in new:
    files[f'ppt/slides/slide{number}.xml']=encoded(slide)
    sr=E.fromstring(files['ppt/slides/_rels/slide4.xml.rels'])
    for rel in list(sr):
        if rel.get('Type','').endswith('/notesSlide'):sr.remove(rel)
    files[f'ppt/slides/_rels/slide{number}.xml.rels']=encoded(sr)
    E.SubElement(rels,'{'+REL+'}Relationship',{'Id':f'HandinSlide{number}','Type':NS['r']+'/slide','Target':f'slides/slide{number}.xml'})
    E.SubElement(ct,'{'+CT+'}Override',{'PartName':f'/ppt/slides/slide{number}.xml','ContentType':'application/vnd.openxmlformats-officedocument.presentationml.slide+xml'})
for i,entry in enumerate(original,1):
    listing.append(entry)
    for number,after,_ in new:
        if after==i:E.SubElement(listing,q('p','sldId'),{'id':str(400+number),q('r','id'):f'HandinSlide{number}'})

relation_targets={r.get('Id'):r.get('Target') for r in rels}
for page,entry in enumerate(listing,1):
    target=relation_targets[entry.get(q('r','id'))]
    path=target.lstrip('/') if target.startswith('/') else 'ppt/'+target
    root=E.fromstring(files[path])
    for t in root.findall('.//a:t',NS):
        if re.fullmatch(r'\d+\s*/\s*\d+',t.text or ''):t.text=f'{page:02d} / 20'
        if t.text=='逐项查看头、肩、手、构图与配色的差异。':t.text='查看肩肘腕姿态、人物构图与配色的差异。'
    files[path]=encoded(root)
files['ppt/presentation.xml']=encoded(presentation)
files['ppt/_rels/presentation.xml.rels']=encoded(rels)
files['[Content_Types].xml']=encoded(ct)
if 'docProps/app.xml' in files:
    root=E.fromstring(files['docProps/app.xml'])
    for e in root.iter():
        if e.tag.endswith('}Slides'):e.text='20'
    files['docProps/app.xml']=encoded(root)
DEST.parent.mkdir(parents=True,exist_ok=True)
with ZipFile(DEST,'w',ZIP_DEFLATED) as z:
    for name,data in files.items():z.writestr(name,data)
print(f'Created {DEST.name}: 20 slides; original 17-slide deck preserved.')
